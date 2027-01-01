<?php

declare(strict_types=1);

$rootDirectory = dirname(__DIR__, 2);

require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/config/database.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/Request.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/Response.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/Validator.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/Logger.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/ErrorHandler.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/core/Router.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/security/PasswordHasher.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/security/TokenService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/security/RoleGuard.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/repositories/UserRepository.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/services/AuthService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/middleware/AuthMiddleware.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/AuthController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/UserController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/repositories/PlaceRepository.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/services/PlaceService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/PlaceController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/repositories/TourPlanRepository.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/services/TourPlanService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/TourPlanController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/repositories/ScheduleRepository.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/services/ScheduleService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/ScheduleController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/GuideController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/repositories/BookingRepository.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/services/BookingService.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/BookingController.php';
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/ParticipantController.php';

$appConfig = require $rootDirectory . DIRECTORY_SEPARATOR . 'backend/config/app.php';

$logger = new Logger($rootDirectory . DIRECTORY_SEPARATOR . 'logs');
$errorHandler = new ErrorHandler($logger);
$errorHandler->register();

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = $appConfig['cors_allowed_origins'];
$allowedMethods = $appConfig['cors_allowed_methods'];
$allowedHeaders = $appConfig['cors_allowed_headers'];

if (in_array('*', $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: *');
} elseif ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: ' . $allowedMethods);
header('Access-Control-Allow-Headers: ' . $allowedHeaders);
header('Access-Control-Max-Age: 600');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $request = Request::fromGlobals();
    $router = new Router();
    require $rootDirectory . DIRECTORY_SEPARATOR . 'backend/routes/api.php';

    $router->dispatch($request);
} catch (Throwable $exception) {
    $errorHandler->handleException($exception);
}
