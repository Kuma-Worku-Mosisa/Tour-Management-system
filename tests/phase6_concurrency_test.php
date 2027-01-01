<?php

declare(strict_types=1);

$root = dirname(__DIR__);
require_once $root . '/backend/config/database.php';
require_once $root . '/backend/repositories/ScheduleRepository.php';

if (($argv[1] ?? '') === 'worker') {
    runWorker($argv[2] ?? '', $argv[3] ?? '', $argv[4] ?? '');
    exit;
}

$pdo = Database::connection();
$suffix = bin2hex(random_bytes(5));
$manager = $pdo->prepare('SELECT id FROM users WHERE role = "Manager" LIMIT 1');
$manager->execute();
$guideId = (int) $manager->fetchColumn();

$planInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,
     max_participants,inclusions,status)
     VALUES (:owner,:title,:description,:itinerary,2,100,"USD",10,:inclusions,"Published")'
);
$planIds = [];
foreach ([1, 2] as $number) {
    $planInsert->execute([
        'owner' => $guideId,
        'title' => 'P6 Concurrent Plan ' . $number . ' ' . $suffix,
        'description' => 'Concurrency fixture',
        'itinerary' => 'Concurrency fixture',
        'inclusions' => json_encode(['Fixture']),
    ]);
    $planIds[] = (int) $pdo->lastInsertId();
}

$barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'p6_overlap_' . getmypid();
mkdir($barrier, 0700, true);
putenv('P6_GUIDE_ID=' . $guideId);
putenv('P6_PLAN_A=' . $planIds[0]);
putenv('P6_PLAN_B=' . $planIds[1]);

$workerA = startWorker($root, 'A', $barrier);
$workerB = startWorker($root, 'B', $barrier);
[$codeA, $outA, $errA] = finishWorker($workerA);
[$codeB, $outB, $errB] = finishWorker($workerB);

echo 'worker-A code=' . $codeA . ' output=' . $outA . PHP_EOL;
echo 'worker-B code=' . $codeB . ' output=' . $outB . PHP_EOL;

$overlapCount = $pdo->prepare(
    "SELECT COUNT(*) FROM schedules WHERE guide_id = :guide
     AND status = 'Scheduled'
     AND tour_plan_id IN (:planA,:planB)"
);
$overlapCount->execute(['guide' => $guideId, 'planA' => $planIds[0], 'planB' => $planIds[1]]);
echo 'fixture-schedules=' . $overlapCount->fetchColumn() . PHP_EOL;

$pdo->beginTransaction();
try {
    foreach ($planIds as $planId) {
        $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $planId]);
    }
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Cleanup failed' . PHP_EOL);
    exit(1);
}

function waitFile(string $path, int $timeout = 15): bool
{
    $until = microtime(true) + $timeout;
    while (microtime(true) < $until) {
        if (is_file($path)) {
            return true;
        }
        usleep(10_000);
    }
    return false;
}

function startWorker(string $root, string $worker, string $barrier): array
{
    $php = 'C:\\xampp\\php\\php.exe';
    $script = $root . DIRECTORY_SEPARATOR . 'tests\\phase6_concurrency_test.php';
    $command = escapeshellarg($php) . ' ' . escapeshellarg($script)
        . ' worker ' . escapeshellarg($worker) . ' ' . escapeshellarg($barrier);
    $pipes = [];
    $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root);
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start worker');
    }
    return [$process, $pipes];
}

function finishWorker(array $worker): array
{
    [$process, $pipes] = $worker;
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $code = proc_close($process);
    return [$code, trim($stdout), trim($stderr)];
}

function runWorker(string $worker, string $barrier, string $unused): void
{
    $root = dirname(__DIR__);
    require_once $root . '/backend/config/database.php';
    require_once $root . '/backend/repositories/ScheduleRepository.php';
    $pdo = Database::connection();
    $repository = new ScheduleRepository($pdo);
    $guideId = (int) getenv('P6_GUIDE_ID');
    $planId = $worker === 'A'
        ? (int) getenv('P6_PLAN_A')
        : (int) getenv('P6_PLAN_B');

    file_put_contents($barrier . DIRECTORY_SEPARATOR . $worker . '-ready', '1');
    if (!waitFile($barrier . DIRECTORY_SEPARATOR . ($worker === 'A' ? 'B-ready' : 'A-ready'))) {
        echo 'peer-not-ready' . PHP_EOL;
        return;
    }

    $pdo->beginTransaction();
    try {
        $repository->lockPlan($planId);
        $repository->lockGuide($guideId);
        $start = (new DateTimeImmutable('+50 days'))->format('Y-m-d 09:00:00');
        $end = (new DateTimeImmutable('+50 days'))->format('Y-m-d 17:00:00');
        $repository->lockOverlappingSchedules($guideId, $start, $end);
        if ($repository->hasOverlap($guideId, $start, $end)) {
            $pdo->rollBack();
            echo 'overlap-rejected' . PHP_EOL;
            return;
        }
        $repository->create([
            'tour_plan_id' => $planId,
            'guide_id' => $guideId,
            'start_datetime' => $start,
            'end_datetime' => $end,
            'meeting_point' => 'Concurrency fixture',
            'total_seats' => 10,
            'available_seats' => 10,
            'status' => 'Scheduled',
        ]);
        $pdo->commit();
        echo 'committed' . PHP_EOL;
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo 'error:' . $exception::class . PHP_EOL;
    }
}
