# Phase 6 API Documentation

## POST /api/v1/tour-plans/{id}/schedules

- Authentication: required
- Roles: owner Manager, Admin
- Body: `start_datetime`, `end_datetime`, `meeting_point`, optional `total_seats`, optional `guide_id`
- Default guide: plan owner when owner is registered active Manager
- Default seats: plan `max_participants`
- Success: 201

## GET /api/v1/tour-plans/{id}/schedules

- Authentication: required
- Roles: any authenticated
- Returns upcoming Scheduled schedules
- Available seats: schedule seats minus confirmed participant_count

## PUT /api/v1/schedules/{id}

- Authentication: required
- Roles: owner Manager, Admin
- Body: start/end, meeting point, seats as supported
- Seats cannot be below confirmed participant_count

## DELETE /api/v1/schedules/{id}

- Authentication: required
- Roles: owner Manager, Admin
- Atomically cancels schedule and existing Confirmed bookings
- Booking records are preserved

## PUT /api/v1/schedules/{id}/guide

- Authentication: required
- Role: Admin
- Body: `guide_id`
- Rejects overlapping assignments

## GET /api/v1/guides/me/schedules

- Authentication: required
- Role: Manager
- Returns assigned schedules

## GET /api/v1/guides/{id}

- Authentication: required
- Roles: any authenticated
- Explicit fields: `name`, `languages`, `experience`, `specialization`, `biography`
