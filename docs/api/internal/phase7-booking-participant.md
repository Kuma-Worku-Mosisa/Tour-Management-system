# Internal Phase 7 Booking and Participant Notes

Internal implementation and test notes. Do not publish as the external API contract.
The public contract is in [the API documentation](../README.md).

Base path: `/api/v1`. All routes require a valid `Authorization: Bearer <tourist-token>`
unless the route's role column specifies Admin/Manager access. Send and receive JSON.
The authentication token used by other groups is the tourist's existing bearer token; no
separate integration credential is introduced.

Success responses use:

```json
{
  "status": "success",
  "message": "Booking created.",
  "data": {},
  "errors": []
}
```

Error responses use the same envelope with `"status": "error"`, an empty `data` value, and
structured `errors`.

## Routes

| Method and path | Roles | Success |
|---|---|---|
| `POST /bookings` | Customer | `201`; created booking |
| `GET /bookings?page=1&limit=20` | Customer | `200`; only the authenticated customer's bookings |
| `GET /bookings/{id}` | Customer | `200`; own booking, otherwise `404` |
| `PUT /bookings/{id}/cancel` | Customer | `200`; cancelled booking |
| `GET /schedules/{id}/participants?page=1&limit=20` | Admin or authorized Manager | `200`; paginated Confirmed/Cancelled booking history |

Managers may read participants only for a plan they own or a schedule assigned to them.
Admin may read participants for any schedule. Customer access to the participant endpoint is
forbidden.

## Create a booking

`POST /api/v1/bookings`

```json
{
  "schedule_id": 41,
  "participant_count": 2,
  "participant_names": ["Alex Example", "Sam Example"],
  "contact_phone": "+1-555-0100"
}
```

The authenticated Customer is the booking owner; clients must not supply `customer_id`.
Participant names must be a list of non-empty strings whose count equals
`participant_count`. `contact_phone` must contain 1–50 characters.

Booking eligibility requires an existing schedule with status exactly `Scheduled`, a future
departure, and an associated `Published` tour plan. A `Cancelled` schedule cannot be booked.
An Active guide is not a booking prerequisite. Capacity is enforced using the sum of
`participant_count` for Confirmed bookings, and reservation plus seat update is atomic.

On success, the booking is `Confirmed`; its total price is the plan price multiplied by
participant count, and a unique booking reference is returned. For schedules that remain
`Scheduled`, available seats are maintained as:

`total_seats - SUM(participant_count WHERE status='Confirmed')`

## List and retrieve bookings

`GET /api/v1/bookings?page=1&limit=20` returns an `items` array and `pagination` object with
`page`, `limit`, and `total`. `GET /api/v1/bookings/{id}` returns one booking. Both operations
are scoped to the authenticated Customer; another customer's booking is not disclosed.

`page` and `limit` must be positive integers. The maximum limit is 100; the default limit is
20. Invalid pagination returns `400`.

## Cancel a booking

`PUT /api/v1/bookings/{id}/cancel`

An empty JSON object is accepted. A Customer may cancel only their own Confirmed booking and
only when departure is at least 24 hours away. Exactly 24 hours is permitted. Cancellation
updates the booking and recomputes Scheduled-schedule seats from Confirmed participant
totals in one transaction.

The existing database unique key permits a new Confirmed booking after a prior cancellation,
but a subsequent cancellation for the same Customer/schedule conflicts with the earlier
Cancelled tuple. That cancellation returns `409` and rolls back fully; the later booking
remains Confirmed and seat state is unchanged. The schema/index is not changed.

MariaDB duplicate-key, deadlock, and lock-timeout conflicts return a consistent `409`.
Transactions are rolled back before the error is surfaced. Clients may retry deadlock or
lock-timeout conflicts.

## Read schedule participants

`GET /api/v1/schedules/{id}/participants?page=1&limit=20`

Example response data:

```json
{
  "schedule": {
    "id": 41,
    "status": "Scheduled",
    "total_seats": 12,
    "total_confirmed_participants": 3,
    "remaining_seats": 9
  },
  "participants": [
    {
      "booking_reference": "BK-...",
      "participant_names": ["Alex Example"],
      "contact_phone": "+1-555-0100",
      "participant_count": 1,
      "status": "Confirmed"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1
  }
}
```

`total_confirmed_participants` sums participant counts of Confirmed bookings only. Participant
history includes both Confirmed and Cancelled records. For a `Scheduled` schedule,
`remaining_seats = total_seats - total_confirmed_participants`. For a `Cancelled` schedule,
the API reports zero remaining bookable seats. This is a documented implementation
convention; the SRS does not prescribe a cancelled-schedule remaining-seat value.
Pagination uses the same positive `page`, `limit`, maximum 100, and default 20 rules as the
booking list.

## HTTP status summary

- `201`: booking created.
- `200`: successful read or cancellation.
- `400`: invalid input, identifier, or pagination.
- `401`: missing or invalid bearer token.
- `403`: role or Manager schedule access is insufficient.
- `404`: record not found, including cross-Customer booking detail.
- `409`: capacity/eligibility/state conflict, duplicate active booking, cancellation-window
  rejection, existing unique-key conflict, deadlock, or lock timeout.
- `500`: unexpected server error.
