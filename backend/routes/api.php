<?php

declare(strict_types=1);

$rootDirectory = dirname(__DIR__, 2);
require_once $rootDirectory . DIRECTORY_SEPARATOR . 'backend/controllers/PlaceImageController.php';

/** @var Router $router */
$getServices = static function () use ($rootDirectory): array {
    static $services = null;
    if ($services !== null) {
        return $services;
    }

    $pdo = Database::connection();
    $passwordHasher = new PasswordHasher();
    $tokenService = new TokenService();
    $userRepository = new UserRepository($pdo);
    $authService = new AuthService($pdo, $userRepository, $passwordHasher, $tokenService);
    $roleGuard = new RoleGuard();
    $authController = new AuthController($authService);
    $userController = new UserController($pdo, $userRepository, $authService, $passwordHasher);
    $placeRepository = new PlaceRepository($pdo);
    $placeController = new PlaceController($placeRepository, new PlaceService($placeRepository));
    $tourPlanRepository = new TourPlanRepository($pdo);
    $tourPlanController = new TourPlanController(
        $pdo,
        $tourPlanRepository,
        new TourPlanService($tourPlanRepository)
    );
    $scheduleRepository = new ScheduleRepository($pdo);
    $scheduleController = new ScheduleController($pdo, $scheduleRepository, new ScheduleService());
    $guideController = new GuideController($pdo, $scheduleRepository);
    $bookingService = new BookingService($pdo, new BookingRepository($pdo));

    return $services = [
        'authService' => $authService,
        'roleGuard' => $roleGuard,
        'authController' => $authController,
        'userController' => $userController,
        'placeController' => $placeController,
        'tourPlanController' => $tourPlanController,
        'scheduleController' => $scheduleController,
        'guideController' => $guideController,
        'bookingController' => new BookingController($bookingService),
        'participantController' => new ParticipantController($bookingService),
    ];
};

$authMiddleware = new AuthMiddleware(
    static fn (): AuthService => $getServices()['authService']
);
$authenticatedServices = static function (Request $request) use (
    $authMiddleware,
    $getServices
): array {
    $authenticated = $authMiddleware->authenticate($request);
    return [$authenticated, $getServices()];
};

$router->get('/health', static function (Request $request): void {
    $databaseAvailable = false;
    $databaseMessage = 'Database connection was not tested.';

    if (PHP_SAPI !== 'cli') {
        try {
            if (ini_set('mysqlnd.net_read_timeout', '3') === false) {
                throw new RuntimeException('Unable to set the database health-check timeout.');
            }

            Database::connection()->query('SELECT 1');
            $databaseAvailable = true;
            $databaseMessage = 'Database connection successful.';
        } catch (Throwable $exception) {
            $databaseMessage = 'Database connection unavailable.';
        }
    }

    Response::success('Backend core is operational.', [
        'php_version' => PHP_VERSION,
        'api_version' => 'v1',
        'database' => [
            'configured' => true,
            'available' => $databaseAvailable,
            'message' => $databaseMessage,
        ],
    ]);
});

$router->get('/docs', static function (Request $request) use ($rootDirectory): void {
    $documentationPage = $rootDirectory
        . DIRECTORY_SEPARATOR . 'docs'
        . DIRECTORY_SEPARATOR . 'api'
        . DIRECTORY_SEPARATOR . 'index.html';
    if (!is_file($documentationPage)) {
        throw new RuntimeException('API documentation page is unavailable.');
    }

    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    readfile($documentationPage);
    exit;
});

$router->post('/auth/register', static function (Request $request) use ($getServices): void {
    $getServices()['authController']->register($request);
});

$router->post('/auth/login', static function (Request $request) use ($getServices): void {
    $getServices()['authController']->login($request);
});

$router->post('/auth/logout', static function (Request $request) use (
    $authenticatedServices,
    $authMiddleware
): void {
    [, $services] = $authenticatedServices($request);
    $services['authController']->logout($request, $authMiddleware);
});

$router->get('/users/me', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireAuthenticated($authenticated);
    $services['userController']->me($request, $authenticated);
});

$router->put('/users/me', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireAuthenticated($authenticated);
    $services['userController']->updateMe($request, $authenticated);
});

$router->get('/users', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    $services['userController']->listUsers($request);
});

$router->put('/users/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    $services['userController']->updateUser($request, $parameters);
});

$router->get('/places', static function (Request $request) use ($authenticatedServices): void {
    [, $services] = $authenticatedServices($request);
    $services['placeController']->list($request);
});

$router->get('/places/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [, $services] = $authenticatedServices($request);
    $services['placeController']->show($parameters);
});

$router->post('/places/images', static function (Request $request) use (
    $authenticatedServices,
    $rootDirectory
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    (new PlaceImageController($rootDirectory))->upload($_FILES['image'] ?? []);
});

$router->post('/places', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    $services['placeController']->create($request);
});

$router->put('/places/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    $services['placeController']->update($request, $parameters);
});

$router->delete('/places/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin']);
    $services['placeController']->delete($parameters);
});

$router->get('/tour-plans', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['tourPlanController']->list($request, $authenticated);
});

$router->post('/tour-plans', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin', 'Manager']);
    $services['tourPlanController']->create($request, $authenticated);
});

$router->get('/tour-plans/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['tourPlanController']->show($parameters, $authenticated);
});

$router->put('/tour-plans/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['tourPlanController']->update($request, $parameters, $authenticated);
});

$router->delete('/tour-plans/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['tourPlanController']->delete($parameters, $authenticated);
});

$router->post('/tour-plans/{id}/schedules', static function (
    Request $request,
    array $parameters
) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['scheduleController']->create($request, $parameters, $authenticated);
});

$router->get('/tour-plans/{id}/schedules', static function (
    Request $request,
    array $parameters
) use ($authenticatedServices): void {
    [, $services] = $authenticatedServices($request);
    $services['scheduleController']->list($request, $parameters);
});

$router->put('/schedules/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['scheduleController']->update($request, $parameters, $authenticated);
});

$router->delete('/schedules/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['scheduleController']->cancel($parameters, $authenticated);
});

$router->put('/schedules/{id}/guide', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['guideController']->assign($request, $parameters, $authenticated);
});

$router->get('/guides/me/schedules', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['guideController']->mySchedules($authenticated);
});

$router->get('/guides/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [, $services] = $authenticatedServices($request);
    $services['guideController']->publicProfile($parameters);
});

$router->post('/bookings', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Customer']);
    $services['bookingController']->create($request, $authenticated);
});

$router->get('/bookings', static function (Request $request) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Customer']);
    $services['bookingController']->list($request, $authenticated);
});

$router->get('/bookings/{id}', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Customer']);
    $services['bookingController']->show($parameters, $authenticated);
});

$router->put('/bookings/{id}/cancel', static function (Request $request, array $parameters) use (
    $authenticatedServices
): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Customer']);
    $services['bookingController']->cancel($parameters, $authenticated);
});

$router->get('/schedules/{id}/participants', static function (
    Request $request,
    array $parameters
) use ($authenticatedServices): void {
    [$authenticated, $services] = $authenticatedServices($request);
    $services['roleGuard']->requireOne($authenticated, ['Admin', 'Manager']);
    $services['participantController']->list($request, $parameters, $authenticated);
});
