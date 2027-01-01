<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();

$planStatement = $pdo->prepare("SELECT id, title, owner_id FROM tour_plans WHERE title LIKE 'Phase5 Test %'");
$planStatement->execute();
$plans = $planStatement->fetchAll(PDO::FETCH_ASSOC);
$placeStatement = $pdo->prepare("SELECT id, name FROM places WHERE name LIKE 'Phase5 Test %'");
$placeStatement->execute();
$places = $placeStatement->fetchAll(PDO::FETCH_ASSOC);

echo 'PHASE5_CLEANUP_PREVIEW plans=' . count($plans) . ' places=' . count($places) . PHP_EOL;

if (!in_array('--execute', $argv, true)) {
    echo "PHASE5_TEST_CLEANUP NOT EXECUTED (preview only)\n";
    exit(0);
}

$pdo->beginTransaction();
try {
    foreach ($plans as $plan) {
        $id = (int) $plan['id'];
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $id]);
    }
    foreach ($places as $place) {
        $id = (int) $place['id'];
        $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $id]);
    }
    $pdo->commit();
    echo "PHASE5_TEST_CLEANUP PASS plans=" . count($plans) . ' places=' . count($places) . PHP_EOL;
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "PHASE5_TEST_CLEANUP FAIL\n");
    exit(1);
}
