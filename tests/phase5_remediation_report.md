# Phase 5 Targeted Remediation Report

## 1. Independent Audit Findings

- FR-TPL-04 deletion race.
- Manager ownership and Admin visibility test gaps.
- Booking/historical-record protection not executed.
- Place referential-integrity test gaps.
- FR-TPL-06 available-seat/guide evidence incomplete.
- Ordered-place gap and duplicate coverage incomplete.

## 2. Root Cause

Deletion previously checked future confirmed bookings separately from deletion. It did not
lock the plan/schedules/bookings or run deletion as one transaction. Tests lacked isolated
cross-owner, booking-fixture, place-reference, and ordered-place cases.

## 3. Implementation

- Tour-plan deletion starts a transaction, locks the plan row, locks schedules, locks relevant
  confirmed future booking rows, checks the protection condition, deletes, and commits.
- Related schedule/booking foreign-key behavior remains non-cascading.
- Place deletion uses a transaction and locks the place/association records.
- Tour-plan detail adds plan-level `available_seats` for Scheduled schedules.
- Consecutive visit orders are required starting at 1.

Booking operation locking contract: future booking/schedule creation must preserve InnoDB
foreign-key/shared-lock coordination and must not insert confirmed bookings around a plan
delete in a way that bypasses its schedule/plan transaction. A future booking implementation
should lock the target plan/schedule according to this contract; Phase 5 does not implement
booking creation.

## 4. Files Changed

- `backend/repositories/PlaceRepository.php`
- `backend/controllers/PlaceController.php`
- `backend/repositories/TourPlanRepository.php`
- `backend/controllers/TourPlanController.php`
- `backend/services/TourPlanService.php`
- `tests/phase5_remediation_test.php`
- `tests/phase5_remediation_cleanup_verification.php`
- `tests/phase5_remediation_targeted_cleanup.php`
- `docs/phase5-api-documentation.md`
- `tests/phase5_verification.md`

## 5. Tests Executed

- `phase5_places_test.php`: 8 PASS, 0 FAIL.
- `phase5_tour_plans_test.php`: 11 PASS, 0 FAIL.
- `phase5_remediation_test.php`: 22 PASS, 0 FAIL.
- Phase 4 authentication suite: 25 PASS, 0 FAIL.
- PHP syntax checks: PASS for relevant backend and test files.
- Health: 200, database.available=true.
- Docs: 200.

## 6. Database Integrity

MariaDB/InnoDB actual relevant tables were inspected. Tour-plan, schedule, booking and
place-plan FKs preserve restricted or cascade behavior rather than cascading bookings.
Future-confirmed and historical fixtures were isolated and cleaned.

## 7. Cleanup

- phase5_remediation_plans=0
- phase5_remediation_places=0
- phase5_remediation_managers=0
- phase5_plans=0
- phase5_places=0
- users=3
- phase4=0

## 8. Regressions

Phase 3 health/docs passed. Phase 4 suite passed. Demo roles/statuses remain
Admin/Active, Manager/Active, Customer/Active.

## 9. Traceability

| Audit finding | Test | Result |
|---|---|---|
| FR-TPL-04 atomic deletion | Future confirmed delete fixture | PASS |
| Historical preservation | Cancelled historical booking fixture | PASS |
| Manager/Manager ownership | Cross-owner update/delete/access | PASS |
| Admin cross-manager/status | Admin update/status filter | PASS |
| Place reference integrity | Associated/unassociated delete | PASS |
| FR-TPL-06 | Detail available_seats/guide | PASS |
| Ordered places | Gap/duplicate tests | PASS |

## 10. Remaining Limitations

Complete race-safety of future booking creation cannot be claimed until future booking
creation code uses the documented plan/schedule locking contract. Phase 5 does not implement
booking APIs. Concurrent deletion stress testing was not executed. PostgreSQL/MySQL
lock behavior is source/schema-verified, not a full multi-connection stress test.

## 11. Recommendation

**APPROVE WITH CONDITIONS**

Central Phase 5 remediations pass, with concurrency stress testing and future booking-creation
lock-contract implementation/verification remaining outside the Phase 5 booking boundary.
