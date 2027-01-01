<?php

declare(strict_types=1);

final class TokenService
{
    private const TTL_MINUTES = 60;

    public function createRawToken(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }

    public function hashToken(string $rawToken): string
    {
        return hash('sha256', $rawToken);
    }

    public function expiry(): string
    {
        return (new DateTimeImmutable('+60 minutes'))->format('Y-m-d H:i:s');
    }
}
