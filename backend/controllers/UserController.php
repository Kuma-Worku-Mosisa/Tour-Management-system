<?php

declare(strict_types=1);

final class UserController
{
    public function __construct(
        private PDO $pdo,
        private UserRepository $users,
        private AuthService $auth,
        private PasswordHasher $passwordHasher
    ) {
    }

    public function me(Request $request, array $authenticated): never
    {
        $user = $this->users->findById((int) $authenticated['id']);
        if ($user === null) {
            throw new InvalidArgumentException('User not found.', 404);
        }
        $profile = $this->auth->publicUser($user);
        if ($user['role'] === 'Manager') {
            $statement = $this->pdo->prepare(
                'SELECT license_number, languages, experience_years, specialization, biography
                 FROM guide_profiles WHERE user_id = :id'
            );
            $statement->execute(['id' => $user['id']]);
            $profile['guide_profile'] = $statement->fetch(PDO::FETCH_ASSOC) ?: null;
        }
        Response::success('Profile retrieved.', ['user' => $profile]);
    }

    public function updateMe(Request $request, array $authenticated): never
    {
        $body = $request->body();
        $allowed = ['full_name', 'phone', 'country', 'password', 'new_password', 'current_password',
            'license_number', 'languages', 'experience_years', 'specialization', 'biography'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected or protected field: ' . (string) $field, 400);
            }
        }
        if (array_key_exists('email', $body)) {
            throw new InvalidArgumentException('Email cannot be changed.', 400);
        }

        $userId = (int) $authenticated['id'];
        $currentUser = $this->users->findById($userId);
        if ($currentUser === null) {
            throw new InvalidArgumentException('User not found.', 404);
        }

        if (array_key_exists('full_name', $body)) {
            $this->validateString('full_name', $body['full_name'], 1, 150);
        }
        if (array_key_exists('phone', $body)) {
            $this->validateString('phone', $body['phone'], 1, 50);
        }
        if (array_key_exists('country', $body)) {
            $this->validateString('country', $body['country'], 1, 100);
        }

        $passwordHash = null;
        if (array_key_exists('password', $body) || array_key_exists('new_password', $body)) {
            $currentPassword = $body['current_password'] ?? null;
            $newPassword = $body['password'] ?? $body['new_password'] ?? null;
            if (!is_string($currentPassword) || !is_string($newPassword)) {
                throw new InvalidArgumentException('Current password and new password are required.', 400);
            }
            if (!$this->passwordHasher->verify($currentPassword, (string) $currentUser['password_hash'])) {
                throw new InvalidArgumentException('Current password is incorrect.', 400);
            }
            if (!$this->passwordHasher->passwordMeetsPolicy($newPassword)) {
                throw new InvalidArgumentException('New password must contain at least eight characters, a letter, and a digit.', 400);
            }
            $passwordHash = $this->passwordHasher->hash($newPassword);
        }

        $guideValues = null;
        if ($authenticated['role'] === 'Manager'
            && (array_key_exists('license_number', $body)
                || array_key_exists('languages', $body)
                || array_key_exists('experience_years', $body)
                || array_key_exists('specialization', $body)
                || array_key_exists('biography', $body))) {
            $statement = $this->pdo->prepare(
                'SELECT license_number, languages, experience_years, specialization, biography
                 FROM guide_profiles WHERE user_id = :id'
            );
            $statement->execute(['id' => $authenticated['id']]);
            $guide = $statement->fetch(PDO::FETCH_ASSOC);
            if ($guide === false) {
                throw new InvalidArgumentException('Guide profile was not found.', 409);
            }

            if (array_key_exists('license_number', $body)) {
                $this->validateString('license_number', $body['license_number'], 1, 100);
            }
            if (array_key_exists('languages', $body)) {
                $this->validateString('languages', $body['languages'], 1, 255);
            }
            if (array_key_exists('specialization', $body)) {
                $this->validateString('specialization', $body['specialization'], 1, 255);
            }
            if (array_key_exists('biography', $body)) {
                $this->validateString('biography', $body['biography'], 1, 5000);
            }
            $experience = array_key_exists('experience_years', $body)
                ? $this->validateUnsignedInteger('experience_years', $body['experience_years'], 100)
                : $guide['experience_years'];
            $guideValues = [
                'license_number' => $body['license_number'] ?? $guide['license_number'],
                'languages' => $body['languages'] ?? $guide['languages'],
                'experience_years' => $experience,
                'specialization' => array_key_exists('specialization', $body)
                    ? $body['specialization']
                    : $guide['specialization'],
                'biography' => array_key_exists('biography', $body)
                    ? $body['biography']
                    : $guide['biography'],
            ];
        }

        try {
            if (!$this->pdo->beginTransaction()) {
                throw new RuntimeException('Profile update transaction could not be started.');
            }
            $this->users->updateOwnProfile($userId, [
                'full_name' => $body['full_name'] ?? $currentUser['full_name'],
                'phone' => array_key_exists('phone', $body) ? $body['phone'] : $currentUser['phone'],
                'country' => array_key_exists('country', $body) ? $body['country'] : $currentUser['country'],
            ]);
            if ($passwordHash !== null) {
                $this->users->updatePassword($userId, $passwordHash);
            }
            if ($guideValues !== null) {
                $this->users->updateGuideProfile($userId, $guideValues);
            }
            $updatedUser = $this->users->findById($userId);
            if ($updatedUser === null) {
                throw new RuntimeException('Updated profile could not be retrieved.');
            }
            if (!$this->pdo->commit()) {
                throw new RuntimeException('Profile changes could not be committed.');
            }
        } catch (Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        }

        Response::success('Profile updated.', ['user' => $this->auth->publicUser($updatedUser)]);
    }

    public function listUsers(Request $request): never
    {
        $users = $this->users->listUsers(
            $request->query('search'),
            $request->query('role')
        );
        Response::success('Users retrieved.', ['users' => $users]);
    }

    public function updateUser(Request $request, array $parameters): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false) {
            throw new InvalidArgumentException('Invalid user id.', 400);
        }
        $body = $request->body();
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, ['role', 'status'], true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }
        $role = array_key_exists('role', $body) ? $body['role'] : null;
        $status = array_key_exists('status', $body) ? $body['status'] : null;
        if ($role !== null && !in_array($role, ['Admin', 'Manager', 'Customer'], true)) {
            throw new InvalidArgumentException('Invalid role.', 400);
        }
        if ($status !== null && !in_array($status, ['Active', 'Deactivated'], true)) {
            throw new InvalidArgumentException('Invalid status.', 400);
        }
        if ($role === null && $status === null) {
            throw new InvalidArgumentException('Role or status is required.', 400);
        }
        if ($this->users->findById((int) $id) === null) {
            throw new InvalidArgumentException('User not found.', 404);
        }
        $this->users->updateAdminManagedUser((int) $id, is_string($role) ? $role : null, is_string($status) ? $status : null);
        Response::success('User updated.', ['user' => $this->auth->publicUser($this->users->findById((int) $id))]);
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
}
