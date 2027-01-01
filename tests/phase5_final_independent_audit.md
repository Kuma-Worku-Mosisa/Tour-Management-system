# Phase 5 Final Independent Verification and SRS Compliance Audit

## 1. Executive Summary

**Final recommendation: DO NOT APPROVE**

The implementation has improved substantially, and the source/test evidence resolves many
original findings. However, the two concurrency conditions are not satisfied by static
inspection or ordinary sequential tests. There is no future booking-creation implementation,
no demonstrated lock-contract compatibility, and no multi-connection concurrency stress test.
Accordingly, race-safe deletion cannot be VERIFIED as complete.

This report is read-only; no application code, records, schema, or seed data was changed,
and no mutating test or cleanup was executed.

## 2. Resolution of Original Findings

| Original finding | Resolution status | Evidence |
|---|---|---|
| FR-TPL-04 race-safe deletion | NOT VERIFIED | Transaction/locks added, but future booking creator absent and no concurrent stress test |
| Manager own-plan management | VERIFIED | Repository Manager ownership filter and controller owner checks |
| Another-Manager isolation | VERIFIED by source/tests reported | Cross-owner update/delete/show checks and remediation suite |
| Admin all statuses | VERIFIED by source/reported test | Repository Admin is not restricted; remediation test status filter |
| Customer restrictions | VERIFIED | Routes/role guards and remediation suite |
| Future confirmed protection | VERIFIED sequentially; concurrency NOT VERIFIED | 409 fixture test reported; lock SQL source |
| Historical preservation | VERIFIED for isolated fixture | FK/schedule/booking fixture report |
| Place deletion with associations | VERIFIED sequentially; race NOT VERIFIED | Transaction/reference lock source and 409 fixture |
| FR-TPL-06 available seats | VERIFIED with limitation | Sum of Scheduled schedule `available_seats`; meaning and booked-seat source should be confirmed |
| Guide details | VERIFIED for public owner guide fields | Owner guide/profile query |
| Consecutive visit order | VERIFIED | Consecutive-order validation |
| Duplicate associations | VERIFIED | Duplicate place rejection |

## 3. Transaction and Lock Analysis

### Tour-plan deletion

The delete controller starts a transaction and:

1. Locks `tour_plans.id` with `SELECT ... FOR UPDATE`.
2. Rechecks authorization.
3. Locks matching schedules with `SELECT id FROM schedules WHERE tour_plan_id = :id FOR UPDATE`.
4. If schedules exist, queries matching bookings and schedules with `FOR UPDATE`.
5. Returns 409 if a Confirmed future booking exists.
6. Deletes the plan and commits.

Rollback occurs on application and PDO/related-record failures.

The plan deletion transaction is atomic for its own statements. It is not established to be
concurrently safe against a future booking implementation that does not follow a compatible
lock contract.

### MariaDB/InnoDB validity

The relevant tables are InnoDB and the locks are valid MariaDB 10.4 syntax. However,
valid `FOR UPDATE` syntax alone does not prove a protocol. Lock scope depends on indexes,
query plans, transaction isolation, and competing transactions.

- `tour_plans.id` is primary-key indexed.
- `schedules.tour_plan_id` is indexed by `idx_schedules_plan_status_start`.
- `bookings.schedule_id/status` is indexed by `idx_bookings_schedule_status`.
- `tour_plan_places.place_id` is indexed.

Potential optimizer/locking scope must still be validated in MariaDB EXPLAIN and
multi-connection tests. The separate schedule and booking locking queries could leave
ordering/deadlock concerns if a future booking transaction locks schedules/bookings in
a different order.

### Foreign keys

- `tour_plan_places.tour_plan_id` cascades delete.
- `schedules.tour_plan_id` has RESTRICT/no ON DELETE action.
- `bookings.schedule_id` has RESTRICT/no ON DELETE action.
- A schedule or booking therefore prevents plan deletion by FK behavior if the application
  check/transaction is bypassed or races.
- The SRS historical-record intent is consistent with non-cascading schedules/bookings,
  but deleting a plan with no schedules is possible and deleting tour-plan-place associations
  cascades. This audit did not execute destructive FK tests.

## 4. Future Booking-Creation Contract

No future booking creation implementation exists in this Phase 5 codebase, so the contract
is not implementable/verified here.

Minimum proposed contract, not implemented or verified:

1. Lock the target `tour_plans` row and target `schedules` row in a consistent order.
2. For plan/schedule deletion coordination, acquire the plan row lock before the schedule
   and booking locks (the deletion implementation currently acquires plan then schedules).
3. Booking creation should lock schedule(s) with `SELECT ... FOR UPDATE`, then check
   future Confirmed bookings/capacity, insert, and commit.
4. If it needs plan context, it should lock the plan row first, then schedule row(s), to
   reduce lock-order inversions.
5. Deletion locks plan then schedules. Future creation should not lock schedule then plan,
   or deadlock risk increases.
6. Booking check/insert must happen while schedule/plan locks remain held.
7. Both transactions should retry deadlock/lock-wait failures and return consistent errors;
   callers must not retry booking insertion unsafely.

The remediation report's statement that future creation should preserve "InnoDB
foreign-key/shared-lock coordination" is too vague to satisfy the requested exact contract.
No application code demonstrates this protocol, and therefore coordination is NOT VERIFIED.

## 5. Place Deletion Integrity

Place deletion is one transaction: place `FOR UPDATE`, `tour_plan_places.place_id FOR UPDATE`,
then delete/commit or rollback.

Strength:

- Primary place lock and association-row lock reduce association races.
- FK `tour_plan_places.place_id` RESTRICT and `tour_plan_places.tour_plan_id` cascade protect
  database relations.

Limitations:

- Concurrent association creation can depend on FK shared locks; no multi-connection test
  demonstrates that the place X lock and association insert are serialized as intended.
- `SELECT tour_plan_id FROM tour_plan_places WHERE place_id = :id FOR UPDATE` must use
  `idx_tour_plan_places_place` (it should) and no orphan expected. Query plan/locking scope
  should be stress-tested.
- Place deletion race safety and orphan prevention are NOT VERIFIED concurrently.

## 6. Original Findings Resolution

### Manager and Admin

- Manager list filters to owner.
- Manager show/update/delete ownership is source-checked.
- Admin routes have no cross-manager restriction.
- Reported another-Manager and status tests are not source of independent audit; test file
  coverage should be independently rerun under the requested read-only final audit, but
  mutating tests were not rerun.

### FR-TPL-06

The detail response sums `available_seats` only for Scheduled schedules. The SRS exact
"available seats" semantics and whether this is plan/schedule aggregate or schedule field
cannot be established confidently from source/test evidence. Guide fields are owner guide
profile fields and likely match public guide detail, but unauthorized restricted fields are
not a separate tested surface.

### Historical and confirmed bookings

Sequential fixtures reportedly pass. Cancelled historical booking is not a reason for
FR-TPL-04 future-confirmed protection, but schedules/booking FKs block plan deletion. The
test's "historical schedule/booking fixture blocks plan deletion" is consistent with RESTRICT
FKs, not application historical-preservation logic.

## 7. Test Coverage Assessment

Reported 22 PASS remediation test is source-inspected, but this audit did not execute
mutating tests. Ordinary sequential tests do not establish:

- concurrent delete/booking insertion;
- concurrent delete/place-association insertion;
- deadlock/retry behavior;
- lock wait behavior;
- isolation/optimizer differences.

Tests cover ownership, 409 future fixture, historical FK preservation, place association,
ordered places and duplicate places sequentially.

## 8. Regression and Database Preservation

Read-only health/docs passed. Read-only database checks found 3 demo users and 0 Phase 4
test users. This audit did not verify schema/seed not re-imported from logs/artifacts;
source inspection and prior report are required, not independent proof.

No schema or seed re-import was performed during this audit.

No Phase 6 schedule/booking-management route found; only read-only schedule data included
in tour-plan detail and Phase 5 deletion fixture logic.

## 9. Remaining Risks

1. No implemented future booking transaction/lock contract.
2. No concurrent multi-connection test.
3. No `EXPLAIN`/locking-scope verification for FOR UPDATE queries.
4. No deadlock/retry test.
5. Potential lock-order/deadlock with future booking locking schedule then plan.
6. Plan deletion with no schedules relies on FK parent shared-lock behavior versus schedule
   creation; no concurrent schedule-create test.
7. Place association race no concurrent test.
8. `futureConfirmedBookingsForUpdate` locks schedules and then bookings/schedules join;
   locking scope may differ by optimizer and MariaDB version.

## 10. Overall Classification

- VERIFIED: ownership source, many sequential tests, FKs, cleanup, Phase boundaries.
- NOT VERIFIED: concurrent race safety, future booking contract, concurrency stress,
  EXPLAIN/lock scope, place race.
- NOT APPLICABLE: booking creation is later-phase and was not added.

## Final Recommendation

**DO NOT APPROVE**

The Phase 5 implementation resolves many audit findings, but the requested concurrent
conditions remain unverified and the future booking lock contract is not implemented or
demonstrated. APPROVE requires multi-connection concurrency tests, lock-scope/EXPLAIN
validation on MariaDB 10.4, and a compatible future booking transaction contract or a
database-level invariant that independently guarantees serialization.
