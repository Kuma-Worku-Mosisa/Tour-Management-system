<?php

declare(strict_types=1);

$rootDirectory = dirname(__DIR__);

require_once $rootDirectory . '/backend/core/Request.php';
require_once $rootDirectory . '/backend/core/Response.php';
require_once $rootDirectory . '/backend/core/Validator.php';
require_once $rootDirectory . '/backend/core/Logger.php';
require_once $rootDirectory . '/backend/core/ErrorHandler.php';
require_once $rootDirectory . '/backend/core/Router.php';

$failures = [];

function testAssert(bool $condition, string $description): void
{
    global $failures;
    if (!$condition) {
        $failures[] = $description;
    } else {
        echo "[PASS] {$description}" . PHP_EOL;
    }
}

$validator = new Validator();
$validator->required(['email' => ''], ['email'])
    ->email('email', 'not-an-email')
    ->pagination('0', '101');

testAssert(
    !$validator->succeeds(),
    'Validator rejects required, email, and pagination errors.'
);
testAssert(
    count($validator->errors()) >= 4,
    'Validator returns structured validation errors.'
);

$fieldValidator = new Validator();
$fieldValidator
    ->string('title', 123, 1, 100)
    ->integer('count', 'not-an-integer', 1)
    ->arrayField('items', 'not-an-array', 1)
    ->string('name', 'ok', 3, 20);

testAssert(
    count($fieldValidator->errors()) >= 3,
    'String, integer, and array validation reject invalid types and string length boundaries.'
);

$validFieldValidator = new Validator();
$validFieldValidator
    ->string('title', 'Valid title', 1, 100)
    ->integer('count', '2', 1, 10)
    ->arrayField('items', ['one'], 1, 5);

testAssert(
    $validFieldValidator->succeeds(),
    'String, integer, and array validation accept valid values.'
);

$router = new Router();
$router->get('/health', static function (Request $request): never {
    exit(0);
});
$router->get('/items/{item_id}', static function (Request $request): never {
    exit(0);
});

$reflection = new ReflectionClass($router);
$routesProperty = $reflection->getProperty('routes');
$routesProperty->setAccessible(true);
$routes = $routesProperty->getValue($router);

$healthPattern = $routes['GET'][0]['pattern'];
$itemPattern = $routes['GET'][1]['pattern'];

testAssert((bool) preg_match($healthPattern, '/api/v1/health'), 'Router matches exact /api/v1/health.');
testAssert((bool) preg_match($itemPattern, '/api/v1/items/42', $itemMatches), 'Router matches path parameters.');
testAssert(isset($itemMatches['item_id']) && $itemMatches['item_id'] === '42', 'Router captures path parameter values.');

$tempDirectory = sys_get_temp_dir() . '/tour-management-logger-test';
$logger = new Logger($tempDirectory);
$logger->info('phase 3 test', ['test' => true]);
$logFile = $tempDirectory . '/application.log';
testAssert(is_file($logFile), 'Logger creates an application log file.');
testAssert(str_contains((string) file_get_contents($logFile), '"level":"INFO"'), 'Logger writes structured JSON lines.');

if ($failures !== []) {
    fwrite(STDERR, implode(PHP_EOL, $failures) . PHP_EOL);
    exit(1);
}
