<?php

declare(strict_types=1);

final class Response
{
    public static function json(
        int $statusCode,
        string $status,
        string $message,
        mixed $data = [],
        array $errors = []
    ): never {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');

        $payload = [
            'status' => $status,
            'message' => $message,
            'data' => $data,
            'errors' => $errors,
        ];

        echo json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION
        );
        exit;
    }

    public static function success(
        string $message,
        mixed $data = [],
        int $statusCode = 200,
        array $errors = []
    ): never {
        self::json($statusCode, 'success', $message, $data, $errors);
    }

    public static function error(
        int $statusCode,
        string $message,
        array $errors = [],
        mixed $data = []
    ): never {
        self::json($statusCode, 'error', $message, $data, $errors);
    }

    public static function notFound(string $message = 'Endpoint not found.', array $errors = []): never
    {
        self::error(404, $message, $errors);
    }

    public static function methodNotAllowed(array $allowedMethods = []): never
    {
        if ($allowedMethods !== []) {
            header('Allow: ' . implode(', ', $allowedMethods));
        }
        self::error(405, 'Method not allowed.', [
            ['field' => 'method', 'message' => 'The HTTP method is not allowed for this endpoint.'],
        ]);
    }
}
