<?php

declare(strict_types=1);

final class PlaceRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function list(array $filters, int $page, int $limit): array
    {
        $where = [];
        $parameters = [];
        if (($filters['country'] ?? '') !== '') {
            $where[] = 'country = :country';
            $parameters['country'] = $filters['country'];
        }
        if (($filters['city'] ?? '') !== '') {
            $where[] = 'city = :city';
            $parameters['city'] = $filters['city'];
        }
        if (($filters['category'] ?? '') !== '') {
            $where[] = 'category = :category';
            $parameters['category'] = $filters['category'];
        }
        if (($filters['keyword'] ?? '') !== '') {
            $where[] = '(name LIKE :keyword_name OR description LIKE :keyword_description)';
            $parameters['keyword_name'] = '%' . $filters['keyword'] . '%';
            $parameters['keyword_description'] = '%' . $filters['keyword'] . '%';
        }

        $sql = 'SELECT * FROM places';
        if ($where !== []) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $countStatement = $this->pdo->prepare(
            'SELECT COUNT(*) FROM places' . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where))
        );
        $countStatement->execute($parameters);
        $total = (int) $countStatement->fetchColumn();

        $sql .= ' ORDER BY id ASC LIMIT :limit OFFSET :offset';
        $statement = $this->pdo->prepare($sql);
        foreach ($parameters as $key => $value) {
            $statement->bindValue(':' . $key, $value);
        }
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
        $statement->execute();
        return ['items' => $statement->fetchAll(PDO::FETCH_ASSOC), 'total' => $total];
    }

    public function find(int $id): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM places WHERE id = :id');
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findForUpdate(int $id): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM places WHERE id = :id FOR UPDATE');
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function create(array $values): int
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO places (name, country, city, category, short_description, description, image_url)
             VALUES (:name, :country, :city, :category, :short_description, :description, :image_url)'
        );
        $statement->execute($values);
        return (int) $this->pdo->lastInsertId();
    }

    public function update(int $id, array $values): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE places SET name = :name, country = :country, city = :city, category = :category,
             short_description = :short_description, description = :description, image_url = :image_url
             WHERE id = :id'
        );
        $values['id'] = $id;
        $statement->execute($values);
    }

    public function delete(int $id): void
    {
        $statement = $this->pdo->prepare('DELETE FROM places WHERE id = :id');
        $statement->execute(['id' => $id]);
    }

    public function isReferencedByPlan(int $id): bool
    {
        $statement = $this->pdo->prepare(
            'SELECT COUNT(*) FROM tour_plan_places WHERE place_id = :id'
        );
        $statement->execute(['id' => $id]);
        return (int) $statement->fetchColumn() > 0;
    }

    public function isReferencedByPlanForUpdate(int $id): bool
    {
        $statement = $this->pdo->prepare(
            'SELECT tour_plan_id FROM tour_plan_places WHERE place_id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $id]);
        return $statement->fetchColumn() !== false;
    }

    public function deleteSafely(int $id): void
    {
        $this->pdo->beginTransaction();
        try {
            $planIdsStatement = $this->pdo->prepare(
                'SELECT DISTINCT tour_plan_id FROM tour_plan_places WHERE place_id = :id ORDER BY tour_plan_id'
            );
            $planIdsStatement->execute(['id' => $id]);
            $planIds = $planIdsStatement->fetchAll(PDO::FETCH_COLUMN);
            if ($planIds !== []) {
                $planPlaceholders = implode(',', array_fill(0, count($planIds), '?'));
                $plans = $this->pdo->prepare(
                    'SELECT id FROM tour_plans WHERE id IN (' . $planPlaceholders . ') ORDER BY id FOR UPDATE'
                );
                $plans->execute($planIds);
                if (count($plans->fetchAll(PDO::FETCH_COLUMN)) !== count($planIds)) {
                    throw new InvalidArgumentException('Place cannot be deleted because it is used by a tour plan.', 409);
                }
            }

            if ($this->findForUpdate($id) === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Place not found.', 404);
            }
            if ($this->isReferencedByPlanForUpdate($id)) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Place cannot be deleted because it is used by a tour plan.', 409);
            }
            $this->delete($id);
            $this->pdo->commit();
        } catch (InvalidArgumentException $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        } catch (Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw new InvalidArgumentException('Place cannot be deleted.', 409);
        }
    }
}
