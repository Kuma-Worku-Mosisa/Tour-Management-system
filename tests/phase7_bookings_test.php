<?php

declare(strict_types=1);

require_once __DIR__ . '/phase7_test_support.php';
require_once dirname(__DIR__) . '/backend/repositories/BookingRepository.php';
require_once dirname(__DIR__) . '/backend/services/BookingService.php';

try {
    $manager = p7_new_account('guide', $p7Fixture);
    $customer = p7_new_account('customer', $p7Fixture);
    $otherCustomer = p7_new_account('customer', $p7Fixture);

    $planId = p7_create_plan($manager['token'], $p7Fixture, '125.50', 5);
    $scheduleId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+5 days'),
        5
    );

    [$status, $created] = p7_create_booking($scheduleId, 3, ['A Person', 'B Person', 'C Person'], $customer['token']);
    $bookingId = (int) ($created['data']['booking']['id'] ?? 0);
    p7_check(
        $status === 201
        && ($created['data']['booking']['status'] ?? null) === 'Confirmed'
        && ($created['data']['booking']['total_price'] ?? null) === '376.50',
        'Create booking confirms three participants and calculates total price'
    );
    p7_check(
        preg_match('/^BK-[A-F0-9]{32}$/', (string) ($created['data']['booking']['booking_reference'] ?? '')) === 1,
        'Booking reference is generated in the supported unique-reference format'
    );
    $seatState = p7_schedule_seats($scheduleId);
    p7_check(
        $seatState['status'] === 'Scheduled'
        && $seatState['available_seats'] === 2
        && $seatState['available_seats'] === $seatState['total_seats'] - $seatState['confirmed_participants'],
        'Scheduled seat invariant holds after booking creation'
    );

    [$status] = p7_create_booking($scheduleId, 1, ['Duplicate Person'], $customer['token']);
    p7_check($status === 409, 'Duplicate active booking returns HTTP 409');

    [$status] = p7_create_booking($scheduleId, 3, ['D', 'E', 'F'], $otherCustomer['token']);
    p7_check($status === 409, 'Booking above remaining capacity returns HTTP 409');

    $otherScheduleId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+6 days'),
        3
    );
    [$otherStatus] = p7_create_booking($otherScheduleId, 1, ['Other Customer'], $otherCustomer['token']);
    p7_check($otherStatus === 201, 'A different Customer can create an independent booking');

    [$status, $list] = p7_request('GET', '/bookings?page=1&limit=1', $customer['token']);
    p7_check(
        $status === 200
        && count($list['data']['items'] ?? []) === 1
        && ($list['data']['pagination']['total'] ?? 0) === 1,
        'Customer booking list excludes another Customer records and returns pagination'
    );
    [$status] = p7_request('GET', '/bookings?page=0&limit=1', $customer['token']);
    p7_check($status === 400, 'Booking pagination rejects page zero');
    [$status] = p7_request('GET', '/bookings?page=1&limit=0', $customer['token']);
    p7_check($status === 400, 'Booking pagination rejects limit zero');
    [$status] = p7_request('GET', '/bookings?page=1&limit=101', $customer['token']);
    p7_check($status === 400, 'Booking pagination rejects limit above 100');
    [$status] = p7_request('GET', '/bookings?page=1&limit=100', $customer['token']);
    p7_check($status === 200, 'Booking pagination accepts the maximum limit');
    [$status] = p7_create_booking($scheduleId, 1, ['Manager Attempt'], $manager['token']);
    p7_check($status === 403, 'Manager cannot create a Customer booking');

    [$status, $detail] = p7_request('GET', '/bookings/' . $bookingId, $customer['token']);
    p7_check(
        $status === 200
        && ($detail['data']['booking']['id'] ?? null) === $bookingId,
        'Customer can retrieve own booking details'
    );
    [$status] = p7_request('GET', '/bookings/' . $bookingId, $otherCustomer['token']);
    p7_check($status === 404, 'Cross-customer booking details are not disclosed');
    [$status] = p7_create_booking($scheduleId, 1, ['Injected Customer'], $otherCustomer['token'], true);
    p7_check($status === 400, 'Booking creation rejects client-supplied customer identity');

    [$status, $cancelled] = p7_request(
        'PUT',
        '/bookings/' . $bookingId . '/cancel',
        $customer['token'],
        []
    );
    p7_check(
        $status === 200
        && ($cancelled['data']['booking']['status'] ?? null) === 'Cancelled',
        'Customer cancellation succeeds at least 24 hours before departure'
    );
    $seatState = p7_schedule_seats($scheduleId);
    p7_check(
        $seatState['available_seats'] === 5
        && $seatState['available_seats'] === $seatState['total_seats'] - $seatState['confirmed_participants'],
        'Cancellation restores seats and preserves the Scheduled invariant'
    );

    [$status, $second] = p7_create_booking($scheduleId, 2, ['D Person', 'E Person'], $customer['token']);
    $secondBookingId = (int) ($second['data']['booking']['id'] ?? 0);
    p7_check($status === 201, 'Rebooking after a prior cancellation is permitted');
    $beforeSecondCancellation = p7_schedule_seats($scheduleId);
    [$status] = p7_request(
        'PUT',
        '/bookings/' . $secondBookingId . '/cancel',
        $customer['token'],
        []
    );
    $afterSecondCancellation = p7_schedule_seats($scheduleId);
    $secondBooking = Database::connection()->prepare('SELECT status FROM bookings WHERE id = :id');
    $secondBooking->execute(['id' => $secondBookingId]);
    p7_check(
        $status === 409
        && $secondBooking->fetchColumn() === 'Confirmed'
        && $afterSecondCancellation['available_seats'] === $beforeSecondCancellation['available_seats']
        && $afterSecondCancellation['confirmed_participants'] === $beforeSecondCancellation['confirmed_participants'],
        'Repeated cancellation conflict rolls back booking and seat state completely'
    );

    $nearDepartureId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+1 hour'),
        2
    );
    [$nearStatus, $nearBooking] = p7_create_booking(
        $nearDepartureId,
        1,
        ['Boundary Person'],
        $otherCustomer['token']
    );
    $nearBookingId = (int) ($nearBooking['data']['booking']['id'] ?? 0);
    $seatBeforeRejectedCancel = p7_schedule_seats($nearDepartureId);
    [$cancelStatus, $cancelResponse] = p7_request(
        'PUT',
        '/bookings/' . $nearBookingId . '/cancel',
        $otherCustomer['token'],
        []
    );
    $seatAfterRejectedCancel = p7_schedule_seats($nearDepartureId);
    p7_check($nearStatus === 201, 'Near-departure booking fixture is created');
    p7_check(
        $cancelStatus === 409
        && $seatAfterRejectedCancel['available_seats'] === $seatBeforeRejectedCancel['available_seats']
        && $seatAfterRejectedCancel['confirmed_participants'] === $seatBeforeRejectedCancel['confirmed_participants'],
        'Cancellation inside the 24-hour window is rejected without changing seat state (HTTP '
            . $cancelStatus . ': ' . (string) ($cancelResponse['message'] ?? 'no API message') . ')'
    );

    $draftPlanId = p7_create_plan($manager['token'], $p7Fixture, '100.00', 3, 'Draft');
    $draftScheduleId = p7_create_schedule(
        $draftPlanId,
        $manager['token'],
        new DateTimeImmutable('+7 days'),
        3
    );
    [$status] = p7_create_booking($draftScheduleId, 1, ['Draft Person'], $customer['token']);
    p7_check($status === 409, 'Booking is rejected for a non-Published plan');

    $cancelledScheduleId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+8 days'),
        3
    );
    [$cancelScheduleStatus] = p7_request(
        'DELETE',
        '/schedules/' . $cancelledScheduleId,
        $manager['token']
    );
    [$status] = p7_create_booking(
        $cancelledScheduleId,
        1,
        ['Cancelled Schedule Person'],
        $customer['token']
    );
    p7_check(
        $cancelScheduleStatus === 200 && $status === 409,
        'Cancelled schedule is rejected for new bookings'
    );

    $pastScheduleId = p7_create_schedule(
        $planId,
        $manager['token'],
        new DateTimeImmutable('+9 days'),
        3
    );
    $pastDeparture = new DateTimeImmutable('-1 day');
    $pastScheduleUpdate = Database::connection()->prepare(
        'UPDATE schedules
         SET start_datetime = :start_datetime, end_datetime = :end_datetime
         WHERE id = :id'
    );
    $pastScheduleUpdate->execute([
        'start_datetime' => $pastDeparture->format('Y-m-d H:i:s'),
        'end_datetime' => $pastDeparture->modify('+8 hours')->format('Y-m-d H:i:s'),
        'id' => $pastScheduleId,
    ]);
    [$status] = p7_create_booking($pastScheduleId, 1, ['Past Departure'], $customer['token']);
    p7_check($status === 409, 'Past schedule is rejected for new bookings');

    $exactNow = new DateTimeImmutable('2026-01-01 12:00:00', new DateTimeZone('UTC'));
    p7_check(
        BookingService::cancellationWindowIsOpen($exactNow->modify('+24 hours'), $exactNow),
        'Exactly 24 hours before departure is permitted'
    );
    p7_check(
        !BookingService::cancellationWindowIsOpen($exactNow->modify('+23 hours 59 minutes 59 seconds'), $exactNow),
        'Less than 24 hours before departure is rejected'
    );

    $inactiveGuide = p7_new_account('guide', $p7Fixture);
    $inactiveGuidePlanId = p7_create_plan($inactiveGuide['token'], $p7Fixture, '80.00', 3);
    $inactiveGuideScheduleId = p7_create_schedule(
        $inactiveGuidePlanId,
        $inactiveGuide['token'],
        new DateTimeImmutable('+12 days'),
        3
    );
    $deactivateGuide = Database::connection()->prepare(
        "UPDATE users SET status = 'Deactivated' WHERE id = :id"
    );
    $deactivateGuide->execute(['id' => $inactiveGuide['id']]);
    p7_check($deactivateGuide->rowCount() === 1, 'Test guide is Deactivated after schedule setup');
    [$status] = p7_create_booking(
        $inactiveGuideScheduleId,
        1,
        ['Inactive Guide Test'],
        $customer['token']
    );
    $reactivateGuide = Database::connection()->prepare(
        "UPDATE users SET status = 'Active' WHERE id = :id"
    );
    $reactivateGuide->execute(['id' => $inactiveGuide['id']]);
    p7_check($reactivateGuide->rowCount() === 1, 'Test guide is restored for token cleanup');
    p7_check($status === 201, 'Booking does not require an Active guide');
} catch (Throwable $exception) {
    p7_check(false, 'Booking test execution: ' . $exception->getMessage());
} finally {
    foreach (p7_cleanup($p7Fixture) as $failure) {
        p7_check(false, $failure);
    }
}

p7_summary();
