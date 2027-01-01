<?php

declare(strict_types=1);

final class ScheduleService
{
    public function validateDateRange(mixed $start, mixed $end): array
    {
        if (!is_string($start) || !is_string($end)) {
            throw new InvalidArgumentException('Start and end date/time are required.', 400);
        }
        $startTime = strtotime($start);
        $endTime = strtotime($end);
        if ($startTime === false || $endTime === false) {
            throw new InvalidArgumentException('Start and end date/time are invalid.', 400);
        }
        if ($endTime <= $startTime) {
            throw new InvalidArgumentException('End date/time must be after start date/time.', 400);
        }
        return [
            'start' => date('Y-m-d H:i:s', $startTime),
            'end' => date('Y-m-d H:i:s', $endTime),
        ];
    }

    public function validateCreate(array $body, int $defaultSeats): array
    {
        $allowed = ['start_datetime', 'end_datetime', 'meeting_point', 'total_seats', 'guide_id'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }
        foreach (['start_datetime', 'end_datetime', 'meeting_point'] as $field) {
            if (!array_key_exists($field, $body) || $body[$field] === null || $body[$field] === '') {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is required.', 400);
            }
        }
        $range = $this->validateDateRange($body['start_datetime'], $body['end_datetime']);
        $this->stringField('meeting_point', $body['meeting_point'], 1, 255);

        $seats = array_key_exists('total_seats', $body) ? $body['total_seats'] : $defaultSeats;
        $seats = $this->positiveInteger('total_seats', $seats);
        $guideId = array_key_exists('guide_id', $body) ? $this->positiveInteger('guide_id', $body['guide_id']) : null;
        return [
            'start_datetime' => $range['start'],
            'end_datetime' => $range['end'],
            'meeting_point' => trim((string) $body['meeting_point']),
            'total_seats' => $seats,
            'guide_id' => $guideId,
        ];
    }

    public function validateUpdate(array $body): array
    {
        $allowed = ['start_datetime', 'end_datetime', 'meeting_point', 'total_seats'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }
        $validated = [];
        if (array_key_exists('start_datetime', $body) || array_key_exists('end_datetime', $body)) {
            if (!array_key_exists('start_datetime', $body) || !array_key_exists('end_datetime', $body)) {
                throw new InvalidArgumentException('Start and end date/time must be provided together.', 400);
            }
            $range = $this->validateDateRange($body['start_datetime'], $body['end_datetime']);
            $validated['start_datetime'] = $range['start'];
            $validated['end_datetime'] = $range['end'];
        }
        if (array_key_exists('meeting_point', $body)) {
            $this->stringField('meeting_point', $body['meeting_point'], 1, 255);
            $validated['meeting_point'] = trim((string) $body['meeting_point']);
        }
        if (array_key_exists('total_seats', $body)) {
            $validated['total_seats'] = $this->positiveInteger('total_seats', $body['total_seats']);
        }
        if ($validated === []) {
            throw new InvalidArgumentException('At least one schedule field is required.', 400);
        }
        return $validated;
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
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a positive integer.', 400);
        }
        if ($integer < 1) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be at least 1.', 400);
        }
        return $integer;
    }
}
