<?php

declare(strict_types=1);

final class TourPlanService
{
    public function __construct(private TourPlanRepository $plans)
    {
    }

    public function validate(array $body, bool $partial = false): array
    {
        $allowed = [
            'title', 'description', 'itinerary_summary', 'places', 'place_ids',
            'duration_days', 'price', 'currency', 'max_participants', 'inclusions', 'status',
        ];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }

        $required = [
            'title', 'duration_days', 'price', 'currency', 'max_participants', 'status',
        ];
        if (!$partial) {
            foreach ($required as $field) {
                if (!array_key_exists($field, $body) || $body[$field] === null || $body[$field] === '') {
                    throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is required.', 400);
                }
            }
            if (!array_key_exists('places', $body) && !array_key_exists('place_ids', $body)) {
                throw new InvalidArgumentException('One or more ordered places are required.', 400);
            }
        }

        if (array_key_exists('title', $body)) {
            $this->stringField('title', $body['title'], 1, 200);
        }
        foreach (['description', 'itinerary_summary'] as $field) {
            if (array_key_exists($field, $body) && $body[$field] !== null) {
                $this->stringField($field, $body[$field], 0, 10000);
            }
        }
        if (array_key_exists('currency', $body)) {
            $this->stringField('currency', $body['currency'], 3, 3);
        }
        if (array_key_exists('duration_days', $body)) {
            $duration = $this->positiveInteger('duration_days', $body['duration_days']);
        }
        if (array_key_exists('price', $body)) {
            if (!is_int($body['price']) && !is_float($body['price'])
                && !(is_string($body['price']) && preg_match('/^(0|[1-9]\d*)(\.\d{1,2})?$/', $body['price']) === 1)) {
                throw new InvalidArgumentException('Price must be a non-negative number.', 400);
            }
            if ((float) $body['price'] < 0) {
                throw new InvalidArgumentException('Price cannot be negative.', 400);
            }
        }
        if (array_key_exists('max_participants', $body)) {
            $this->positiveInteger('max_participants', $body['max_participants']);
        }
        if (array_key_exists('status', $body) && !in_array($body['status'], ['Draft', 'Published'], true)) {
            throw new InvalidArgumentException('Status must be Draft or Published.', 400);
        }
        if (array_key_exists('inclusions', $body) && !is_array($body['inclusions']) && $body['inclusions'] !== null) {
            throw new InvalidArgumentException('Inclusions must be an array or null.', 400);
        }

        $body['_places'] = $this->parsePlaces($body);
        if (!$partial && $body['_places'] === []) {
            throw new InvalidArgumentException('One or more ordered places are required.', 400);
        }
        return $body;
    }

    private function parsePlaces(array $body): array
    {
        if (array_key_exists('places', $body) && array_key_exists('place_ids', $body)) {
            throw new InvalidArgumentException('Provide places or place_ids, not both.', 400);
        }
        $parsed = [];
        if (array_key_exists('places', $body)) {
            if (!is_array($body['places']) || $body['places'] === []) {
                return [];
            }
            foreach ($body['places'] as $index => $place) {
                if (is_int($place) || (is_string($place) && ctype_digit($place))) {
                    $id = (int) $place;
                    $order = $index + 1;
                } elseif (is_array($place) && array_key_exists('id', $place)) {
                    $id = $place['id'];
                    $order = array_key_exists('visit_order', $place) ? $place['visit_order'] : $index + 1;
                } else {
                    throw new InvalidArgumentException('Places must contain place ids.', 400);
                }
                $parsed[] = ['id' => $this->positiveInteger('place id', $id), 'visit_order' => $this->positiveInteger('visit_order', $order)];
            }
        } elseif (array_key_exists('place_ids', $body)) {
            if (!is_array($body['place_ids']) || $body['place_ids'] === []) {
                return [];
            }
            foreach ($body['place_ids'] as $index => $id) {
                $parsed[] = ['id' => $this->positiveInteger('place id', $id), 'visit_order' => $index + 1];
            }
        }
        $ids = array_column($parsed, 'id');
        $orders = array_column($parsed, 'visit_order');
        if (count($ids) !== count(array_unique($ids))) {
            throw new InvalidArgumentException('Duplicate place associations are not allowed.', 400);
        }
        if (count($orders) !== count(array_unique($orders))) {
            throw new InvalidArgumentException('Duplicate visit orders are not allowed.', 400);
        }
        if ($parsed !== []) {
            $sortedOrders = $orders;
            sort($sortedOrders, SORT_NUMERIC);
            if ($sortedOrders !== range(1, count($parsed))) {
                throw new InvalidArgumentException('Visit order values must be consecutive starting at 1.', 400);
            }
        }
        foreach ($parsed as $place) {
            if (!$this->plans->placeExists($place['id'])) {
                throw new InvalidArgumentException('Place not found: ' . $place['id'], 404);
            }
        }
        return $parsed;
    }

    private function stringField(string $field, mixed $value, int $min, int $max): void
    {
        if (!is_string($value)) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a string.', 400);
        }
        $length = strlen(trim($value));
        if ($length < $min || $length > $max) {
            throw new InvalidArgumentException(
                ucfirst(str_replace('_', ' ', $field)) . " must be between {$min} and {$max} characters.",
                400
            );
        }
    }

    private function positiveInteger(string $field, mixed $value): int
    {
        if (is_int($value)) {
            $integer = $value;
        } elseif (is_string($value) && preg_match('/^(0|[1-9]\d*)$/', $value) === 1) {
            $integer = (int) $value;
        } else {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a valid integer.', 400);
        }
        if ($integer < 1) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be at least 1.', 400);
        }
        return $integer;
    }
}
