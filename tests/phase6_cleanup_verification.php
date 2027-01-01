<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$plans = $pdo->prepare("SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'Phase6 %' OR title LIKE 'P6 %'");
$plans->execute();
echo 'phase6_plans=' . $plans->fetchColumn() . PHP_EOL;
$schedules = $pdo->prepare("SELECT COUNT(*) FROM schedules s INNER JOIN tour_plans tp ON tp.id=s.tour_plan_id WHERE tp.title LIKE 'Phase6 %' OR tp.title LIKE 'P6 %'");
$schedules->execute();
echo 'phase6_schedules=' . $schedules->fetchColumn() . PHP_EOL;
$users = $pdo->prepare("SELECT COUNT(*) FROM users WHERE email LIKE 'phase6.%@example.test'");
$users->execute();
echo 'phase6_users=' . $users->fetchColumn() . PHP_EOL;
