<?php

declare(strict_types=1);

$root = dirname(__DIR__);
require_once $root . '/backend/config/database.php';
require_once $root . '/backend/repositories/ScheduleRepository.php';

if (($argv[1] ?? '') === 'worker') {
    runReassignmentWorker($argv[2] ?? '', $argv[3] ?? '', $argv[4] ?? '');
    exit;
}

$pdo = Database::connection();
$suffix = bin2hex(random_bytes(5));

$target = $pdo->prepare("SELECT id FROM users WHERE role='Manager' LIMIT 1");
$target->execute();
$targetGuideId = (int) $target->fetchColumn();

$initialGuideEmail = 'phase6.reassign.initial.' . $suffix . '@example.test';
$initialGuideInsert = $pdo->prepare(
    'INSERT INTO users (full_name,email,password_hash,phone,country,role,status,failed_login_attempts,lockout_until)
     VALUES (:name,:email,:hash,:phone,:country,"Manager","Active",0,NULL)'
);
$initialGuideInsert->execute([
    'name' => 'Phase6 Initial Guide',
    'email' => $initialGuideEmail,
    'hash' => password_hash('Pass1234', PASSWORD_DEFAULT),
    'phone' => '123',
    'country' => 'Testland',
]);
$initialGuideId = (int) $pdo->lastInsertId();
$profile = $pdo->prepare(
    'INSERT INTO guide_profiles (user_id,license_number,languages,experience_years,specialization,biography)
     VALUES (:id,:license,"English",2,"Test","Fixture")'
);
$profile->execute(['id' => $initialGuideId, 'license' => 'P6-REASSIGN-' . strtoupper($suffix)]);

$planInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,max_participants,inclusions,status)
     VALUES (:owner,:title,:description,NULL,2,100,"USD",10,NULL,"Published")'
);
$planIds = [];
foreach ([1, 2] as $number) {
    $planInsert->execute([
        'owner' => $initialGuideId,
        'title' => 'P6 Reassign Plan ' . $number . ' ' . $suffix,
        'description' => 'Fixture',
    ]);
    $planIds[] = (int) $pdo->lastInsertId();
}

$scheduleInsert = $pdo->prepare(
    'INSERT INTO schedules (tour_plan_id,guide_id,start_datetime,end_datetime,meeting_point,total_seats,available_seats,status)
     VALUES (:plan,:guide,:start,:end,:point,10,10,"Scheduled")'
);
$scheduleIds = [];
foreach ($planIds as $planId) {
    $scheduleInsert->execute([
        'plan' => $planId,
        'guide' => $initialGuideId,
        'start' => '2035-01-01 09:00:00',
        'end' => '2035-01-01 17:00:00',
        'point' => 'Fixture',
    ]);
    $scheduleIds[] = (int) $pdo->lastInsertId();
}

$barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'p6_reassign_' . getmypid();
mkdir($barrier, 0700, true);
putenv('P6_TARGET_GUIDE=' . $targetGuideId);
putenv('P6_SCHEDULE_A=' . $scheduleIds[0]);
putenv('P6_SCHEDULE_B=' . $scheduleIds[1]);

$workerA = startReassignWorker($root, 'A', $barrier);
$workerB = startReassignWorker($root, 'B', $barrier);
[$codeA, $outA, $errA] = finishReassignWorker($workerA);
[$codeB, $outB, $errB] = finishReassignWorker($workerB);
echo 'reassign-A code=' . $codeA . ' output=' . $outA . PHP_EOL;
echo 'reassign-B code=' . $codeB . ' output=' . $outB . PHP_EOL;

$assigned = $pdo->prepare("SELECT COUNT(*) FROM schedules WHERE guide_id=:guide AND id IN (:a,:b)");
$assigned->execute(['guide' => $targetGuideId, 'a' => $scheduleIds[0], 'b' => $scheduleIds[1]]);
echo 'target-assigned=' . $assigned->fetchColumn() . PHP_EOL;

$pdo->beginTransaction();
try {
    foreach ($scheduleIds as $scheduleId) {
        $pdo->prepare('DELETE FROM schedules WHERE id=:id')->execute(['id' => $scheduleId]);
    }
    foreach ($planIds as $planId) {
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id=:id')->execute(['id' => $planId]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id=:id')->execute(['id' => $planId]);
    }
    $pdo->prepare('DELETE FROM api_tokens WHERE user_id=:id')->execute(['id' => $initialGuideId]);
    $pdo->prepare('DELETE FROM guide_profiles WHERE user_id=:id')->execute(['id' => $initialGuideId]);
    $pdo->prepare('DELETE FROM users WHERE id=:id')->execute(['id' => $initialGuideId]);
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Cleanup failed' . PHP_EOL);
    exit(1);
}

function waitReassignFile(string $path, int $timeout = 15): bool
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

function startReassignWorker(string $root, string $worker, string $barrier): array
{
    $php = 'C:\\xampp\\php\\php.exe';
    $script = $root . DIRECTORY_SEPARATOR . 'tests\\phase6_concurrent_reassignment_test.php';
    $command = escapeshellarg($php) . ' ' . escapeshellarg($script)
        . ' worker ' . escapeshellarg($worker) . ' ' . escapeshellarg($barrier);
    $pipes = [];
    $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root);
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start worker');
    }
    return [$process, $pipes];
}

function finishReassignWorker(array $worker): array
{
    [$process, $pipes] = $worker;
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $code = proc_close($process);
    return [$code, trim($stdout), trim($stderr)];
}

function runReassignmentWorker(string $worker, string $barrier, string $unused): void
{
    $root = dirname(__DIR__);
    require_once $root . '/backend/config/database.php';
    require_once $root . '/backend/repositories/ScheduleRepository.php';
    $pdo = Database::connection();
    $repository = new ScheduleRepository($pdo);
    $target = (int) getenv('P6_TARGET_GUIDE');
    $scheduleId = $worker === 'A'
        ? (int) getenv('P6_SCHEDULE_A')
        : (int) getenv('P6_SCHEDULE_B');

    file_put_contents($barrier . DIRECTORY_SEPARATOR . $worker . '-ready', '1');
    if (!waitReassignFile($barrier . DIRECTORY_SEPARATOR . ($worker === 'A' ? 'B-ready' : 'A-ready'))) {
        echo 'peer-not-ready' . PHP_EOL;
        return;
    }

    $pdo->beginTransaction();
    try {
        $schedule = $repository->findSchedule($scheduleId);
        if ($schedule === null) {
            throw new RuntimeException('schedule missing');
        }
        $repository->lockPlan((int) $schedule['tour_plan_id']);
        $repository->lockGuide($target);
        $repository->lockSchedule($scheduleId);
        $repository->lockOverlappingSchedules(
            $target,
            (string) $schedule['start_datetime'],
            (string) $schedule['end_datetime'],
            $scheduleId
        );
        if ($repository->hasOverlap(
            $target,
            (string) $schedule['start_datetime'],
            (string) $schedule['end_datetime'],
            $scheduleId
        )) {
            $pdo->rollBack();
            echo 'overlap-rejected' . PHP_EOL;
            return;
        }
        $repository->update($scheduleId, ['guide_id' => $target]);
        $pdo->commit();
        echo 'assigned' . PHP_EOL;
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo 'error:' . $exception::class . ':' . $exception->getCode() . PHP_EOL;
    }
}
