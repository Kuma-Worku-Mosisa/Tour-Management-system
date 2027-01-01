<?php

declare(strict_types=1);

$root = dirname(__DIR__);
require_once $root . '/backend/config/database.php';

if (($argv[1] ?? '') === 'deadlock-worker') {
    runDeadlockWorker($argv[2] ?? '', $argv[3] ?? '', $argv[4] ?? '');
    exit;
}
if (($argv[1] ?? '') === 'timeout-worker') {
    runTimeoutWorker($argv[2] ?? '', $argv[3] ?? '', $argv[4] ?? '');
    exit;
}

$pdo = Database::connection();
$suffix = bin2hex(random_bytes(5));
$manager = $pdo->prepare('SELECT id FROM users WHERE role = "Manager" LIMIT 1');
$manager->execute();
$managerId = (int) $manager->fetchColumn();

$planInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,
     max_participants,inclusions,status)
     VALUES (:owner,:title,:description,:itinerary,2,100,"USD",10,:inclusions,"Draft")'
);
$planInsert->execute([
    'owner' => $managerId,
    'title' => 'P5 Deadlock A ' . $suffix,
    'description' => 'Concurrency fixture',
    'itinerary' => 'Concurrency fixture',
    'inclusions' => json_encode(['Fixture']),
]);
$planA = (int) $pdo->lastInsertId();
$planInsert->execute([
    'owner' => $managerId,
    'title' => 'P5 Deadlock B ' . $suffix,
    'description' => 'Concurrency fixture',
    'itinerary' => 'Concurrency fixture',
    'inclusions' => json_encode(['Fixture']),
]);
$planB = (int) $pdo->lastInsertId();

$barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'p5_deadlock_' . getmypid();
mkdir($barrier, 0700, true);
putenv('P5_DL_PLAN_A=' . $planA);
putenv('P5_DL_PLAN_B=' . $planB);

$workerA = startConcurrentWorker($root, 'deadlock-worker', 'A', $barrier);
$workerB = startConcurrentWorker($root, 'deadlock-worker', 'B', $barrier);
[$codeA, $outA, $errA] = finishConcurrentWorker($workerA);
[$codeB, $outB, $errB] = finishConcurrentWorker($workerB);

echo "deadlock-A code=$codeA output=$outA" . ($errA === '' ? '' : ' stderr=' . $errA) . PHP_EOL;
echo "deadlock-B code=$codeB output=$outB" . ($errB === '' ? '' : ' stderr=' . $errB) . PHP_EOL;

$timeoutBarrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'p5_timeout_' . getmypid();
mkdir($timeoutBarrier, 0700, true);
putenv('P5_TIMEOUT_PLAN=' . $planA);
$holder = startConcurrentWorker($root, 'timeout-worker', 'holder', $timeoutBarrier);
$waiter = startConcurrentWorker($root, 'timeout-worker', 'waiter', $timeoutBarrier);
[$holderCode, $holderOut, $holderErr] = finishConcurrentWorker($holder);
[$waiterCode, $waiterOut, $waiterErr] = finishConcurrentWorker($waiter);
echo "timeout-holder code=$holderCode output=$holderOut" . ($holderErr === '' ? '' : ' stderr=' . $holderErr) . PHP_EOL;
echo "timeout-waiter code=$waiterCode output=$waiterOut" . ($waiterErr === '' ? '' : ' stderr=' . $waiterErr) . PHP_EOL;

$pdo->beginTransaction();
try {
    $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id IN (:a,:b)')
        ->execute(['a' => $planA, 'b' => $planB]);
    $pdo->prepare('DELETE FROM tour_plans WHERE id IN (:a,:b)')
        ->execute(['a' => $planA, 'b' => $planB]);
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Cleanup failed: ' . $exception::class . PHP_EOL);
    exit(1);
}

function waitBarrierFile(string $path, int $timeoutSeconds = 15): bool
{
    $until = microtime(true) + $timeoutSeconds;
    while (microtime(true) < $until) {
        if (is_file($path)) {
            return true;
        }
        usleep(10_000);
    }
    return false;
}

function startConcurrentWorker(string $root, string $mode, string $worker, string $barrier): array
{
    $php = 'C:\\xampp\\php\\php.exe';
    $script = $root . DIRECTORY_SEPARATOR . 'tests\\phase5_deadlock_timeout_test.php';
    $command = escapeshellarg($php) . ' ' . escapeshellarg($script)
        . ' ' . escapeshellarg($mode) . ' ' . escapeshellarg($worker) . ' ' . escapeshellarg($barrier);
    $pipes = [];
    $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root);
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start worker');
    }
    return [$process, $pipes];
}

function finishConcurrentWorker(array $worker): array
{
    [$process, $pipes] = $worker;
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $code = proc_close($process);
    return [$code, trim($stdout), trim($stderr)];
}

function runDeadlockWorker(string $worker, string $barrier, string $unused): void
{
    $root = dirname(__DIR__);
    require_once $root . '/backend/config/database.php';
    $pdo = Database::connection();
    $planA = (int) getenv('P5_DL_PLAN_A');
    $planB = (int) getenv('P5_DL_PLAN_B');

    $pdo->beginTransaction();
    try {
        if ($worker === 'A') {
            $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planA]);
            file_put_contents($barrier . DIRECTORY_SEPARATOR . 'A-ready', '1');
            if (!waitBarrierFile($barrier . DIRECTORY_SEPARATOR . 'B-ready')) {
                throw new RuntimeException('B did not lock');
            }
            $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planB]);
        } else {
            $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planB]);
            file_put_contents($barrier . DIRECTORY_SEPARATOR . 'B-ready', '1');
            if (!waitBarrierFile($barrier . DIRECTORY_SEPARATOR . 'A-ready')) {
                throw new RuntimeException('A did not lock');
            }
            $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planA]);
        }
        $pdo->commit();
        echo 'committed' . PHP_EOL;
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo 'pdo=' . $exception->getCode() . ':' . $exception->errorInfo[1] . PHP_EOL;
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo 'error=' . $exception::class . PHP_EOL;
    }
}

function runTimeoutWorker(string $worker, string $barrier, string $unused): void
{
    $root = dirname(__DIR__);
    require_once $root . '/backend/config/database.php';
    $pdo = Database::connection();
    $planId = (int) getenv('P5_TIMEOUT_PLAN');
    $pdo->exec('SET SESSION innodb_lock_wait_timeout = 2');

    if ($worker === 'holder') {
        $pdo->beginTransaction();
        $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planId]);
        file_put_contents($barrier . DIRECTORY_SEPARATOR . 'holder-ready', '1');
        if (!waitBarrierFile($barrier . DIRECTORY_SEPARATOR . 'waiter-attempted')) {
            $pdo->rollBack();
            echo 'holder=timeout-no-attempt' . PHP_EOL;
            return;
        }
        if (waitBarrierFile($barrier . DIRECTORY_SEPARATOR . 'waiter-finished', 8)) {
            $pdo->commit();
            echo 'holder=committed' . PHP_EOL;
        } else {
            $pdo->rollBack();
            echo 'holder=timeout' . PHP_EOL;
        }
        return;
    }

    if (!waitBarrierFile($barrier . DIRECTORY_SEPARATOR . 'holder-ready')) {
        echo 'waiter=no-holder' . PHP_EOL;
        return;
    }
    file_put_contents($barrier . DIRECTORY_SEPARATOR . 'waiter-attempted', '1');
    $pdo->beginTransaction();
    try {
        $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE')->execute(['id' => $planId]);
        $pdo->commit();
        echo 'waiter=unexpected-commit' . PHP_EOL;
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        echo 'waiter=pdo=' . $exception->getCode() . ':' . $exception->errorInfo[1] . PHP_EOL;
    }
    file_put_contents($barrier . DIRECTORY_SEPARATOR . 'waiter-finished', '1');
}
