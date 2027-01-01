<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function c6Request(string $method, string $url, ?string $token = null, ?array $body = null): array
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

function c6Check(bool $condition, string $name): void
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

function c6Login(string $base, string $email, string $password): ?string
{
    [, $json] = c6Request('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$managerToken = c6Login($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = c6Login($base, 'selam.customer@tourmanagement.local', 'Demo1234!');
$planId = null;
$scheduleId = null;
$isolatedCustomerEmail = 'phase6.cancellation.customer.' . $suffix . '@example.test';
$isolatedCustomerId = null;

try {
    [, $isolatedCustomerJson] = c6Request('POST', $base . '/auth/register', null, [
        'account_type' => 'tourist',
        'full_name' => 'Phase6 Cancellation Customer',
        'email' => $isolatedCustomerEmail,
        'password' => 'Pass1234',
        'phone' => '123',
        'country' => 'Testland',
    ]);
    $findCustomer = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $findCustomer->execute(['email' => $isolatedCustomerEmail]);
    $isolatedCustomerId = (int) $findCustomer->fetchColumn();

    [, $planJson] = c6Request('POST', $base . '/tour-plans', $managerToken, [
        'title' => 'Phase6 Cancellation Plan ' . $suffix,
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 12,
        'place_ids' => [1],
        'status' => 'Published',
    ]);
    $planId = $planJson['data']['tour_plan']['id'] ?? null;
    [, $scheduleJson] = c6Request('POST', $base . '/tour-plans/' . $planId . '/schedules', $managerToken, [
        'start_datetime' => (new DateTimeImmutable('+40 days'))->format('Y-m-d 09:00:00'),
        'end_datetime' => (new DateTimeImmutable('+40 days'))->format('Y-m-d 17:00:00'),
        'meeting_point' => 'Lobby',
        'total_seats' => 12,
    ]);
    $scheduleId = $scheduleJson['data']['schedule']['id'] ?? null;

    $customer = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $customer->execute(['email' => 'selam.customer@tourmanagement.local']);
    $customerId = (int) $customer->fetchColumn();

    $bookingInsert = $pdo->prepare(
        'INSERT INTO bookings (booking_reference,schedule_id,customer_id,participant_count,
         participant_names,contact_phone,total_price,currency,status)
         VALUES (:reference,:schedule,:customer,:count,:names,:phone,100,"USD","Confirmed")'
    );
    $bookingInsert->execute([
        'reference' => 'P6-C-' . substr(hash('sha256', $suffix), 0, 20),
        'schedule' => $scheduleId,
        'customer' => $customerId,
        'count' => 5,
        'names' => json_encode(['A']),
        'phone' => '123',
    ]);
    $bookingInsert->execute([
        'reference' => 'P6-C-' . substr(hash('sha256', $suffix . 'b'), 0, 20),
        'schedule' => $scheduleId,
        'customer' => $isolatedCustomerId,
        'count' => 3,
        'names' => json_encode(['B']),
        'phone' => '123',
    ]);

    [$status] = c6Request('PUT', $base . '/schedules/' . $scheduleId, $managerToken, [
        'total_seats' => 4,
    ]);
    c6Check($status === 409, 'Seat reduction below confirmed participants rejected');

    [$status, $listJson] = c6Request('GET', $base . '/tour-plans/' . $planId . '/schedules', $customerToken);
    $found = null;
    foreach ($listJson['data']['schedules'] ?? [] as $schedule) {
        if ((int) $schedule['id'] === (int) $scheduleId) {
            $found = $schedule;
        }
    }
    c6Check(
        $status === 200 && $found !== null && (int) $found['available_seats'] === 4,
        'Available seats count confirmed participants'
    );

    [$status] = c6Request('DELETE', $base . '/schedules/' . $scheduleId, $managerToken);
    c6Check($status === 200, 'Schedule cancellation succeeds');

    $scheduleStatus = $pdo->prepare('SELECT status FROM schedules WHERE id = :id');
    $scheduleStatus->execute(['id' => $scheduleId]);
    $bookingCount = $pdo->prepare(
        "SELECT COUNT(*) FROM bookings WHERE schedule_id = :id AND status = 'Cancelled'"
    );
    $bookingCount->execute(['id' => $scheduleId]);
    c6Check(
        (string) $scheduleStatus->fetchColumn() === 'Cancelled'
        && (int) $bookingCount->fetchColumn() === 2,
        'Cancellation updates schedule and preserves Confirmed-to-Cancelled bookings'
    );
} finally {
    if ($isolatedCustomerId > 0) {
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $isolatedCustomerId]);
            $pdo->prepare('DELETE FROM bookings WHERE customer_id = :id')->execute(['id' => $isolatedCustomerId]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $isolatedCustomerId]);
            $pdo->commit();
        } catch (Throwable $exception) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $failures[] = 'Phase 6 isolated customer cleanup';
        }
    }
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
            $failures[] = 'Phase 6 cancellation cleanup';
        }
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
