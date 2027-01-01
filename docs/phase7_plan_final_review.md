# Phase 7 Plan Final Review

The plan was authorized for implementation. Phase 7 implementation and verification
status are reported in [`phase7_verification.md`](./phase7_verification.md).
Implementation is not formally approved or complete until independent verification
and review.

## Final planning decisions

- Booking creation and cancellation use a preliminary non-locking lookup only to identify
  record IDs. After locking the plan, each flow re-reads the schedule without a row lock to
  obtain its current guide assignment, locks that context if required, then locks the
  schedule. The schedule-to-plan and guide relationships are revalidated after the schedule
  lock. Cancellation locks the booking only after the plan and schedule.
- Booking requires a Published plan and a future schedule whose status is exactly
  `Scheduled`. A `Cancelled` schedule cannot be booked. No Active-guide prerequisite or new
  schedule status is introduced.
- The seat equation applies while a schedule remains `Scheduled`:
  `available_seats = total_seats - SUM(participant_count WHERE status='Confirmed')`.
  Phase 6 cancels Confirmed bookings and sets `available_seats` to zero when cancelling a
  schedule. Zero represents no remaining bookable seats; the SRS does not prescribe a
  cancelled-schedule value or extend the Scheduled-schedule equation to Cancelled schedules.
  Phase 7 reports zero remaining bookable seats for a Cancelled schedule as a documented
  implementation convention.
- The existing unique index is unchanged. It permits a new Confirmed booking after an earlier
  cancellation, but cancelling that later booking conflicts with the earlier Cancelled tuple.
  Phase 7 returns HTTP 409 and rolls back that second cancellation completely.

## Retained architectural conditions

- Phase 6 has a cross-schedule overlap-lock inversion and a conditional stale-guide lock
  sequence. Phase 5 has an unspecified multi-row lock order. These findings remain
  unresolved approval conditions; Phase 7 does not rewrite Phase 3–6 behavior.
- Phase 7 rolls back and returns a consistent conflict response for MariaDB deadlocks and
  lock timeouts. No global deadlock-freedom claim is made. The verification report
  distinguishes synthetic error-mapping coverage from faults induced against a live
  database.
- The cancelled-schedule `remaining_seats=0` behavior is an implementation convention, not
  an explicit SRS rule, and remains subject to formal review.

## Review boundaries

The preceding plan review inspected the Phase 5/6 schedule lifecycle and locking sources,
the approved SRS, schema, and relevant Phase 6 tests. It did not change Phase 3–6 source,
database schema, records, or seed data. No migration was executed.
