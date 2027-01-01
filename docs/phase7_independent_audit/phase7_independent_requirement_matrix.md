# Phase 7 Independent Requirement-to-Evidence Matrix

## Rating key

- **PASS**: the exact behavior was independently observed in a relevant execution.
- **PARTIAL**: implementation evidence exists, but independent runtime/edge/concurrency
  verification is incomplete.
- **FAIL**: inspected implementation or live response contradicts an explicit requirement.
- **NOT VERIFIED**: there is insufficient evidence to assess the requirement.

Historical implementation reports are not fresh independent test results. No mutating tests
were re-run in this audit.

## Booking requirements

| Requirement | SRS requirement | Evidence inspected | Independent status | Gap / audit note |
|---|---|---|---|---|
| FR-BKG-01 | Tourist books by submitting participant count, participant names, and contact phone (SRS p.16). | [BookingService.php](../../backend/services/BookingService.php), [BookingController.php](../../backend/controllers/BookingController.php), [phase7_bookings_test.php](../../tests/phase7_bookings_test.php) | PARTIAL | Server-side validation is present; write/API behavior was not re-executed. |
| FR-BKG-02 | Verify schedule exists, belongs to a Published plan, is future, has seats; reserve in one transaction (p.16). | [BookingService.php](../../backend/services/BookingService.php), [BookingRepository.php](../../backend/repositories/BookingRepository.php) | PARTIAL | Source follows plan/current-guide/schedule locking and confirmed-participant capacity checks. No independent live transaction or race test was run. Booking does not require an Active guide. |
| FR-BKG-03 | Calculate per-person price × participants and generate unique reference (p.16). | [BookingService.php](../../backend/services/BookingService.php), [phase7_bookings_test.php](../../tests/phase7_bookings_test.php) | PARTIAL | Source and test assertions exist; test was not re-run. |
| FR-BKG-04 | Successful booking is Confirmed; supported statuses are Confirmed and Cancelled (p.16). | [BookingService.php](../../backend/services/BookingService.php), live `bookings` metadata | PARTIAL | State transitions and live enum/index metadata were inspected; no write-path test was run. |
| FR-BKG-05 | Reject a second active booking by the same tourist/schedule with HTTP 409 (p.16). | Live unique index `uq_bookings_customer_schedule(customer_id,schedule_id,status)`; [BookingRepository.php](../../backend/repositories/BookingRepository.php); [phase7_bookings_test.php](../../tests/phase7_bookings_test.php) | PARTIAL | Active duplicate is rejected. The index also allows only one Cancelled tuple; after rebooking, a second cancellation conflicts. API rollback/409 behavior is source-covered but not freshly exercised. |
| FR-BKG-06 | Tourist views own bookings and one booking's details (p.16). | [BookingService.php](../../backend/services/BookingService.php), [BookingRepository.php](../../backend/repositories/BookingRepository.php), [routes/api.php](../../backend/routes/api.php) | PARTIAL | Customer scoping is present in source. No authenticated API test was run. |
| FR-BKG-07 | Tourist cancels up to 24 hours before departure and seats are restored (p.16; UC-11 p.30). | [BookingService.php](../../backend/services/BookingService.php), [phase7_bookings_test.php](../../tests/phase7_bookings_test.php) | PARTIAL | Pure boundary check passed at exactly 24h and failed one second inside. Full ownership, database rollback, and seat-restoration flow were not freshly tested. |
| FR-BKG-08 | Other groups can create/read on a tourist's behalf using that tourist's token (p.16). | [routes/api.php](../../backend/routes/api.php), [AuthMiddleware.php](../../backend/middleware/AuthMiddleware.php), [BookingController.php](../../backend/controllers/BookingController.php) | PARTIAL | Bearer-token path is present. No external consumer or live authenticated contract test was run. |

## Participant requirements

| Requirement | SRS requirement | Evidence inspected | Independent status | Gap / audit note |
|---|---|---|---|---|
| FR-PAR-01 | Guide views participants for schedules owned/assigned, including reference, names, phone, count, status (p.16). | [BookingService.php](../../backend/services/BookingService.php), [BookingRepository.php](../../backend/repositories/BookingRepository.php), [ParticipantController.php](../../backend/controllers/ParticipantController.php) | PARTIAL | Authorization/data mapping exists. The summary, count, and rows are separate non-transactional reads. No live role test was rerun. |
| FR-PAR-02 | Show total Confirmed participants and remaining seats (p.16). | [BookingService.php](../../backend/services/BookingService.php), [BookingRepository.php](../../backend/repositories/BookingRepository.php) | PARTIAL | Uses `SUM(participant_count)` and computes remaining seats; concurrent reads can produce a mixed snapshot. |
| FR-PAR-03 | Admin can view participants of any schedule (p.17). | [BookingService.php](../../backend/services/BookingService.php), [phase7_participants_test.php](../../tests/phase7_participants_test.php) | PARTIAL | Source and test assertion exist; the test was not rerun because it logs in as the shared demo Admin. |
| FR-PAR-04 | Guide not owning/assigned receives HTTP 403 (p.17). | [BookingService.php](../../backend/services/BookingService.php), [phase7_participants_test.php](../../tests/phase7_participants_test.php) | PARTIAL | Source and test assertion exist; no authenticated API test was run. |

## Web-service, database, and applicable non-functional requirements

| Requirement | SRS requirement | Evidence inspected | Independent status | Gap / audit note |
|---|---|---|---|---|
| FR-WS-01 | REST/JSON functions under `/api/v1` (p.17). | [routes/api.php](../../backend/routes/api.php), [public/index.php](../../backend/public/index.php) | PARTIAL | Route definitions and a live docs request were inspected; all endpoints were not independently exercised. |
| FR-WS-02 | Standard HTTP methods and status codes (p.17). | [routes/api.php](../../backend/routes/api.php), [Response.php](../../backend/core/Response.php) | PARTIAL | Status mapping is present; endpoint-by-endpoint runtime checks were not run. |
| FR-WS-03 | Every response has `status`, `message`, `data`, `errors` (p.17). | [Response.php](../../backend/core/Response.php); live `/api/v1/docs` response | PARTIAL | Observed live docs response used the envelope; every endpoint was not exercised. |
| FR-WS-04 | Consumer-group independent services with configurable CORS (p.17). | [public/index.php](../../backend/public/index.php), [app.php](../../backend/config/app.php) | PARTIAL | CORS is configurable in source; cross-origin behavior was not probed. |
| FR-WS-05 | List services paginate with `page` and `limit` (p.17). | [BookingService.php](../../backend/services/BookingService.php), [BookingRepository.php](../../backend/repositories/BookingRepository.php) | PARTIAL | Both booking and participant lists implement pagination in source; integration/boundary tests were not freshly run. |
| FR-WS-06 | Publish a page listing every endpoint, parameters, roles, sample requests/responses (p.17). | [routes/api.php](../../backend/routes/api.php); [phase7-api-documentation.md](../phase7-api-documentation.md); live `/api/v1/docs` response | FAIL | The endpoint returns a foundation/status index, not the required API contract; the local Markdown does not satisfy the published-page requirement. |
| FR-WS-07 | Log every service call with time, method, path, user, status (p.17). | [Logger.php](../../backend/core/Logger.php), [ErrorHandler.php](../../backend/core/ErrorHandler.php), `api_logs` table metadata | FAIL | Logger is used for exceptions, not every request. No `api_logs` writer was found and observed row count was zero. |
| DB-01 | MySQL tables/keys/constraints (p.20) and Appendix D design (pp.40–42). | [schema.sql](../../database/schema.sql); live MariaDB 10.4.32 metadata | PARTIAL | Eleven principal tables exist and the live unique key was verified. Runtime is MariaDB, not the SRS's MySQL 8 target; full MySQL 8 compatibility is unverified. |
| DB-02 | Prepared statements; booking and seat updates in transactions (p.20). | [BookingRepository.php](../../backend/repositories/BookingRepository.php), [BookingService.php](../../backend/services/BookingService.php) | PARTIAL | Prepared queries and transaction boundaries are present. No fresh database write/rollback or real deadlock/timeout test was run. |
| NFR-SEC-01/02 | Hash passwords/tokens; SQL injection/XSS protections; validate server inputs (p.20). | Phase 7 repository/service source; [security audit](phase7_security_audit.md) | PARTIAL | Prepared statements and server validation are present. Broader app-wide credential and output controls were outside the full independent runtime scope. |
| NFR-SEC-03 | Deployable over HTTPS; tokens never in URLs (p.21). | [routes/api.php](../../backend/routes/api.php), local Apache config | PARTIAL | Bearer-token routes do not put tokens in paths. Local HTTP deployment does not demonstrate HTTPS readiness. |
| NFR-REL-01 | Structured errors and continued operation on database/external-service failures (p.21). | [ErrorHandler.php](../../backend/core/ErrorHandler.php), [BookingService.php](../../backend/services/BookingService.php), [phase7_database_error_test.php](../../tests/phase7_database_error_test.php) | PARTIAL | Structured mapping exists; only synthetic error mapping was tested, not a real database failure or post-failure health check. |
| NFR-PERF-01 | 95% of reads <2s and writes <3s under 50 concurrent users (p.20). | No independent load evidence | NOT VERIFIED | No 50-user load test was run. |
| NFR-MNT-01 | Layered self-written PHP classes and no third-party framework (p.21). | Backend directory structure and PHP implementation | PASS | Inspected implementation follows the required router/controller/service/repository style; no framework dependency manifest was found. |
| NFR-PRT-01 | PHP 8.x and MySQL 8.x without code changes beyond configuration (p.21). | PHP 8.2.12; MariaDB 10.4.32 metadata | PARTIAL | PHP version is in range. MySQL 8 compatibility was not tested. |
| NFR-INT-01 | Version service contracts under `/api/v1` (p.21). | [routes/api.php](../../backend/routes/api.php) | PASS | Route prefix is versioned. Consumer compatibility is not otherwise tested. |

## Decision-driving conditions

The **FAIL** findings for FR-WS-06/07, the Apache exposure, the schedule-cancellation conflict,
and the absence of independent write/concurrency evidence are described in the
[formal assessment](phase7_formal_approval_assessment.md). No requirement is marked PASS
merely because a prior implementation report claimed a test pass.
