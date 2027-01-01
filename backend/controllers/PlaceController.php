<?php

declare(strict_types=1);

final class PlaceController
{
    public function __construct(private PlaceRepository $repository, private PlaceService $service)
    {
    }

    public function list(Request $request): never
    {
        $page = (int) ($request->query('page', 1));
        $limit = (int) ($request->query('limit', 20));
        if ($page < 1 || $limit < 1 || $limit > 100) {
            throw new InvalidArgumentException('Page and limit are invalid.', 400);
        }
        $result = $this->repository->list([
            'country' => trim((string) $request->query('country', '')),
            'city' => trim((string) $request->query('city', '')),
            'category' => trim((string) $request->query('category', '')),
            'keyword' => trim((string) $request->query('keyword', $request->query('search', ''))),
        ], $page, $limit);
        Response::success('Places retrieved.', [
            'items' => $result['items'],
            'pagination' => [
                'page' => $page,
                'limit' => $limit,
                'total' => $result['total'],
            ],
        ]);
    }

    public function show(array $parameters): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid place id.', 400);
        }
        $place = $this->repository->find((int) $id);
        if ($place === null) {
            throw new InvalidArgumentException('Place not found.', 404);
        }
        Response::success('Place retrieved.', ['place' => $place]);
    }

    public function create(Request $request): never
    {
        $body = $this->service->validate($request->body());
        $values = $this->databaseValues($body);
        $id = $this->repository->create($values);
        Response::success('Place created.', ['place' => $this->repository->find($id)], 201);
    }

    public function update(Request $request, array $parameters): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid place id.', 400);
        }
        $existing = $this->repository->find((int) $id);
        if ($existing === null) {
            throw new InvalidArgumentException('Place not found.', 404);
        }
        $body = $this->service->validate($request->body(), true);
        $merged = array_merge([
            'name' => $existing['name'],
            'country' => $existing['country'],
            'city' => $existing['city'],
            'category' => $existing['category'],
            'short_description' => $existing['short_description'],
            'description' => $existing['description'],
            'image_url' => $existing['image_url'],
        ], $body);
        $this->repository->update((int) $id, $this->databaseValues($merged));
        Response::success('Place updated.', ['place' => $this->repository->find((int) $id)]);
    }

    public function delete(array $parameters): never
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || (int) $id < 1) {
            throw new InvalidArgumentException('Invalid place id.', 400);
        }
        $this->repository->deleteSafely((int) $id);
        Response::success('Place deleted.', []);
    }

    private function databaseValues(array $body): array
    {
        return [
            'name' => $body['name'],
            'country' => $body['country'],
            'city' => $body['city'],
            'category' => $body['category'],
            'short_description' => $body['short_description'] ?? null,
            'description' => $body['description'] ?? null,
            'image_url' => $body['image_url'] ?? null,
        ];
    }
}
