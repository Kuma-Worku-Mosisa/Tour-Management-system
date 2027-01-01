<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
$plans = (int) $pdo->query(
    "SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'Phase7 Test Plan %'"
)->fetchColumn();
$schedules = (int) $pdo->query(
    "SELECT COUNT(*)
     FROM schedules s
     INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
     WHERE tp.title LIKE 'Phase7 Test Plan %'"
)->fetchColumn();
$bookings = (int) $pdo->query(
    "SELECT COUNT(*)
     FROM bookings b
     INNER JOIN schedules s ON s.id = b.schedule_id
     INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
     WHERE tp.title LIKE 'Phase7 Test Plan %'"
)->fetchColumn();
$users = (int) $pdo->query(
    "SELECT COUNT(*) FROM users WHERE email LIKE 'phase7.%@example.test'"
)->fetchColumn();

echo 'phase7_test_plans=' . $plans . PHP_EOL;
echo 'phase7_test_schedules=' . $schedules . PHP_EOL;
echo 'phase7_test_bookings=' . $bookings . PHP_EOL;
echo 'phase7_test_users=' . $users . PHP_EOL;

exit($plans === 0 && $schedules === 0 && $bookings === 0 && $users === 0 ? 0 : 1);
