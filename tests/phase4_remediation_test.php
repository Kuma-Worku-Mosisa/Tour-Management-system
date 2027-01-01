<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function remediationRequest(string $method, string $url, ?string $token = null, ?array $body = null): array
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
    $decoded = json_decode((string) $raw, true);
    return [$status, is_array($decoded) ? $decoded : [], (string) $raw];
}

function remediationCheck(bool $condition, string $name): void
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

$touristEmail = 'phase4.remediation.tourist.' . $suffix . '@example.test';
$otherEmail = 'phase4.remediation.other.' . $suffix . '@example.test';
$guideEmail = 'phase4.remediation.guide.' . $suffix . '@example.test';
$deactivatedEmail = 'phase4.remediation.deactivated.' . $suffix . '@example.test';
$testEmails = [
    $touristEmail,
    $otherEmail,
    $guideEmail,
    $deactivatedEmail,
    'phase4.remediation.invalid-exp.' . $suffix . '@example.test',
    'phase4.remediation.invalid-text.' . $suffix . '@example.test',
    'phase4.remediation.long.' . $suffix . '@example.test',
];

try {
    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'tourist',
        'full_name' => 'Phase4 Remediation Tourist',
        'email' => $touristEmail,
        'password' => 'OldPass1234',
        'phone' => '+250700000010',
        'country' => 'Rwanda',
    ]);
    remediationCheck($status === 201, 'Remediation tourist created');

    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'tourist',
        'full_name' => 'Phase4 Remediation Other',
        'email' => $otherEmail,
        'password' => 'OtherPass1234',
        'phone' => '+250700000011',
        'country' => 'Rwanda',
    ]);
    remediationCheck($status === 201, 'Second isolated tourist created');

    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'guide',
        'full_name' => 'Phase4 Remediation Guide',
        'email' => $guideEmail,
        'password' => 'GuidePass1234',
        'phone' => '+250700000012',
        'license_number' => 'REM-' . strtoupper($suffix),
        'languages' => 'English',
        'experience_years' => 3,
        'specialization' => 'Culture',
        'biography' => 'Remediation guide',
    ]);
    remediationCheck($status === 201, 'Remediation guide created');

    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'guide',
        'full_name' => 'Invalid Experience',
        'email' => 'phase4.remediation.invalid-exp.' . $suffix . '@example.test',
        'password' => 'GuidePass1234',
        'phone' => '123',
        'license_number' => 'BAD-' . strtoupper($suffix),
        'languages' => 'English',
        'experience_years' => -1,
        'specialization' => 'Culture',
        'biography' => 'Invalid',
    ]);
    remediationCheck($status === 400, 'Negative professional experience rejected');

    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'guide',
        'full_name' => 'Invalid Experience',
        'email' => 'phase4.remediation.invalid-text.' . $suffix . '@example.test',
        'password' => 'GuidePass1234',
        'phone' => '123',
        'license_number' => 'BAD2-' . strtoupper($suffix),
        'languages' => 'English',
        'experience_years' => 'three',
        'specialization' => 'Culture',
        'biography' => 'Invalid',
    ]);
    remediationCheck($status === 400, 'Non-numeric professional experience rejected');

    [$status] = remediationRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'tourist',
        'full_name' => str_repeat('A', 151),
        'email' => 'phase4.remediation.long.' . $suffix . '@example.test',
        'password' => 'Pass1234',
        'phone' => '123',
        'country' => 'Rwanda',
    ]);
    remediationCheck($status === 400, 'Overlength profile string rejected');

    [$status, $login] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $touristEmail,
        'password' => 'OldPass1234',
    ]);
    $touristToken = $login['data']['token'] ?? null;
    remediationCheck($status === 200 && is_string($touristToken), 'Remediation tourist login');

    [$status] = remediationRequest('PUT', $base . '/users/me', $touristToken, [
        'password' => 'NewPass1234',
        'current_password' => 'WrongPass1234',
    ]);
    remediationCheck($status === 400, 'Password change rejects incorrect current password');

    [$status] = remediationRequest('PUT', $base . '/users/me', $touristToken, [
        'password' => 'weak',
        'current_password' => 'OldPass1234',
    ]);
    remediationCheck($status === 400, 'Password change rejects invalid new password');

    [$status] = remediationRequest('PUT', $base . '/users/me', $touristToken, [
        'password' => 'NewPass1234',
        'current_password' => 'OldPass1234',
    ]);
    remediationCheck($status === 200, 'Password change succeeds');

    [$status] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $touristEmail,
        'password' => 'NewPass1234',
    ]);
    remediationCheck($status === 200, 'Login succeeds with new password');
    $hashStatement = $pdo->prepare('SELECT password_hash FROM users WHERE email = :email');
    $hashStatement->execute(['email' => $touristEmail]);
    $newHash = (string) $hashStatement->fetchColumn();
    remediationCheck(str_starts_with($newHash, '$') && password_verify('NewPass1234', $newHash), 'New password stored as secure hash');

    [$status] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $touristEmail,
        'password' => 'OldPass1234',
    ]);
    remediationCheck($status === 401, 'Login rejects old password');

    [$status, , $profileRaw] = remediationRequest('GET', $base . '/users/me', $touristToken);
    remediationCheck($status === 200 && !str_contains($profileRaw, 'password_hash'), 'Profile does not expose password hash');

    [$status, $guideLogin] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $guideEmail,
        'password' => 'GuidePass1234',
    ]);
    $managerToken = $guideLogin['data']['token'] ?? null;
    remediationCheck($status === 200 && is_string($managerToken), 'Remediation Manager login');
    [$status] = remediationRequest('GET', $base . '/users', $managerToken);
    remediationCheck($status === 403, 'Manager denied Admin user listing');

    [$status, $otherLogin] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $otherEmail,
        'password' => 'OtherPass1234',
    ]);
    $customerToken = $otherLogin['data']['token'] ?? null;
    remediationCheck($status === 200 && is_string($customerToken), 'Remediation Customer login');
    [$status] = remediationRequest('GET', $base . '/users', $customerToken);
    remediationCheck($status === 403, 'Customer denied Admin user listing');

    [$status, $adminLogin] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => 'admin@tourmanagement.local',
        'password' => 'Demo1234!',
    ]);
    $adminToken = $adminLogin['data']['token'] ?? null;
    remediationCheck($status === 200 && is_string($adminToken), 'Admin login for remediation');

    [$status, , $adminRaw] = remediationRequest('GET', $base . '/users', $adminToken);
    remediationCheck($status === 200 && !str_contains($adminRaw, 'password_hash'), 'Admin listing does not expose password hash');

    [$status, , $searchRaw] = remediationRequest(
        'GET',
        $base . '/users?search=Phase4%20Remediation&role=Customer',
        $adminToken
    );
    remediationCheck($status === 200 && str_contains($searchRaw, 'Phase4 Remediation'), 'Admin search and role filter');

    $find = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $find->execute(['email' => $touristEmail]);
    $touristId = (int) $find->fetchColumn();
    [$status] = remediationRequest('PUT', $base . '/users/' . $touristId, $adminToken, ['role' => 'Manager']);
    remediationCheck($status === 200, 'Admin changes authorized user role');

    [$status] = remediationRequest('PUT', $base . '/users/' . $touristId, $adminToken, ['status' => 'Deactivated']);
    remediationCheck($status === 200, 'Admin deactivates authorized user');
    [$status] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $touristEmail,
        'password' => 'NewPass1234',
    ]);
    remediationCheck($status === 401, 'Deactivated account cannot authenticate');
    [$status] = remediationRequest('PUT', $base . '/users/' . $touristId, $adminToken, ['status' => 'Active']);
    remediationCheck($status === 200, 'Admin activates authorized user');

    [$status] = remediationRequest('GET', $base . '/users/me/' . $touristId, $customerToken);
    remediationCheck($status === 404, 'Another personal-profile path is not exposed');
    [$status] = remediationRequest('PUT', $base . '/users/me/' . $touristId, $customerToken, ['full_name' => 'Unauthorized']);
    remediationCheck($status === 404, 'Another personal-profile update path is not exposed');
    [$status] = remediationRequest('PUT', $base . '/users/' . $touristId, $customerToken, ['role' => 'Customer']);
    remediationCheck($status === 403, 'Customer denied Admin role/status operation');

    [$status] = remediationRequest('PUT', $base . '/users/me', $customerToken, ['role' => 'Admin']);
    remediationCheck($status === 400, 'Personal profile role field rejected');
    [$status] = remediationRequest('PUT', $base . '/users/me', $customerToken, ['status' => 'Active']);
    remediationCheck($status === 400, 'Personal profile status field rejected');

    $find->execute(['email' => $guideEmail]);
    $guideId = (int) $find->fetchColumn();
    [$status] = remediationRequest('PUT', $base . '/users/' . $guideId, $adminToken, ['status' => 'Deactivated']);
    remediationCheck($status === 200, 'Guide account deactivated for preservation check');
    $profileStatement = $pdo->prepare('SELECT COUNT(*) FROM guide_profiles WHERE user_id = :id');
    $profileStatement->execute(['id' => $guideId]);
    remediationCheck((int) $profileStatement->fetchColumn() === 1, 'Guide profile preserved after deactivation');
    [$status] = remediationRequest('PUT', $base . '/users/' . $guideId, $adminToken, ['status' => 'Active']);
    remediationCheck($status === 200, 'Guide account restored for profile validation');

    [$status] = remediationRequest('PUT', $base . '/users/me', $managerToken, ['experience_years' => -1]);
    remediationCheck($status === 400, 'Negative professional profile experience rejected');
    [$status] = remediationRequest('PUT', $base . '/users/me', $managerToken, ['experience_years' => 'three']);
    remediationCheck($status === 400, 'Non-numeric professional profile experience rejected');

    [$status] = remediationRequest('POST', $base . '/auth/logout', $touristToken, []);
    remediationCheck($status === 200, 'Remediation logout succeeds');
    [$status] = remediationRequest('GET', $base . '/users/me', $touristToken);
    remediationCheck($status === 401, 'Revoked token rejected');

    // Create an isolated token and force it expired.
    [$status, $expiredLogin] = remediationRequest('POST', $base . '/auth/login', null, [
        'email' => $otherEmail,
        'password' => 'OtherPass1234',
    ]);
    $expiredToken = $expiredLogin['data']['token'] ?? null;
    if (is_string($expiredToken)) {
        $hash = hash('sha256', $expiredToken);
        $expire = $pdo->prepare("UPDATE api_tokens SET expires_at = '2000-01-01 00:00:00' WHERE token_hash = :hash");
        $expire->execute(['hash' => $hash]);
    }
    [$status] = remediationRequest('GET', $base . '/users/me', $expiredToken);
    remediationCheck($status === 401, 'Expired token rejected');
    [$status] = remediationRequest('GET', $base . '/users/me', 'definitely-invalid');
    remediationCheck($status === 401, 'Invalid token rejected');
    [$status] = remediationRequest('GET', $base . '/users/me');
    remediationCheck($status === 401, 'Missing token rejected');
} finally {
    $pdo->beginTransaction();
    try {
        foreach ($testEmails as $email) {
            $find = $pdo->prepare('SELECT id FROM users WHERE email = :email');
            $find->execute(['email' => $email]);
            $id = $find->fetchColumn();
            if ($id === false) {
                continue;
            }
            $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $id]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => (int) $id]);
        }
        $pdo->commit();
    } catch (Throwable $cleanupException) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $failures[] = 'Remediation test cleanup';
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
