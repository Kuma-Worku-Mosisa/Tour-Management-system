<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
foreach (['places', 'tour_plans', 'tour_plan_places'] as $table) {
    echo $table . '=' . $pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn() . PHP_EOL;
}
