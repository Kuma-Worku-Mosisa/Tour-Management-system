<?php

declare(strict_types=1);

final class Request
{
    private string $method; 
    private string $path;
    private array $query;
    private array $headers;
    private array $body;

    private function __construct(string $method, string $path, array $query, array $headers, array $body)
    {
        $this->method = strtoupper($method);
        $this->path = '/' . trim($path, '/');
        $this->query = $query;
        $this->headers = $headers;
        $this->body = $body;
    }

    public static function fromGlobals(): self
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $uri = $_SERVER['REQUEST_URI'] ?? '/';
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';

        $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
        $baseDirectory = $scriptName !== ''
            ? str_replace('/index.php', '', $scriptName)
            : '';
        if ($baseDirectory !== '' && str_starts_with($path, $baseDirectory)) {
            $path = substr($path, strlen($baseDirectory));
        }

        $headers = [];
        if (function_exists('getallheaders')) {
            foreach (getallheaders() ?: [] as $name => $value) {
                $headers[strtolower((string) $name)] = (string) $value;
            }
        }
        foreach ($_SERVER as $name => $value) {
            if (str_starts_with($name, 'HTTP_')) {
                $headerName = strtolower(str_replace('_', '-', substr($name, 5)));
                $headers[$headerName] = (string) $value;
            }
        }

        $body = [];
        $contentType = $headers['content-type'] ?? '';
        if (str_contains(strtolower($contentType), 'application/json')) {
            $rawBody = file_get_contents('php://input');
            if ($rawBody !== false && trim($rawBody) !== '') {
                try {
                    $decoded = json_decode($rawBody, true, 512, JSON_THROW_ON_ERROR);
                    if (!is_array($decoded)) {
                        throw new InvalidArgumentException('JSON request body must contain an object or array.');
                    }
                    $body = $decoded;
                } catch (JsonException $exception) {
                    throw new InvalidArgumentException('Invalid JSON request body: ' . $exception->getMessage(), 400);
                }
            }
        } elseif (in_array(strtoupper($method), ['POST', 'PUT', 'PATCH'], true)) {
            $body = $_POST;
        }

        return new self($method, $path, $_GET, $headers, $body);
    }

    public function method(): string
    {
        return $this->method;
    }

    public function path(): string
    {
        return $this->path;
    }

    public function query(string $name = null, mixed $default = null): mixed
    {
        if ($name === null) {
            return $this->query;
        }
        return array_key_exists($name, $this->query) ? $this->query[$name] : $default;
    }

    public function body(string $name = null, mixed $default = null): mixed
    {
        if ($name === null) {
            return $this->body;
        }
        return array_key_exists($name, $this->body) ? $this->body[$name] : $default;
    }

    public function header(string $name, mixed $default = null): mixed
    {
        $name = strtolower(trim($name));
        return array_key_exists($name, $this->headers) ? $this->headers[$name] : $default;
    }

    public function bearerToken(): ?string
    {
        $authorization = $this->header('authorization');
        if (!is_string($authorization)) {
            return null;
        }
        if (!preg_match('/^Bearer\s+(.+)$/i', trim($authorization), $matches)) {
            return null;
        }
        return trim($matches[1]);
    }
}
