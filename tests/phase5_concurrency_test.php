<?php

declare(strict_types=1);

$root = dirname(__DIR__);
require_once $root . '/backend/config/database.php';
require_once $root . '/backend/repositories/TourPlanRepository.php';
require_once $root . '/backend/repositories/PlaceRepository.php';

if (($argv[1] ?? '') === 'worker') {
    runWorker($argv[2] ?? '', $argv[3] ?? '', $argv);
    exit;
}

$pdo = Database::connection();
$suffix = bin2hex(random_bytes(5));
$barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'p5_concurrency_' . getmypid();
mkdir($barrier, 0700, true);
$results = [];

function concurrencyLog(string $barrier, string $name, string $message): void
{
    file_put_contents($barrier . DIRECTORY_SEPARATOR . $name . '.log', $message . PHP_EOL, FILE_APPEND);
}

function waitForFile(string $path, int $timeoutSeconds = 15): bool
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

function startWorker(string $root, string $scenario, string $barrier, string $workerId): array
{
    $php = 'C:\\xampp\\php\\php.exe';
    $script = $root . DIRECTORY_SEPARATOR . 'tests\\phase5_concurrency_test.php';
    $command = escapeshellarg($php) . ' ' . escapeshellarg($script)
        . ' worker ' . escapeshellarg($scenario) . ' ' . escapeshellarg($barrier)
        . ' ' . escapeshellarg($workerId);
    $pipes = [];
    $process = proc_open($command, [
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ], $pipes, $root);
    if (!is_resource($process)) {
        throw new RuntimeException('Unable to start concurrency worker.');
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

function runWorker(string $scenario, string $barrier, array $argv): void
{
    $root = dirname(__DIR__);
    require_once $root . '/backend/config/database.php';
    require_once $root . '/backend/repositories/TourPlanRepository.php';
    require_once $root . '/backend/repositories/PlaceRepository.php';

    $worker = $argv[4] ?? 'worker';
    $pdo = Database::connection();
    $planId = (int) (getenv('P5_PLAN_ID') ?: 0);
    $placeId = (int) (getenv('P5_PLACE_ID') ?: 0);
    $planTitle = (string) (getenv('P5_PLAN_TITLE') ?: '');

    if ($scenario === 'delete-booking') {
        if ($worker === 'deleter') {
            try {
                $pdo->beginTransaction();
                $repository = new TourPlanRepository($pdo);
                $plan = $repository->findForUpdate($planId);
                if ($plan === null) {
                    throw new RuntimeException('plan missing');
                }
                file_put_contents($barrier . '/deleter-plan-ready', '1');
                if (!waitForFile($barrier . '/booking-attempted')) {
                    throw new RuntimeException('booking worker did not attempt');
                }
                $blocked = $repository->futureConfirmedBookingsForUpdate($planId);
                if ($blocked) {
                    $pdo->rollBack();
                    echo "deleter=409\n";
                    exit;
                }
                try {
                    $repository->delete($planId);
                    $pdo->commit();
                    echo "deleter=committed\n";
                } catch (Throwable $exception) {
                    $pdo->rollBack();
                    echo "deleter=409\n";
                }
            } catch (Throwable $exception) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                echo 'deleter=error:' . $exception::class . "\n";
            }
            exit;
        }

        try {
            if (!waitForFile($barrier . '/deleter-plan-ready')) {
                throw new RuntimeException('deleter not ready');
            }
            file_put_contents($barrier . '/booking-attempted', '1');
            $pdo->beginTransaction();
            $plan = $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE');
            $plan->execute(['id' => $planId]);
            $schedule = $pdo->prepare('SELECT id FROM schedules WHERE tour_plan_id = :id FOR UPDATE');
            $schedule->execute(['id' => $planId]);
            $scheduleId = $schedule->fetchColumn();
            if ($scheduleId === false) {
                throw new RuntimeException('schedule missing');
            }
            $insert = $pdo->prepare(
                'INSERT INTO bookings (booking_reference,schedule_id,customer_id,participant_count,
                 participant_names,contact_phone,total_price,currency,status)
                 VALUES (:reference,:schedule,:customer,1,:names,:phone,100,"USD","Confirmed")'
            );
            $customer = $pdo->prepare('SELECT id FROM users WHERE email = :email');
            $customer->execute(['email' => (string) getenv('P5_CONCURRENT_CUSTOMER_EMAIL')]);
            $customerId = (int) $customer->fetchColumn();

            $insert->execute([
                'reference' => 'P5-CON-' . substr(hash('sha256', uniqid('', true)), 0, 20),
                'schedule' => $scheduleId,
                'customer' => $customerId,
                'names' => json_encode(['Concurrency Fixture']),
                'phone' => '123',
            ]);
            $pdo->commit();
            echo "booking=committed\n";
        } catch (Throwable $exception) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            echo 'booking=' . $exception->getCode() . ':' . $exception::class . "\n";
        }
        exit;
    }

    if ($scenario === 'place-association') {
        if ($worker === 'deleter') {
            try {
                $pdo->beginTransaction();
                $plans = $pdo->prepare(
                    'SELECT DISTINCT tour_plan_id FROM tour_plan_places WHERE place_id = :id ORDER BY tour_plan_id'
                );
                $plans->execute(['id' => $placeId]);
                $planIds = $plans->fetchAll(PDO::FETCH_COLUMN);
                if ($planIds !== []) {
                    $holders = implode(',', array_fill(0, count($planIds), '?'));
                    $lockPlans = $pdo->prepare(
                        'SELECT id FROM tour_plans WHERE id IN (' . $holders . ') ORDER BY id FOR UPDATE'
                    );
                    $lockPlans->execute($planIds);
                    $lockPlans->fetchAll();
                }
                $place = $pdo->prepare('SELECT id FROM places WHERE id = :id FOR UPDATE');
                $place->execute(['id' => $placeId]);
                file_put_contents($barrier . '/place-deleter-ready', '1');
                if (!waitForFile($barrier . '/assoc-attempted')) {
                    throw new RuntimeException('association worker did not attempt');
                }
                $association = $pdo->prepare('SELECT tour_plan_id FROM tour_plan_places WHERE place_id = :id FOR UPDATE');
                $association->execute(['id' => $placeId]);
                if ($association->fetchColumn() !== false) {
                    $pdo->rollBack();
                    echo "place-deleter=409\n";
                    exit;
                }
                $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $placeId]);
                $pdo->commit();
                echo "place-deleter=committed\n";
            } catch (Throwable $exception) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                echo 'place-deleter=error:' . $exception::class . "\n";
            }
            exit;
        }

        if (!waitForFile($barrier . '/place-deleter-ready')) {
            echo "assoc=timeout\n";
            exit;
        }
        file_put_contents($barrier . '/assoc-attempted', '1');
        try {
            $pdo->beginTransaction();
            $planId2 = (int) (getenv('P5_ASSOC_PLAN_ID') ?: 0);
            $plan = $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE');
            $plan->execute(['id' => $planId2]);
            $place = $pdo->prepare('SELECT id FROM places WHERE id = :id FOR UPDATE');
            $place->execute(['id' => $placeId]);
            $insert = $pdo->prepare(
                'INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,:order)'
            );
            $insert->execute(['plan' => $planId2, 'place' => $placeId, 'order' => 99]);
            $pdo->commit();
            echo "assoc=committed\n";
        } catch (Throwable $exception) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            echo 'assoc=' . $exception->getCode() . ':' . $exception::class . "\n";
        }
        exit;
    }

    if ($scenario === 'association-reorder') {
        $planId2 = (int) (getenv('P5_REORDER_PLAN_ID') ?: 0);
        $placeA = (int) (getenv('P5_REORDER_PLACE_A') ?: 0);
        $placeB = (int) (getenv('P5_REORDER_PLACE_B') ?: 0);
        if ($worker === 'A') {
            try {
                $pdo->beginTransaction();
                $plan = $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE');
                $plan->execute(['id' => $planId2]);
                $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId2]);
                $insert = $pdo->prepare('INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,:order)');
                $insert->execute(['plan' => $planId2, 'place' => $placeA, 'order' => 1]);
                $insert->execute(['plan' => $planId2, 'place' => $placeB, 'order' => 2]);
                file_put_contents($barrier . '/A-ready', '1');
                if (!waitForFile($barrier . '/B-attempted')) {
                    throw new RuntimeException('B did not attempt');
                }
                $pdo->commit();
                echo "reorder-A=committed\n";
            } catch (Throwable $exception) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                echo 'reorder-A=error:' . $exception::class . "\n";
            }
            exit;
        }

        if (!waitForFile($barrier . '/A-ready')) {
            echo "reorder-B=timeout\n";
            exit;
        }
        file_put_contents($barrier . '/B-attempted', '1');
        try {
            $pdo->beginTransaction();
            $plan = $pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE');
            $plan->execute(['id' => $planId2]);
            $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId2]);
            $insert = $pdo->prepare('INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,:order)');
            $insert->execute(['plan' => $planId2, 'place' => $placeB, 'order' => 1]);
            $insert->execute(['plan' => $planId2, 'place' => $placeA, 'order' => 2]);
            $pdo->commit();
            echo "reorder-B=committed\n";
        } catch (Throwable $exception) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            echo 'reorder-B=error:' . $exception::class . "\n";
        }
        exit;
    }
}

// Parent: create isolated fixtures and run two workers against separate connections.
$manager = $pdo->prepare('SELECT id FROM users WHERE role = "Manager" LIMIT 1');
$manager->execute();
$managerId = (int) $manager->fetchColumn();
$customer = $pdo->prepare('SELECT id FROM users WHERE role = "Customer" LIMIT 1');
$customer->execute();
$customerId = (int) $customer->fetchColumn();

$concurrencyCustomerEmail = 'phase5.concurrency.customer.' . $suffix . '@example.test';
$concurrencyCustomerInsert = $pdo->prepare(
    'INSERT INTO users (full_name,email,password_hash,phone,country,role,status,
     failed_login_attempts,lockout_until)
     VALUES (:name,:email,:hash,:phone,:country,"Customer","Active",0,NULL)'
);
$concurrencyCustomerInsert->execute([
    'name' => 'P5 Concurrency Customer',
    'email' => $concurrencyCustomerEmail,
    'hash' => password_hash('ConcurrencyPass1234', PASSWORD_DEFAULT),
    'phone' => '123',
    'country' => 'Testland',
]);
$concurrencyCustomerId = (int) $pdo->lastInsertId();

$placeInsert = $pdo->prepare(
    'INSERT INTO places (name,country,city,category,short_description,description,image_url)
     VALUES (:name,:country,:city,:category,:short,:description,:image)'
);
$placeInsert->execute([
    'name' => 'P5 Concurrency Place ' . $suffix,
    'country' => 'Testland',
    'city' => 'Test City',
    'category' => 'Test',
    'short' => 'Concurrency fixture',
    'description' => 'Concurrency fixture',
    'image' => '',
]);
$placeId = (int) $pdo->lastInsertId();

$planInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,
     max_participants,inclusions,status)
     VALUES (:owner,:title,:description,:itinerary,:duration,100,"USD",10,:inclusions,"Published")'
);
$planInsert->execute([
    'owner' => $managerId,
    'title' => 'P5 Concurrency Plan ' . $suffix,
    'description' => 'Concurrency fixture',
    'itinerary' => 'Concurrency fixture',
    'duration' => 2,
    'inclusions' => json_encode(['Fixture']),
]);
$planId = (int) $pdo->lastInsertId();
$planPlace = $pdo->prepare(
    'INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,1)'
);
$planPlace->execute(['plan' => $planId, 'place' => $placeId]);

$scheduleInsert = $pdo->prepare(
    'INSERT INTO schedules (tour_plan_id,guide_id,start_datetime,end_datetime,meeting_point,total_seats,available_seats,status)
     VALUES (:plan,:guide,:start,:end,:point,10,9,"Scheduled")'
);
$scheduleInsert->execute([
    'plan' => $planId,
    'guide' => $managerId,
    'start' => (new DateTimeImmutable('+30 days'))->format('Y-m-d H:i:s'),
    'end' => (new DateTimeImmutable('+31 days'))->format('Y-m-d H:i:s'),
    'point' => 'Concurrency fixture',
]);
$scheduleId = (int) $pdo->lastInsertId();
$bookingInsert = $pdo->prepare(
    'INSERT INTO bookings (booking_reference,schedule_id,customer_id,participant_count,participant_names,
     contact_phone,total_price,currency,status)
     VALUES (:reference,:schedule,:customer,1,:names,:phone,100,"USD","Confirmed")'
);
$bookingInsert->execute([
    'reference' => 'P5-CON-' . substr(hash('sha256', $suffix), 0, 20),
    'schedule' => $scheduleId,
    'customer' => $customerId,
    'names' => json_encode(['Concurrency Fixture']),
    'phone' => '123',
]);

putenv('P5_PLAN_ID=' . $planId);
putenv('P5_PLACE_ID=' . $placeId);
putenv('P5_CONCURRENT_CUSTOMER_EMAIL=' . $concurrencyCustomerEmail);

$deleter = startWorker($root, 'delete-booking', $barrier, 'deleter');
$booking = startWorker($root, 'delete-booking', $barrier, 'booking');
$deleterResult = finishWorker($deleter);
$bookingResult = finishWorker($booking);

$results[] = ['scenario' => 'delete-versus-booking-fixture',
    'deleter' => $deleterResult,
    'booking' => $bookingResult];

// Place-deletion versus association creation fixture.
$placePlan = $pdo->prepare(
    'SELECT id FROM tour_plans WHERE title = :title'
);
$placePlan->execute(['title' => 'P5 Concurrency Plan ' . $suffix]);
$placeAssocPlanId = (int) $placePlan->fetchColumn();
$assocPlaceInsert = $pdo->prepare(
    'INSERT INTO places (name,country,city,category,short_description,description,image_url)
     VALUES (:name,:country,:city,:category,:short,:description,:image)'
);
$assocPlaceInsert->execute([
    'name' => 'P5 Association Place ' . $suffix,
    'country' => 'Testland',
    'city' => 'Test City',
    'category' => 'Test',
    'short' => 'Concurrency fixture',
    'description' => 'Concurrency fixture',
    'image' => '',
]);
$assocPlaceId = (int) $pdo->lastInsertId();
$assocPlanInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,
     max_participants,inclusions,status)
     VALUES (:owner,:title,:description,:itinerary,2,100,"USD",10,:inclusions,"Draft")'
);
$assocPlanTitle = 'P5 Association Plan ' . $suffix;
$assocPlanInsert->execute([
    'owner' => $managerId,
    'title' => $assocPlanTitle,
    'description' => 'Concurrency fixture',
    'itinerary' => 'Concurrency fixture',
    'inclusions' => json_encode(['Fixture']),
]);
$assocPlanId = (int) $pdo->lastInsertId();

$barrier2 = $barrier . '_place';
mkdir($barrier2, 0700, true);
putenv('P5_PLACE_ID=' . $assocPlaceId);
putenv('P5_ASSOC_PLAN_ID=' . $assocPlanId);
$placeDeleter = startWorker($root, 'place-association', $barrier2, 'deleter');
$assocWorker = startWorker($root, 'place-association', $barrier2, 'association');
$placeDeleterResult = finishWorker($placeDeleter);
$assocWorkerResult = finishWorker($assocWorker);
$results[] = ['scenario' => 'place-delete-versus-association',
    'place-deleter' => $placeDeleterResult,
    'association' => $assocWorkerResult];

// Concurrent association reorder fixture.
$reorderPlaces = [];
foreach (['A', 'B'] as $letter) {
    $placeInsert = $pdo->prepare(
        'INSERT INTO places (name,country,city,category,short_description,description,image_url)
         VALUES (:name,:country,:city,:category,:short,:description,:image)'
    );
    $placeInsert->execute([
        'name' => 'P5 Reorder Place ' . $letter . ' ' . $suffix,
        'country' => 'Testland',
        'city' => 'Test City',
        'category' => 'Test',
        'short' => 'Concurrency fixture',
        'description' => 'Concurrency fixture',
        'image' => '',
    ]);
    $reorderPlaces[] = (int) $pdo->lastInsertId();
}
$reorderPlanInsert = $pdo->prepare(
    'INSERT INTO tour_plans (owner_id,title,description,itinerary_summary,duration_days,price,currency,
     max_participants,inclusions,status)
     VALUES (:owner,:title,:description,:itinerary,2,100,"USD",10,:inclusions,"Draft")'
);
$reorderPlanTitle = 'P5 Reorder Plan ' . $suffix;
$reorderPlanInsert->execute([
    'owner' => $managerId,
    'title' => $reorderPlanTitle,
    'description' => 'Concurrency fixture',
    'itinerary' => 'Concurrency fixture',
    'inclusions' => json_encode(['Fixture']),
]);
$reorderPlanId = (int) $pdo->lastInsertId();
$initialInsert = $pdo->prepare(
    'INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,:order)'
);
$initialInsert->execute(['plan' => $reorderPlanId, 'place' => $reorderPlaces[0], 'order' => 1]);
$initialInsert->execute(['plan' => $reorderPlanId, 'place' => $reorderPlaces[1], 'order' => 2]);

$reorderBarrier = $barrier . '_reorder';
mkdir($reorderBarrier, 0700, true);
putenv('P5_REORDER_PLAN_ID=' . $reorderPlanId);
putenv('P5_REORDER_PLACE_A=' . $reorderPlaces[0]);
putenv('P5_REORDER_PLACE_B=' . $reorderPlaces[1]);
$reorderA = startWorker($root, 'association-reorder', $reorderBarrier, 'A');
$reorderB = startWorker($root, 'association-reorder', $reorderBarrier, 'B');
$reorderAResult = finishWorker($reorderA);
$reorderBResult = finishWorker($reorderB);
$results[] = ['scenario' => 'association-reordering',
    'reorder-A' => $reorderAResult,
    'reorder-B' => $reorderBResult];

// Controlled rollback: force duplicate place association and verify original rows remain.
$rollbackConnection = Database::connection();
$originalRows = $rollbackConnection->prepare(
    'SELECT place_id,visit_order FROM tour_plan_places WHERE tour_plan_id = :id ORDER BY visit_order'
);
$originalRows->execute(['id' => $reorderPlanId]);
$beforeRollback = $originalRows->fetchAll(PDO::FETCH_ASSOC);
$rollbackConnection->beginTransaction();
try {
    $rollbackConnection->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')
        ->execute(['id' => $reorderPlanId]);
    $rollbackConnection->prepare(
        'INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,1)'
    )->execute(['plan' => $reorderPlanId, 'place' => $reorderPlaces[0]]);
    $rollbackConnection->prepare(
        'INSERT INTO tour_plan_places (tour_plan_id,place_id,visit_order) VALUES (:plan,:place,1)'
    )->execute(['plan' => $reorderPlanId, 'place' => $reorderPlaces[1]]);
    $rollbackConnection->commit();
} catch (Throwable $rollbackException) {
    if ($rollbackConnection->inTransaction()) {
        $rollbackConnection->rollBack();
    }
}
$originalRows->execute(['id' => $reorderPlanId]);
$afterRollback = $originalRows->fetchAll(PDO::FETCH_ASSOC);
$results[] = ['scenario' => 'controlled-association-rollback',
    'rolled_back' => $beforeRollback === $afterRollback,
    'before' => $beforeRollback,
    'after' => $afterRollback];

foreach ($results as $result) {
    echo json_encode($result, JSON_UNESCAPED_SLASHES) . PHP_EOL;
}

// Targeted cleanup of fixtures.
$pdo->beginTransaction();
try {
    $ids = [$planId, $assocPlanId, $placeAssocPlanId];
    foreach (array_unique(array_filter($ids)) as $id) {
        $pdo->prepare('DELETE FROM bookings WHERE schedule_id IN (SELECT id FROM schedules WHERE tour_plan_id = :id)')
            ->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM schedules WHERE tour_plan_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $id]);
    }
    if (isset($reorderPlanId)) {
        $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $reorderPlanId]);
        $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $reorderPlanId]);
    }
    $pdo->prepare('DELETE FROM places WHERE id IN (:place1,:place2)')
        ->execute(['place1' => $placeId, 'place2' => $assocPlaceId]);
    if (isset($reorderPlaces)) {
        foreach ($reorderPlaces as $reorderPlaceId) {
            $pdo->prepare('DELETE FROM places WHERE id = :id')->execute(['id' => $reorderPlaceId]);
        }
    }
    $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $concurrencyCustomerId]);
    $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $concurrencyCustomerId]);
    $pdo->commit();
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Cleanup failed: ' . $exception::class . PHP_EOL);
    exit(1);
}
