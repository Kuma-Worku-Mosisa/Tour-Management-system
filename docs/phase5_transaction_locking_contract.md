# Phase 5 Transaction and Locking Contract

## Tour-plan deletion

The deletion transaction must:

1. Begin an InnoDB transaction.
2. Lock the target `tour_plans` row with `SELECT ... FROM tour_plans WHERE id = ? FOR UPDATE`.
3. Lock schedules for the plan with `SELECT id FROM schedules WHERE tour_plan_id = ? FOR UPDATE`.
4. Lock matching confirmed/future bookings and their schedules while evaluating the delete
   protection.
5. Reject with HTTP 409 if a future confirmed booking exists.
6. Delete the plan and commit.
7. Roll back on any application or PDO failure.

The current implementation follows plan -> schedules -> booking rows. Existing schedules
and bookings may additionally be protected by RESTRICT foreign keys.

## Future booking creation contract

No booking API is implemented in Phase 5. A future booking operation must follow this
contract to coordinate with plan deletion:

1. Begin a transaction.
2. Lock the target `tour_plans` row first.
3. Lock the target `schedules` row(s) second.
4. Check plan status, schedule status/time, capacity, and relevant existing bookings.
5. Insert the confirmed booking while the plan/schedule locks are held.
6. Commit only after the insert succeeds.
7. A creator that cannot acquire locks or receives deadlock/lock-wait failure must roll back
   and retry only according to an idempotency-safe policy.

Deletion and future booking creation must not acquire plan/schedule locks in opposite order.
Deleting a plan must lock plan then schedules; future booking creation must also lock plan
then schedules.

## Association updates

Association updates must:

1. Begin a transaction.
2. Lock the tour-plan row first.
3. Lock the referenced place rows in a stable sorted order.
4. Validate and replace associations.
5. Commit only after all inserts succeed.

Place deletion must lock referencing plan rows first, then the place row and its association
rows. This provides the same plan -> place lock order used by association updates.

## Operational expectations

- Applications should handle SQLSTATE 40001 (deadlock) and lock timeout failures with bounded,
  idempotency-safe retry.
- Retries must not insert duplicate active bookings or partially replace associations.
- Multi-connection stress tests are required before claiming complete concurrency safety.
