# Phase 6 Implementation Plan

## Scope

Phase 6 implements only FR-SCH-01 to FR-SCH-05 and FR-GDE-01 to FR-GDE-05. It does not
implement booking creation/cancellation, participants, external services, payments,
frontend functionality, or booking-management APIs.

FR-SCH-03's limited internal status update to existing confirmed bookings is in scope;
booking creation/cancellation APIs and participant-management endpoints are not.

## SRS Mapping

| Requirement | Phase 6 behavior |
|---|---|
| FR-SCH-01 | Owner or Admin creates schedule for authorized plan; default seats = plan max; exactly one guide |
| FR-SCH-02 | Authorized owner/Admin updates schedule; total seats cannot be below Confirmed participant_count |
| FR-SCH-03 | Authorized owner/Admin cancels schedule atomically; Confirmed bookings become Cancelled and records are preserved |
| FR-SCH-04 | Prevent overlapping schedules for one guide |
| FR-SCH-05 | List upcoming plan schedules; available seats = schedule seats - SUM Confirmed participant_count |
| FR-GDE-01 | Exactly one assigned guide; default plan owner |
| FR-GDE-02 | Admin assign/reassign registered guide |
| FR-GDE-03 | Reject overlapping guide assignments |
| FR-GDE-04 | Manager lists assigned schedules |
| FR-GDE-05 | Public guide allowlist: name, languages, experience, specialization, biography |

Revision addendum: Managers may create/manage schedules only for plans they own; Admin may
manage schedules for any plan.

## Database

Existing principal table: `schedules`.

Required relationships:

- `schedules.tour_plan_id -> tour_plans.id`
- `schedules.guide_id -> users.id`
- `bookings.schedule_id -> schedules.id`

No schema change is proposed for the initial implementation. Locking and overlap tests must
use existing indexes:

- `idx_schedules_plan_status_start`
- `idx_schedules_guide_start`

A schema index change is not proposed unless locking/overlap testing demonstrates necessity.

## Proposed Files

Create:

- `backend/repositories/ScheduleRepository.php`
- `backend/services/ScheduleService.php`
- `backend/controllers/ScheduleController.php`
- `backend/controllers/GuideController.php`
- `tests/phase6_schedules_test.php`
- `tests/phase6_guides_test.php`
- `tests/phase6_regression_test.php`
- `tests/phase6_verification.md`
- `docs/phase6-api-documentation.md`

Modify:

- `backend/public/index.php` for class loading
- `backend/routes/api.php` for Phase 6 routes
- `backend/core/Router.php` only if route capabilities are insufficient
- Phase 5 detail response integration if schedule guide/seat information requires a change

No authentication or Phase 5 repository rewrite is planned.

## API Endpoints

From SRS Table 3:

- `POST /tour-plans/{id}/schedules`
- `GET /tour-plans/{id}/schedules`
- `PUT /schedules/{id}`
- `DELETE /schedules/{id}`
- `PUT /schedules/{id}/guide`
- `GET /guides/me/schedules`
- `GET /guides/{id}`

Exact request/response fields will follow existing SRS/controller envelope conventions.

## Permissions

- Schedule create:
  - Owner Manager
  - Admin
- Schedule update/cancel:
  - Owner Manager
  - Admin
- Assign/reassign:
  - Admin only
- Manager assigned schedules:
  - Manager
- Public guide profile:
  - Authenticated "Any" per SRS Table 3
- Participants:
  - not Phase 6

## Transactions and Concurrency

- Schedule create/update/assignment: transaction; lock plan/schedule/guide rows as needed.
- Guide overlap: lock guide schedules by guide ID in an overlap query; check within
  transaction. Database-level exclusion equivalent is not proposed initially.
- Schedule update seat reduction:
  - lock schedule; sum `participant_count` for Confirmed bookings and reject below confirmed
    participants, not merely booking-record count.
  - no booking API is implemented; fixture SQL may test this in later tests.
- Schedule cancellation:
  - lock schedule and relevant Confirmed bookings; set schedule Cancelled and update only
    Confirmed bookings to Cancelled in one transaction; preserve rows and roll back on failure.
- Guide overlap:
  - create/reassignment and overlap check run in one transaction.
  - lock relevant guide schedules consistently; sequential overlap query alone is insufficient.
  - separate-PDO concurrency verification is required for simultaneous conflicting operations.
- API/database concurrency errors must map consistently and must not report partial success.
- Preserve plan/schedule lock and delete protections.

## Dependencies

- Phase 5 tour-plan repository/controller authorization.
- Phase 4 AuthMiddleware and RoleGuard.
- Existing `users`, `guide_profiles`, `schedules`, `tour_plans`, `bookings`.
- Manager guide profile/default owner guide.

## Test Cases

- Owner Manager creates own-plan schedule; default guide and seats.
- Admin creates schedule for any plan.
- Manager cannot create schedule for another Manager plan.
- Customer denied.
- Update valid schedule.
- Reject seat reduction below confirmed fixture bookings.
- Cancel schedule and confirmed fixture bookings.
- Overlap rejected for same guide.
- Admin assign/reassign guide.
- Non-admin assignment 403.
- Manager assigned schedule list.
- Public guide profile allowlist/privacy test.
- Concurrent guide assignment/overlap test where safely reproducible.
- Concurrent schedule creation for the same guide.
- Concurrent guide reassignment.
- Cancellation rollback fixture.
- Available-seat participant-count fixture; cancelled bookings excluded.
- Phase 3/4/5 regressions.

## Guide Privacy

Public guide response fields are restricted explicitly to:

- name
- languages
- experience
- specialization
- biography

No email, phone, country, role, status, password hash, token, or license number.

## Review Required Before Implementation

Potential ambiguity: SRS FR-SCH-03 says cancellation changes confirmed bookings to
Cancelled. Phase 6 may touch bookings for their status effect, but must not implement
unrelated booking-management APIs.

Another potential ambiguity: if `bookings.status` fixture constraints are unavailable or
real historical records exist, cancellation tests must use isolated records.

No implementation is authorized by this plan yet.

## Inspection Status

- Approved SRS schedule/guide requirements identified.
- Existing `schedules` table confirmed InnoDB and actual guide/plan foreign keys inspected.
- Existing Phase 5 tour-plan routes/controllers are identified as dependencies.
- No Phase 6 files or routes have been created.
- Phase 5 remains conditionally approved; its outstanding concurrency conditions remain
  documented and out of this plan unless a schedule implementation creates a direct
  dependency.

## Additional Review Clarifications

- Cancelled bookings do not consume available seats.
- `available_seats = schedule total_seats - SUM(participant_count)` for Confirmed bookings,
  not booking-record count.
- Schedule cancellation update is limited to existing Confirmed booking rows; no
  booking create/cancel API is included.
- Separate-PDO overlap tests are required for schedule creation/reassignment.
- The public guide profile uses an explicit allowlist and must not expose account credentials.
- Phase 5 remains conditional and may impose direct schedule/plan locking dependencies.

## Requirement-to-Endpoint-to-Test Traceability

| Requirement | Endpoint | Method | Authorized roles | Main rules | Tables | Test cases |
|---|---|---|---|---|---|---|
| FR-SCH-01 | `/api/v1/tour-plans/{id}/schedules` | POST | Owner Manager, Admin | Owner restriction; default seats from plan max; exactly one guide/default owner | tour_plans,schedules,users,guide_profiles | default guide/seats, unauthorized owner, Admin create |
| FR-SCH-02 | `/api/v1/schedules/{id}` | PUT | Owner Manager, Admin | Cannot reduce seats below SUM Confirmed participant_count | schedules,bookings | valid update, seat reduction, unauthorized |
| FR-SCH-03 | `/api/v1/schedules/{id}` | DELETE | Owner Manager, Admin | Atomic schedule Cancelled + Confirmed bookings Cancelled; preserve rows/rollback | schedules,bookings | cancellation status, rollback, preserve history |
| FR-SCH-04 | schedule create/PUT | POST/PUT | Owner Manager, Admin | Reject overlap for same guide | schedules | overlap, non-overlap, concurrent create |
| FR-SCH-05 | `/api/v1/tour-plans/{id}/schedules` | GET | Any authenticated | Upcoming schedules; available seats = seats - SUM Confirmed participant_count | schedules,bookings | seat participant fixture, cancelled excluded |
| FR-GDE-01 | schedule create/guide assignment | POST/PUT | Owner Manager/Admin | Exactly one guide/default owner | schedules,tour_plans,users | default guide |
| FR-GDE-02 | `/api/v1/schedules/{id}/guide` | PUT | Admin | Assign/reassign registered guide | schedules,users,guide_profiles | Admin reassignment, non-admin 403 |
| FR-GDE-03 | `/api/v1/schedules/{id}/guide` | PUT | Admin | Reject reassignment overlap | schedules | overlap/non-overlap, concurrent reassignment |
| FR-GDE-04 | `/api/v1/guides/me/schedules` | GET | Manager | Only assigned schedules | schedules,users | own/other guide visibility |
| FR-GDE-05 | `/api/v1/guides/{id}` | GET | Any authenticated | Explicit privacy allowlist | users,guide_profiles | private-field/privacy test |
