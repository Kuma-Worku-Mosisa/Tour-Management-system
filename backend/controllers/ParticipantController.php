<?php

declare(strict_types=1);

final class ParticipantController
{
    public function __construct(private BookingService $service)
    {
    }

    public function list(Request $request, array $parameters, array $authenticated): never
    {
        $scheduleId = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($scheduleId === false || $scheduleId < 1) {
            throw new InvalidArgumentException('Invalid schedule id.', 400);
        }

        $result = $this->service->getParticipants(
            $scheduleId,
            $authenticated,
            $request->query('page', 1),
            $request->query('limit', 20)
        );
        Response::success('Schedule participants retrieved.', $result);
    }
}
