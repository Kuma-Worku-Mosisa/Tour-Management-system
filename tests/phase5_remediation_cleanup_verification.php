<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$plans = $pdo->prepare(
    "SELECT COUNT(*) FROM tour_plans
     WHERE title LIKE 'Phase5 Remediation %'
        OR title LIKE 'Phase5 Manager %'
        OR title LIKE 'Phase5 Admin Cross-Manager%'"
);
$plans->execute();
$places = $pdo->prepare(
    "SELECT COUNT(*) FROM places
     WHERE name LIKE 'Phase5 Remediation %'"
);
$places->execute();
$managers = $pdo->prepare(
    "SELECT COUNT(*) FROM users
     WHERE email LIKE 'phase5.remediation.manager.%@example.test'"
);
$managers->execute();

echo 'phase5_remediation_plans=' . $plans->fetchColumn() . PHP_EOL;
echo 'phase5_remediation_places=' . $places->fetchColumn() . PHP_EOL;
echo 'phase5_remediation_managers=' . $managers->fetchColumn() . PHP_EOL;
