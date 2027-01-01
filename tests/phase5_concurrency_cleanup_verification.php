<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$plans = $pdo->prepare(
    "SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'P5 Concurrency %' OR title LIKE 'P5 Association %'"
);
$plans->execute();
$places = $pdo->prepare(
    "SELECT COUNT(*) FROM places WHERE name LIKE 'P5 Concurrency %' OR name LIKE 'P5 Association %'"
);
$places->execute();
$users = $pdo->prepare(
    "SELECT COUNT(*) FROM users WHERE email LIKE 'phase5.concurrency.customer.%@example.test'"
);
$users->execute();

echo 'concurrency_plans=' . $plans->fetchColumn() . PHP_EOL;
echo 'concurrency_places=' . $places->fetchColumn() . PHP_EOL;
echo 'concurrency_customers=' . $users->fetchColumn() . PHP_EOL;
