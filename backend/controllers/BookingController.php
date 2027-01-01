<?php

declare(strict_types=1);

final class BookingController
{
    public function __construct(private BookingService $service)
    {
    }

    public function create(Request $request, array $authenticated): never
    {
        $booking = $this->service->createBooking(
            $request->body(),
            (int) $authenticated['id']
        );
        Response::success('Booking created.', ['booking' => $booking], 201);
    }

    public function list(Request $request, array $authenticated): never
    {
        $result = $this->service->listBookings(
            (int) $authenticated['id'],
            $request->query('page', 1),
            $request->query('limit', 20)
        );
        Response::success('Bookings retrieved.', $result);
    }

    public function show(array $parameters, array $authenticated): never
    {
        $bookingId = $this->idParameter($parameters);
        $booking = $this->service->getBooking($bookingId, (int) $authenticated['id']);
        Response::success('Booking retrieved.', ['booking' => $booking]);
    }

    public function cancel(array $parameters, array $authenticated): never
    {
        $bookingId = $this->idParameter($parameters);
        $booking = $this->service->cancelBooking($bookingId, (int) $authenticated['id']);
        Response::success('Booking cancelled.', ['booking' => $booking]);
    }

    private function idParameter(array $parameters): int
    {
        $id = filter_var($parameters['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) {
            throw new InvalidArgumentException('Invalid booking id.', 400);
        }
        return $id;
    }
}
