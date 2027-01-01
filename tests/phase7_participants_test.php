<?php

declare(strict_types=1);

require_once __DIR__ . '/phase7_test_support.php';

try {
    $owner = p7_new_account('guide', $p7Fixture);
    $assignedGuide = p7_new_account('guide', $p7Fixture);
    $unrelatedGuide = p7_new_account('guide', $p7Fixture);
    $firstCustomer = p7_new_account('customer', $p7Fixture);
    $secondCustomer = p7_new_account('customer', $p7Fixture);
    $adminToken = p7_login_demo('admin@tourmanagement.local', $p7Fixture);

    $planId = p7_create_plan($owner['token'], $p7Fixture, '75.00', 4);
    $scheduleId = p7_create_schedule(
        $planId,
        $owner['token'],
        new DateTimeImmutable('+6 days'),
        4
    );

    [$firstStatus, $firstBooking] = p7_create_booking(
        $scheduleId,
        1,
        ['History Participant'],
        $firstCustomer['token']
    );
    $firstBookingId = (int) ($firstBooking['data']['booking']['id'] ?? 0);
    [$firstCancelStatus] = p7_request(
        'PUT',
        '/bookings/' . $firstBookingId . '/cancel',
        $firstCustomer['token'],
        []
    );
    [$secondStatus, $secondBooking] = p7_create_booking(
        $scheduleId,
        2,
        ['Confirmed One', 'Confirmed Two'],
        $secondCustomer['token']
    );
    p7_check(
        $firstStatus === 201 && $firstCancelStatus === 200 && $secondStatus === 201,
        'Participant history fixture has a cancelled and a confirmed booking'
    );

    [$assignStatus] = p7_request(
        'PUT',
        '/schedules/' . $scheduleId . '/guide',
        $adminToken,
        ['guide_id' => $assignedGuide['id']]
    );
    p7_check($assignStatus === 200, 'Admin assigns a different guide to the test schedule');

    $endpoint = '/schedules/' . $scheduleId . '/participants?page=1&limit=1';
    [$ownerStatus, $ownerPage] = p7_request('GET', $endpoint, $owner['token']);
    p7_check(
        $ownerStatus === 200
        && ($ownerPage['data']['schedule']['total_confirmed_participants'] ?? null) === 2
        && ($ownerPage['data']['schedule']['remaining_seats'] ?? null) === 2
        && ($ownerPage['data']['pagination']['total'] ?? null) === 2
        && count($ownerPage['data']['participants'] ?? []) === 1,
        'Plan owner sees participant history, confirmed total, remaining seats, and pagination'
    );
    p7_check(
        isset($ownerPage['data']['participants'][0]['booking_reference'])
        && isset($ownerPage['data']['participants'][0]['participant_names'])
        && isset($ownerPage['data']['participants'][0]['contact_phone'])
        && isset($ownerPage['data']['participants'][0]['participant_count'])
        && isset($ownerPage['data']['participants'][0]['status']),
        'Participant records include the required booking and contact fields'
    );

    [$assignedStatus] = p7_request('GET', $endpoint, $assignedGuide['token']);
    p7_check($assignedStatus === 200, 'Assigned Manager can view schedule participants');
    [$unrelatedStatus] = p7_request('GET', $endpoint, $unrelatedGuide['token']);
    p7_check($unrelatedStatus === 403, 'Unrelated Manager receives HTTP 403');
    [$customerStatus] = p7_request('GET', $endpoint, $firstCustomer['token']);
    p7_check($customerStatus === 403, 'Customer cannot access participant endpoint');
    [$adminStatus] = p7_request('GET', $endpoint, $adminToken);
    p7_check($adminStatus === 200, 'Admin can view participants for any schedule');

    [$status] = p7_request(
        'GET',
        '/schedules/' . $scheduleId . '/participants?page=0&limit=1',
        $owner['token']
    );
    p7_check($status === 400, 'Participant pagination rejects page zero');
    [$status] = p7_request(
        'GET',
        '/schedules/' . $scheduleId . '/participants?page=1&limit=0',
        $owner['token']
    );
    p7_check($status === 400, 'Participant pagination rejects limit zero');
    [$status] = p7_request(
        'GET',
        '/schedules/' . $scheduleId . '/participants?page=1&limit=101',
        $owner['token']
    );
    p7_check($status === 400, 'Participant pagination rejects limit above 100');
    [$status] = p7_request(
        'GET',
        '/schedules/' . $scheduleId . '/participants?page=1&limit=100',
        $owner['token']
    );
    p7_check($status === 200, 'Participant pagination accepts the maximum limit');

    [$cancelScheduleStatus] = p7_request(
        'DELETE',
        '/schedules/' . $scheduleId,
        $owner['token']
    );
    [$cancelledHistoryStatus, $cancelledHistory] = p7_request(
        'GET',
        '/schedules/' . $scheduleId . '/participants?page=1&limit=10',
        $adminToken
    );
    $bookingStatuses = array_column(
        $cancelledHistory['data']['participants'] ?? [],
        'status'
    );
    p7_check(
        $cancelScheduleStatus === 200
        && $cancelledHistoryStatus === 200
        && ($cancelledHistory['data']['schedule']['status'] ?? null) === 'Cancelled'
        && ($cancelledHistory['data']['schedule']['total_confirmed_participants'] ?? null) === 0
        && ($cancelledHistory['data']['schedule']['remaining_seats'] ?? null) === 0
        && count($bookingStatuses) === 2
        && $bookingStatuses === ['Cancelled', 'Cancelled'],
        'Cancelled schedule returns history with zero remaining bookable seats'
    );
} catch (Throwable $exception) {
    p7_check(false, 'Participant test execution: ' . $exception->getMessage());
} finally {
    foreach (p7_cleanup($p7Fixture) as $failure) {
        p7_check(false, $failure);
    }
}

p7_summary();
