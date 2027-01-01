<?php

declare(strict_types=1);

require_once __DIR__ . '/phase7_test_support.php';
require_once dirname(__DIR__) . '/backend/repositories/BookingRepository.php';
require_once dirname(__DIR__) . '/backend/services/BookingService.php';

$pdo = Database::connection();
$service = new BookingService($pdo, new BookingRepository($pdo));
$mapper = new ReflectionMethod(BookingService::class, 'throwDatabaseConflict');
$mapper->setAccessible(true);
$cases = [
    ['SQLSTATE 40001 / MariaDB deadlock 1213', '40001', 1213],
    ['MariaDB lock timeout 1205', 'HY000', 1205],
];

foreach ($cases as [$label, $sqlState, $driverCode]) {
    $failure = new PDOException('Synthetic transaction failure.');
    $failure->errorInfo = [$sqlState, $driverCode, 'Synthetic test error.'];

    $mapped = false;
    try {
        $mapper->invoke($service, $failure);
    } catch (InvalidArgumentException $exception) {
        $mapped = $exception->getCode() === 409;
    } catch (Throwable $exception) {
        $mapped = false;
    }

    p7_check($mapped, $label . ' maps to HTTP 409');
}

foreach (p7_cleanup($p7Fixture) as $failure) {
    p7_check(false, $failure);
}
p7_summary();
