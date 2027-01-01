<?php

declare(strict_types=1);

final class GuideController
{
    public function __construct(
        private PDO $pdo,
        private ScheduleRepository $schedules
    ) {
    }

    public function assign(Request $request, array $parameters, array $authenticated): never
    {
        if ($authenticated['role'] !== 'Admin') {
            throw new InvalidArgumentException('Forbidden.', 403);
        }
        $scheduleId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($scheduleId === false || (int) $scheduleId < 1) {
            throw new InvalidArgumentException('Invalid schedule id.', 400);
        }
        $guideId = $request->body('guide_id');
        if (!is_int($guideId) && !(is_string($guideId) && ctype_digit($guideId))) {
            throw new InvalidArgumentException('Guide id is required.', 400);
        }
        $guideId = (int) $guideId;

        $this->pdo->beginTransaction();
        try {
            $schedule = $this->schedules->findSchedule((int) $scheduleId);
            if ($schedule === null) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Schedule not found.', 404);
            }
            $this->schedules->lockPlan((int) $schedule['tour_plan_id']);
            $guide = $this->schedules->lockGuide($guideId);
            if ($guide === null || ($guide['status'] ?? '') !== 'Active') {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Guide is not a registered active Manager.', 400);
            }
            $schedule = $this->schedules->lockSchedule((int) $scheduleId);
            $this->schedules->lockOverlappingSchedules(
                $guideId,
                (string) $schedule['start_datetime'],
                (string) $schedule['end_datetime'],
                (int) $scheduleId
            );
            if ($this->schedules->hasOverlap(
                $guideId,
                (string) $schedule['start_datetime'],
                (string) $schedule['end_datetime'],
                (int) $scheduleId
            )) {
                $this->pdo->rollBack();
                throw new InvalidArgumentException('Guide schedule overlaps another schedule.', 409);
            }
            $this->schedules->update((int) $scheduleId, ['guide_id' => $guideId]);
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
            throw new InvalidArgumentException('Guide assignment failed.', 409);
        }
        Response::success('Guide assigned.', ['schedule' => $this->schedules->findSchedule((int) $scheduleId)]);
    }

    public function mySchedules(array $authenticated): never
    {
        if ($authenticated['role'] !== 'Manager') {
            throw new InvalidArgumentException('Forbidden.', 403);
        }
        Response::success('Assigned schedules retrieved.', [
            'schedules' => $this->schedules->forGuide((int) $authenticated['id']),
        ]);
    }

    public function publicProfile(array $parameters): never
    {
        $guideId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($guideId === false || (int) $guideId < 1) {
            throw new InvalidArgumentException('Invalid guide id.', 400);
        }
        $guide = $this->schedules->publicGuide((int) $guideId);
        if ($guide === null) {
            throw new InvalidArgumentException('Guide not found.', 404);
        }
        Response::success('Guide profile retrieved.', ['guide' => $guide]);
    }
}
