<?php

declare(strict_types=1);

final class BookingService
{
    private const MAX_PAGE_SIZE = 100;
    private const MAX_BOOKING_TOTAL_CENTS = 999999999999;

    public function __construct(
        private PDO $pdo,
        private BookingRepository $bookings
    ) {
    }

    public function createBooking(array $body, int $customerId): array
    {
        $input = $this->validateCreateInput($body);
        $preliminary = $this->bookings->findScheduleContext($input['schedule_id']);
        if ($preliminary === null) {
            throw new InvalidArgumentException('Schedule not found.', 404);
        }

        $this->pdo->beginTransaction();
        try {
            $plan = $this->bookings->lockPlan((int) $preliminary['tour_plan_id']);
            if ($plan === null) {
                throw new InvalidArgumentException('Tour plan not found.', 404);
            }

            $currentSchedule = $this->bookings->findScheduleContext($input['schedule_id']);
            if ($currentSchedule === null) {
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            if ((int) $currentSchedule['tour_plan_id'] !== (int) $plan['id']) {
                throw new InvalidArgumentException('Schedule relationship changed; retry the request.', 409);
            }
            $guideId = (int) $currentSchedule['guide_id'];
            if ($this->bookings->lockGuideContext($guideId) === null) {
                throw new InvalidArgumentException('Assigned guide context not found.', 409);
            }

            $schedule = $this->bookings->lockSchedule($input['schedule_id']);
            if ($schedule === null) {
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            $this->assertScheduleRelationships($schedule, (int) $plan['id'], $guideId);
            if ($plan['status'] !== 'Published') {
                throw new InvalidArgumentException('Bookings require a Published tour plan.', 409);
            }
            if ($schedule['status'] !== 'Scheduled') {
                throw new InvalidArgumentException('Cancelled schedules cannot be booked.', 409);
            }
            if (!$this->isFuture((string) $schedule['start_datetime'])) {
                throw new InvalidArgumentException('Schedule departure must be in the future.', 409);
            }

            $this->bookings->lockConfirmedBookings($input['schedule_id']);
            if ($this->bookings->findConfirmedBooking($input['schedule_id'], $customerId) !== null) {
                throw new InvalidArgumentException('An active booking already exists for this schedule.', 409);
            }

            $confirmedParticipants = $this->bookings->confirmedParticipants($input['schedule_id']);
            $totalSeats = (int) $schedule['total_seats'];
            if ($confirmedParticipants > $totalSeats) {
                throw new RuntimeException('Confirmed participants exceed schedule capacity.');
            }
            if ($input['participant_count'] > $totalSeats - $confirmedParticipants) {
                throw new InvalidArgumentException('Insufficient schedule capacity.', 409);
            }

            $bookingId = $this->bookings->create([
                'booking_reference' => $this->newReference(),
                'schedule_id' => $input['schedule_id'],
                'customer_id' => $customerId,
                'participant_count' => $input['participant_count'],
                'participant_names' => $input['participant_names_json'],
                'contact_phone' => $input['contact_phone'],
                'total_price' => $this->calculateTotalPrice(
                    (string) $plan['price'],
                    $input['participant_count']
                ),
                'currency' => $plan['currency'],
            ]);

            $updatedConfirmed = $confirmedParticipants + $input['participant_count'];
            $availableSeats = $totalSeats - $updatedConfirmed;
            $this->bookings->updateAvailableSeats($input['schedule_id'], $availableSeats);
            $this->assertScheduledSeatInvariant($input['schedule_id']);
            $booking = $this->bookings->findBookingForCustomer($bookingId, $customerId);
            if ($booking === null) {
                throw new RuntimeException('Created booking could not be retrieved.');
            }
            $this->pdo->commit();
        } catch (PDOException $exception) {
            $this->rollBack();
            $this->throwDatabaseConflict($exception);
        } catch (Throwable $exception) {
            $this->rollBack();
            throw $exception;
        }

        return $this->decodeBooking($booking);
    }

    public function listBookings(int $customerId, mixed $page, mixed $limit): array
    {
        [$pageNumber, $pageSize] = $this->pagination($page, $limit);
        $result = $this->bookings->listForCustomer($customerId, $pageNumber, $pageSize);
        $items = array_map(fn (array $booking): array => $this->decodeBooking($booking), $result['items']);
        return [
            'items' => $items,
            'pagination' => [
                'page' => $pageNumber,
                'limit' => $pageSize,
                'total' => $result['total'],
            ],
        ];
    }

    public function getBooking(int $bookingId, int $customerId): array
    {
        $this->assertPositiveId($bookingId, 'booking');
        $booking = $this->bookings->findBookingForCustomer($bookingId, $customerId);
        if ($booking === null) {
            throw new InvalidArgumentException('Booking not found.', 404);
        }
        return $this->decodeBooking($booking);
    }

    public function cancelBooking(int $bookingId, int $customerId): array
    {
        $this->assertPositiveId($bookingId, 'booking');
        $preliminary = $this->bookings->findBookingRoute($bookingId);
        if ($preliminary === null) {
            throw new InvalidArgumentException('Booking not found.', 404);
        }

        $this->pdo->beginTransaction();
        try {
            $plan = $this->bookings->lockPlan((int) $preliminary['tour_plan_id']);
            if ($plan === null) {
                throw new InvalidArgumentException('Tour plan not found.', 404);
            }

            $currentSchedule = $this->bookings->findScheduleContext((int) $preliminary['schedule_id']);
            if ($currentSchedule === null) {
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            if ((int) $currentSchedule['tour_plan_id'] !== (int) $plan['id']) {
                throw new InvalidArgumentException('Schedule relationship changed; retry the request.', 409);
            }
            $guideId = (int) $currentSchedule['guide_id'];
            if ($this->bookings->lockGuideContext($guideId) === null) {
                throw new InvalidArgumentException('Assigned guide context not found.', 409);
            }

            $schedule = $this->bookings->lockSchedule((int) $preliminary['schedule_id']);
            if ($schedule === null) {
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            $this->assertScheduleRelationships($schedule, (int) $plan['id'], $guideId);

            $booking = $this->bookings->lockBooking($bookingId);
            if ($booking === null) {
                throw new InvalidArgumentException('Booking not found.', 404);
            }
            if ((int) $booking['schedule_id'] !== (int) $schedule['id']) {
                throw new InvalidArgumentException('Booking schedule relationship changed; retry the request.', 409);
            }
            if ((int) $booking['customer_id'] !== $customerId) {
                throw new InvalidArgumentException('Booking not found.', 404);
            }
            if ($booking['status'] !== 'Confirmed') {
                throw new InvalidArgumentException('Only Confirmed bookings can be cancelled.', 409);
            }
            if ($schedule['status'] !== 'Scheduled') {
                throw new InvalidArgumentException('The schedule is no longer available for cancellation.', 409);
            }
            if (!$this->departureCancellationWindowIsOpen((string) $schedule['start_datetime'], new DateTimeImmutable())) {
                throw new InvalidArgumentException('Bookings can only be cancelled at least 24 hours before departure.', 409);
            }

            $this->bookings->cancel($bookingId);
            $totalSeats = (int) $schedule['total_seats'];
            $confirmedParticipants = $this->bookings->confirmedParticipants((int) $schedule['id']);
            if ($confirmedParticipants > $totalSeats) {
                throw new RuntimeException('Confirmed participants exceed schedule capacity.');
            }
            $availableSeats = $totalSeats - $confirmedParticipants;
            $this->bookings->updateAvailableSeats((int) $schedule['id'], $availableSeats);
            $this->assertScheduledSeatInvariant((int) $schedule['id']);
            $cancelled = $this->bookings->findBookingForCustomer($bookingId, $customerId);
            if ($cancelled === null) {
                throw new RuntimeException('Cancelled booking could not be retrieved.');
            }
            $this->pdo->commit();
        } catch (PDOException $exception) {
            $this->rollBack();
            $this->throwDatabaseConflict($exception);
        } catch (Throwable $exception) {
            $this->rollBack();
            throw $exception;
        }

        return $this->decodeBooking($cancelled);
    }

    public function getParticipants(int $scheduleId, array $authenticated, mixed $page, mixed $limit): array
    {
        $this->assertPositiveId($scheduleId, 'schedule');
        [$pageNumber, $pageSize] = $this->pagination($page, $limit);
        $schedule = $this->bookings->findParticipantSchedule($scheduleId);
        if ($schedule === null) {
            throw new InvalidArgumentException('Schedule not found.', 404);
        }

        if ($authenticated['role'] === 'Manager'
            && (int) $schedule['owner_id'] !== (int) $authenticated['id']
            && (int) $schedule['guide_id'] !== (int) $authenticated['id']) {
            throw new InvalidArgumentException('Forbidden.', 403);
        }

        $total = $this->bookings->countParticipantsHistory($scheduleId);
        $participants = $this->bookings->participantsHistory($scheduleId, $pageNumber, $pageSize);
        foreach ($participants as &$participant) {
            $names = json_decode((string) $participant['participant_names'], true);
            if (!is_array($names)) {
                throw new RuntimeException('Stored participant names are invalid.');
            }
            $participant['participant_names'] = $names;
            $participant['participant_count'] = (int) $participant['participant_count'];
        }
        unset($participant);

        $totalConfirmed = (int) $schedule['total_confirmed_participants'];
        $totalSeats = (int) $schedule['total_seats'];
        if ($totalConfirmed > $totalSeats) {
            throw new RuntimeException('Confirmed participants exceed schedule capacity.');
        }
        $remainingSeats = $schedule['schedule_status'] === 'Scheduled'
            ? $totalSeats - $totalConfirmed
            : 0;

        return [
            'schedule' => [
                'id' => (int) $schedule['id'],
                'status' => $schedule['schedule_status'],
                'total_seats' => $totalSeats,
                'total_confirmed_participants' => $totalConfirmed,
                'remaining_seats' => $remainingSeats,
            ],
            'participants' => $participants,
            'pagination' => [
                'page' => $pageNumber,
                'limit' => $pageSize,
                'total' => $total,
            ],
        ];
    }

    public static function cancellationWindowIsOpen(
        DateTimeImmutable $departure,
        DateTimeImmutable $now
    ): bool {
        return $departure->getTimestamp() - $now->getTimestamp() >= 86400;
    }

    private function validateCreateInput(array $body): array
    {
        $allowed = ['schedule_id', 'participant_count', 'participant_names', 'contact_phone'];
        foreach (array_keys($body) as $field) {
            if (!in_array((string) $field, $allowed, true)) {
                throw new InvalidArgumentException('Unexpected field: ' . (string) $field, 400);
            }
        }
        foreach ($allowed as $field) {
            if (!array_key_exists($field, $body)) {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is required.', 400);
            }
        }

        $scheduleId = $this->positiveInteger($body['schedule_id'], 'schedule_id');
        $participantCount = $this->positiveInteger($body['participant_count'], 'participant_count');
        if (!is_array($body['participant_names']) || !array_is_list($body['participant_names'])) {
            throw new InvalidArgumentException('Participant names must be a list.', 400);
        }
        if (count($body['participant_names']) !== $participantCount) {
            throw new InvalidArgumentException('Participant name count must match participant_count.', 400);
        }
        foreach ($body['participant_names'] as $index => $name) {
            if (!is_string($name) || trim($name) === '') {
                throw new InvalidArgumentException('Each participant name must be a non-empty string.', 400);
            }
            $body['participant_names'][$index] = trim($name);
        }
        try {
            $namesJson = json_encode(
                $body['participant_names'],
                JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
            );
        } catch (JsonException $exception) {
            throw new InvalidArgumentException('Participant names must contain valid UTF-8 text.', 400);
        }
        if (!is_string($body['contact_phone'])) {
            throw new InvalidArgumentException('Contact phone must be a string.', 400);
        }
        $phone = trim($body['contact_phone']);
        if ($phone === '' || strlen($phone) > 50) {
            throw new InvalidArgumentException('Contact phone must contain between 1 and 50 characters.', 400);
        }

        return [
            'schedule_id' => $scheduleId,
            'participant_count' => $participantCount,
            'participant_names' => $body['participant_names'],
            'participant_names_json' => $namesJson,
            'contact_phone' => $phone,
        ];
    }

    private function pagination(mixed $page, mixed $limit): array
    {
        $pageNumber = $this->positiveInteger($page, 'page');
        $pageSize = $this->positiveInteger($limit, 'limit');
        if ($pageSize > self::MAX_PAGE_SIZE) {
            throw new InvalidArgumentException('Limit must not exceed 100.', 400);
        }
        return [$pageNumber, $pageSize];
    }

    private function positiveInteger(mixed $value, string $field): int
    {
        if (is_int($value)) {
            $integer = $value;
        } elseif (is_string($value) && preg_match('/^[1-9]\d*$/', $value) === 1) {
            $integer = filter_var($value, FILTER_VALIDATE_INT);
            if ($integer === false) {
                throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' is invalid.', 400);
            }
        } else {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a positive integer.', 400);
        }
        if ($integer < 1) {
            throw new InvalidArgumentException(ucfirst(str_replace('_', ' ', $field)) . ' must be a positive integer.', 400);
        }
        return $integer;
    }

    private function assertPositiveId(int $id, string $label): void
    {
        if ($id < 1) {
            throw new InvalidArgumentException('Invalid ' . $label . ' id.', 400);
        }
    }

    private function assertScheduleRelationships(array $schedule, int $planId, int $guideId): void
    {
        if ((int) $schedule['tour_plan_id'] !== $planId
            || (int) $schedule['guide_id'] !== $guideId) {
            throw new InvalidArgumentException('Schedule relationship changed; retry the request.', 409);
        }
    }

    private function isFuture(string $departure): bool
    {
        return (new DateTimeImmutable($departure))->getTimestamp() > time();
    }

    private function departureCancellationWindowIsOpen(string $departure, DateTimeImmutable $now): bool
    {
        return self::cancellationWindowIsOpen(new DateTimeImmutable($departure), $now);
    }

    private function calculateTotalPrice(string $pricePerPerson, int $participantCount): string
    {
        if (preg_match('/^(\d+)(?:\.(\d{1,2}))?$/', $pricePerPerson, $matches) !== 1) {
            throw new RuntimeException('Stored tour-plan price is invalid.');
        }
        $whole = (int) $matches[1];
        $fraction = (int) str_pad($matches[2] ?? '', 2, '0');
        $priceCents = ($whole * 100) + $fraction;
        if ($priceCents > intdiv(self::MAX_BOOKING_TOTAL_CENTS, $participantCount)) {
            throw new InvalidArgumentException('Calculated booking total exceeds the supported amount.', 409);
        }
        $totalCents = $priceCents * $participantCount;
        return intdiv($totalCents, 100) . '.' . str_pad((string) ($totalCents % 100), 2, '0', STR_PAD_LEFT);
    }

    private function newReference(): string
    {
        return 'BK-' . strtoupper(bin2hex(random_bytes(16)));
    }

    private function assertScheduledSeatInvariant(int $scheduleId): void
    {
        $schedule = $this->bookings->scheduleSeatStateForUpdate($scheduleId);
        if ($schedule === null || $schedule['status'] !== 'Scheduled') {
            throw new RuntimeException('Schedule is not Scheduled during seat verification.');
        }
        $totalSeats = (int) $schedule['total_seats'];
        $confirmedParticipants = $this->bookings->confirmedParticipants($scheduleId);
        if ((int) $schedule['available_seats'] !== $totalSeats - $confirmedParticipants) {
            throw new RuntimeException('Available-seat invariant failed for Scheduled schedule.');
        }
    }

    private function decodeBooking(array $booking): array
    {
        $names = json_decode((string) $booking['participant_names'], true);
        if (!is_array($names)) {
            throw new RuntimeException('Stored participant names are invalid.');
        }
        $booking['participant_names'] = $names;
        foreach (['id', 'schedule_id', 'customer_id', 'participant_count'] as $field) {
            if (array_key_exists($field, $booking)) {
                $booking[$field] = (int) $booking[$field];
            }
        }
        return $booking;
    }

    private function rollBack(): void
    {
        if ($this->pdo->inTransaction()) {
            $this->pdo->rollBack();
        }
    }

    private function throwDatabaseConflict(PDOException $exception): never
    {
        $errorInfo = $exception->errorInfo ?? [];
        $sqlState = (string) ($errorInfo[0] ?? $exception->getCode());
        $driverCode = (int) ($errorInfo[1] ?? 0);
        if ($driverCode === 1062) {
            throw new InvalidArgumentException('A conflicting booking already exists.', 409);
        }
        if (in_array($driverCode, [1205, 1213], true) || $sqlState === '40001') {
            throw new InvalidArgumentException('Booking transaction conflicted with another request; retry.', 409);
        }
        throw $exception;
    }
}
