<?php

declare(strict_types=1);

final class ScheduleController
{
    public function __construct(
        private PDO $pdo,
        private ScheduleRepository $repository,
        private ScheduleService $service
    ) {
    }

    public function create(Request $request, array $parameters, array $authenticated): never
    {
        $planId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($planId === false || (int) $planId < 1) {
            throw new InvalidArgumentException('Invalid tour plan id.', 400);
        }

        $this->pdo->beginTransaction();
        try {
            $plan = $this->repository->lockPlan((int) $planId);
            if ($plan === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Tour plan not found.', 404);
            }
            $this->authorizePlanWrite($plan, $authenticated);
            $body = $this->service->validateCreate($request->body(), (int) $plan['max_participants']);
            $guideId = $body['guide_id'] ?? (int) $plan['owner_id'];
            if (!array_key_exists('guide_id', $body) && ($plan['owner_id'] ?? null) !== null) {
                $ownerCheck = $this->repository->lockGuide((int) $plan['owner_id']);
                if ($ownerCheck === null || ($ownerCheck['status'] ?? '') !== 'Active') {
                    $this->pdo->rollBack();
                    throw new InvalidArgumentException(
                        'Plan owner is not a registered active Manager; guide_id is required.',
                        400
                    );
                }
            }
            $guide = $this->repository->lockGuide($guideId);
            if ($guide === null || ($guide['status'] ?? '') !== 'Active') {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Assigned guide is not a registered active Manager.', 400);
            }
            $this->repository->lockOverlappingSchedules(
                $guideId,
                $body['start_datetime'],
                $body['end_datetime']
            );
            if ($this->repository->hasOverlap(
                $guideId,
                $body['start_datetime'],
                $body['end_datetime']
            )) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Guide schedule overlaps another schedule.', 409);
            }
            $scheduleId = $this->repository->create([
                'tour_plan_id' => (int) $planId,
                'guide_id' => $guideId,
                'start_datetime' => $body['start_datetime'],
                'end_datetime' => $body['end_datetime'],
                'meeting_point' => $body['meeting_point'],
                'total_seats' => $body['total_seats'],
                'available_seats' => $body['total_seats'],
                'status' => 'Scheduled',
            ]);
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
            throw new InvalidArgumentException('Schedule could not be created.', 409);
        }
        Response::success('Schedule created.', ['schedule' => $this->repository->findSchedule($scheduleId)], 201);
    }

    public function list(Request $request, array $parameters): never
    {
        $planId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($planId === false || (int) $planId < 1) {
            throw new InvalidArgumentException('Invalid tour plan id.', 400);
        }
        $schedules = $this->repository->forPlan((int) $planId);
        foreach ($schedules as &$schedule) {
            $schedule['available_seats'] = (int) $schedule['total_seats']
                - $this->confirmedParticipants((int) $schedule['id']);
        }
        unset($schedule);
        Response::success('Schedules retrieved.', ['schedules' => $schedules]);
    }

    public function update(Request $request, array $parameters, array $authenticated): never
    {
        $scheduleId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($scheduleId === false || (int) $scheduleId < 1) {
            throw new InvalidArgumentException('Invalid schedule id.', 400);
        }
        $this->pdo->beginTransaction();
        try {
            $schedule = $this->repository->findSchedule((int) $scheduleId);
            if ($schedule === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            $plan = $this->repository->lockPlan((int) $schedule['tour_plan_id']);
            $this->authorizePlanWrite($plan, $authenticated);
            $this->repository->lockGuide((int) $schedule['guide_id']);
            $schedule = $this->repository->lockSchedule((int) $scheduleId);
            $body = $this->service->validateUpdate($request->body());
            $start = $body['start_datetime'] ?? $schedule['start_datetime'];
            $end = $body['end_datetime'] ?? $schedule['end_datetime'];
            if (array_key_exists('start_datetime', $body) || array_key_exists('end_datetime', $body)) {
                $range = $this->service->validateDateRange($start, $end);
                $start = $range['start'];
                $end = $range['end'];
            }
            $guideId = (int) $schedule['guide_id'];
            $this->repository->lockGuide($guideId);
            $this->repository->lockOverlappingSchedules($guideId, $start, $end, (int) $scheduleId);
            if ($this->repository->hasOverlap($guideId, $start, $end, (int) $scheduleId)) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Guide schedule overlaps another schedule.', 409);
            }
            $confirmedParticipants = $this->repository->confirmedParticipants((int) $scheduleId);
            if (array_key_exists('total_seats', $body)
                && (int) $body['total_seats'] < $confirmedParticipants) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Seats cannot be below confirmed participants.', 409);
            }
            $body['available_seats'] = array_key_exists('total_seats', $body)
                ? (int) $body['total_seats'] - $confirmedParticipants
                : (int) $schedule['total_seats'] - $confirmedParticipants;
            $this->repository->update((int) $scheduleId, $body);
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
            throw new InvalidArgumentException('Schedule could not be updated.', 409);
        }
        Response::success('Schedule updated.', ['schedule' => $this->repository->findSchedule((int) $scheduleId)]);
    }

    public function cancel(array $parameters, array $authenticated): never
    {
        $scheduleId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($scheduleId === false || (int) $scheduleId < 1) {
            throw new InvalidArgumentException('Invalid schedule id.', 400);
        }
        $this->pdo->beginTransaction();
        try {
            $schedule = $this->repository->findSchedule((int) $scheduleId);
            if ($schedule === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            $plan = $this->repository->lockPlan((int) $schedule['tour_plan_id']);
            $this->authorizePlanWrite($plan, $authenticated);
            $this->repository->lockGuide((int) $schedule['guide_id']);
            $schedule = $this->repository->lockSchedule((int) $scheduleId);
            $this->repository->lockConfirmedBookings((int) $scheduleId);
            $this->repository->update((int) $scheduleId, [
                'status' => 'Cancelled',
                'available_seats' => 0,
            ]);
            $this->repository->cancelConfirmedBookings((int) $scheduleId);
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
            throw new InvalidArgumentException('Schedule cancellation failed.', 409);
        }
        Response::success('Schedule cancelled.', ['schedule' => $this->repository->findSchedule((int) $scheduleId)]);
    }

    private function confirmedParticipants(int $scheduleId): int
    {
        return $this->repository->confirmedParticipants($scheduleId);
    }

    private function authorizePlanWrite(array $plan, array $authenticated): void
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
}
