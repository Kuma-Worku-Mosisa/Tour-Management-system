# Phase 5 Transaction and Locking Contract

## Verified current behavior

Tour-plan deletion and place/association operations use InnoDB transactions and `FOR UPDATE`.
The exact future booking implementation does not exist in Phase 5 and is outside scope.

## Required future booking contract

A future booking creation transaction must:

1. Begin.
2. Lock the target `tour_plans` row.
3. Lock the target `schedules` row.
4. Check plan Published status, schedule state/time, capacity, and applicable confirmed
   bookings.
5. Insert the booking while plan/schedule locks are held.
6. Commit only after insert succeeds.

Plan deletion must lock plan then schedules. Future booking creation must use the same
plan-then-schedule order. It must not lock schedule then plan.

If a schedule is already locked, an operation must wait or follow bounded retry/deadlock
handling. No booking retry is safe unless its insert contract is idempotency-safe.

## Historical preservation

Schedules and bookings are non-cascading from tour plans/schedules. Historical records must
not be deleted or orphaned. FK RESTRICT behavior provides additional protection.

## Compatibility

The current deletion implementation is compatible with the documented plan-first,
schedule-second order only if the future booking implementation uses it and all relevant
records are locked. This end-to-end compatibility is NOT VERIFIED because booking creation
does not exist.
