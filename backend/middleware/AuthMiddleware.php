<?php

declare(strict_types=1);

final class AuthMiddleware
{
    private ?AuthService $auth = null;
    private ?Closure $authFactory = null;

    public function __construct(AuthService|Closure $auth)
    {
        if ($auth instanceof AuthService) {
            $this->auth = $auth;
        } else {
            $this->authFactory = $auth;
        }
    }

    public function authenticate(Request $request): array
    {
        $token = $request->bearerToken();
        if ($token === null || $token === '') {
            throw new InvalidArgumentException('Missing, invalid, expired, or revoked token.', 401);
        }
        $auth = $this->auth;
        if ($auth === null) {
            $factory = $this->authFactory;
            $auth = $factory();
            if (!$auth instanceof AuthService) {
                throw new LogicException('Authentication service factory returned an invalid service.');
            }
            $this->auth = $auth;
        }
        $authenticated = $auth->authenticateRawToken($token);
        return [
            'id' => (int) $authenticated['user_id'],
            'full_name' => $authenticated['full_name'],
            'email' => $authenticated['email'],
            'phone' => $authenticated['phone'],
            'country' => $authenticated['country'],
            'role' => $authenticated['role'],
            'status' => $authenticated['status'],
            '_raw_token' => $token,
        ];
    }
}
