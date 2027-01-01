<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
require_once $root . '/backend/config/database.php';
$pdo = Database::connection();
$passes = [];
$failures = [];

function p5Request(string $method, string $url, ?string $token = null, ?array $body = null): array
{
    $headers = ['Accept: application/json'];
    $payload = null;
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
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

function p5Check(bool $condition, string $name): void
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

function p5Login(string $base, string $email, string $password): ?string
{
    [, $json] = p5Request('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$adminToken = p5Login($base, 'admin@tourmanagement.local', 'Demo1234!');
$managerToken = p5Login($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = p5Login($base, 'selam.customer@tourmanagement.local', 'Demo1234!');
$placeId = null;

try {
    [$status] = p5Request('POST', $base . '/places', $customerToken, [
        'name' => 'Phase5 Test Customer Place',
        'country' => 'X',
        'city' => 'Y',
        'category' => 'Test',
    ]);
    p5Check($status === 403, 'Customer cannot create places');

    [$status] = p5Request('POST', $base . '/places', $managerToken, [
        'name' => 'Phase5 Test Manager Place',
        'country' => 'X',
        'city' => 'Y',
        'category' => 'Test',
    ]);
    p5Check($status === 403, 'Manager cannot create places');

    [$status, $created] = p5Request('POST', $base . '/places', $adminToken, [
        'name' => 'Phase5 Test Place',
        'country' => 'Testland',
        'city' => 'Test City',
        'category' => 'Test',
        'short_description' => 'Isolated Phase 5 place',
        'description' => 'Isolated Phase 5 place',
    ]);
    $placeId = $created['data']['place']['id'] ?? null;
    p5Check($status === 201 && is_int($placeId), 'Admin creates place');

    [$status] = p5Request('GET', $base . '/places/' . $placeId, $customerToken);
    p5Check($status === 200, 'Authenticated Customer retrieves place');

    [$status] = p5Request('GET', $base . '/places?country=Testland&city=Test%20City&category=Test&keyword=Phase5', $customerToken);
    p5Check($status === 200, 'Place listing search and filters');

    [$status] = p5Request('PUT', $base . '/places/' . $placeId, $adminToken, [
        'name' => 'Phase5 Test Place Updated',
    ]);
    p5Check($status === 200, 'Admin updates place');

    [$status] = p5Request('POST', $base . '/places', $adminToken, [
        'name' => '',
        'country' => 'X',
        'city' => 'Y',
        'category' => 'Test',
    ]);
    p5Check($status === 400, 'Place required-field validation');

    [$status] = p5Request('DELETE', $base . '/places/' . $placeId, $customerToken);
    p5Check($status === 403, 'Customer cannot delete places');
} finally {
    if ($placeId !== null) {
        p5Request('DELETE', $base . '/places/' . $placeId, $adminToken);
    }
    foreach ([$adminToken, $managerToken, $customerToken] as $token) {
        if (is_string($token)) {
            p5Request('POST', $base . '/auth/logout', $token, []);
        }
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
