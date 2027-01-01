<?php

declare(strict_types=1);

final class Validator
{
    private array $errors = [];

    public function required(array $data, array $fields): self
    {
        foreach ($fields as $field) {
            if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
                $this->errors[] = [
                    'field' => $field,
                    'message' => ucfirst(str_replace('_', ' ', $field)) . ' is required.',
                ];
            }
        }
        return $this;
    }

    public function string(string $field, mixed $value, int $min = 0, ?int $max = null): self
    {
        if ($value === null) {
            return $this;
        }
        if (!is_string($value)) {
            $this->errors[] = ['field' => $field, 'message' => 'Must be a string.'];
            return $this;
        }
        $length = function_exists('mb_strlen')
            ? mb_strlen(trim($value), 'UTF-8')
            : strlen(trim($value));
        if ($length < $min) {
            $this->errors[] = ['field' => $field, 'message' => "Must be at least {$min} characters."];
        }
        if ($max !== null && $length > $max) {
            $this->errors[] = ['field' => $field, 'message' => "Must not exceed {$max} characters."];
        }
        return $this;
    }

    public function integer(string $field, mixed $value, ?int $min = null, ?int $max = null): self
    {
        if ($value === null) {
            return $this;
        }
        if (!is_int($value) && !(is_string($value) && preg_match('/^-?\d+$/', $value))) {
            $this->errors[] = ['field' => $field, 'message' => 'Must be an integer.'];
            return $this;
        }
        $integer = (int) $value;
        if ($min !== null && $integer < $min) {
            $this->errors[] = ['field' => $field, 'message' => "Must be at least {$min}."];
        }
        if ($max !== null && $integer > $max) {
            $this->errors[] = ['field' => $field, 'message' => "Must not exceed {$max}."];
        }
        return $this;
    }

    public function email(string $field, mixed $value): self
    {
        if ($value === null || $value === '') {
            return $this;
        }
        if (!is_string($value) || filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
            $this->errors[] = ['field' => $field, 'message' => 'Must be a valid email address.'];
        }
        return $this;
    }

    public function arrayField(string $field, mixed $value, ?int $min = null, ?int $max = null): self
    {
        if ($value === null) {
            return $this;
        }
        if (!is_array($value)) {
            $this->errors[] = ['field' => $field, 'message' => 'Must be an array.'];
            return $this;
        }
        if ($min !== null && count($value) < $min) {
            $this->errors[] = ['field' => $field, 'message' => "Must contain at least {$min} item(s)."];
        }
        if ($max !== null && count($value) > $max) {
            $this->errors[] = ['field' => $field, 'message' => "Must contain no more than {$max} item(s)."];
        }
        return $this;
    }

    public function pagination(mixed $page, mixed $limit): self
    {
        $this->integer('page', $page, 1);
        $this->integer('limit', $limit, 1, 100);
        return $this;
    }

    public function succeeds(): bool
    {
        return $this->errors === [];
    }

    public function errors(): array
    {
        return $this->errors;
    }

    public function throwIfInvalid(): void
    {
        if (!$this->succeeds()) {
            throw new ValidationException($this->errors());
        }
    }
}
