<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
foreach (['places', 'tour_plans', 'tour_plan_places', 'users'] as $table) {
    echo 'TABLE ' . $table . PHP_EOL;
    foreach ($pdo->query('DESCRIBE `' . $table . '`') as $row) {
        echo $row['Field'] . '|' . $row['Type'] . '|' . $row['Null'] . '|' . $row['Key'] . PHP_EOL;
    }
}
