<?php

declare(strict_types=1);

final class UserRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function findByEmail(string $email): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT * FROM users WHERE email = :email LIMIT 1'
        );
        $statement->execute(['email' => $email]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findById(int $id): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function createUser(array $values): int
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO users (full_name, email, password_hash, phone, country, role, status,
             failed_login_attempts, lockout_until)
             VALUES (:full_name, :email, :password_hash, :phone, :country, :role, :status, 0, NULL)'
        );
        $statement->execute([
            'full_name' => $values['full_name'],
            'email' => $values['email'],
            'password_hash' => $values['password_hash'],
            'phone' => $values['phone'],
            'country' => $values['country'],
            'role' => $values['role'],
            'status' => 'Active',
        ]);
        return (int) $this->pdo->lastInsertId();
    }

    public function createGuideProfile(int $userId, array $values): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO guide_profiles
             (user_id, license_number, languages, experience_years, specialization, biography)
             VALUES (:user_id, :license_number, :languages, :experience_years, :specialization, :biography)'
        );
        $statement->execute([
            'user_id' => $userId,
            'license_number' => $values['license_number'],
            'languages' => $values['languages'],
            'experience_years' => $values['experience_years'],
            'specialization' => $values['specialization'],
            'biography' => $values['biography'],
        ]);
    }

    public function recordFailedLogin(int $userId, int $attempts, ?string $lockoutUntil): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE users SET failed_login_attempts = :attempts, lockout_until = :lockout
             WHERE id = :id'
        );
        $statement->execute([
            'attempts' => $attempts,
            'lockout' => $lockoutUntil,
            'id' => $userId,
        ]);
    }

    public function resetFailedLogins(int $userId): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = :id'
        );
        $statement->execute(['id' => $userId]);
    }

    public function updateOwnProfile(int $userId, array $values): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE users SET full_name = :full_name, phone = :phone, country = :country
             WHERE id = :id'
        );
        $statement->execute([
            'full_name' => $values['full_name'],
            'phone' => $values['phone'],
            'country' => $values['country'],
            'id' => $userId,
        ]);
    }

    public function updatePassword(int $userId, string $passwordHash): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE users SET password_hash = :password_hash WHERE id = :id'
        );
        $statement->execute(['password_hash' => $passwordHash, 'id' => $userId]);
    }

    public function updateGuideProfile(int $userId, array $values): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE guide_profiles
             SET license_number = :license_number,
                 languages = :languages,
                 experience_years = :experience_years,
                 specialization = :specialization,
                 biography = :biography
             WHERE user_id = :user_id'
        );
        $statement->execute([
            'license_number' => $values['license_number'],
            'languages' => $values['languages'],
            'experience_years' => $values['experience_years'],
            'specialization' => $values['specialization'],
            'biography' => $values['biography'],
            'user_id' => $userId,
        ]);
    }

    public function listUsers(?string $search, ?string $role): array
    {
        $sql = 'SELECT id, full_name, email, phone, country, role, status, created_at, updated_at
                FROM users WHERE 1=1';
        $parameters = [];
        if ($search !== null && $search !== '') {
            $sql .= ' AND (full_name LIKE :search_name OR email LIKE :search_email)';
            $parameters['search_name'] = '%' . $search . '%';
            $parameters['search_email'] = '%' . $search . '%';
        }
        if ($role !== null && $role !== '') {
            $sql .= ' AND role = :role';
            $parameters['role'] = $role;
        }
        $sql .= ' ORDER BY id ASC';
        $statement = $this->pdo->prepare($sql);
        $statement->execute($parameters);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function updateAdminManagedUser(int $id, ?string $role, ?string $status): void
    {
        $fields = [];
        $parameters = ['id' => $id];
        if ($role !== null) {
            $fields[] = 'role = :role';
            $parameters['role'] = $role;
        }
        if ($status !== null) {
            $fields[] = 'status = :status';
            $parameters['status'] = $status;
        }
        if ($fields === []) {
            return;
        }
        $statement = $this->pdo->prepare(
            'UPDATE users SET ' . implode(', ', $fields) . ' WHERE id = :id'
        );
        $statement->execute($parameters);
    }
}
