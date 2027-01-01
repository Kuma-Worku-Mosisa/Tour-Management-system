<?php

declare(strict_types=1);

final class BookingRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function findScheduleContext(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT s.id, s.tour_plan_id, s.guide_id, s.start_datetime, s.end_datetime,
                    s.total_seats, s.available_seats, s.status AS schedule_status,
                    tp.status AS plan_status, tp.price, tp.currency
             FROM schedules s
             INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
             WHERE s.id = :id'
        );
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function findBookingRoute(int $bookingId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT b.id, b.schedule_id, s.tour_plan_id
             FROM bookings b
             INNER JOIN schedules s ON s.id = b.schedule_id
             WHERE b.id = :id'
        );
        $statement->execute(['id' => $bookingId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockPlan(int $planId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, owner_id, status, price, currency
             FROM tour_plans WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $planId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockGuideContext(int $guideId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id FROM users WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $guideId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockSchedule(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, tour_plan_id, guide_id, start_datetime, end_datetime,
                    total_seats, available_seats, status
             FROM schedules WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function scheduleSeatStateForUpdate(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, total_seats, available_seats, status
             FROM schedules WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function lockConfirmedBookings(int $scheduleId): void
    {
        $statement = $this->pdo->prepare(
            "SELECT id FROM bookings
             WHERE schedule_id = :schedule_id AND status = 'Confirmed'
             ORDER BY id FOR UPDATE"
        );
        $statement->execute(['schedule_id' => $scheduleId]);
        $statement->fetchAll(PDO::FETCH_COLUMN);
    }

    public function findConfirmedBooking(int $scheduleId, int $customerId): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT id FROM bookings
             WHERE schedule_id = :schedule_id
               AND customer_id = :customer_id
               AND status = 'Confirmed'
             LIMIT 1"
        );
        $statement->execute([
            'schedule_id' => $scheduleId,
            'customer_id' => $customerId,
        ]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function confirmedParticipants(int $scheduleId): int
    {
        $statement = $this->pdo->prepare(
            "SELECT COALESCE(SUM(participant_count), 0)
             FROM bookings
             WHERE schedule_id = :schedule_id AND status = 'Confirmed'"
        );
        $statement->execute(['schedule_id' => $scheduleId]);
        return (int) $statement->fetchColumn();
    }

    public function create(array $values): int
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO bookings
             (booking_reference, schedule_id, customer_id, participant_count,
              participant_names, contact_phone, total_price, currency, status)
             VALUES
             (:booking_reference, :schedule_id, :customer_id, :participant_count,
              :participant_names, :contact_phone, :total_price, :currency, \'Confirmed\')'
        );
        $statement->execute($values);
        return (int) $this->pdo->lastInsertId();
    }

    public function updateAvailableSeats(int $scheduleId, int $availableSeats): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE schedules SET available_seats = :available_seats
             WHERE id = :id AND status = 'Scheduled'"
        );
        $statement->execute([
            'available_seats' => $availableSeats,
            'id' => $scheduleId,
        ]);
    }

    public function findBookingForCustomer(int $bookingId, int $customerId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT b.id, b.booking_reference, b.schedule_id, b.customer_id,
                    b.participant_count, b.participant_names, b.contact_phone,
                    b.total_price, b.currency, b.status, b.created_at, b.updated_at,
                    s.start_datetime, s.end_datetime, s.meeting_point,
                    s.status AS schedule_status, tp.title AS tour_plan_title
             FROM bookings b
             INNER JOIN schedules s ON s.id = b.schedule_id
             INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
             WHERE b.id = :booking_id AND b.customer_id = :customer_id'
        );
        $statement->execute([
            'booking_id' => $bookingId,
            'customer_id' => $customerId,
        ]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function listForCustomer(int $customerId, int $page, int $limit): array
    {
        $count = $this->pdo->prepare(
            'SELECT COUNT(*) FROM bookings WHERE customer_id = :customer_id'
        );
        $count->execute(['customer_id' => $customerId]);
        $total = (int) $count->fetchColumn();

        $statement = $this->pdo->prepare(
            'SELECT b.id, b.booking_reference, b.schedule_id, b.participant_count,
                    b.participant_names, b.contact_phone, b.total_price, b.currency,
                    b.status, b.created_at, b.updated_at, s.start_datetime, s.end_datetime,
                    s.meeting_point, s.status AS schedule_status, tp.title AS tour_plan_title
             FROM bookings b
             INNER JOIN schedules s ON s.id = b.schedule_id
             INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
             WHERE b.customer_id = :customer_id
             ORDER BY b.created_at DESC, b.id DESC
             LIMIT :limit OFFSET :offset'
        );
        $statement->bindValue(':customer_id', $customerId, PDO::PARAM_INT);
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
        $statement->execute();
        return [
            'items' => $statement->fetchAll(PDO::FETCH_ASSOC),
            'total' => $total,
        ];
    }

    public function lockBooking(int $bookingId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, schedule_id, customer_id, participant_count, status
             FROM bookings WHERE id = :id FOR UPDATE'
        );
        $statement->execute(['id' => $bookingId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function cancel(int $bookingId): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE bookings SET status = 'Cancelled'
             WHERE id = :id AND status = 'Confirmed'"
        );
        $statement->execute(['id' => $bookingId]);
    }

    public function findParticipantSchedule(int $scheduleId): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT s.id, s.tour_plan_id, s.guide_id, s.status AS schedule_status,
                    s.start_datetime, s.end_datetime, s.meeting_point, s.total_seats,
                    s.available_seats, tp.owner_id,
                    (SELECT COALESCE(SUM(b.participant_count), 0)
                     FROM bookings b
                     WHERE b.schedule_id = s.id AND b.status = 'Confirmed')
                        AS total_confirmed_participants
             FROM schedules s
             INNER JOIN tour_plans tp ON tp.id = s.tour_plan_id
             WHERE s.id = :id"
        );
        $statement->execute(['id' => $scheduleId]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    public function countParticipantsHistory(int $scheduleId): int
    {
        $statement = $this->pdo->prepare(
            "SELECT COUNT(*) FROM bookings
             WHERE schedule_id = :schedule_id
               AND status IN ('Confirmed', 'Cancelled')"
        );
        $statement->execute(['schedule_id' => $scheduleId]);
        return (int) $statement->fetchColumn();
    }

    public function participantsHistory(int $scheduleId, int $page, int $limit): array
    {
        $statement = $this->pdo->prepare(
            "SELECT booking_reference, participant_names, contact_phone,
                    participant_count, status
             FROM bookings
             WHERE schedule_id = :schedule_id
               AND status IN ('Confirmed', 'Cancelled')
             ORDER BY id ASC
             LIMIT :limit OFFSET :offset"
        );
        $statement->bindValue(':schedule_id', $scheduleId, PDO::PARAM_INT);
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', ($page - 1) * $limit, PDO::PARAM_INT);
        $statement->execute();
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }
}
