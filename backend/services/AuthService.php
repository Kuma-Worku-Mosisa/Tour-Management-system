<?php

declare(strict_types=1);

final class AuthService
{
    public function __construct(
        private PDO $pdo,
        private UserRepository $users,
        private PasswordHasher $passwordHasher,
        private TokenService $tokens
    ) {
    }

    public function register(array $body): array
    {
        $accountType = $body['account_type'] ?? $body['role'] ?? $body['user_type'] ?? null;
        $type = is_string($accountType) ? strtolower($accountType) : '';
        if (in_array($type, ['guide', 'manager'], true)) {
            $role = 'Manager';
        } elseif (in_array($type, ['tourist', 'customer'], true)) {
            $role = 'Customer';
        } else {
            throw new InvalidArgumentException('account_type must be guide or tourist.', 400);
        }

        $allowed = $role === 'Manager'
            ? ['account_type', 'role', 'user_type', 'full_name', 'email', 'password', 'phone',
               'license_number', 'languages', 'experience_years', 'specialization', 'biography']
            : ['account_type', 'role', 'user_type', 'full_name', 'email', 'password', 'phone', 'country'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }

        $required = ['full_name', 'email', 'password'];
        if ($role === 'Manager') {
            $required = array_merge($required, [
                'phone', 'license_number', 'languages', 'experience_years', 'specialization', 'biography',
            ]);
        } else {
            $required = array_merge($required, ['phone', 'country']);
        }
        foreach ($required as $field) {
            if (!array_key_exists($field, $body) || $body[$field] === null || $body[$field] === '') {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is required.', 400);
            }
        }

        $this->validateString('full_name', $body['full_name'], 1, 150);
        $this->validateString('email', $body['email'], 3, 255);
        $this->validateString('password', $body['password'], 8, 255);
        $this->validateString('phone', $body['phone'], 1, 50);
        if ($role === 'Manager') {
            $this->validateString('license_number', $body['license_number'], 1, 100);
            $this->validateString('languages', $body['languages'], 1, 255);
            $this->validateString('specialization', $body['specialization'], 1, 255);
            $this->validateString('biography', $body['biography'], 1, 5000);
            $experience = $this->validateUnsignedInteger('experience_years', $body['experience_years'], 100);
        } else {
            $this->validateString('country', $body['country'], 1, 100);
        }

        if (filter_var($body['email'], FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException('Invalid email format.', 400);
        }
        if (!$this->passwordHasher->passwordMeetsPolicy((string) $body['password'])) {
            throw new InvalidArgumentException(
                'Password must be at least eight characters and contain a letter and a digit.',
                400
            );
        }
        if ($this->users->findByEmail(strtolower(trim((string) $body['email']))) !== null) {
            throw new InvalidArgumentException('Email is already registered.', 409);
        }

        $this->pdo->beginTransaction();
        try {
            $userId = $this->users->createUser([
                'full_name' => trim((string) $body['full_name']),
                'email' => strtolower(trim((string) $body['email'])),
                'password_hash' => $this->passwordHasher->hash((string) $body['password']),
                'phone' => (string) $body['phone'],
                'country' => $role === 'Manager' ? null : (string) $body['country'],
                'role' => $role,
            ]);
            if ($role === 'Manager') {
                $this->users->createGuideProfile($userId, [
                    'license_number' => (string) $body['license_number'],
                    'languages' => (string) $body['languages'],
                    'experience_years' => $experience,
                    'specialization' => (string) $body['specialization'],
                    'biography' => (string) $body['biography'],
                ]);
            }
            $this->pdo->commit();
        } catch (Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            if ($exception instanceof PDOException && (int) $exception->getCode() === 23000) {
                throw new InvalidArgumentException('Email or guide license number is already registered.', 409);
            }
            throw $exception;
        }

        $user = $this->users->findById($userId);
        return $this->publicUser($user);
    }

    private function validateString(string $field, mixed $value, int $min, int $max): void
    {
        if (!is_string($value)) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a string.', 400);
        }
        $length = strlen(trim($value));
        if ($length < $min || $length > $max) {
            throw new InvalidArgumentException(
                ucfirst(str_replace('_', ' ', $field)) . " must be between {$min} and {$max} characters.",
                400
            );
        }
    }

    private function validateUnsignedInteger(string $field, mixed $value, int $max): int
    {
        if (is_int($value)) {
            $integer = $value;
        } elseif (is_string($value) && preg_match('/^(0|[1-9]\d*)$/', $value) === 1) {
            $integer = (int) $value;
        } else {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a valid integer.', 400);
        }
        if ($integer < 0 || $integer > $max) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . " must be between 0 and {$max}.", 400);
        }
        return $integer;
    }

    public function login(string $email, string $password): array
    {
        $user = $this->users->findByEmail(strtolower(trim($email)));
        if ($user === null) {
            throw new InvalidArgumentException('Invalid email or password.', 401);
        }

        if (($user['status'] ?? '') === 'Deactivated') {
            throw new InvalidArgumentException('Invalid email or password.', 401);
        }

        $lockoutUntil = $user['lockout_until'] !== null
            ? new DateTimeImmutable($user['lockout_until'])
            : null;
        if ($lockoutUntil !== null && $lockoutUntil > new DateTimeImmutable()) {
            throw new InvalidArgumentException('Invalid email or password.', 401);
        }
        if ($lockoutUntil !== null && $lockoutUntil <= new DateTimeImmutable()) {
            $this->users->resetFailedLogins((int) $user['id']);
            $user['failed_login_attempts'] = 0;
            $user['lockout_until'] = null;
        }

        if (!$this->passwordHasher->verify($password, (string) $user['password_hash'])) {
            $attempts = (int) $user['failed_login_attempts'] + 1;
            $lockout = $attempts >= 5
                ? (new DateTimeImmutable('+15 minutes'))->format('Y-m-d H:i:s')
                : null;
            $this->users->recordFailedLogin((int) $user['id'], $attempts, $lockout);
            throw new InvalidArgumentException('Invalid email or password.', 401);
        }

        $this->users->resetFailedLogins((int) $user['id']);
        $rawToken = $this->tokens->createRawToken();
        $statement = $this->pdo->prepare(
            'INSERT INTO api_tokens (user_id, token_hash, expires_at, revoked_at)
             VALUES (:user_id, :token_hash, :expires_at, NULL)'
        );
        $statement->execute([
            'user_id' => (int) $user['id'],
            'token_hash' => $this->tokens->hashToken($rawToken),
            'expires_at' => $this->tokens->expiry(),
        ]);

        return [
            'token' => $rawToken,
            'expires_at' => $this->tokens->expiry(),
            'user' => $this->publicUser($user),
        ];
    }

    public function authenticateRawToken(string $rawToken): array
    {
        $hash = $this->tokens->hashToken($rawToken);
        $statement = $this->pdo->prepare(
            'SELECT t.*, u.full_name, u.email, u.phone, u.country, u.role, u.status
             FROM api_tokens t INNER JOIN users u ON u.id = t.user_id
             WHERE t.token_hash = :hash LIMIT 1'
        );
        $statement->execute(['hash' => $hash]);
        $token = $statement->fetch(PDO::FETCH_ASSOC);
        if ($token === false
            || $token['revoked_at'] !== null
            || strtotime((string) $token['expires_at']) <= time()
            || ($token['status'] ?? '') !== 'Active') {
            throw new InvalidArgumentException('Missing, invalid, expired, or revoked token.', 401);
        }
        return $token;
    }

    public function logout(string $rawToken): void
    {
        $hash = $this->tokens->hashToken($rawToken);
        $statement = $this->pdo->prepare(
            'UPDATE api_tokens SET revoked_at = NOW()
             WHERE token_hash = :hash AND revoked_at IS NULL'
        );
        $statement->execute(['hash' => $hash]);
        if ($statement->rowCount() === 0) {
            throw new InvalidArgumentException('Missing, invalid, expired, or revoked token.', 401);
        }
    }

    public function publicUser(?array $user): array
    {
        if ($user === null) {
            return [];
        }
        return [
            'id' => (int) $user['id'],
            'full_name' => $user['full_name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'country' => $user['country'],
            'role' => $user['role'],
            'status' => $user['status'],
        ];
    }
}
