<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$base = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';
$suffix = bin2hex(random_bytes(5));
$passes = [];
$failures = [];

require_once $root . '/backend/config/database.php';
$pdo = Database::connection();

function p5rRequest(string $method, string $url, ?string $token = null, ?array $body = null): array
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
    return [$status, is_array($json) ? $json : [], (string) $raw];
}

function p5rCheck(bool $condition, string $name): void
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

function p5rLogin(string $base, string $email, string $password): ?string
{
    [, $json] = p5rRequest('POST', $base . '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    return is_string($json['data']['token'] ?? null) ? $json['data']['token'] : null;
}

$managerBEmail = 'phase5.remediation.manager.' . $suffix . '@example.test';
$testEmails = [$managerBEmail];
$createdPlanIds = [];
$createdPlaceIds = [];

$adminToken = p5rLogin($base, 'admin@tourmanagement.local', 'Demo1234!');
$managerAToken = p5rLogin($base, 'mekdes.guide@tourmanagement.local', 'Demo1234!');
$customerToken = p5rLogin($base, 'selam.customer@tourmanagement.local', 'Demo1234!');

try {
    [$status] = p5rRequest('POST', $base . '/auth/register', null, [
        'account_type' => 'guide',
        'full_name' => 'Phase5 Remediation Manager B',
        'email' => $managerBEmail,
        'password' => 'ManagerPass1234',
        'phone' => '123',
        'license_number' => 'P5-REM-' . strtoupper($suffix),
        'languages' => 'English',
        'experience_years' => 3,
        'specialization' => 'Test',
        'biography' => 'Isolated Phase 5 manager',
    ]);
    p5rCheck($status === 201, 'Isolated Manager B created');
    $managerBToken = p5rLogin($base, $managerBEmail, 'ManagerPass1234');

    $findUser = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $findUser->execute(['email' => $managerBEmail]);
    $managerBId = (int) $findUser->fetchColumn();
    $findUser->execute(['email' => 'mekdes.guide@tourmanagement.local']);
    $managerAId = (int) $findUser->fetchColumn();

    $planBodyA = [
        'title' => 'Phase5 Remediation Manager A',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Draft',
    ];
    [$status, $jsonA] = p5rRequest('POST', $base . '/tour-plans', $managerAToken, $planBodyA);
    $planA = $jsonA['data']['tour_plan']['id'] ?? null;
    p5rCheck($status === 201 && is_int($planA), 'Manager A creates own plan');
    if (is_int($planA)) {
        $createdPlanIds[] = $planA;
    }

    $planBodyB = [
        'title' => 'Phase5 Remediation Manager B',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Draft',
    ];
    [$status, $jsonB] = p5rRequest('POST', $base . '/tour-plans', $managerBToken, $planBodyB);
    $planB = $jsonB['data']['tour_plan']['id'] ?? null;
    p5rCheck($status === 201 && is_int($planB), 'Manager B creates own plan');
    if (is_int($planB)) {
        $createdPlanIds[] = $planB;
    }

    [$status, $ownUpdateJson] = p5rRequest('PUT', $base . '/tour-plans/' . $planA, $managerAToken, ['title' => 'Phase5 Manager A Updated']);
    if ($status !== 200) {
        echo '[DEBUG] Own update plan=' . var_export($planA, true) . ' status=' . $status . ' body=' . json_encode($ownUpdateJson) . PHP_EOL;
    }
    p5rCheck($status === 200, 'Manager A updates own plan');
    [$status] = p5rRequest('PUT', $base . '/tour-plans/' . $planB, $managerAToken, ['title' => 'Unauthorized']);
    p5rCheck($status === 403, 'Manager A cannot update Manager B plan');
    [$status] = p5rRequest('DELETE', $base . '/tour-plans/' . $planB, $managerAToken);
    p5rCheck($status === 403, 'Manager A cannot delete Manager B plan');
    [$status] = p5rRequest('GET', $base . '/tour-plans/' . $planB, $managerAToken);
    p5rCheck($status === 403, 'Manager A cannot access Manager B restricted management operation');
    [$status, $adminUpdateJson] = p5rRequest('PUT', $base . '/tour-plans/' . $planB, $adminToken, ['title' => 'Phase5 Admin Cross-Manager Updated']);
    if ($status !== 200) {
        echo '[DEBUG] Admin update plan=' . var_export($planB, true) . ' status=' . $status . ' body=' . json_encode($adminUpdateJson) . PHP_EOL;
    }
    p5rCheck($status === 200, 'Admin manages another Manager plan');

    [$status] = p5rRequest('GET', $base . '/tour-plans?status=Draft', $managerAToken);
    p5rCheck($status === 200, 'Manager status filtering');
    [$status] = p5rRequest('GET', $base . '/tour-plans?status=Published', $adminToken);
    p5rCheck($status === 200, 'Admin can view/status-filter plans');
    [$status] = p5rRequest('POST', $base . '/tour-plans', $customerToken, $planBodyA);
    p5rCheck($status === 403, 'Customer cannot create tour plans');

    // Isolated place: unassociated delete and associated delete.
    [$status, $placeCreated] = p5rRequest('POST', $base . '/places', $adminToken, [
        'name' => 'Phase5 Remediation Place',
        'country' => 'Testland',
        'city' => 'Test City',
        'category' => 'Test',
    ]);
    $placeId = $placeCreated['data']['place']['id'] ?? null;
    p5rCheck($status === 201 && is_int($placeId), 'Isolated place created');
    if (is_int($placeId)) {
        $createdPlaceIds[] = $placeId;
    }
    [$status] = p5rRequest('DELETE', $base . '/places/' . $placeId, $adminToken);
    p5rCheck($status === 200, 'Unassociated place deleted');

    [$status, $assocPlaceCreated] = p5rRequest('POST', $base . '/places', $adminToken, [
        'name' => 'Phase5 Remediation Associated Place',
        'country' => 'Testland',
        'city' => 'Test City',
        'category' => 'Test',
    ]);
    $assocPlaceId = $assocPlaceCreated['data']['place']['id'] ?? null;
    if (is_int($assocPlaceId)) {
        $createdPlaceIds[] = $assocPlaceId;
    }
    $assocPlanBody = [
        'title' => 'Phase5 Remediation Associated Plan',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [$assocPlaceId],
        'status' => 'Draft',
    ];
    [$status, $assocPlanJson] = p5rRequest('POST', $base . '/tour-plans', $adminToken, $assocPlanBody);
    $assocPlanId = $assocPlanJson['data']['tour_plan']['id'] ?? null;
    if (is_int($assocPlanId)) {
        $createdPlanIds[] = $assocPlanId;
    }
    [$status] = p5rRequest('DELETE', $base . '/places/' . $assocPlaceId, $adminToken);
    p5rCheck($status === 409, 'Associated place deletion is rejected');
    $assocCount = $pdo->prepare('SELECT COUNT(*) FROM tour_plan_places WHERE tour_plan_id = :plan AND place_id = :place');
    $assocCount->execute(['plan' => $assocPlanId, 'place' => $assocPlaceId]);
    p5rCheck((int) $assocCount->fetchColumn() === 1, 'Rejected place deletion preserves association');

    // Ordered-place validation.
    [$status] = p5rRequest('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Remediation Gap Order',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'places' => [['id' => 1, 'visit_order' => 1], ['id' => 2, 'visit_order' => 3]],
        'status' => 'Draft',
    ]);
    p5rCheck($status === 400, 'Visit-order gaps rejected');
    [$status] = p5rRequest('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Remediation Duplicate Place',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1, 1],
        'status' => 'Draft',
    ]);
    p5rCheck($status === 400, 'Duplicate place associations rejected');

    // Create isolated plan/schedule/booking fixtures for delete protection.
    [$status, $futurePlanJson] = p5rRequest('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Remediation Future Booking',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Published',
    ]);
    $futurePlanId = $futurePlanJson['data']['tour_plan']['id'] ?? null;
    if (is_int($futurePlanId)) {
        $createdPlanIds[] = $futurePlanId;
    }
    $scheduleInsert = $pdo->prepare(
        'INSERT INTO schedules (tour_plan_id, guide_id, start_datetime, end_datetime, meeting_point,
         total_seats, available_seats, status)
         VALUES (:plan, :guide, :start, :end, :point, 10, 9, "Scheduled")'
    );
    $scheduleInsert->execute([
        'plan' => $futurePlanId,
        'guide' => $managerAId,
        'start' => (new DateTimeImmutable('+30 days'))->format('Y-m-d H:i:s'),
        'end' => (new DateTimeImmutable('+31 days'))->format('Y-m-d H:i:s'),
        'point' => 'Isolated fixture',
    ]);
    $scheduleId = (int) $pdo->lastInsertId();
    $findCustomer = $pdo->prepare('SELECT id FROM users WHERE email = :email');
    $findCustomer->execute(['email' => 'selam.customer@tourmanagement.local']);
    $customerId = (int) $findCustomer->fetchColumn();
    $bookingInsert = $pdo->prepare(
        'INSERT INTO bookings (booking_reference, schedule_id, customer_id, participant_count,
         participant_names, contact_phone, total_price, currency, status)
         VALUES (:reference, :schedule, :customer, 1, :names, :phone, 100, "USD", "Confirmed")'
    );
    $bookingInsert->execute([
        'reference' => 'P5-REM-' . strtoupper($suffix),
        'schedule' => $scheduleId,
        'customer' => $customerId,
        'names' => json_encode(['Phase5 Fixture']),
        'phone' => '123',
    ]);
    [$status] = p5rRequest('DELETE', $base . '/tour-plans/' . $futurePlanId, $adminToken);
    p5rCheck($status === 409, 'Future confirmed booking blocks tour-plan deletion');

    // Historical cancelled booking fixture: schedule/booking remain and plan delete is blocked by FK.
    [$status, $historicalPlanJson] = p5rRequest('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Remediation Historical',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Published',
    ]);
    $historicalPlanId = $historicalPlanJson['data']['tour_plan']['id'] ?? null;
    if (is_int($historicalPlanId)) {
        $createdPlanIds[] = $historicalPlanId;
        $historicalSchedule = $pdo->prepare(
            'INSERT INTO schedules (tour_plan_id, guide_id, start_datetime, end_datetime, meeting_point,
             total_seats, available_seats, status)
             VALUES (:plan, :guide, :start, :end, :point, 10, 10, "Cancelled")'
        );
        $historicalSchedule->execute([
            'plan' => $historicalPlanId,
            'guide' => $managerAId,
            'start' => (new DateTimeImmutable('-30 days'))->format('Y-m-d H:i:s'),
            'end' => (new DateTimeImmutable('-29 days'))->format('Y-m-d H:i:s'),
            'point' => 'Historical fixture',
        ]);
        $historicalScheduleId = (int) $pdo->lastInsertId();
        $historicalBooking = $pdo->prepare(
            'INSERT INTO bookings (booking_reference, schedule_id, customer_id, participant_count,
             participant_names, contact_phone, total_price, currency, status)
             VALUES (:reference, :schedule, :customer, 1, :names, :phone, 100, "USD", "Cancelled")'
        );
        $historicalBooking->execute([
            'reference' => 'P5-HIST-' . strtoupper($suffix),
            'schedule' => $historicalScheduleId,
            'customer' => $customerId,
            'names' => json_encode(['Historical Fixture']),
            'phone' => '123',
        ]);
        [$status] = p5rRequest('DELETE', $base . '/tour-plans/' . $historicalPlanId, $adminToken);
        p5rCheck($status === 409, 'Historical schedule/booking fixture blocks plan deletion');
        $historyCount = $pdo->prepare('SELECT COUNT(*) FROM bookings WHERE booking_reference = :reference');
        $historyCount->execute(['reference' => 'P5-HIST-' . strtoupper($suffix)]);
        p5rCheck((int) $historyCount->fetchColumn() === 1, 'Historical booking remains preserved');
    }

    // Plan with no protected bookings/schedules can be deleted.
    [$status, $plainJson] = p5rRequest('POST', $base . '/tour-plans', $adminToken, [
        'title' => 'Phase5 Remediation Plain Delete',
        'duration_days' => 2,
        'price' => 100,
        'currency' => 'USD',
        'max_participants' => 10,
        'place_ids' => [1],
        'status' => 'Draft',
    ]);
    $plainPlanId = $plainJson['data']['tour_plan']['id'] ?? null;
    [$status] = p5rRequest('DELETE', $base . '/tour-plans/' . $plainPlanId, $adminToken);
    p5rCheck($status === 200, 'Plan without protected bookings can be deleted');

    // FR-TPL-06 detail: available seats and guide.
    [$status, $detail] = p5rRequest('GET', $base . '/tour-plans/' . $futurePlanId, $customerToken);
    p5rCheck(
        $status === 200
        && isset($detail['data']['tour_plan']['available_seats'])
        && isset($detail['data']['tour_plan']['guide']),
        'Plan detail exposes available-seat summary and guide'
    );
} finally {
    // Cleanup only known isolated plans, schedules, bookings, places and Manager B.
    $pdo->beginTransaction();
    try {
        $all = $pdo->prepare(
            "SELECT id FROM tour_plans
             WHERE title LIKE 'Phase5 Remediation %'
                OR title LIKE 'Phase5 Manager %'
                OR title LIKE 'Phase5 Admin Cross-Manager%'"
        );
        $all->execute();
        foreach ($all->fetchAll(PDO::FETCH_COLUMN) as $planId) {
            $pdo->prepare('DELETE FROM bookings WHERE schedule_id IN (SELECT id FROM schedules WHERE tour_plan_id = :plan)')
                ->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :plan')->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :plan')->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM tour_plans WHERE id = :plan')->execute(['plan' => $planId]);
        }
        foreach ($createdPlaceIds as $placeId) {
            $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $placeId]);
        }
        $findUser = $pdo->prepare('SELECT id FROM users WHERE email = :email');
        $findUser->execute(['email' => $managerBEmail]);
        $managerBId = (int) $findUser->fetchColumn();
        if ($managerBId > 0) {
            $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $managerBId]);
            $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $managerBId]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $managerBId]);
        }
        $pdo->commit();
    } catch (Throwable $cleanupException) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $failures[] = 'Phase 5 remediation cleanup';
    }
}

echo "\nSummary: " . count($passes) . " PASS, " . count($failures) . " FAIL\n";
exit($failures === [] ? 0 : 1);
