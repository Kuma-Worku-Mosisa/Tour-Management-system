<?php

declare(strict_types=1);

final class ScheduleRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function lockPlan(int $planId): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM tour_plans WHERE id = :id FOR UPDATE');
        $statement->execute(['id' => $planId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findPlan(int $planId): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM tour_plans WHERE id = :id');
        $statement->execute(['id' => $planId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockGuide(int $guideId): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT id, role, status FROM users WHERE id = :id AND role = 'Manager' FOR UPDATE"
        );
        $statement->execute(['id' => $guideId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findSchedule(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM schedules WHERE id = :id');
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockSchedule(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare('SELECT * FROM schedules WHERE id = :id FOR UPDATE');
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function hasOverlap(int $guideId, string $start, string $end, ?int $excludeScheduleId = null): bool
    {
        $sql = "SELECT COUNT(*) FROM schedules
                WHERE guide_id = :guide
                  AND status = 'Scheduled'
                  AND start_datetime < :end
                  AND end_datetime > :start";
        $parameters = ['guide' => $guideId, 'start' => $start, 'end' => $end];
        if ($excludeScheduleId !== null) {
            $sql .= ' AND id <> :exclude';
            $parameters['exclude'] = $excludeScheduleId;
        }
        $statement = $this->pdo->prepare($sql);
        $statement->execute($parameters);
        return (int) $statement->fetchColumn() > 0;
    }

    public function lockOverlappingSchedules(int $guideId, string $start, string $end, ?int $excludeScheduleId = null): void
    {
        $sql = "SELECT id FROM schedules
                WHERE guide_id = :guide
                  AND status = 'Scheduled'
                  AND start_datetime < :end
                  AND end_datetime > :start";
        $parameters = ['guide' => $guideId, 'start' => $start, 'end' => $end];
        if ($excludeScheduleId !== null) {
            $sql .= ' AND id <> :exclude';
            $parameters['exclude'] = $excludeScheduleId;
        }
        $sql .= ' ORDER BY id FOR UPDATE';
        $statement = $this->pdo->prepare($sql);
        $statement->execute($parameters);
        $statement->fetchAll();
    }

    public function create(array $values): int
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO schedules (tour_plan_id, guide_id, start_datetime, end_datetime,
             meeting_point, total_seats, available_seats, status)
             VALUES (:tour_plan_id, :guide_id, :start_datetime, :end_datetime,
             :meeting_point, :total_seats, :available_seats, :status)'
        );
        $statement->execute($values);
        return (int) $this->pdo->lastInsertId();
    }

    public function update(int $scheduleId, array $values): void
    {
        $fields = [];
        $parameters = ['id' => $scheduleId];
        foreach ($values as $key => $value) {
            $fields[] = $key . ' = :' . $key;
            $parameters[$key] = $value;
        }
        $statement = $this->pdo->prepare(
            'UPDATE schedules SET ' . implode(', ', $fields) . ' WHERE id = :id'
        );
        $statement->execute($parameters);
    }

    public function confirmedParticipants(int $scheduleId): int
    {
        $statement = $this->pdo->prepare(
            "SELECT COALESCE(SUM(participant_count),0)
             FROM bookings WHERE schedule_id = :id AND status = 'Confirmed'"
        );
        $statement->execute(['id' => $scheduleId]);
        return (int) $statement->fetchColumn();
    }

    public function cancelConfirmedBookings(int $scheduleId): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE bookings SET status = 'Cancelled'
             WHERE schedule_id = :id AND status = 'Confirmed'"
        );
        $statement->execute(['id' => $scheduleId]);
    }

    public function lockConfirmedBookings(int $scheduleId): void
    {
        $statement = $this->pdo->prepare(
            "SELECT id FROM bookings
             WHERE schedule_id = :id AND status = 'Confirmed'
             ORDER BY id FOR UPDATE"
        );
        $statement->execute(['id' => $scheduleId]);
        $statement->fetchAll();
    }

    public function forPlan(int $planId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT s.*, u.full_name AS guide_name
             FROM schedules s
             INNER JOIN users u ON u.id = s.guide_id
             WHERE s.tour_plan_id = :id
               AND s.status = "Scheduled"
               AND s.start_datetime >= NOW()
             ORDER BY s.start_datetime ASC'
        );
        $statement->execute(['id' => $planId]);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function forGuide(int $guideId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT s.*, tp.title AS tour_plan_title
             FROM schedules s
             INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
             WHERE s.guide_id = :id
             ORDER BY s.start_datetime ASC'
        );
        $statement->execute(['id' => $guideId]);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function publicGuide(int $guideId): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT u.full_name AS name, gp.languages,
                    gp.experience_years AS experience, gp.specialization, gp.biography
             FROM users u
             INNER JOIN guide_profiles gp ON gp.user_id = u.id
             WHERE u.id = :id AND u.role = 'Manager' AND u.status = 'Active'"
        );
        $statement->execute(['id' => $guideId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }
}
