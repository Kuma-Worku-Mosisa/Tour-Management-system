<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';
$pdo = Database::connection();
$plan = $pdo->prepare("SELECT id FROM tour_plans WHERE title = 'Phase6 Smoke Plan'");
$plan->execute();
$planId = $plan->fetchColumn();

echo 'PHASE6_SMOKE_PREVIEW plan=' . ($planId === false ? 'none' : $planId) . PHP_EOL;
if (!in_array('--execute', $argv, true)) {
    exit(0);
}

if ($planId !== false) {
    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM bookings WHERE schedule_id IN (SELECT id FROM schedules WHERE tour_plan_id = :id)')
            ->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $planId]);
        $pdo->commit();
        echo "PHASE6_SMOKE_CLEANUP PASS\n";
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        fwrite(STDERR, "PHASE6_SMOKE_CLEANUP FAIL\n");
        exit(1);
    }
}
