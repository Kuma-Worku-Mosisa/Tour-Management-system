<?php

declare(strict_types=1);

require_once __DIR__ . DIRECTORY_SEPARATOR . 'database.php';

date_default_timezone_set((string) envValue('APP_TIMEZONE', 'UTC'));

return [
    'environment' => (string) envValue('APP_ENV', 'development'),
    'url' => (string) envValue('APP_URL', 'http://192.168.137.1'),
    'timezone' => (string) envValue('APP_TIMEZONE', 'UTC'),
    'cors_allowed_origins' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) envValue('CORS_ALLOWED_ORIGINS', 'http://localhost,http://127.0.0.1,http://192.168.137.1'))
    ))),
    'cors_allowed_methods' => (string) envValue('CORS_ALLOWED_METHODS', 'GET,POST,PUT,DELETE,OPTIONS'),
    'cors_allowed_headers' => (string) envValue('CORS_ALLOWED_HEADERS', 'Content-Type,Authorization'),
    'token_ttl_minutes' => (int) envValue('TOKEN_TTL_MINUTES', 60),
    'login_lockout_attempts' => (int) envValue('LOGIN_LOCKOUT_ATTEMPTS', 5),
    'login_lockout_minutes' => (int) envValue('LOGIN_LOCKOUT_MINUTES', 15),
];
