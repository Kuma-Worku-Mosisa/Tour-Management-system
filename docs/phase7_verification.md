# Phase 7 Verification Report

## Scope and status

Implemented scope is FR-BKG-01–08 and FR-PAR-01–04, with FR-WS-05 pagination applied to
both requested list endpoints. Phase 7 is implemented and tested but is **not formally
approved or complete** pending independent verification and review.

No Phase 3–6 domain implementation, database schema, index, foreign key, enum, or seed data
was changed. Tests created isolated Phase 7 fixtures and cleaned those fixture records.
Historical records and demo accounts were not modified. No migration or schema/seed import
was run.

## Environment

- PHP CLI: XAMPP PHP 8.2.12.
- PDO MySQL extension: available.
- Database: MariaDB 10.4.32.
- Final API health smoke check returned HTTP 200 and reported the database available.
- Database schema remains unchanged, including
  `uq_bookings_customer_schedule(customer_id,schedule_id,status)`.
- A read-only `SHOW INDEX` check confirmed the index is unique (`Non_unique=0`) with columns
  in order `customer_id`, `schedule_id`, `status`.

## Phase 7 tests executed

| Test | Result |
|---|---:|
| `tests/phase7_bookings_test.php` | 29 PASS, 0 FAIL |
| `tests/phase7_participants_test.php` | 13 PASS, 0 FAIL |
| `tests/phase7_concurrency_test.php` | 3 PASS, 0 FAIL |
| `tests/phase7_database_error_test.php` | 2 PASS, 0 FAIL |
| `tests/phase7_cleanup_verification.php` | PASS; all fixture counts zero |

Phase 7 functional/error suites: **47 PASS, 0 FAIL**.

The booking tests exercised the Confirmed → Cancelled → Confirmed → attempted Cancelled
sequence. The final cancellation returned HTTP 409; the second booking remained Confirmed,
available seats and Confirmed participant totals remained unchanged, and no partial update
occurred. Rebooking after the first cancellation succeeded.

Concurrent requests were released from a barrier against a three-seat schedule. Exactly one
two-participant booking succeeded; the other returned `409`; stored Confirmed participant
totals and available seats matched the Scheduled-schedule invariant.

The deadlock/timeout test injects synthetic PDO error metadata for MariaDB 1213/SQLSTATE
40001 and 1205 and verifies both map to HTTP 409. It does **not** induce a real deadlock or
lock timeout against MariaDB. Complete rollback on a real database conflict is exercised by
the second-cancellation unique-key test; the transaction handlers roll back before mapping
PDO failures.

Cleanup verification reported:

```text
phase7_test_plans=0
phase7_test_schedules=0
phase7_test_bookings=0
phase7_test_users=0
```

## Phase 3–6 regression tests executed

| Regression test | Result |
|---|---:|
| `tests/phase3_backend_core_test.php` | 9 PASS |
| `tests/phase4_authentication_test.php` | 25 PASS, 0 FAIL |
| `tests/phase5_places_test.php` | 8 PASS, 0 FAIL |
| `tests/phase5_tour_plans_test.php` | 11 PASS, 0 FAIL |
| `tests/phase6_schedules_test.php` | 8 PASS, 0 FAIL |
| `tests/phase6_guides_test.php` | 4 PASS, 0 FAIL |
| `tests/phase6_cancellation_test.php` | 4 PASS, 0 FAIL |

All listed tests passed in the final regression run.

## Requirement-to-test traceability

| Requirement | Implementation | Executed evidence |
|---|---|---|
| FR-BKG-01 | Customer booking endpoint and validation | Booking creation, participant count/name/phone handling, and rejected client-supplied customer identity in `phase7_bookings_test.php` |
| FR-BKG-02 | Booking eligibility and atomic seat reservation | Published/future/Scheduled eligibility, past/Draft/Cancelled rejection, inactive-guide booking allowed, capacity rejection, and concurrent reservation in booking and concurrency tests |
| FR-BKG-03 | Price calculation and reference generation | Participant-multiplied price and reference format in `phase7_bookings_test.php` |
| FR-BKG-04 | Booking state transitions | Confirmed creation, successful first cancellation, and preserved Confirmed state after rejected second cancellation |
| FR-BKG-05 | Duplicate-active guard and existing unique key | Duplicate active request returns 409; rebooking succeeds; second cancellation returns 409 and rolls back booking/seat changes |
| FR-BKG-06 | Customer-scoped list/detail | Own list/detail, another Customer excluded from list, and cross-Customer detail returns 404 |
| FR-BKG-07 | Customer cancellation | Own cancellation restores participant-based seats; exact 24 hours accepted; less than 24 hours rejected with unchanged seat state |
| FR-BKG-08 | Existing tourist bearer-token behavior | Tourist token used for create/list/detail in `phase7_bookings_test.php`; no separate auth mechanism |
| FR-PAR-01 | Participant history authorization/data | Plan owner and assigned Manager allowed; participant history fields verified |
| FR-PAR-02 | Confirmed participant accounting and remaining seats | Confirmed sum and Scheduled remaining seats verified; cancelled schedule returns zero remaining bookable seats by documented convention |
| FR-PAR-03 | Admin participant access | Admin reads schedule participant endpoint |
| FR-PAR-04 | Manager authorization | Unrelated Manager receives 403; Customer receives 403 |
| FR-WS-05 | Booking and participant pagination | Both endpoints reject page=0, limit=0, limit above 100 and accept limit=100 |
| Deadlock/timeout handling | PDO conflict mapping and transaction catch paths | Synthetic MariaDB 1213/1205 metadata maps to 409; live induced deadlock/timeout not tested |
| Cleanup | Targeted fixture cleanup | Final fixture counts all zero |

## Known behavior and limitations

- The existing unique index is unchanged. A new Confirmed booking after a cancellation is
  permitted, but cancelling that later booking conflicts with the prior Cancelled tuple and
  returns HTTP 409 with full rollback.
- The seat equation is enforced only while a schedule remains `Scheduled`. Phase 6 sets
  `available_seats=0` when cancelling a schedule and cancels its Confirmed bookings.
  Participant responses for Cancelled schedules report zero remaining bookable seats as an
  implementation convention; the SRS is silent on that value.
- Phase 5/6 locking findings and formal approval conditions are detailed in
  [`phase7_outstanding_risks.md`](./phase7_outstanding_risks.md).
- No global deadlock-freedom claim is made.
