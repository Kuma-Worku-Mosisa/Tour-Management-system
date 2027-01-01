<?php

declare(strict_types=1);

$rootDirectory = dirname(__DIR__);

require_once $rootDirectory . '/backend/core/Response.php';
require_once $rootDirectory . '/backend/core/Logger.php';
require_once $rootDirectory . '/backend/core/ErrorHandler.php';

$logger = new Logger(sys_get_temp_dir() . '/tour-management-error-handler-test');
$handler = new ErrorHandler($logger);
$handler->register();

trigger_error('Phase 3 error-handler probe', E_USER_WARNING);
