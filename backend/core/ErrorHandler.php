<?php

declare(strict_types=1);

final class ValidationException extends RuntimeException
{
    public function __construct(private array $validationErrors)
    {
        parent::__construct('Validation failed.', 400);
    }

    public function validationErrors(): array
    {
        return $this->validationErrors;
    }
}

final class ErrorHandler
{
    public function __construct(private Logger $logger)
    {
    }

    public function register(): void
    {
        set_exception_handler([$this, 'handleException']);
        set_error_handler([$this, 'handleError']);
    }

    public function handleError(
        int $severity,
        string $message,
        string $file,
        int $line
    ): bool {
        if (!(error_reporting() & $severity)) {
            return false;
        }
        throw new ErrorException($message, 0, $severity, $file, $line);
    }

    public function handleException(Throwable $exception): never
    {
        $statusCode = $exception instanceof InvalidArgumentException
            ? (int) $exception->getCode()
            : 500;
        if ($statusCode < 400 || $statusCode > 599) {
            $statusCode = 500;
        }

        $errors = [];
        if ($exception instanceof ValidationException) {
            $errors = $exception->validationErrors();
        } elseif ($exception instanceof InvalidArgumentException) {
            $errors[] = [
                'field' => 'body',
                'message' => $exception->getMessage(),
            ];
            if ($statusCode < 400 || $statusCode > 599) {
                $statusCode = 400;
            }
        }

        $this->logger->error('Unhandled application exception', [
            'class' => $exception::class,
            'message' => $exception->getMessage(),
            'file' => $exception->getFile(),
            'line' => $exception->getLine(),
        ]);

        $isProduction = (getenv('APP_ENV') ?: 'development') === 'production';
        $message = $statusCode === 500
            ? 'An internal server error occurred.'
            : $exception->getMessage();
        if ($statusCode === 500 && !$isProduction) {
            $message = 'An internal server error occurred: ' . $exception->getMessage();
        }

        Response::error($statusCode, $message, $errors);
    }
}
