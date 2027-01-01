<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$emails = [];
$passes = [];
$failures = [];

function requestJson(string $method, string $url, ?string $token = null, ?array $body = null): array
{
    $headers = ['Accept: application/json'];
    $payload = null;
    if ($body !== null) {
        $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
        $headers[] = 'Content-Type: application/json';
    }
    if ($token !== null) {
        $headers[] = 'Authorization: Bearer ' . $token;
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
    $json = json_decode((string) $raw, true);
    return [$status, is_array($json) ? $json : []];
}

function check(bool $condition, string $name): void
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

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

$touristEmail = 'phase4.tourist.' . $suffix . '@example.test';
$guideEmail = 'phase4.guide.' . $suffix . '@example.test';
$lockedEmail = 'phase4.locked.' . $suffix . '@example.test';
$deactivatedEmail = 'phase4.deactivated.' . $suffix . '@example.test';
$emails = [$touristEmail, $guideEmail, $lockedEmail, $deactivatedEmail];

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Phase 4 Tourist',
    'email' => $touristEmail,
    'password' => 'Pass1234',
    'phone' => '+250700000001',
    'country' => 'Rwanda',
]);
check($status === 201, 'Successful tourist registration');

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'guide',
    'full_name' => 'Phase 4 Guide',
    'email' => $guideEmail,
    'password' => 'Pass1234',
    'phone' => '+250700000002',
    'license_number' => 'P4-' . strtoupper($suffix),
    'languages' => 'English',
    'experience_years' => 3,
    'specialization' => 'Culture',
    'biography' => 'Phase 4 test guide',
]);
check($status === 201, 'Successful guide registration');

[$status, $guideLogin] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $guideEmail,
    'password' => 'Pass1234',
]);
$guideToken = $guideLogin['data']['token'] ?? null;
check($status === 200 && is_string($guideToken), 'Manager login');
[$status] = requestJson('GET', $base . '/users/me', $guideToken);
check($status === 200, 'Manager profile access');
[$status] = requestJson('PUT', $base . '/users/me', $guideToken, [
    'languages' => 'English, French',
    'biography' => 'Updated phase 4 guide',
]);
check($status === 200, 'Manager professional profile update');

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Invalid Email',
    'email' => 'not-an-email',
    'password' => 'Pass1234',
    'phone' => '123',
    'country' => 'Rwanda',
]);
check($status === 400, 'Invalid email rejected');

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Weak Password',
    'email' => 'phase4.weak.' . $suffix . '@example.test',
    'password' => 'password',
    'phone' => '123',
    'country' => 'Rwanda',
]);
check($status === 400, 'Weak password rejected');

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Duplicate',
    'email' => $touristEmail,
    'password' => 'Pass1234',
    'phone' => '123',
    'country' => 'Rwanda',
]);
check($status === 409, 'Duplicate email rejected');

[$status] = requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'admin',
    'full_name' => 'Escalation',
    'email' => 'phase4.admin.' . $suffix . '@example.test',
    'password' => 'Pass1234',
]);
check($status === 400, 'Public Admin registration rejected');

[$status, $login] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $touristEmail,
    'password' => 'Pass1234',
]);
$touristToken = $login['data']['token'] ?? null;
check($status === 200 && is_string($touristToken), 'Successful login');

[$status] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $touristEmail,
    'password' => 'Wrong1234',
]);
check($status === 401, 'Invalid login rejected generically');

[$status] = requestJson('GET', $base . '/users/me');
check($status === 401, 'Missing token rejected');

[$status] = requestJson('GET', $base . '/users/me', 'invalid-token');
check($status === 401, 'Invalid token rejected');

[$status] = requestJson('GET', $base . '/users/me', $touristToken);
check($status === 200, 'Profile access');

[$status] = requestJson('PUT', $base . '/users/me', $touristToken, [
    'full_name' => 'Phase 4 Tourist Updated',
    'phone' => '+250700000099',
]);
check($status === 200, 'Profile update');

[$status] = requestJson('GET', $base . '/users', $touristToken);
check($status === 403, 'Customer Admin-list access forbidden');

[$status, $adminLogin] = requestJson('POST', $base . '/auth/login', null, [
    'email' => 'admin@tourmanagement.local',
    'password' => 'Demo1234!',
]);
$adminToken = $adminLogin['data']['token'] ?? null;
check($status === 200 && is_string($adminToken), 'Admin login');

[$status] = requestJson('GET', $base . '/users', $adminToken);
check($status === 200, 'Admin user listing');

// Create and lock an isolated account.
requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Phase 4 Locked',
    'email' => $lockedEmail,
    'password' => 'Pass1234',
    'phone' => '123',
    'country' => 'Rwanda',
]);
for ($i = 0; $i < 5; $i++) {
    requestJson('POST', $base . '/auth/login', null, [
        'email' => $lockedEmail,
        'password' => 'Wrong1234',
    ]);
}
[$status] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $lockedEmail,
    'password' => 'Pass1234',
]);
$lockStatement = $pdo->prepare('SELECT lockout_until FROM users WHERE email = :email');
$lockStatement->execute(['email' => $lockedEmail]);
$lockout = $lockStatement->fetchColumn();
check($status === 401 && $lockout !== false && $lockout !== null, 'Five failures lock account');

// Logout and revoke.
[$status] = requestJson('POST', $base . '/auth/logout', $touristToken, []);
check($status === 200, 'Successful logout');
[$status] = requestJson('GET', $base . '/users/me', $touristToken);
check($status === 401, 'Revoked token cannot be reused');

// Token expiration check on an isolated token.
[$status, $expiryLogin] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $touristEmail,
    'password' => 'Pass1234',
]);
$expiryToken = $expiryLogin['data']['token'] ?? null;
if (is_string($expiryToken)) {
    $hash = hash('sha256', $expiryToken);
    $expire = $pdo->prepare("UPDATE api_tokens SET expires_at = '2000-01-01 00:00:00' WHERE token_hash = :hash");
    $expire->execute(['hash' => $hash]);
}
[$status] = requestJson('GET', $base . '/users/me', $expiryToken);
check($status === 401, 'Expired token rejected');

// Deactivated-account login check.
requestJson('POST', $base . '/auth/register', null, [
    'account_type' => 'tourist',
    'full_name' => 'Phase 4 Deactivated',
    'email' => $deactivatedEmail,
    'password' => 'Pass1234',
    'phone' => '123',
    'country' => 'Rwanda',
]);
$find = $pdo->prepare('SELECT id FROM users WHERE email = :email');
$find->execute(['email' => $deactivatedEmail]);
$deactivatedId = (int) $find->fetchColumn();
[$status] = requestJson('PUT', $base . '/users/' . $deactivatedId, $adminToken, ['status' => 'Deactivated']);
check($status === 200, 'Admin can deactivate account');
[$status] = requestJson('POST', $base . '/auth/login', null, [
    'email' => $deactivatedEmail,
    'password' => 'Pass1234',
]);
check($status === 401, 'Deactivated account login rejected');

// Password storage check for isolated users.
$hashStatement = $pdo->prepare('SELECT password_hash FROM users WHERE email = :email');
$hashStatement->execute(['email' => $touristEmail]);
$passwordHash = (string) $hashStatement->fetchColumn();
check(str_starts_with($passwordHash, '$') && password_verify('Pass1234', $passwordHash), 'Password hashing');

// Cleanup isolated test records.
$pdo->beginTransaction();
try {
    foreach ($emails as $email) {
        $find->execute(['email' => $email]);
        $id = $find->fetchColumn();
        if ($id === false) {
            continue;
        }
        $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $id]);
    }
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $failures[] = 'Phase 4 test cleanup';
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
