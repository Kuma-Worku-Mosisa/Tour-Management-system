<?php
require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();
foreach ($pdo->query('SELECT id,title,owner_id,status FROM tour_plans') as $row) {
    echo implode('|', $row) . PHP_EOL;
}
