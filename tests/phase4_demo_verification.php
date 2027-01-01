<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
$statement = $pdo->prepare(
    'SELECT email, role, status FROM users
     WHERE email IN (?, ?, ?)
     ORDER BY email'
);
$statement->execute([
    'admin@tourmanagement.local',
    'mekdes.guide@tourmanagement.local',
    'selam.customer@tourmanagement.local',
]);
foreach ($statement as $row) {
    echo $row['email'] . '|' . $row['role'] . '|' . $row['status'] . PHP_EOL;
}
