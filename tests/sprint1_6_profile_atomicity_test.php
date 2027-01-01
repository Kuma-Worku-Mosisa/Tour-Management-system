<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/core/Request.php';
require_once dirname(__DIR__) . '/backend/repositories/UserRepository.php';
require_once dirname(__DIR__) . '/backend/security/PasswordHasher.php';
require_once dirname(__DIR__) . '/backend/security/TokenService.php';
require_once dirname(__DIR__) . '/backend/services/AuthService.php';
require_once dirname(__DIR__) . '/backend/controllers/UserController.php';

function sprint16_assert(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function sprint16_createProfileDatabase(): PDO
{
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec(
        'CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            phone TEXT,
            country TEXT,
            role TEXT NOT NULL,
            status TEXT NOT NULL
        )'
    );
    $pdo->exec(
        'CREATE TABLE guide_profiles (
            user_id INTEGER PRIMARY KEY,
            license_number TEXT NOT NULL,
            languages TEXT NOT NULL,
            experience_years INTEGER NOT NULL,
            specialization TEXT NOT NULL,
            biography TEXT NOT NULL
        )'
    );
    return $pdo;
}

function sprint16_controller(PDO $pdo): UserController
{
    $users = new UserRepository($pdo);
    $passwordHasher = new PasswordHasher();
    $auth = new AuthService($pdo, $users, $passwordHasher, new TokenService());
    return new UserController($pdo, $users, $auth, $passwordHasher);
}

function sprint16_request(array $body): Request
{
    $_SERVER = [
        'REQUEST_METHOD' => 'PUT',
        'REQUEST_URI' => '/api/v1/users/me',
        'SCRIPT_NAME' => '/index.php',
    ];
    $_GET = [];
    $_POST = $body;
    return Request::fromGlobals();
}

function sprint16_insertUser(PDO $pdo, int $id, string $role): string
{
    $hash = password_hash('SyntheticCurrent1!', PASSWORD_DEFAULT);
    $statement = $pdo->prepare(
        'INSERT INTO users (id, full_name, email, password_hash, phone, country, role, status)
         VALUES (:id, :full_name, :email, :password_hash, :phone, :country, :role, :status)'
    );
    $statement->execute([
        'id' => $id,
        'full_name' => 'Original Name',
        'email' => 'fixture@example.test',
        'password_hash' => $hash,
        'phone' => '555-0100',
        'country' => 'Testland',
        'role' => $role,
        'status' => 'Active',
    ]);
    return $hash;
}

$pdo = sprint16_createProfileDatabase();
$originalHash = sprint16_insertUser($pdo, 1, 'Customer');
$controller = sprint16_controller($pdo);
try {
    $controller->updateMe(sprint16_request([
        'current_password' => 'SyntheticCurrent1!',
        'password' => 'SyntheticNew2!',
        'full_name' => str_repeat('x', 151),
    ]), ['id' => 1, 'role' => 'Customer']);
    throw new RuntimeException('Invalid combined profile update was accepted.');
} catch (InvalidArgumentException $exception) {
    sprint16_assert($exception->getCode() === 400, 'Invalid profile data must return HTTP 400.');
}
$user = $pdo->query('SELECT full_name, password_hash FROM users WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
sprint16_assert($user['full_name'] === 'Original Name', 'Invalid profile data partially changed the name.');
sprint16_assert($user['password_hash'] === $originalHash, 'Invalid profile data partially changed the password.');
echo "[PASS] Invalid combined profile/password update performs no partial writes.\n";

$pdo = sprint16_createProfileDatabase();
$originalHash = sprint16_insertUser($pdo, 1, 'Customer');
$pdo->exec(
    "CREATE TRIGGER reject_profile_password BEFORE UPDATE OF password_hash ON users
     BEGIN SELECT RAISE(ABORT, 'isolated test failure'); END"
);
$controller = sprint16_controller($pdo);
try {
    $controller->updateMe(sprint16_request([
        'full_name' => 'Updated Name',
        'current_password' => 'SyntheticCurrent1!',
        'password' => 'SyntheticNew2!',
    ]), ['id' => 1, 'role' => 'Customer']);
    throw new RuntimeException('Injected database failure was not surfaced.');
} catch (PDOException $exception) {
    $user = $pdo->query('SELECT full_name, password_hash FROM users WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
    sprint16_assert($user['full_name'] === 'Original Name', 'Failed profile transaction retained a name change.');
    sprint16_assert($user['password_hash'] === $originalHash, 'Failed profile transaction retained a password change.');
}
echo "[PASS] Database failure rolls back the profile and password changes atomically.\n";

$pdo = sprint16_createProfileDatabase();
sprint16_insertUser($pdo, 1, 'Manager');
$pdo->exec(
    "INSERT INTO guide_profiles
     (user_id, license_number, languages, experience_years, specialization, biography)
     VALUES (1, 'LIC-1', 'English', 2, 'Nature', 'Existing biography')"
);
$controller = sprint16_controller($pdo);
try {
    $controller->updateMe(sprint16_request([
        'full_name' => 'Changed Name',
        'experience_years' => '2.5',
    ]), ['id' => 1, 'role' => 'Manager']);
    throw new RuntimeException('Invalid professional profile data was accepted.');
} catch (InvalidArgumentException $exception) {
    sprint16_assert($exception->getCode() === 400, 'Invalid experience years must return HTTP 400.');
}
$user = $pdo->query('SELECT full_name FROM users WHERE id = 1')->fetch(PDO::FETCH_ASSOC);
sprint16_assert($user['full_name'] === 'Original Name', 'Invalid professional data partially changed the user profile.');
echo "[PASS] Invalid Manager professional fields are rejected before user-profile writes.\n";
