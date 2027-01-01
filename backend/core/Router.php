<?php

declare(strict_types=1);

final class Router
{
    private array $routes = [];

    public function add(string $method, string $pattern, callable $handler): void
    {
        $this->routes[strtoupper($method)][] = [
            'pattern' => $this->compilePattern($pattern),
            'handler' => $handler,
        ];
    }

    public function get(string $pattern, callable $handler): void
    {
        $this->add('GET', $pattern, $handler);
    }

    public function post(string $pattern, callable $handler): void
    {
        $this->add('POST', $pattern, $handler);
    }

    public function put(string $pattern, callable $handler): void
    {
        $this->add('PUT', $pattern, $handler);
    }

    public function delete(string $pattern, callable $handler): void
    {
        $this->add('DELETE', $pattern, $handler);
    }

    private function compilePattern(string $pattern): string
    {
        $segments = array_filter(explode('/', trim($pattern, '/')), static fn (string $segment): bool => $segment !== '');
        $regex = '/api/v1';

        foreach ($segments as $segment) {
            $regex .= '/';
            if (preg_match('/^\{([A-Za-z_][A-Za-z0-9_]*)\}$/', $segment, $matches)) {
                $regex .= '(?P<' . $matches[1] . '>[^/]+)';
            } else {
                $regex .= preg_quote($segment, '#');
            }
        }

        return '#^' . $regex . '/?$#';
    }

    public function dispatch(Request $request): never
    {
        $method = $request->method();
        $path = $request->path();
        $allowed = [];

        foreach ($this->routes as $routeMethod => $routes) {
            foreach ($routes as $route) {
                if (!preg_match($route['pattern'], $path, $matches)) {
                    continue;
                }
                $allowed[] = $routeMethod;
                if ($routeMethod !== $method) {
                    continue;
                }

                $parameters = array_filter(
                    $matches,
                    static fn (string|int $key): bool => is_string($key),
                    ARRAY_FILTER_USE_KEY
                );
                call_user_func($route['handler'], $request, $parameters);
                Response::error(500, 'Route handler did not return a response.');
            }
        }

        if ($allowed !== []) {
            Response::methodNotAllowed(array_values(array_unique($allowed)));
        }

        Response::notFound();
    }
}
