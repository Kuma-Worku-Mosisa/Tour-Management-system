<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();
$suffix = bin2hex(random_bytes(5));
$manager = $pdo->prepare("SELECT id FROM users WHERE role='Manager' LIMIT 1");
$manager->execute();
$managerId = (int) $manager->fetchColumn();
$customer = $pdo->prepare("SELECT id FROM users WHERE role='Customer' LIMIT 1");
$customer->execute();
$customerId = (int) $customer->fetchColumn();

$plan = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,max_participants,inclusions,status)
     VALUES (:owner,:title,:description,NULL,2,100,"USD",10,NULL,"Published")'
);
$plan->execute(['owner' => $managerId, 'title' => 'P6 Rollback Plan ' . $suffix, 'description' => 'Fixture']);
$planId = (int) $pdo->lastInsertId();
$schedule = $pdo->prepare(
    'INSERT INTO schedules (tour_plan_id,guide_id,start_datetime,end_datetime,meeting_point,total_seats,available_seats,status)
     VALUES (:plan,:guide,:start,:end,:point,10,9,"Scheduled")'
);
$schedule->execute([
    'plan' => $planId,
    'guide' => $managerId,
    'start' => '2036-01-01 09:00:00',
    'end' => '2036-01-01 17:00:00',
    'point' => 'Fixture',
]);
$scheduleId = (int) $pdo->lastInsertId();
$booking = $pdo->prepare(
    'INSERT INTO bookings (booking_reference,schedule_id,customer_id,participant_count,participant_names,contact_phone,total_price,currency,status)
     VALUES (:reference,:schedule,:customer,3,:names,:phone,100,"USD","Confirmed")'
);
$booking->execute([
    'reference' => 'P6-RB-' . strtoupper($suffix),
    'schedule' => $scheduleId,
    'customer' => $customerId,
    'names' => json_encode(['Rollback']),
    'phone' => '123',
]);
$bookingId = (int) $pdo->lastInsertId();

$pdo->beginTransaction();
$rolledBack = false;
try {
    $pdo->prepare("UPDATE schedules SET status='Cancelled' WHERE id=:id")
        ->execute(['id' => $scheduleId]);
    // Controlled forced failure: nonexistent table causes a guaranteed SQL error.
    $pdo->prepare("UPDATE p6_nonexistent_cancellation_fixture SET status='Cancelled' WHERE id=:id")
        ->execute(['id' => $bookingId]);
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
        $rolledBack = true;
    }
}

$scheduleStatus = $pdo->prepare('SELECT status FROM schedules WHERE id=:id');
$scheduleStatus->execute(['id' => $scheduleId]);
$bookingStatus = $pdo->prepare('SELECT status FROM bookings WHERE id=:id');
$bookingStatus->execute(['id' => $bookingId]);
echo 'rollback=' . ($rolledBack ? 'true' : 'false') . PHP_EOL;
echo 'schedule-status=' . $scheduleStatus->fetchColumn() . PHP_EOL;
echo 'booking-status=' . $bookingStatus->fetchColumn() . PHP_EOL;

$pdo->beginTransaction();
try {
    $pdo->prepare('DELETE FROM bookings WHERE id=:id')->execute(['id' => $bookingId]);
    $pdo->prepare('DELETE FROM schedules WHERE id=:id')->execute(['id' => $scheduleId]);
    $pdo->prepare('DELETE FROM tour_plans WHERE id=:id')->execute(['id' => $planId]);
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    exit(1);
}
