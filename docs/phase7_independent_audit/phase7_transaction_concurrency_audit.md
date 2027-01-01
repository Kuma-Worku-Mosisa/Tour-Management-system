# Phase 7 Transaction and Concurrency Audit

## Evidence boundary

This report is based on source inspection of Phase 5/6 and Phase 7 transactions, the live
MariaDB 10.4.32 index metadata, and existing tests/reports. No mutating or concurrency test
was run during this audit. Therefore, lock outcomes below are source-derived; global deadlock
freedom is **not** claimed.

## Actual Phase 5/6 transaction sequences

| Operation | Transaction and locks observed | Assessment |
|---|---|---|
| Tour-plan deletion | [TourPlanController::delete](../../backend/controllers/TourPlanController.php) performs a preliminary non-locking plan lookup/authorization, begins a transaction, then `findForUpdate()` locks the plan. `futureConfirmedBookingsForUpdate()` first locks all schedule rows for the plan with `SELECT ... FOR UPDATE` and no `ORDER BY`; it then locks matching confirmed booking rows with another `FOR UPDATE`, also without `ORDER BY`. Delete and commit follow; exceptions roll back. | Parent-first order is compatible with Phase 7 for a single plan. Multi-row schedule/booking acquisition order is unspecified and has not been proven safe against every concurrent operation. |
| Schedule creation | [ScheduleController::create](../../backend/controllers/ScheduleController.php) begins a transaction; locks the plan; may lock the owner guide and then the selected guide; locks overlapping Scheduled schedules ordered by ID; checks overlaps; inserts the schedule and commits. The overlap query is a locking read (`FOR UPDATE`). | Plan → guide → existing overlapping schedules. New schedule row is inserted rather than pre-locked. |
| Schedule update | [ScheduleController::update](../../backend/controllers/ScheduleController.php) begins a transaction; performs non-locking `findSchedule`; locks plan; locks the guide ID from the preliminary row; locks the target schedule; reads the authoritative guide ID from that locked row and locks that guide again; locks overlapping schedule rows ordered by ID; updates and commits. | Conditional stale-guide ordering exists: if the preliminary guide assignment changed before the plan lock was acquired, the transaction may hold the old guide and target schedule before requesting the current guide. It also locks the target schedule before other overlapping schedule rows. Cross-plan schedule/guide interactions have not been proven deadlock-free. |
| Schedule cancellation | [ScheduleController::cancel](../../backend/controllers/ScheduleController.php) begins a transaction; performs non-locking schedule lookup; locks plan; locks guide from the preliminary row; locks target schedule; locks Confirmed bookings ordered by booking ID; updates schedule to Cancelled/zero available seats; bulk-updates Confirmed bookings to Cancelled; commits. PDO failures roll back. | Plan → guide → schedule → bookings, but guide ID is based on the preliminary lookup and is not re-read after the plan lock. There is also the repeated-cancellation unique-key collision described below. |
| Guide reassignment | [GuideController::assign](../../backend/controllers/GuideController.php) begins a transaction; performs non-locking schedule lookup; locks plan; locks the *new* guide; locks target schedule; locks that guide's overlapping schedules ordered by ID; updates and commits. It does not lock the old guide row. | Plan → new guide → target schedule → overlapping schedules. Target schedule precedes other overlap rows; the old guide is not part of this transaction's lock set. |

The locking reads are explicit `FOR UPDATE` calls in
[ScheduleRepository.php](../../backend/repositories/ScheduleRepository.php) and
[TourPlanRepository.php](../../backend/repositories/TourPlanRepository.php). Writes to schedule
and booking rows additionally acquire InnoDB locks. Transaction boundaries and rollback
handlers are in the corresponding controllers.

## Phase 7 booking order

[BookingService::createBooking](../../backend/services/BookingService.php) and
[BookingService::cancelBooking](../../backend/services/BookingService.php) use the corrected
parent-first pattern:

1. A preliminary non-locking read identifies schedule/plan IDs.
2. Begin transaction and lock the plan.
3. Re-read schedule without a row lock to obtain the current guide assignment.
4. Lock current guide/context.
5. Lock schedule.
6. Lock relevant booking rows; cancellation locks the target booking only after the
   schedule.
7. Revalidate relationships, ownership, status, eligibility, and capacity/deadline.
8. Update booking/seats; verify the Scheduled-seat equation; commit, or roll back.

The source does not lock a booking before the plan/schedule locks and does not use a stale
preliminary guide ID for the guide lock.

## Cross-operation risks

1. **Phase 6 conditional stale-guide sequence remains.** Schedule update can lock a stale
   preliminary guide and target schedule before requesting the current guide. Existing guide
   reassignment can lock a new guide before the target schedule and then request overlapping
   schedule rows. A concurrent cross-plan sequence can therefore have a cycle-shaped wait
   path. This is a potential inversion derived from source, not an observed deadlock.
2. **Phase 6 target-before-overlap schedule locking remains.** Update and reassignment lock
   the target schedule before the overlap set. An `ORDER BY id` on the overlap query does not
   normalize acquisition relative to a target row already locked. Existing guide locks may
   serialize some same-guide cases but do not constitute a concurrency proof for all stale
   or cross-plan interleavings.
3. **Phase 5 multi-row order is unspecified.** Deletion locks a set of schedules and bookings
   without explicit ordering. No source evidence establishes a fixed acquisition sequence.
4. **Timezone mismatch affects lifecycle reads.** With no project `.env`, the application
   defaults to UTC in [app.php](../../backend/config/app.php); [`.env.example`](../../.env.example)
   instead proposes `Africa/Addis_Ababa`, while MariaDB session/system timezone is
   `SYSTEM`/`Africa/Nairobi`. [ScheduleService.php](../../backend/services/ScheduleService.php)
   normalizes date inputs through PHP's configured timezone; Phase 5/6 repositories compare
   those DATETIME values with SQL `NOW()`. No common database session timezone was configured
   or documented in the inspected setup.

These Phase 5/6 implementations were not changed. Before Phase 7 is formally approved, the
stale-guide and overlap-lock paths need either a separately authorized resolution or a
documented concurrency proof based on controlled MariaDB interleavings. Do not claim global
deadlock freedom.

## Unique-key and schedule cancellation conflict

Live metadata confirms the unique index:

```text
UNIQUE KEY uq_bookings_customer_schedule(customer_id, schedule_id, status)
```

It allows one Confirmed tuple and one Cancelled tuple for a customer/schedule. A customer
may cancel the first booking and create another Confirmed booking. When Phase 6 schedule
cancellation bulk-updates that second Confirmed row to Cancelled, it conflicts with the
first Cancelled tuple. The update fails and
[ScheduleController::cancel](../../backend/controllers/ScheduleController.php) rolls the
transaction back, so the schedule remains Scheduled and its Confirmed booking remains
Confirmed. This is a source/schema deduction; the case was not executed against live records.
No index change or migration is proposed or authorized here.

## Deadlock and timeout handling evidence

Phase 7 source maps MariaDB deadlock/lock-timeout database errors into a conflict response
and rolls back an active transaction. The existing
[phase7_database_error_test.php](../../tests/phase7_database_error_test.php) exercises
synthetic PDO error metadata through Reflection. It does not create an actual lock wait,
produce MariaDB error 1213/1205, or prove that all writes roll back. The
[phase7_concurrency_test.php](../../tests/phase7_concurrency_test.php) uses worker/barrier
coordination but was not run in this audit; its existing design does not by itself prove the
transactions overlapped at the database.

## Required verification before approval

- Run controlled, isolated tests for booking capacity and cancellation rollback.
- Force actual deadlock and lock-timeout outcomes on a disposable DB and verify complete
  rollback plus stable API envelopes.
- Test schedule cancellation after a customer's Cancelled → Confirmed rebooking history.
- Demonstrate a stable participant response under concurrent booking updates or provide a
  documented read-snapshot strategy.
- Do not use shared demo accounts or production/historical records for those tests.
