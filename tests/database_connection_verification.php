<?php

declare(strict_types=1);

$rootDirectory = dirname(__DIR__);
require_once $rootDirectory . '/backend/config/database.php';

$effective = [
    'host' => (string) envValue('DB_HOST', '127.0.0.1'),
    'port' => (string) envValue('DB_PORT', '3306'),
    'database' => (string) envValue('DB_NAME', 'tour_management'),
    'db_user_configured' => getenv('DB_USER') !== false,
    'db_password_configured' => getenv('DB_PASSWORD') !== false,
];

echo 'CONFIG host=' . $effective['host'] . PHP_EOL;
echo 'CONFIG port=' . $effective['port'] . PHP_EOL;
echo 'CONFIG database=' . $effective['database'] . PHP_EOL;
echo 'CONFIG db_user_configured=' . ($effective['db_user_configured'] ? 'yes' : 'no') . PHP_EOL;
echo 'CONFIG db_password_configured=' . ($effective['db_password_configured'] ? 'yes' : 'no') . PHP_EOL;

try {
    $pdo = Database::connection();
    $pdo->query('SELECT 1')->fetchColumn();

    $database = $pdo->query('SELECT DATABASE()')->fetchColumn();
    $version = $pdo->query('SELECT VERSION()')->fetchColumn();

    echo 'CONNECTION PASS' . PHP_EOL;
    echo 'SELECT_DATABASE=' . (string) $database . PHP_EOL;
    echo 'SERVER_VERSION=' . (string) $version . PHP_EOL;
} catch (Throwable $exception) {
    echo 'CONNECTION FAIL code=' . $exception->getCode() . ' class=' . $exception::class . PHP_EOL;
    echo 'CONNECTION FAIL message=' . preg_replace('/[\r\n]+/', ' ', $exception->getMessage()) . PHP_EOL;
    exit(1);
}
