<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function p6Request(string $method, string $url, ?string $token = null, ?array $body = null): array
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

function p6Check(bool $condition, string $name): void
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

function p6Login(string $base, string $email, string $password): ?string
{
    [, $json] = p6Request('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$adminToken = p6Login($base, 'admin@tourmanagement.local', 'Demo1234!');
$managerToken = p6Login($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = p6Login($base, 'selam.customer@tourmanagement.local', 'Demo1234!');
$planId = null;
$scheduleId = null;

try {
    [$status, $planJson] = p6Request('POST', $base . '/tour-plans', $managerToken, [
        'title' => 'Phase6 Schedule Plan ' . $suffix,
        'duration_days' => 3,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 12,
        'place_ids' => [1],
        'status' => 'Published',
    ]);
    $planId = $planJson['data']['tour_plan']['id'] ?? null;
    p6Check($status === 201 && is_int($planId), 'Manager creates Phase 6 plan');

    [$status, $scheduleJson] = p6Request(
        'POST',
        $base . '/tour-plans/' . $planId . '/schedules',
        $managerToken,
        [
            'start_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 09:00:00'),
            'end_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 17:00:00'),
            'meeting_point' => 'Isolated lobby',
            'total_seats' => 12,
        ]
    );
    $scheduleId = $scheduleJson['data']['schedule']['id'] ?? null;
    p6Check(
        $status === 201
        && is_int($scheduleId)
        && (int) ($scheduleJson['data']['schedule']['guide_id'] ?? 0) === 2,
        'Manager schedule defaults guide and seats'
    );

    [$status] = p6Request('POST', $base . '/tour-plans/' . $planId . '/schedules', $customerToken, [
        'start_datetime' => (new DateTimeImmutable('+31 days'))->format('Y-m-d 09:00:00'),
        'end_datetime' => (new DateTimeImmutable('+31 days'))->format('Y-m-d 17:00:00'),
        'meeting_point' => 'Lobby',
    ]);
    p6Check($status === 403, 'Customer cannot create schedules');

    [$status] = p6Request('POST', $base . '/tour-plans/' . $planId . '/schedules', $managerToken, [
        'start_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 10:00:00'),
        'end_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 18:00:00'),
        'meeting_point' => 'Lobby',
    ]);
    p6Check($status === 409, 'Overlapping guide schedule rejected');

    [$status] = p6Request('POST', $base . '/tour-plans/' . $planId . '/schedules', $managerToken, [
        'start_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 17:00:00'),
        'end_datetime' => (new DateTimeImmutable('+30 days'))->format('Y-m-d 18:00:00'),
        'meeting_point' => 'Lobby',
    ]);
    p6Check($status === 201, 'Adjacent schedule permitted');

    [$status] = p6Request('PUT', $base . '/schedules/' . $scheduleId . '/guide', $customerToken, ['guide_id' => 2]);
    p6Check($status === 403, 'Non-Admin cannot assign guide');

    [$status] = p6Request('GET', $base . '/guides/' . 2, $customerToken);
    p6Check($status === 200, 'Public guide profile accessible');

    [$status] = p6Request('GET', $base . '/tour-plans/' . $planId . '/schedules', $customerToken);
    p6Check($status === 200, 'Upcoming schedules accessible');
} finally {
    if (is_int($planId)) {
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM bookings WHERE schedule_id IN (SELECT id FROM schedules WHERE tour_plan_id = :id)')
                ->execute(['id' => $planId]);
            $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :id')->execute(['id' => $planId]);
            $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId]);
            $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $planId]);
            $pdo->commit();
        } catch (Throwable $exception) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $failures[] = 'Phase 6 schedule test cleanup';
        }
    }
    foreach ([$adminToken, $managerToken, $customerToken] as $token) {
        if (is_string($token)) {
            p6Request('POST', $base . '/auth/logout', $token, []);
        }
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
