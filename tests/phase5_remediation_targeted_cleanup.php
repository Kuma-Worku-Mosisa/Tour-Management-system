<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$managerStatement = $pdo->prepare(
    "SELECT id,email FROM users WHERE email LIKE 'phase5.remediation.manager.%@example.test'"
);
$managerStatement->execute();
$managers = $managerStatement->fetchAll(PDO::FETCH_ASSOC);
$placeStatement = $pdo->prepare(
    "SELECT id,name FROM places WHERE name LIKE 'Phase5 Remediation %'"
);
$placeStatement->execute();
$places = $placeStatement->fetchAll(PDO::FETCH_ASSOC);

echo 'MANAGER_PREVIEW=' . count($managers) . PHP_EOL;
foreach ($managers as $manager) {
    echo 'manager=' . $manager['id'] . ':' . $manager['email'] . PHP_EOL;
}
echo 'PLACE_PREVIEW=' . count($places) . PHP_EOL;
foreach ($places as $place) {
    echo 'place=' . $place['id'] . ':' . $place['name'] . PHP_EOL;
}

if (!in_array('--execute', $argv, true)) {
    echo "TARGETED_CLEANUP NOT EXECUTED (preview only)\n";
    exit(0);
}

$pdo->beginTransaction();
try {
    foreach ($managers as $manager) {
        $id = (int) $manager['id'];
        $planIds = $pdo->prepare('SELECT id FROM tour_plans WHERE owner_id = :id');
        $planIds->execute(['id' => $id]);
        foreach ($planIds->fetchAll(PDO::FETCH_COLUMN) as $planId) {
            $pdo->prepare('DELETE FROM bookings WHERE schedule_id IN (SELECT id FROM schedules WHERE tour_plan_id = :plan)')
                ->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :plan')->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :plan')->execute(['plan' => $planId]);
            $pdo->prepare('DELETE FROM tour_plans WHERE id = :plan')->execute(['plan' => $planId]);
        }
        $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $id]);
    }
    foreach ($places as $place) {
        $pdo->prepare('DELETE FROM tour_plan_places WHERE place_id = :id')->execute(['id' => $place['id']]);
        $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $place['id']]);
    }
    $pdo->commit();
    echo "TARGETED_CLEANUP PASS\n";
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "TARGETED_CLEANUP FAIL\n");
    exit(1);
}
