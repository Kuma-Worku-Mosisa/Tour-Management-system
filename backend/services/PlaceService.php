<?php

declare(strict_types=1);

final class PlaceService
{
    public function __construct(private PlaceRepository $places)
    {
    }

    public function validate(array $body, bool $partial = false): array
    {
        $allowed = ['name', 'country', 'city', 'category', 'short_description', 'description', 'image_url'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }
        $required = ['name', 'country', 'city', 'category'];
        if (!$partial) {
            foreach ($required as $field) {
                if (!array_key_exists($field, $body) || $body[$field] === null
                    || (!is_string($body[$field]) || trim($body[$field]) === '')) {
                    throw new InvalidArgumentException(ucfirst($field) . ' is required.', 400);
                }
            }
        }
        $limits = [
            'name' => 150,
            'country' => 100,
            'city' => 100,
            'category' => 100,
            'short_description' => 500,
            'image_url' => 1000,
        ];
        foreach ($limits as $field => $limit) {
            if (array_key_exists($field, $body)) {
                if (!is_string($body[$field])) {
                    throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a string.', 400);
                }
                if (strlen(trim($body[$field])) > $limit) {
                    throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . " must not exceed {$limit} characters.", 400);
                }
            }
        }
        foreach (['short_description', 'description', 'image_url'] as $field) {
            if (array_key_exists($field, $body) && $body[$field] !== null && !is_string($body[$field])) {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a string or null.', 400);
            }
        }
        foreach ($required as $field) {
            if (array_key_exists($field, $body) && is_string($body[$field])) {
                $body[$field] = trim($body[$field]);
            }
        }
        return $body;
    }
}
