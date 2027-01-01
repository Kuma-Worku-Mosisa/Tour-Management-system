<?php
require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();
foreach ($pdo->query('SELECT id,full_name,role FROM users') as $row) {
    echo $row['id'] . '|' . $row['full_name'] . '|' . $row['role'] . PHP_EOL;
}
