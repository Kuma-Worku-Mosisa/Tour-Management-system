<?php

declare(strict_types=1);

final class AuthController
{
    public function __construct(private AuthService $auth)
    {
    }

    public function register(Request $request): never
    {
        $user = $this->auth->register($request->body());
        Response::success('Registration successful.', ['user' => $user], 201);
    }

    public function login(Request $request): never
    {
        $email = $request->body('email');
        $password = $request->body('password');
        if (!is_string($email) || !is_string($password)) {
            throw new InvalidArgumentException('Email and password are required.', 400);
        }
        $login = $this->auth->login($email, $password);
        Response::success('Login successful.', $login);
    }

    public function logout(Request $request, AuthMiddleware $middleware): never
    {
        $authenticated = $middleware->authenticate($request);
        $this->auth->logout($authenticated['_raw_token']);
        Response::success('Logout successful.', []);
    }
}
