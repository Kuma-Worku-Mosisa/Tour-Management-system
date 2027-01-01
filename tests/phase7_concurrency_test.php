<?php

declare(strict_types=1);

require_once __DIR__ . '/phase7_test_support.php';

if (($argv[1] ?? '') === 'worker') {
    $token = (string) ($argv[2] ?? '');
    $scheduleId = (int) ($argv[3] ?? 0);
    $barrier = (string) ($argv[4] ?? '');
    $workerId = (string) ($argv[5] ?? '');
    $readyFile = $barrier . DIRECTORY_SEPARATOR . $workerId . '.ready';
    file_put_contents($readyFile, 'ready', LOCK_EX);

    $deadline = microtime(true) + 15;
    while (!is_file($barrier . DIRECTORY_SEPARATOR . 'go') && microtime(true) < $deadline) {
        usleep(10000);
    }
    if (!is_file($barrier . DIRECTORY_SEPARATOR . 'go')) {
        fwrite(STDERR, 'Concurrency barrier timed out.' . PHP_EOL);
        exit(2);
    }

    [$status, $response] = p7_create_booking(
        $scheduleId,
        2,
        ['Concurrent One', 'Concurrent Two'],
        $token
    );
    echo json_encode(['status' => $status, 'response' => $response], JSON_THROW_ON_ERROR);
    exit(in_array($status, [201, 409], true) ? 0 : 1);
}

function p7_start_worker(string $script, string $token, int $scheduleId, string $barrier, string $id): array
{
    $command = escapeshellarg(PHP_BINARY) . ' '
        . escapeshellarg($script) . ' worker '
        . escapeshellarg($token) . ' '
        . escapeshellarg((string) $scheduleId) . ' '
        . escapeshellarg($barrier) . ' '
        . escapeshellarg($id);
    $pipes = [];
    $process = proc_open(
        $command,
        [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ],
        $pipes,
        dirname(__DIR__)
    );
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start concurrency worker.');
    }
    fclose($pipes[0]);
    return ['process' => $process, 'stdout' => $pipes[1], 'stderr' => $pipes[2]];
}

function p7_wait_for_file(string $path, int $timeoutSeconds = 15): bool
{
    $deadline = microtime(true) + $timeoutSeconds;
    while (microtime(true) < $deadline) {
        if (is_file($path)) {
            return true;
        }
        usleep(10000);
    }
    return false;
}

function p7_finish_worker(array $worker): array
{
    $stdout = stream_get_contents($worker['stdout']);
    $stderr = stream_get_contents($worker['stderr']);
    fclose($worker['stdout']);
    fclose($worker['stderr']);
    $exitCode = proc_close($worker['process']);
    $result = json_decode((string) $stdout, true);
    return [
        'exit_code' => $exitCode,
        'stdout' => (string) $stdout,
        'stderr' => (string) $stderr,
        'result' => is_array($result) ? $result : [],
    ];
}

$barrier = null;
$workerA = null;
$workerB = null;
try {
    $manager = p7_new_account('guide', $p7Fixture);
    $firstCustomer = p7_new_account('customer', $p7Fixture);
    $secondCustomer = p7_new_account('customer', $p7Fixture);
    $planId = p7_create_plan($manager['token'], $p7Fixture, '50.00', 3);
    $scheduleId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+10 days'),
        3
    );

    $barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'phase7_concurrency_' . bin2hex(random_bytes(6));
    if (!mkdir($barrier, 0700)) {
        throw new RuntimeException('Unable to create concurrency barrier.');
    }

    $workerA = p7_start_worker(__FILE__, $firstCustomer['token'], $scheduleId, $barrier, 'a');
    $workerB = p7_start_worker(__FILE__, $secondCustomer['token'], $scheduleId, $barrier, 'b');
    $bothReady = p7_wait_for_file($barrier . DIRECTORY_SEPARATOR . 'a.ready')
        && p7_wait_for_file($barrier . DIRECTORY_SEPARATOR . 'b.ready');
    file_put_contents($barrier . DIRECTORY_SEPARATOR . 'go', 'go', LOCK_EX);

    $resultA = p7_finish_worker($workerA);
    $workerA = null;
    $resultB = p7_finish_worker($workerB);
    $workerB = null;
    $statusA = (int) ($resultA['result']['status'] ?? 0);
    $statusB = (int) ($resultB['result']['status'] ?? 0);
    p7_check($bothReady, 'Concurrent workers reached the barrier');
    p7_check(
        $resultA['exit_code'] === 0 && $resultB['exit_code'] === 0
        && (($statusA === 201 && $statusB === 409) || ($statusA === 409 && $statusB === 201)),
        'Concurrent reservations cannot exceed schedule capacity'
    );

    $seatState = p7_schedule_seats($scheduleId);
    p7_check(
        $seatState['confirmed_participants'] === 2
        && $seatState['available_seats'] === 1
        && $seatState['available_seats'] === $seatState['total_seats'] - $seatState['confirmed_participants'],
        'Concurrent result preserves the Scheduled seat invariant'
    );
} catch (Throwable $exception) {
    p7_check(false, 'Concurrency test execution: ' . $exception->getMessage());
} finally {
    if (is_resource($workerA['process'] ?? null)) {
        file_put_contents($barrier . DIRECTORY_SEPARATOR . 'go', 'go', LOCK_EX);
        p7_finish_worker($workerA);
    }
    if (is_resource($workerB['process'] ?? null)) {
        file_put_contents($barrier . DIRECTORY_SEPARATOR . 'go', 'go', LOCK_EX);
        p7_finish_worker($workerB);
    }
    if (is_string($barrier) && is_dir($barrier)) {
        foreach (['a.ready', 'b.ready', 'go'] as $name) {
            $path = $barrier . DIRECTORY_SEPARATOR . $name;
            if (is_file($path)) {
                unlink($path);
            }
        }
        rmdir($barrier);
    }
    foreach (p7_cleanup($p7Fixture) as $failure) {
        p7_check(false, $failure);
    }
}

p7_summary();
