<?php

declare(strict_types=1);

final class TourPlanController
{
    public function __construct(
        private PDO $pdo,
        private TourPlanRepository $repository,
        private TourPlanService $service
    ) {
    }

    public function create(Request $request, array $authenticated): never
    {
        if (!in_array($authenticated['role'], ['Admin', 'Manager'], true)) {
            throw new InvalidArgumentException('Forbidden.', 403);
        }
        $body = $this->service->validate($request->body());
        $places = $body['_places'];
        $this->pdo->beginTransaction();
        try {
            $id = $this->repository->create([
                'owner_id' => (int) $authenticated['id'],
                'title' => trim((string) $body['title']),
                'description' => $body['description'] ?? null,
                'itinerary_summary' => $body['itinerary_summary'] ?? null,
                'duration_days' => (int) $body['duration_days'],
                'price' => (string) $body['price'],
                'currency' => strtoupper((string) $body['currency']),
                'max_participants' => (int) $body['max_participants'],
                'inclusions' => array_key_exists('inclusions', $body) && $body['inclusions'] !== null
                    ? json_encode($body['inclusions'], JSON_UNESCAPED_UNICODE)
                    : null,
                'status' => $body['status'] ?? 'Draft',
            ]);
            $this->repository->replacePlaces($id, $places);
            $this->pdo->commit();
        } catch (Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        }
        Response::success('Tour plan created.', ['tour_plan' => $this->detail((int) $id)], 201);
    }

    public function list(Request $request, array $authenticated): never
    {
        $page = (int) $request->query('page', 1);
        $limit = (int) $request->query('limit', 20);
        if ($page < 1 || $limit < 1 || $limit > 100) {
            throw new InvalidArgumentException('Page and limit are invalid.', 400);
        }
        $filters = [
            'keyword' => trim((string) $request->query('keyword', $request->query('search', ''))),
            'country' => trim((string) $request->query('country', '')),
            'city' => trim((string) $request->query('city', '')),
            'min_price' => $request->query('min_price', ''),
            'max_price' => $request->query('max_price', ''),
            'duration' => $request->query('duration', ''),
            'departure_from' => trim((string) $request->query('departure_from', '')),
            'departure_to' => trim((string) $request->query('departure_to', '')),
            'status' => trim((string) $request->query('status', '')),
        ];
        foreach (['min_price', 'max_price'] as $field) {
            if ($filters[$field] !== '' && (!is_numeric($filters[$field]) || (float) $filters[$field] < 0)) {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is invalid.', 400);
            }
        }
        if ($filters['duration'] !== '' && (!ctype_digit((string) $filters['duration']) || (int) $filters['duration'] < 1)) {
            throw new InvalidArgumentException('Duration is invalid.', 400);
        }
        if ($filters['status'] !== '' && !in_array($filters['status'], ['Draft', 'Published'], true)) {
            throw new InvalidArgumentException('Status is invalid.', 400);
        }
        foreach (['departure_from', 'departure_to'] as $field) {
            if ($filters[$field] !== '' && (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $filters[$field]) === false) {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must use YYYY-MM-DD.', 400);
            }
        }
        $result = $this->repository->list($authenticated, $filters, $page, $limit);
        foreach ($result['items'] as &$plan) {
            $this->decodePlan($plan);
        }
        unset($plan);
        Response::success('Tour plans retrieved.', [
            'items' => $result['items'],
            'pagination' => ['page' => $page, 'limit' => $limit, 'total' => $result['total']],
        ]);
    }

    public function show(array $parameters, array $authenticated): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid tour plan id.', 400);
        }
        $plan = $this->repository->find((int) $id);
        if ($plan === null) {
            throw new InvalidArgumentException('Tour plan not found.', 404);
        }
        if ($authenticated['role'] === 'Customer' && $plan['status'] !== 'Published') {
            throw new InvalidArgumentException('Tour plan not found.', 404);
        }
        if ($authenticated['role'] === 'Manager' && (int) $plan['owner_id'] !== (int) $authenticated['id']) {
            throw new InvalidArgumentException('Forbidden.', 403);
        }
        Response::success('Tour plan retrieved.', ['tour_plan' => $this->detail((int) $id)]);
    }

    public function update(Request $request, array $parameters, array $authenticated): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid tour plan id.', 400);
        }
        $plan = $this->repository->find((int) $id);
        if ($plan === null) {
            throw new InvalidArgumentException('Tour plan not found.', 404);
        }
        $this->authorizeWrite($plan, $authenticated);
        $body = $this->service->validate($request->body(), true);
        $values = [];
        $allowedFields = [
            'title', 'description', 'itinerary_summary', 'duration_days', 'price', 'currency',
            'max_participants', 'status',
        ];
        foreach ($allowedFields as $field) {
            if (array_key_exists($field, $body)) {
                $values[$field] = $field === 'currency'
                    ? strtoupper((string) $body[$field])
                    : $body[$field];
            }
        }
        if (array_key_exists('inclusions', $body)) {
            $values['inclusions'] = $body['inclusions'] === null
                ? null
                : json_encode($body['inclusions'], JSON_UNESCAPED_UNICODE);
        }

        $this->pdo->beginTransaction();
        try {
            if ($values !== []) {
                $this->repository->update((int) $id, $values);
            }
            if (array_key_exists('places', $body) || array_key_exists('place_ids', $body)) {
                $this->repository->replacePlaces((int) $id, $body['_places']);
            }
            $this->pdo->commit();
        } catch (Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        }
        Response::success('Tour plan updated.', ['tour_plan' => $this->detail((int) $id)]);
    }

    public function delete(array $parameters, array $authenticated): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid tour plan id.', 400);
        }
        $plan = $this->repository->find((int) $id);
        if ($plan === null) {
            throw new InvalidArgumentException('Tour plan not found.', 404);
        }
        $this->authorizeWrite($plan, $authenticated);
        $this->pdo->beginTransaction();
        try {
            $lockedPlan = $this->repository->findForUpdate((int) $id);
            if ($lockedPlan === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Tour plan not found.', 404);
            }
            $this->authorizeWrite($lockedPlan, $authenticated);
            if ($this->repository->futureConfirmedBookingsForUpdate((int) $id)) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Tour plan cannot be deleted because future confirmed bookings exist.', 409);
            }
            $this->repository->delete((int) $id);
            $this->pdo->commit();
        } catch (InvalidArgumentException $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        } catch (PDOException $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw new InvalidArgumentException('Tour plan cannot be deleted because related records exist.', 409);
        }
        Response::success('Tour plan deleted.', []);
    }

    private function authorizeWrite(array $plan, array $authenticated): void
    {
        if ($authenticated['role'] === 'Admin') {
            return;
        }
        if ($authenticated['role'] === 'Manager'
            && (int) $plan['owner_id'] === (int) $authenticated['id']) {
            return;
        }
        throw new InvalidArgumentException('Forbidden.', 403);
    }

    private function detail(int $id): array
    {
        $plan = $this->repository->find($id);
        if ($plan === null) {
            return [];
        }
        $this->decodePlan($plan);
        $plan['places'] = $this->repository->places($id);

        $guideStatement = $this->pdo->prepare(
            'SELECT u.id, u.full_name, gp.languages, gp.experience_years,
                    gp.specialization, gp.biography
             FROM users u
             LEFT JOIN guide_profiles gp ON gp.user_id = u.id
             WHERE u.id = :id'
        );
        $guideStatement->execute(['id' => $plan['owner_id']]);
        $plan['guide'] = $guideStatement->fetch(PDO::FETCH_ASSOC) ?: null;
        $plan['schedules'] = $this->repository->schedules($id);
        $plan['available_seats'] = array_sum(
            array_map(
                static fn (array $schedule): int => $schedule['status'] === 'Scheduled'
                    ? (int) $schedule['available_seats']
                    : 0,
                $plan['schedules']
            )
        );
        return $plan;
    }

    private function decodePlan(array &$plan): void
    {
        if ($plan['inclusions'] !== null) {
            $decoded = json_decode((string) $plan['inclusions'], true);
            $plan['inclusions'] = is_array($decoded) ? $decoded : [];
        }
    }
}
