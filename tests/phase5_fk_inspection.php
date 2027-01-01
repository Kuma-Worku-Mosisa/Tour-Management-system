<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

foreach (['places', 'tour_plans', 'tour_plan_places', 'schedules', 'bookings'] as $table) {
    echo 'TABLE ' . $table . PHP_EOL;
    $status = $pdo->prepare('SHOW TABLE STATUS WHERE Name = :table');
    $status->execute(['table' => $table]);
    $row = $status->fetch(PDO::FETCH_ASSOC);
    echo 'engine=' . ($row['Engine'] ?? '') . PHP_EOL;

    $create = $pdo->query('SHOW CREATE TABLE `' . $table . '`')->fetch(PDO::FETCH_ASSOC);
    echo ($create['Create Table'] ?? '') . PHP_EOL;
}
