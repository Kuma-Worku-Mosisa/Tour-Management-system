<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/core/Request.php';
require_once dirname(__DIR__) . '/backend/core/Router.php';
require_once dirname(__DIR__) . '/backend/middleware/AuthMiddleware.php';

function sprint16_require(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function sprint16_dispatchWithoutToken(string $path): InvalidArgumentException
{
    $previousServer = $_SERVER;
    $previousGet = $_GET;
    $previousPost = $_POST;
    $_SERVER = [
        'REQUEST_METHOD' => 'GET',
        'REQUEST_URI' => $path,
        'SCRIPT_NAME' => '/index.php',
    ];
    $_GET = [];
    $_POST = [];

    try {
        $rootDirectory = dirname(__DIR__);
        $request = Request::fromGlobals();
        $router = new Router();
        require $rootDirectory . DIRECTORY_SEPARATOR . 'backend/routes/api.php';
        $router->dispatch($request);
    } catch (InvalidArgumentException $exception) {
        return $exception;
    } finally {
        $_SERVER = $previousServer;
        $_GET = $previousGet;
        $_POST = $previousPost;
    }

    throw new RuntimeException('Protected route did not reject a missing token.');
}

foreach ([
    '/api/v1/places',
    '/api/v1/places/8',
    '/api/v1/users/me',
    '/api/v1/bookings',
] as $path) {
    $exception = sprint16_dispatchWithoutToken($path);
    sprint16_require(
        $exception->getCode() === 401,
        'Expected HTTP 401 for a protected route without a bearer token.'
    );
    echo "[PASS] {$path} rejects a missing token before database service initialization.\n";
}

