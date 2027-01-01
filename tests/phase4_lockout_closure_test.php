<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$expiredEmail = 'phase4.lockout.expired.' . $suffix . '@example.test';
$resetEmail = 'phase4.lockout.reset.' . $suffix . '@example.test';
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function closureRequest(string $method, string $url, ?array $body = null): array
{
    $headers = ['Accept: application/json'];
    $payload = null;
    if ($body !== null) {
        $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
        $headers[] = 'Content-Type: application/json';
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
    ]);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $decoded = json_decode((string) $raw, true);
    return [$status, is_array($decoded) ? $decoded : []];
}

function closureCheck(bool $condition, string $name): void
{
    global $passes, $failures;
    if ($condition) {
        $passes[] = $name;
        echo "[PASS] {$name}\n";
    } else {
        $failures[] = $name;
        echo "[FAIL] {$name}\n";
    }
}

try {
    foreach ([[$expiredEmail, 'Expired Lockout'], [$resetEmail, 'Counter Reset']] as [$email, $name]) {
        [$status] = closureRequest('POST', $base . '/auth/register', [
            'account_type' => 'tourist',
            'full_name' => 'Phase4 ' . $name,
            'email' => $email,
            'password' => 'LockPass1234',
            'phone' => '123',
            'country' => 'Rwanda',
        ]);
        closureCheck($status === 201, $name . ' isolated account created');
    }

    $find = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $find->execute(['email' => $expiredEmail]);
    $expiredId = (int) $find->fetchColumn();

    // Controlled test-clock timestamp: set a 15-minute lockout to a timestamp in the past.
    $expiredLock = $pdo->prepare(
        'UPDATE users SET failed_login_attempts = 5, lockout_until = :lockout WHERE id = :id'
    );
    $expiredLock->execute([
        'lockout' => '2000-01-01 00:00:00',
        'id' => $expiredId,
    ]);

    [$status] = closureRequest('POST', $base . '/auth/login', [
        'email' => $expiredEmail,
        'password' => 'LockPass1234',
    ]);
    closureCheck($status === 200, 'Account logs in after controlled expired lockout');

    $state = $pdo->prepare(
        'SELECT failed_login_attempts, lockout_until FROM users WHERE id = :id'
    );
    $state->execute(['id' => $expiredId]);
    $expiredState = $state->fetch(PDO::FETCH_ASSOC);
    closureCheck(
        (int) $expiredState['failed_login_attempts'] === 0 && $expiredState['lockout_until'] === null,
        'Successful login resets expired-lockout account state'
    );

    $find->execute(['email' => $resetEmail]);
    $resetId = (int) $find->fetchColumn();
    $setCounter = $pdo->prepare(
        'UPDATE users SET failed_login_attempts = 3, lockout_until = NULL WHERE id = :id'
    );
    $setCounter->execute(['id' => $resetId]);

    [$status] = closureRequest('POST', $base . '/auth/login', [
        'email' => $resetEmail,
        'password' => 'LockPass1234',
    ]);
    closureCheck($status === 200, 'Successful login with prior failed attempts');

    $state->execute(['id' => $resetId]);
    $resetState = $state->fetch(PDO::FETCH_ASSOC);
    closureCheck(
        (int) $resetState['failed_login_attempts'] === 0 && $resetState['lockout_until'] === null,
        'Successful login resets failed-login counter'
    );
} finally {
    $pdo->beginTransaction();
    try {
        foreach ([$expiredEmail, $resetEmail] as $email) {
            $find = $pdo->prepare('SELECT id FROM users WHERE email = :email');
            $find->execute(['email' => $email]);
            $id = $find->fetchColumn();
            if ($id === false) {
                continue;
            }
            $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $id]);
        }
        $pdo->commit();
    } catch (Throwable $cleanupException) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $failures[] = 'Controlled lockout test cleanup';
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
