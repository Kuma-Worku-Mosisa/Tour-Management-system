# Phase 5 Concurrency Test Report

## Executed

The dedicated separate-PDO script was executed:

- `delete-versus-booking-fixture`: deleter=409; booking=committed
- `place-delete-versus-association`: place-deleter=committed; association=23000/PDOException

The delete-versus-booking fixture serialized on the plan lock; the deleter observed protected
booking state and returned 409, while the fixture booking transaction completed afterward.
The place-delete worker deleted an unassociated place; the association worker failed FK
insertion afterward.

Actual cleanup verification: concurrency plans=0, places=0, customers=0.

## Database and transaction observations

- Relevant tables are InnoDB.
- Plan, schedule, booking, place and association primary/foreign-key indexes support the
  intended lock/constraint checks.
- Separate PDO connections were used.
- Deterministic barrier files were used for attempted-operation synchronization.
- No arbitrary sleep was used.

## NOT VERIFIED

- Association reordering versus concurrent association update.
- Deadlock/lock-timeout handling.
- Transaction failure/rollback under concurrent association replacement.
- Full lock-scope and query-plan verification.
- Future booking creation implementation because it is outside Phase 5.

## Current verification additions

- Association reordering: A committed, B committed in a serialized final valid order.
- Controlled association rollback: original associations restored.
- Deadlock: reproduced; SQLSTATE 40001 / MariaDB 1213 in one worker; peer committed.
- Lock timeout: reproduced; SQLSTATE HY000 / MariaDB 1205 in waiter.
- Association reordering-versus-update and full lock scope remain bounded/NOT VERIFIED.

## Latest executed evidence

- Expanded separate-PDO concurrency script produced:
  delete-vs-fixture (deleter 409, booking committed),
  place-vs-association (place deleter committed, association FK error),
  association reorder (both workers committed), and
  controlled rollback (original rows restored).
- Deadlock script: SQLSTATE 40001 / MariaDB 1213 in one worker.
- Timeout script: SQLSTATE HY000 / MariaDB 1205 in waiter.
- Cleanup: concurrency plans=0, places=0, customers=0.
- `@@tx_isolation=REPEATABLE-READ`.
- EXPLAIN observed place primary key and place-association/schedule indexes; usable live
  plan/booking lock plans were unavailable because no relevant rows existed.

## Cleanup

The concurrency script contains targeted cleanup. Separate cleanup verification should report
zero concurrency plans, places, and customers.
