# Phase 7 Outstanding Risks and Limitations

Phase 7 implementation is not formally approved or complete. Independent verification and
resolution or documented acceptance of the conditions below remain required.

## Phase 5/6 concurrency conditions

The source-level review found:

- **Phase 5 tour-plan deletion:** transaction locks the plan, then matching schedules, then
  Confirmed bookings. The multi-row locking queries do not specify a stable `ORDER BY`, so
  row-lock acquisition order is not defined by the source.
- **Phase 6 schedule creation:** plan, owner/target guide context where applicable, then
  overlapping schedules ordered by ID.
- **Phase 6 schedule update:** unlocked preliminary schedule read; transaction locks the plan,
  the guide from that read, the target schedule, the current guide again, then overlapping
  schedules ordered by ID. If assignment changes before the transaction obtains these locks,
  acquiring the current-guide row after the schedule can be a schedule-to-guide inversion.
- **Phase 6 schedule cancellation:** unlocked preliminary schedule read; transaction locks
  plan, guide from that read, schedule, and Confirmed bookings ordered by ID, then updates the
  schedule and bookings.
- **Phase 6 guide reassignment:** unlocked preliminary schedule read; transaction locks plan,
  target guide, target schedule, then overlapping schedules ordered by ID. The old guide is
  not explicitly locked.

The Phase 6 update and reassignment operations lock a target schedule before locking the
overlapping schedule set. Concurrent operations targeting different overlapping schedules
can therefore acquire the same schedule rows in conflicting orders. Together with the
conditional schedule-to-guide lock in update and Phase 5's unspecified multi-row order, this
means cross-operation compatibility and global deadlock freedom have not been proven.
Phase 3–6 implementation was not rewritten.

Phase 7 uses plan → freshly determined guide/context when required → schedule → booking and
does not lock a booking before its schedule. MariaDB deadlocks and lock timeouts are rolled
back and mapped to HTTP 409. Tests verify synthetic 1213/1205 mapping and a live duplicate-key
transaction rollback, but do not force a real MariaDB deadlock or timeout. A concurrency
proof or appropriate runtime evidence is still required before approval.

## Data-model and business-rule limitations

- `uq_bookings_customer_schedule(customer_id,schedule_id,status)` permits one Confirmed and
  one Cancelled tuple per customer/schedule. It permits rebooking after cancellation, but a
  later cancellation conflicts with the earlier Cancelled tuple. Phase 7 returns HTTP 409
  and rolls that cancellation back completely. No schema change is authorized or made.
- The SRS does not specify the remaining-seat value for a Cancelled schedule. Phase 6 sets
  available seats to zero on schedule cancellation and cancels all Confirmed bookings.
  Phase 7 reports `remaining_seats=0` for Cancelled schedules as zero bookable seats, not as
  an SRS-derived mathematical invariant. This convention requires formal review.
- The seat equation is enforced only for schedules that remain `Scheduled`.
- No Active-guide prerequisite was added to booking eligibility.

## Verification limitations

- Phase 7 tests used isolated generated accounts, plans, schedules, and bookings. Final
  cleanup verification found zero Phase 7 test plans, schedules, bookings, or users.
- Deadlock/timeout translation tests use synthetic PDO exceptions; those database faults
  were not induced against the live MariaDB server.
- Phase 5/6 regression suites passed, but that does not prove global concurrency safety.
- No payment, external provider, frontend, or out-of-scope API functionality was implemented.
