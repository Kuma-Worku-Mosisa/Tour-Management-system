<?php

declare(strict_types=1);

final class TourPlanRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function create(array $values): int
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO tour_plans
             (owner_id, title, description, itinerary_summary, duration_days, price, currency,
              max_participants, inclusions, status)
             VALUES (:owner_id, :title, :description, :itinerary_summary, :duration_days, :price,
             :currency, :max_participants, :inclusions, :status)'
        );
        $statement->execute($values);
        return (int) $this->pdo->lastInsertId();
    }

    public function update(int $id, array $values): void
    {
        $fields = [];
        $parameters = ['id' => $id];
        foreach ($values as $key => $value) {
            $fields[] = $key . ' = :' . $key;
            $parameters[$key] = $value;
        }
        $statement = $this->pdo->prepare(
            'UPDATE tour_plans SET ' . implode(', ', $fields) . ' WHERE id = :id'
        );
        $statement->execute($parameters);
    }

    public function find(int $id): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM tour_plans WHERE id = :id');
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findForUpdate(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT * FROM tour_plans WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function places(int $planId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT p.*, tpp.visit_order
             FROM tour_plan_places tpp
             INNER JOIN places p ON p.id = tpp.place_id
             WHERE tpp.tour_plan_id = :id
             ORDER BY tpp.visit_order ASC'
        );
        $statement->execute(['id' => $planId]);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function replacePlaces(int $planId, array $places): void
    {
        $plan = $this->pdo->prepare('SELECT id FROM tour_plans WHERE id = :id FOR UPDATE');
        $plan->execute(['id' => $planId]);
        if ($plan->fetchColumn() === false) {
            throw new InvalidArgumentException('Tour plan not found.', 404);
        }

        $placeIds = array_map(static fn (array $place): int => (int) $place['id'], $places);
        sort($placeIds, SORT_NUMERIC);
        if ($placeIds !== []) {
            $placePlaceholders = implode(',', array_fill(0, count($placeIds), '?'));
            $placeRows = $this->pdo->prepare(
                'SELECT id FROM places WHERE id IN (' . $placePlaceholders . ') ORDER BY id FOR UPDATE'
            );
            $placeRows->execute($placeIds);
            if (count($placeRows->fetchAll(PDO::FETCH_COLUMN)) !== count(array_unique($placeIds))) {
                throw new InvalidArgumentException('Place not found.', 404);
            }
        }

        $delete = $this->pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id');
        $delete->execute(['id' => $planId]);
        $insert = $this->pdo->prepare(
            'INSERT INTO tour_plan_places (tour_plan_id, place_id, visit_order)
             VALUES (:plan_id, :place_id, :visit_order)'
        );
        foreach ($places as $place) {
            $insert->execute([
                'plan_id' => $planId,
                'place_id' => $place['id'],
                'visit_order' => $place['visit_order'],
            ]);
        }
    }

    public function placeExists(int $id): bool
    {
        $statement = $this->pdo->prepare('SELECT COUNT(*) FROM places WHERE id = :id');
        $statement->execute(['id' => $id]);
        return (int) $statement->fetchColumn() > 0;
    }

    public function list(array $user, array $filters, int $page, int $limit): array
    {
        $where = [];
        $parameters = [];
        if ($user['role'] === 'Customer') {
            $where[] = "tp.status = 'Published'";
        } elseif ($user['role'] === 'Manager') {
            $where[] = 'tp.owner_id = :owner_id';
            $parameters['owner_id'] = (int) $user['id'];
        }
        if (($filters['status'] ?? '') !== '' && $user['role'] !== 'Customer') {
            $where[] = 'tp.status = :status';
            $parameters['status'] = $filters['status'];
        }
        if (($filters['keyword'] ?? '') !== '') {
            $where[] = '(tp.title LIKE :keyword_title OR tp.description LIKE :keyword_description OR tp.itinerary_summary LIKE :keyword_itinerary)';
            $parameters['keyword_title'] = '%' . $filters['keyword'] . '%';
            $parameters['keyword_description'] = '%' . $filters['keyword'] . '%';
            $parameters['keyword_itinerary'] = '%' . $filters['keyword'] . '%';
        }
        if (($filters['country'] ?? '') !== '' || ($filters['city'] ?? '') !== '') {
            $where[] = 'EXISTS (
                SELECT 1 FROM tour_plan_places tpp
                INNER JOIN places p ON p.id = tpp.place_id
                WHERE tpp.tour_plan_id = tp.id'
                . (($filters['country'] ?? '') !== '' ? ' AND p.country = :country' : '')
                . (($filters['city'] ?? '') !== '' ? ' AND p.city = :city' : '')
                . ')';
            if (($filters['country'] ?? '') !== '') {
                $parameters['country'] = $filters['country'];
            }
            if (($filters['city'] ?? '') !== '') {
                $parameters['city'] = $filters['city'];
            }
        }
        if (($filters['min_price'] ?? '') !== '') {
            $where[] = 'tp.price >= :min_price';
            $parameters['min_price'] = $filters['min_price'];
        }
        if (($filters['max_price'] ?? '') !== '') {
            $where[] = 'tp.price <= :max_price';
            $parameters['max_price'] = $filters['max_price'];
        }
        if (($filters['duration'] ?? '') !== '') {
            $where[] = 'tp.duration_days = :duration';
            $parameters['duration'] = $filters['duration'];
        }
        if (($filters['departure_from'] ?? '') !== '') {
            $where[] = 'EXISTS (SELECT 1 FROM schedules s WHERE s.tour_plan_id = tp.id AND s.start_datetime >= :departure_from)';
            $parameters['departure_from'] = $filters['departure_from'] . ' 00:00:00';
        }
        if (($filters['departure_to'] ?? '') !== '') {
            $where[] = 'EXISTS (SELECT 1 FROM schedules s WHERE s.tour_plan_id = tp.id AND s.start_datetime <= :departure_to)';
            $parameters['departure_to'] = $filters['departure_to'] . ' 23:59:59';
        }

        $base = 'FROM tour_plans tp';
        $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
        $count = $this->pdo->prepare('SELECT COUNT(*) ' . $base . $whereSql);
        $count->execute($parameters);
        $total = (int) $count->fetchColumn();

        $statement = $this->pdo->prepare(
            'SELECT tp.* ' . $base . $whereSql . ' ORDER BY tp.id ASC LIMIT :limit OFFSET :offset'
        );
        foreach ($parameters as $key => $value) {
            $statement->bindValue(':' . $key, $value);
        }
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
        $statement->execute();
        return ['items' => $statement->fetchAll(PDO::FETCH_ASSOC), 'total' => $total];
    }

    public function delete(int $id): void
    {
        $statement = $this->pdo->prepare('DELETE FROM tour_plans WHERE id = :id');
        $statement->execute(['id' => $id]);
    }

    public function futureConfirmedBookings(int $planId): bool
    {
        $statement = $this->pdo->prepare(
            "SELECT COUNT(*)
             FROM bookings b
             INNER JOIN schedules s ON s.id = b.schedule_id
             WHERE s.tour_plan_id = :id
               AND b.status = 'Confirmed'
               AND s.start_datetime > NOW()"
        );
        $statement->execute(['id' => $planId]);
        return (int) $statement->fetchColumn() > 0;
    }

    public function futureConfirmedBookingsForUpdate(int $planId): bool
    {
        $schedules = $this->pdo->prepare(
            'SELECT id FROM schedules WHERE tour_plan_id = :id FOR UPDATE'
        );
        $schedules->execute(['id' => $planId]);
        $scheduleIds = $schedules->fetchAll(PDO::FETCH_COLUMN);
        if ($scheduleIds === []) {
            return false;
        }

        $placeholders = implode(',', array_fill(0, count($scheduleIds), '?'));
        $bookings = $this->pdo->prepare(
            "SELECT b.id
             FROM bookings b
             INNER JOIN schedules s ON s.id = b.schedule_id
             WHERE s.id IN ($placeholders)
               AND b.status = 'Confirmed'
               AND s.start_datetime > NOW()
             FOR UPDATE"
        );
        $bookings->execute($scheduleIds);
        return $bookings->fetchColumn() !== false;
    }

    public function schedules(int $planId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT s.id, s.start_datetime, s.end_datetime, s.meeting_point, s.total_seats,
                    s.available_seats, s.status, s.guide_id
             FROM schedules s WHERE s.tour_plan_id = :id ORDER BY s.start_datetime ASC'
        );
        $statement->execute(['id' => $planId]);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }
}
