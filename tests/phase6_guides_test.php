<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';

function g6Request(string $method, string $url, ?string $token = null, ?array $body = null): array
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
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers,
        CURLOPT_POSTFIELDS => $payload, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $json = json_decode((string) $raw, true);
    return [$status, is_array($json) ? $json : [], (string) $raw];
}

function g6Check(bool $condition, string $name): void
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

function g6Login(string $base, string $email, string $password): ?string
{
    [, $json] = g6Request('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$managerToken = g6Login($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = g6Login($base, 'selam.customer@tourmanagement.local', 'Demo1234!');
$adminToken = g6Login($base, 'admin@tourmanagement.local', 'Demo1234!');

[$status, , $raw] = g6Request('GET', $base . '/guides/2', $customerToken);
g6Check($status === 200, 'Public guide profile accessible');
$json = json_decode($raw, true);
$guide = $json['data']['guide'] ?? [];
g6Check(
    array_keys($guide) === ['name', 'languages', 'experience', 'specialization', 'biography'],
    'Public guide profile allowlist'
);

[$status] = g6Request('GET', $base . '/guides/me/schedules', $managerToken);
g6Check($status === 200, 'Manager assigned schedules accessible');
[$status] = g6Request('GET', $base . '/guides/me/schedules', $customerToken);
g6Check($status === 403, 'Customer denied assigned schedule endpoint');

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
