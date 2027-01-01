<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function tp5Request(string $method, string $url, ?string $token = null, ?array $body = null): array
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

function tp5Check(bool $condition, string $name): void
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

function tp5Login(string $base, string $email, string $password): ?string
{
    [, $json] = tp5Request('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$adminToken = tp5Login($base, 'admin@tourmanagement.local', 'Demo1234!');
$managerToken = tp5Login($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = tp5Login($base, 'selam.customer@tourmanagement.local', 'Demo1234!');
$managerPlanId = null;
$adminPlanId = null;

try {
    [$status] = tp5Request('POST', $base . '/tour-plans', $customerToken, [
        'title' => 'Phase5 Test Customer Plan',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Draft',
    ]);
    tp5Check($status === 403, 'Customer cannot create tour plans');

    [$status, $created] = tp5Request('POST', $base . '/tour-plans', $managerToken, [
        'title' => 'Phase5 Test Manager Plan',
        'description' => 'Isolated plan',
        'itinerary_summary' => 'Isolated itinerary',
        'duration_days' => 2,
        'price' => 120,
        'currency' => 'USD',
        'max_participants' => 8,
        'inclusions' => ['Guide'],
        'place_ids' => [1, 2],
        'status' => 'Draft',
    ]);
    $managerPlanId = $created['data']['tour_plan']['id'] ?? null;
    tp5Check($status === 201 && is_int($managerPlanId), 'Manager creates own tour plan');

    [$status] = tp5Request('PUT', $base . '/tour-plans/' . $managerPlanId, $managerToken, [
        'title' => 'Phase5 Test Manager Plan Updated',
    ]);
    tp5Check($status === 200, 'Manager updates own tour plan');

    [$status, $adminCreated] = tp5Request('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Test Admin Plan',
        'duration_days' => 3,
        'price' => 150,
        'currency' => 'USD',
        'max_participants' => 12,
        'place_ids' => [1],
        'status' => 'Published',
    ]);
    $adminPlanId = $adminCreated['data']['tour_plan']['id'] ?? null;
    tp5Check($status === 201 && is_int($adminPlanId), 'Admin creates tour plan');

    [$status] = tp5Request('PUT', $base . '/tour-plans/' . $adminPlanId, $managerToken, [
        'title' => 'Unauthorized Manager Change',
    ]);
    tp5Check($status === 403, 'Manager cannot update another owner plan');

    [$status] = tp5Request('POST', $base . '/tour-plans', $managerToken, [
        'title' => 'Phase5 Test Invalid Place',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [999999],
        'status' => 'Draft',
    ]);
    tp5Check($status === 404, 'Invalid place reference rejected');

    [$status] = tp5Request('POST', $base . '/tour-plans', $managerToken, [
        'title' => 'Phase5 Test Negative',
        'duration_days' => 2,
        'price' => -1,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Draft',
    ]);
    tp5Check($status === 400, 'Negative tour plan price rejected');

    [$status] = tp5Request('GET', $base . '/tour-plans', $customerToken);
    tp5Check($status === 200, 'Customer lists tour plans');

    [$status] = tp5Request('GET', $base . '/tour-plans/' . $adminPlanId, $customerToken);
    tp5Check($status === 200, 'Customer retrieves published tour plan');

    [$status] = tp5Request('GET', $base . '/tour-plans/' . $managerPlanId, $customerToken);
    tp5Check($status === 404, 'Customer cannot retrieve draft tour plan');

    [$status] = tp5Request('PUT', $base . '/tour-plans/' . $managerPlanId, $customerToken, [
        'status' => 'Published',
    ]);
    tp5Check($status === 403, 'Customer cannot update tour plans');
} finally {
    foreach ([[$managerPlanId, $managerToken], [$adminPlanId, $adminToken]] as [$planId, $token]) {
        if (is_int($planId) && is_string($token)) {
            tp5Request('DELETE', $base . '/tour-plans/' . $planId, $token);
        }
    }
    foreach ([$adminToken, $managerToken, $customerToken] as $token) {
        if (is_string($token)) {
            tp5Request('POST', $base . '/auth/logout', $token, []);
        }
    }
}

$pdo->beginTransaction();
try {
    $plans = $pdo->prepare("SELECT id FROM tour_plans WHERE title LIKE 'Phase5 Test %'");
    $plans->execute();
    foreach ($plans->fetchAll(PDO::FETCH_COLUMN) as $planId) {
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $planId]);
    }
    $places = $pdo->prepare("SELECT id FROM places WHERE name LIKE 'Phase5 Test %'");
    $places->execute();
    foreach ($places->fetchAll(PDO::FETCH_COLUMN) as $placeId) {
        $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $placeId]);
    }
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    $failures[] = 'Phase 5 test cleanup';
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
