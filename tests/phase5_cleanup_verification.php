<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$plans = $pdo->prepare("SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'Phase5 Test %'");
$plans->execute();
$places = $pdo->prepare("SELECT COUNT(*) FROM places WHERE name LIKE 'Phase5 Test %'");
$places->execute();

echo 'phase5_plans=' . $plans->fetchColumn() . PHP_EOL;
echo 'phase5_places=' . $places->fetchColumn() . PHP_EOL;
