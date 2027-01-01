<?php

declare(strict_types=1);

final class RoleGuard
{
    public function requireOne(array $user, array $allowedRoles): void
    {
        if (!isset($user['role']) || !in_array($user['role'], $allowedRoles, true)) {
            Response::error(403, 'Forbidden.', [
                ['field' => 'authorization', 'message' => 'The authenticated user lacks permission.'],
            ]);
        }
    }

    public function requireAuthenticated(array $user): void
    {
        $this->requireOne($user, ['Admin', 'Manager', 'Customer']);
    }
}
