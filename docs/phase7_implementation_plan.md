# Phase 7 Booking and Participant Management Implementation Plan

## 1. Scope

Phase 7 implements only FR-BKG-01 to FR-BKG-08 and FR-PAR-01 to FR-PAR-04.
It excludes external services, payment, frontend, participant-management APIs outside the
specified schedule-participant read endpoint, and booking cancellation APIs used by external
systems beyond the SRS-defined tourist cancellation endpoint.

## 2. SRS and Existing Schema

Relevant SRS requirements:

- FR-BKG-01: Customer booking input.
- FR-BKG-02: schedule, Published plan, future departure, capacity, atomic reservation.
- FR-BKG-03: price calculation and unique reference.
- FR-BKG-04: Confirmed success and Confirmed/Cancelled statuses.
- FR-BKG-05: duplicate active booking rejection.
- FR-BKG-06: own booking list/detail.
- FR-BKG-07: own cancellation at least 24 hours before departure and seat restoration.
- FR-BKG-08: other groups create/read using tourist bearer token.
- FR-PAR-01/02: authorized guide participant and capacity information.
- FR-PAR-03: Admin any schedule.
- FR-PAR-04: unauthorized Manager 403.

Actual principal tables:

- `tour_plans`
- `schedules`
- `bookings`
- `users`
- `guide_profiles`

Actual relevant booking fields:

- `id`
- `booking_reference`
- `schedule_id`
- `customer_id`
- `participant_count`
- `participant_names`
- `contact_phone`
- `total_price`
- `currency`
- `status`
- `created_at`
- `updated_at`

Actual schema supports the requirements:

- `booking_reference` unique
- `uq_bookings_customer_schedule(customer_id,schedule_id,status)` exists
- `participant_names` JSON and participant count exist
- schedule `available_seats` exists
- tour plan `price/currency/status`
- schedule guide/plan relationships

Schema changes assessment:

- No immediate schema change is required for core Phase 7 fields.
- Exact MariaDB index:
  `UNIQUE KEY uq_bookings_customer_schedule(customer_id,schedule_id,status)`.
- It permits at most one tuple with status Confirmed and at most one tuple with status
  Cancelled for the same customer and schedule.
- Confirmed -> Cancelled: the first booking may be cancelled and its status tuple changes
  to Cancelled.
- A later new Confirmed row may be created because `(customer,schedule,Confirmed)` is free.
- Cancelling that later row attempts `(customer,schedule,Cancelled)` and conflicts with the
  existing Cancelled tuple. The operation must roll back and an appropriate 409 response is
  required.
- The full repeated sequence Confirmed -> Cancelled -> Confirmed -> Cancelled is therefore
  not supported under the existing index. Unlimited cancellation history is not supported.
- No schema migration is proposed or executed. A future active-only uniqueness design requires
  separate approval and migration analysis.
- No unnecessary migration is proposed.
- Confirmed participant accounting should use `SUM(participant_count)` rather than counting
  booking rows.
- Booking creation and customer cancellation should maintain the seat equation while the
  schedule remains `Scheduled`, using participant counts.
- Any future schema correction requires separate explicit approval and migration analysis;
  none is proposed or implemented here.

## 3. Implementation Files

Created:

- `backend/repositories/BookingRepository.php`
- `backend/services/BookingService.php`
- `backend/controllers/BookingController.php`
- `backend/controllers/ParticipantController.php`
- `tests/phase7_test_support.php`
- `tests/phase7_bookings_test.php`
- `tests/phase7_participants_test.php`
- `tests/phase7_concurrency_test.php`
- `tests/phase7_database_error_test.php`
- `tests/phase7_cleanup_verification.php`
- `docs/phase7-api-documentation.md`
- `docs/phase7_verification.md`
- `docs/phase7_outstanding_risks.md`

Modified for route/class wiring, with no Phase 3–6 domain changes:

- `backend/routes/api.php`
- `backend/public/index.php`

Updated documentation:

- `docs/phase7_implementation_plan.md` (actual execution traceability and files)
- `docs/phase7_plan_final_review.md` (status and final planning decisions)

Do not rewrite existing Phase 5/6 repositories/controllers.

## 4. Endpoints

| Method | Endpoint | Roles |
|---|---|---|
| POST | `/api/v1/bookings` | Customer |
| GET | `/api/v1/bookings` | Customer |
| GET | `/api/v1/bookings/{id}` | Customer |
| PUT | `/api/v1/bookings/{id}/cancel` | Customer |
| GET | `/api/v1/schedules/{id}/participants` | Owner/assigned Manager, Admin |

FR-BKG-08: external/other-group applications present the tourist's token and call the same
authenticated endpoints. No separate mechanism is proposed.

## 5. Booking Creation Transaction and Lock Order

Phase 7 should use the parent-first hierarchy used by the normal Phase 5/6 transaction paths:

1. Lock tour plan.
2. Lock guide/schedule assignment records only as required.
3. Lock schedule.
4. Lock relevant booking/customer rows.
5. Insert booking and update schedule seats.

Booking creation first performs a non-locking schedule lookup only to identify the schedule and
plan IDs, then begins the transaction and locks the plan. After acquiring the plan lock, it
re-reads the schedule without a row lock to obtain the current guide assignment. It locks that
current guide/context row if required, then locks the schedule. It must not lock a guide using
only a potentially stale guide ID from the preliminary lookup. After locking the schedule, it
revalidates the schedule-to-plan and guide relationships.

Booking cancellation must also use the parent-first order. It must not lock the booking first
and then acquire the schedule lock.

For booking creation:

1. Validate request and participant count/names.
2. Perform a non-locking schedule lookup only to identify the schedule and tour plan IDs.
3. Begin transaction.
4. Lock the tour plan with `FOR UPDATE`.
5. Re-read the schedule without a row lock and obtain its current guide assignment.
6. Lock the current guide/context row if required; do not use a guide ID solely from the
   preliminary lookup. Then lock the schedule with `FOR UPDATE`.
7. Revalidate the schedule-to-plan and guide relationships. Booking requires the associated
   plan to be Published and the schedule departure to be in the future with status exactly
   `Scheduled`. A `Cancelled` schedule cannot be booked.
8. Lock/inspect existing Confirmed bookings and check for a duplicate active booking for the
   authenticated customer.
9. Calculate confirmed participant total from `SUM(participant_count)`.
10. Verify `confirmedParticipants + requested <= total_seats`.
11. Insert booking Confirmed and set
   `available_seats = total_seats - confirmedParticipants - requested`.
12. Commit.

The existing schedule status enum contains only `Scheduled` and `Cancelled`. Phase 6 creates
schedules as `Scheduled` and changes them to `Cancelled` on cancellation; Phase 7 must not
introduce other status values.

Do not require the assigned guide to be Active as a booking eligibility condition; this
restriction is not established by the approved requirements or an existing approved business
rule. If a guide/context row is locked to coordinate assignment changes, that lock does not
make guide activity a booking prerequisite.

Concurrent booking requests lock the schedule row, serializing seat checks and updates.
If no row lock is acquired before aggregate booking check, overbooking remains possible.

## 6. Cancellation Transaction

1. Perform preliminary non-locking lookups only to identify the booking, its `schedule_id`,
   and the schedule's `tour_plan_id`. Preliminary customer, status, and guide values are not
   authoritative and must not be used for locked decisions.
2. Begin the transaction.
3. Lock the identified tour plan with `FOR UPDATE`.
4. Re-read the schedule without a row lock to obtain its current guide assignment.
5. Lock the current guide/context row if required. Do not lock a guide using only an ID from
   the preliminary lookup, and do not impose an Active-guide eligibility check.
6. Lock the identified schedule with `FOR UPDATE`.
7. Revalidate the schedule-to-plan and guide relationships against the locked schedule.
   The schedule must still be the identified schedule under the locked plan.
8. Lock the target booking.
9. Revalidate, using the locked rows, that the booking still refers to this schedule, belongs
   to the authenticated customer, is Confirmed, and meets the cancellation deadline.
10. Set the booking to Cancelled.
11. Recompute confirmed participants with `SUM(participant_count)` and set available seats to
   `total_seats - confirmedParticipants`; verify the seat invariant in this transaction.
12. Commit.

If changing the status to Cancelled violates the existing booking unique key because a
Cancelled tuple already exists, roll back the entire transaction and return the consistent
HTTP 409 conflict response. Do not leave a partial booking or seat update.

This plan -> guide/context -> schedule -> booking order avoids the prior booking-first/schedule-second
inversion. Phase 6 schedule cancellation locks the schedule before confirmed bookings; Phase 7
booking creation/cancellation must coordinate on the plan and schedule locks and revalidate
schedule/booking status before mutation.

For cancellation, preliminary non-locking reads identify IDs only and acquire no locks. After
the plan lock, the current schedule/guide assignment is re-read without a row lock; Phase 7
then uses plan → current guide/context if required → schedule → booking locking. It revalidates
the schedule relationships, booking association, customer ownership, status, and deadline
before mutation. No booking locking read may precede the plan and schedule locks.

## 7. Interaction with Phase 5/6

Source-level transaction and lock findings (controller methods own the transaction boundaries;
the relevant service methods validate inputs and do not start transactions or acquire row locks):

- **Tour-plan deletion (Phase 5):** an unlocked `find()` and authorization check occur before
  the transaction. Inside the transaction, `findForUpdate()` locks the plan; then
  `futureConfirmedBookingsForUpdate()` locks that plan's schedule rows with `FOR UPDATE`,
  followed by matching Confirmed booking rows with `FOR UPDATE`. The plan is deleted and the
  transaction commits. Expected validation/database conflicts roll back. Neither multi-row
  locking SELECT specifies `ORDER BY`, so the source does not define a stable lock order for
  those schedule and booking sets.
- **Schedule creation (Phase 6):** transaction begins before locking. It locks the plan with
  `FOR UPDATE`, then locks the plan owner when needed and the target guide with `FOR UPDATE`,
  then locks overlapping schedule rows using `ORDER BY id FOR UPDATE`. It inserts the new
  schedule and commits; caught validation/database exceptions roll back.
- **Schedule update (Phase 6):** transaction begins, then `findSchedule()` performs an unlocked
  preliminary read. It locks the plan, locks the guide ID from that preliminary read, locks
  the schedule, locks the schedule's current guide again, and locks overlapping schedules
  using `ORDER BY id FOR UPDATE`. It reads confirmed participant totals and updates the
  schedule (the update is also a database write lock), then commits; caught exceptions roll
  back. If the guide assignment changes between the preliminary read and the plan lock, the
  second guide lock can be a new guide-row lock acquired after the schedule lock.
- **Schedule cancellation (Phase 6):** transaction begins, then `findSchedule()` is an unlocked
  preliminary read. It locks the plan, the guide from that read, the schedule, and Confirmed
  booking rows using `ORDER BY id FOR UPDATE`. It updates the schedule to `Cancelled` with
  `available_seats = 0`, updates those booking rows to `Cancelled`, and commits; caught
  exceptions roll back. The guide value used here comes from the preliminary read; this is an
  existing Phase 6 sequence and must not be copied as a stale guide-lock strategy in Phase 7.
- **Guide reassignment (Phase 6):** transaction begins, then `findSchedule()` is an unlocked
  preliminary read used to identify the plan. It locks the plan, the target guide, the
  schedule, and overlapping schedules using `ORDER BY id FOR UPDATE`. It updates the schedule
  and commits; caught exceptions roll back. The old guide row is not explicitly locked.
- **Tour-plan schedule/guide services:** `ScheduleService` and `TourPlanService` perform
  validation; transaction and row-lock operations above are in the controllers/repositories.

The approved SRS requires available seats for upcoming schedules and remaining seats in
participant information, but does not define a seat equation or the available-seat value for
Cancelled schedules. Phase 6's listing applies the participant-based equation to upcoming
`Scheduled` schedules. Its cancellation lifecycle changes the schedule to `Cancelled`,
cancels its Confirmed bookings, and sets `available_seats` to zero. This represents zero
bookable seats, not mathematical unused capacity, and is not an SRS-wide invariant failure.
The existing Phase 6 cancellation test verifies the status and cancelled booking count but
does not assert the post-cancellation seat value. The participant endpoint convention for
Cancelled schedules remains an implementation choice requiring explicit documentation and
formal review; this plan uses zero remaining bookable seats for a Cancelled schedule.

For the normal uncontended paths, parent-row acquisition is plan → guide/context → schedule;
where applicable, booking rows follow schedule rows. A preliminary non-locking schedule read
does not acquire a schedule lock and does not change that order. Tour-plan deletion likewise
locks plan → schedules → bookings. Phase 7 must use plan → guide/context as required → schedule
→ booking and must never introduce booking-first/schedule-second locking.

However, the source does not establish a globally safe lock order for all Phase 6 overlap
operations:

- **Genuine schedule-row inversion:** two GuideController reassignment transactions for
  different plans can target each other's currently assigned guides. For overlapping schedules
  A and B where A has the lower ID, transaction A→B can lock its target guide and schedule A,
  then wait for B in the overlap query; transaction B→A can lock its different target guide
  and schedule B, then wait for A. This forms a schedule-row deadlock even though each overlap
  query orders its result by ID: each transaction has already locked its target schedule
  before the ordered overlap query.
- **Conditional guide-row inversion in schedule update:** the unlocked preliminary lookup can
  observe the old guide, then a reassignment can commit before the update acquires the plan
  lock. The update can consequently lock the old guide, then the schedule, then the current
  guide. A concurrent operation holding the current guide and waiting for that schedule in
  its overlap query can form a cycle.

The reassignment cycle is a genuine source-level schedule-row lock inversion. The stale-guide
sequence is a conditional guide-after-schedule acquisition, and the unordered multi-row locks
in plan deletion leave their acquisition sequence unspecified. These findings prevent claiming
full cross-operation compatibility even though the normal parent-row order is plan → guide →
schedule → booking. Do not rewrite Phase 5/6 code in Phase 7. Resolving these cases or supplying
a documented concurrency proof (including deadlock/rollback behavior) remains a formal
condition before final Phase 7 approval. Phase 7 should also handle database deadlock/lock-timeout
outcomes explicitly and verify complete rollback.

## 8. Participant Endpoint

Manager authorization:

- Owner of plan OR guide_id assigned to schedule.

Admin:

- any schedule.

Customer:

- forbidden.

Response:

- booking reference
- participant names
- contact phone
- participant count
- booking status
- total confirmed participants
- remaining seats

## 9. FR-BKG-08

No separate auth mechanism: authenticated tourist bearer token identifies customer.
Other-group applications can call the same endpoints by presenting that tourist token.
Server must ensure the customer cannot specify/operate on another customer ID.

## 10. Database Change Assessment

No mandatory schema change identified for basic Phase 7 implementation. Existing fields,
indexes, FKs, and enums cover the required data.

Potential future hardening (not proposed for implementation):

- The existing unique key already prevents duplicate Confirmed tuples. Any different
  uniqueness behavior would require separate schema approval; no alternative design is
  proposed here.
- Core concurrency is enforced by transaction locks and explicit duplicate check.

## 11. Test Plan

- Customer creates valid booking.
- Published plan required.
- Past schedule rejected.
- Only a future schedule with status exactly `Scheduled` can be booked; `Cancelled` is rejected.
- insufficient seats 409.
- concurrent overbooking prevented.
- duplicate active booking 409.
- unique reference.
- own booking list/detail.
- cross-customer forbidden.
- cancellation 24-hour boundary.
- cancellation restores exact participant count.
- already cancelled rejected.
- participants owner guide.
- assigned guide.
- unauthorized Manager 403.
- Admin any schedule.
- remaining seats and confirmed totals.
- FR-BKG-08 tourist-token create/read.

- First Confirmed -> Cancelled: permitted.
- New Confirmed after earlier cancellation: permitted.
- Second cancellation: unique-key conflict on `(customer,schedule,Cancelled)` expected;
  rollback required and API conflict response.
- Only one Confirmed tuple and only one Cancelled tuple exact tuple for customer/schedule.

## 11A. Seat invariant and verification

For every schedule whose status remains `Scheduled`:

`available_seats = total_seats - SUM(participant_count for status='Confirmed')`

The schedule row is locked before aggregate confirmed participant calculation and seat
availability update. Application checks and SQL updates must keep this invariant:

- Booking creation: Confirmed sum + requested participants <= total seats; update available
  seats from the recomputed sum.
- Booking cancellation: after changing target booking to Cancelled, recompute Confirmed sum
  and set available seats to total minus that sum.
- Schedule cancellation: Phase 6 changes Confirmed bookings to Cancelled and sets
  `available_seats = 0`. The seat equation above is scoped to schedules that remain
  `Scheduled` and is not asserted for a `Cancelled` schedule.

After booking creation and customer cancellation, verification should read the schedule and
Confirmed aggregate within the same transaction and reject/roll back if the schedule remains
`Scheduled` and the equation is inconsistent. This protects against stale `available_seats`
values and participant-count drift. It does not impose that equation on `Cancelled`
schedules.

## 11B. Cancellation boundary and timezone

Use the SRS "at least 24 hours before departure". A departure exactly 24 hours from the
application timestamp is permitted. Departure less than 24 hours is rejected.

Timezone convention: application and database timestamps are interpreted consistently in
the configured application timezone, stored/computed in that timezone, and no browser-local
timezone is trusted for authorization. For exact boundary testing, convert to a fixed test
timezone/UTC and compare instants, not local wall-clock strings.

## 11C. Participant endpoint details

`GET /api/v1/schedules/{id}/participants` includes Confirmed and Cancelled booking history.

- Confirmed participant total sums `participant_count` for Confirmed bookings only.
- For a `Scheduled` schedule, remaining seats = total seats minus Confirmed participant total.
- For a `Cancelled` schedule, report zero remaining bookable seats; this is a documented
  implementation convention, not an explicit SRS rule.
- Cancelled bookings do not consume seats.
- Pagination uses `page` and `limit`.
- Admin may view any schedule.
- Manager may view only schedules for plans owned or assigned schedules.
- Customer cannot access.

FR-WS-05 pagination: both booking list and participant list validate positive `page`,
bounded positive `limit`, and return consistent pagination metadata. Boundary tests include
page=0, limit=0, limit above approved maximum, and valid maximum.

## 12. Regression

- Phase 3 health/docs.
- Phase 4 authentication/role.
- Phase 5 place/tour-plan APIs.
- Phase 6 schedule/guide APIs.
- Phase 6 schedule cancellation behavior remains a regression check; its `available_seats=0`
  state is outside the Scheduled-only seat equation.
- Demo account/historical record preservation.

## 13. Remaining Decisions for Approval

Remaining architectural conditions:

- The Phase 6 cross-schedule overlap-lock inversion and conditional stale-guide lock sequence
  described in Section 7, and the unspecified multi-row lock order in Phase 5 deletion, must
  be resolved or supported by a documented concurrency proof, including deadlock/rollback
  behavior, before final Phase 7 approval.
- The SRS does not specify the participant endpoint's remaining-seat value for Cancelled
  schedules. This plan uses zero remaining bookable seats; retain this as a documented
  implementation convention for formal review, not as an SRS-derived requirement.
- Phase 7 must roll back completely on MariaDB deadlock and lock-timeout errors and return
  consistent API responses. No global deadlock freedom is claimed.
- No schema change is planned for Stage 1.

## 13A. Active guide restriction

The proposed assigned-guide-active check is not retained as a booking eligibility rule unless
the approved SRS or an existing approved business rule explicitly requires it. The current
plan does not use guide active status as a Phase 7 booking prerequisite.

## 14. FR-BKG/FR-PAR Requirement-to-Test Matrix

| Requirement | Implementation surface | Executed test cases | Result |
|---|---|---|---|
| FR-BKG-01 | POST `/api/v1/bookings` | valid Customer input, participant count/names/phone; client identity field rejected | Executed |
| FR-BKG-02 | booking repository/service transaction | Published/future/Scheduled eligibility; past, Cancelled, and Draft rejection; inactive guide allowed; capacity; concurrent reservation serialization | Executed |
| FR-BKG-03 | booking service/repository | participant-based price total and generated reference | Executed |
| FR-BKG-04 | booking repository/controller | Confirmed creation, successful cancellation, historical status behavior | Executed |
| FR-BKG-05 | transaction duplicate check + unique key | active duplicate 409; later booking permitted; second cancellation unique-key conflict and complete rollback | Executed |
| FR-BKG-06 | GET list/detail | customer-only list, own detail, cross-customer 404 | Executed |
| FR-BKG-07 | PUT cancel | ownership, exact 24-hour boundary, under-24-hour rejection, seat restoration | Executed |
| FR-BKG-08 | existing tourist Bearer auth + same endpoints | tourist Bearer token creates, lists, and reads bookings | Executed |
| FR-PAR-01 | participant repository/controller | owner and assigned Manager participant history/fields | Executed |
| FR-PAR-02 | participant repository/controller | Confirmed participant sum, Scheduled remaining seats, pagination | Executed |
| FR-PAR-03 | participant controller | Admin access to any schedule | Executed |
| FR-PAR-04 | participant controller | unrelated Manager 403; Customer denied | Executed |
| FR-WS-05 | booking and participant list endpoints | page/limit invalid and maximum-boundary cases | Executed |
| DB error handling | booking transaction exception mapping | synthetic MariaDB 1213/1205 mapped to HTTP 409; actual duplicate-key cancellation rollback | Executed; no live deadlock/timeout induced |

Additional repeated-cycle and pagination tests:

- First cancellation succeeds.
- New Confirmed after cancellation succeeds.
- Second cancellation is expected to conflict with existing Cancelled tuple and roll back.
- Second booking remains Confirmed, schedule available seats remain unchanged, and API
  returns a consistent conflict response.
- Exactly 24-hour cancellation permitted; less than 24 hours rejected.
- Booking and participant lists: page=0, limit=0, limit above approved maximum, and valid maximum.
