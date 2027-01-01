<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

echo 'tx_isolation=' . $pdo->query('SELECT @@tx_isolation')->fetchColumn() . PHP_EOL;

$planId = (int) ($pdo->query('SELECT id FROM tour_plans ORDER BY id LIMIT 1')->fetchColumn() ?: 0);
$scheduleId = (int) ($pdo->query('SELECT id FROM schedules ORDER BY id LIMIT 1')->fetchColumn() ?: 0);
$guideId = (int) ($pdo->query("SELECT id FROM users WHERE role='Manager' LIMIT 1")->fetchColumn() ?: 1);
$fixturePlanId = null;
$fixtureScheduleId = null;
$fixtureBookingId = null;
$customerId = (int) ($pdo->query("SELECT id FROM users WHERE role='Customer' LIMIT 1")->fetchColumn() ?: 0);

if ($planId === 0 || $scheduleId === 0) {
    $plan = $pdo->prepare(
        'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,max_participants,inclusions,status)
         VALUES (:owner,:title,NULL,NULL,2,100,"USD",10,NULL,"Published")'
    );
    $plan->execute(['owner' => $guideId, 'title' => 'P6 Lock Scope Fixture']);
    $fixturePlanId = (int) $pdo->lastInsertId();
    $planId = $fixturePlanId;

    $schedule = $pdo->prepare(
        'INSERT INTO schedules (tour_plan_id,guide_id,start_datetime,end_datetime,meeting_point,total_seats,available_seats,status)
         VALUES (:plan,:guide,:start,:end,:point,10,9,"Scheduled")'
    );
    $schedule->execute([
        'plan' => $planId,
        'guide' => $guideId,
        'start' => '2030-01-01 09:00:00',
        'end' => '2030-01-01 17:00:00',
        'point' => 'Lock fixture',
    ]);
    $fixtureScheduleId = (int) $pdo->lastInsertId();
    $scheduleId = $fixtureScheduleId;

    if ($customerId > 0) {
        $booking = $pdo->prepare(
            'INSERT INTO bookings (booking_reference,schedule_id,customer_id,participant_count,participant_names,contact_phone,total_price,currency,status)
             VALUES (:reference,:schedule,:customer,1,:names,:phone,100,"USD","Confirmed")'
        );
        $booking->execute([
            'reference' => 'P6-LOCK-' . bin2hex(random_bytes(5)),
            'schedule' => $scheduleId,
            'customer' => $customerId,
            'names' => json_encode(['Lock Fixture']),
            'phone' => '123',
        ]);
        $fixtureBookingId = (int) $pdo->lastInsertId();
    }
}

$queries = [
    'plan_lock' => 'EXPLAIN SELECT * FROM tour_plans WHERE id=' . $planId . ' FOR UPDATE',
    'guide_lock' => "EXPLAIN SELECT id FROM users WHERE id=" . $guideId . " AND role='Manager' FOR UPDATE",
    'schedule_lock' => 'EXPLAIN SELECT * FROM schedules WHERE id=' . $scheduleId . ' FOR UPDATE',
    'guide_overlap' => "EXPLAIN SELECT id FROM schedules WHERE guide_id=" . $guideId . " AND status='Scheduled' AND start_datetime<'2030-01-01 17:00:00' AND end_datetime>'2030-01-01 09:00:00' FOR UPDATE",
    'confirmed_bookings' => "EXPLAIN SELECT id FROM bookings WHERE schedule_id=" . $scheduleId . " AND status='Confirmed' FOR UPDATE",
];

foreach ($queries as $name => $sql) {
    echo 'QUERY=' . $name . PHP_EOL;
    foreach ($pdo->query($sql) as $row) {
        echo json_encode($row, JSON_UNESCAPED_SLASHES) . PHP_EOL;
    }
}

if ($fixtureBookingId !== null) {
    $pdo->prepare('DELETE FROM bookings WHERE id=:id')->execute(['id' => $fixtureBookingId]);
}
if ($fixtureScheduleId !== null) {
    $pdo->prepare('DELETE FROM schedules WHERE id=:id')->execute(['id' => $fixtureScheduleId]);
}
if ($fixturePlanId !== null) {
    $pdo->prepare('DELETE FROM tour_plans WHERE id=:id')->execute(['id' => $fixturePlanId]);
}
