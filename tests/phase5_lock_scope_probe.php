<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

echo 'tx_isolation=' . $pdo->query('SELECT @@tx_isolation')->fetchColumn() . PHP_EOL;

$planId = (int) ($pdo->query('SELECT id FROM tour_plans ORDER BY id LIMIT 1')->fetchColumn() ?: 1);
$placeId = (int) ($pdo->query('SELECT id FROM places ORDER BY id LIMIT 1')->fetchColumn() ?: 1);
$scheduleId = (int) ($pdo->query('SELECT id FROM schedules ORDER BY id LIMIT 1')->fetchColumn() ?: 1);

$queries = [
    'tour_plan_pk' => 'EXPLAIN SELECT * FROM tour_plans WHERE id = ' . $planId . ' FOR UPDATE',
    'schedules_plan' => 'EXPLAIN SELECT id FROM schedules WHERE tour_plan_id = ' . $planId . ' FOR UPDATE',
    'bookings_confirmed' => "EXPLAIN SELECT b.id FROM bookings b INNER JOIN schedules s ON s.id = b.schedule_id WHERE s.id IN (" . $scheduleId . ") AND b.status = 'Confirmed' AND s.start_datetime > NOW() FOR UPDATE",
    'place_pk' => 'EXPLAIN SELECT * FROM places WHERE id = ' . $placeId . ' FOR UPDATE',
    'place_associations' => 'EXPLAIN SELECT tour_plan_id FROM tour_plan_places WHERE place_id = ' . $placeId . ' FOR UPDATE',
];

foreach ($queries as $name => $sql) {
    echo 'QUERY=' . $name . PHP_EOL;
    foreach ($pdo->query($sql) as $row) {
        echo json_encode($row, JSON_UNESCAPED_SLASHES) . PHP_EOL;
    }
}
