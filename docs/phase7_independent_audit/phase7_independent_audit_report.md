# Phase 7 Independent Audit Report

## Executive decision

**Recommendation: REJECT – REMEDIATION REQUIRED.**

Phase 7 source is organized consistently with the plain-PHP architecture, uses prepared
statements, and contains implementations for the approved booking and participant scope. The
audit nevertheless found a high-severity deployment exposure in the active Apache
document-root configuration and a high-impact Phase 5/6 schedule-cancellation failure
reachable after a valid rebooking cycle. FR-WS-06 and FR-WS-07 also remain unmet. These
conditions prevent approval and Phase 8 readiness. This is an independent recommendation,
not a change to the project's approval status.

## Scope and method

The approved SRS supplied in
[Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf](../../Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf)
was treated as authoritative. The review covered FR-BKG-01–08, FR-PAR-01–04, applicable
FR-WS requirements, DB-01/02, related non-functional requirements, the approved Phase 7 plan,
Phase 7 source/tests/reports, Phase 5/6 transaction code, live database metadata, and the local
Apache mapping.

The SRS identifies eleven principal tables (pages 20, 40–42), requires prepared statements
and transactional booking/seat updates (DB-02, page 20), and requires a chosen/documented
system timezone for the 24-hour cancellation boundary (page 38).

## Principal files inspected

- SRS and plan/report set: [approved SRS PDF](../../Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf),
  [Phase 7 implementation plan](../phase7_implementation_plan.md),
  [Phase 7 verification report](../phase7_verification.md),
  [Phase 7 API documentation](../phase7-api-documentation.md),
  [Phase 7 outstanding risks](../phase7_outstanding_risks.md),
  [Phase 5 locking contract](../../phase5_transaction_locking_contract.md),
  [Phase 5 remediation report](../../phase5_final_remediation_report.md), and
  [Phase 6 final report](../../phase6_final_report.md).
- Phase 7 API/source: [BookingService.php](../../backend/services/BookingService.php),
  [BookingRepository.php](../../backend/repositories/BookingRepository.php),
  [BookingController.php](../../backend/controllers/BookingController.php),
  [ParticipantController.php](../../backend/controllers/ParticipantController.php),
  [api.php](../../backend/routes/api.php),
  [AuthMiddleware.php](../../backend/middleware/AuthMiddleware.php),
  [Response.php](../../backend/core/Response.php),
  [ErrorHandler.php](../../backend/core/ErrorHandler.php),
  [Logger.php](../../backend/core/Logger.php),
  [app.php](../../backend/config/app.php),
  [database.php](../../backend/config/database.php), and
  [schema.sql](../../database/schema.sql).
- Phase 5/6 source: [TourPlanController.php](../../backend/controllers/TourPlanController.php),
  [TourPlanRepository.php](../../backend/repositories/TourPlanRepository.php),
  [ScheduleController.php](../../backend/controllers/ScheduleController.php),
  [ScheduleRepository.php](../../backend/repositories/ScheduleRepository.php),
  [GuideController.php](../../backend/controllers/GuideController.php), and
  [ScheduleService.php](../../backend/services/ScheduleService.php).
- Phase 7 tests/support: [phase7_bookings_test.php](../../tests/phase7_bookings_test.php),
  [phase7_participants_test.php](../../tests/phase7_participants_test.php),
  [phase7_concurrency_test.php](../../tests/phase7_concurrency_test.php),
  [phase7_database_error_test.php](../../tests/phase7_database_error_test.php),
  [phase7_test_support.php](../../tests/phase7_test_support.php), and
  [phase7_cleanup_verification.php](../../tests/phase7_cleanup_verification.php).
- Local server configuration: `C:\xampp\apache\conf\httpd.conf`; the project junction and
  `.htaccess` locations were inspected read-only.

## Principal findings

1. **High — project tree is inside the active Apache document root.** `C:\xampp\apache\conf\httpd.conf`
   sets `DocumentRoot "C:/xampp/htdocs"`, enables `Indexes`, `FollowSymLinks`, and `ExecCGI`,
   and grants access to all clients. The project path under `htdocs` is a junction to the
   workspace. The only `.htaccess` found is under `backend/public`; it rewrites missing paths
   there but does not protect sibling `database`, `tests`, `logs`, or `docs` directories. The
   audit did not request any sensitive project path over HTTP. Static configuration is enough
   to show that those paths are within the served tree if the server is reachable.
2. **High — the current PHP database configuration falls back to root with an empty password.**
   No project `.env` exists, `DB_USER` and `DB_PASSWORD` are unset in the audit PHP process,
   and `CURRENT_USER()` returned `root@localhost`. The configuration defaults to those
   credentials. Production use must not rely on this principal.
3. **High — permitted rebooking can make Phase 6 schedule cancellation fail.** The live unique
   index permits a customer to retain one Cancelled row and create a new Confirmed row for
   that schedule. Phase 6 then changes all Confirmed rows to Cancelled in one transaction.
   The new row conflicts with the earlier Cancelled tuple; the database rejects the update,
   and Phase 6 rolls back the schedule cancellation. No Phase 6 source or database change is
   authorized by this audit.
4. **Medium — FR-WS-06 and FR-WS-07 are not satisfied.** The live `/api/v1/docs` response is
   only a foundation/status index rather than the required endpoint contract. No API request
   logging writer was found; `api_logs` had zero rows in the observed snapshot.
5. **Medium — configured application and database timezones differ.** With no project `.env`,
   the API defaults to UTC; `.env.example` instead proposes `Africa/Addis_Ababa`, while
   MariaDB reports `SYSTEM`/`Africa/Nairobi`. Phase 5/6 SQL uses `NOW()` and Phase 7 uses the
   application clock. This is an integration risk for schedules stored as UTC and must be
   resolved/documented before relying on time-based lifecycle queries.
6. **Medium — participant response fields are assembled from separate queries without a
   shared snapshot.** Schedule aggregates, history count, and history page can reflect
   different committed states during concurrent booking changes.
7. **Medium — test cleanup cannot prove preservation of shared-account state.** The
   participant test logs in as the demo Admin; cleanup revokes that token but does not delete
   its token row. The cleanup verification checks fixture entities only, and no pre-test
   baseline exists for attribution.
8. **Low — development-mode 500 responses include exception messages when `APP_ENV` is
   unset.** The current environment leaves it unset; no credential or stack-trace disclosure
   was established.

Details and proposed actions are in the linked
[security audit](phase7_security_audit.md),
[transaction/concurrency audit](phase7_transaction_concurrency_audit.md),
[data-preservation audit](phase7_data_preservation_audit.md), and
[critical findings/remediation plan](phase7_critical_findings_and_remediation_plan.md).

## Independent checks actually performed

| Check | Result | Limits |
|---|---|---|
| `php -l` on all backend PHP files and `tests/phase7*.php` | 40 files checked; 0 syntax failures | Syntax only; no test execution |
| `GET /api/v1/docs` against the local app | HTTP 200 | Response was not a complete API reference |
| Phase 7 database-error test previously run as part of the read-only review | 2 synthetic mapping checks passed | Reflection/synthetic PDO metadata; no real deadlock, timeout, or rollback |
| Pure cancellation-boundary check previously run | Exactly 24 hours accepted; one second inside rejected | Not an end-to-end API/database test |
| Read-only cleanup count check | Test plans, schedules, bookings, and users: 0 | Current snapshot only; not a before/after baseline |
| Database metadata inspection | PHP 8.2.12; MariaDB 10.4.32; eleven principal tables; unique key columns confirmed | No schema import/migration was run |
| Read-only PHP DB principal check | `DB_USER`/`DB_PASSWORD` unset, no project `.env`, `CURRENT_USER()` = `root@localhost` | Confirms current CLI fallback; does not establish a separately configured Apache process environment |
| Read-only operational snapshot | `api_logs`: 0 rows; demo Admin token rows: 70 total, 45 active, 25 revoked | No baseline to attribute token rows |
| Security-review agent | No Phase 7 application vulnerability reported in its reviewed changes | Host Apache configuration was separately inspected and has a high-severity exposure |

No mutating booking, participant, concurrency, or Phase 3–6 regression tests were run for
this independent audit. They can create/delete fixture records, make API requests, and in the
participant test use the shared demo Admin. No destructive HTTP probes were made. The
synthetic-only, historical test results are not represented as fresh end-to-end passes.

## Data and change statement (Stage A snapshot)

During Stage A, only the seven new audit documents in this directory were created. No PHP
source, existing plan/report, schema, seed data, database record, demo account, or migration
was changed. Database access was limited to read-only metadata/aggregate inspection. The
previously observed demo-token snapshot is reported without attempting to clean, revoke, or
otherwise alter any token.

## Subsequent authorized remediation status

After the Stage A report, the user selected the two highest-severity configuration findings
for remediation and selected the Phase 6 conflict for separate approval. A project-root
[.htaccess](../../.htaccess) now denies paths outside
`backend/public`; Apache syntax validation passed and an inert blocked-path request returned
HTTP 403. [database.php](../../backend/config/database.php) now rejects missing credentials,
the root account, or an empty password; PHP syntax validation and a fail-closed check passed.
No database credentials were added. Database-backed routes will require the owner to
configure a dedicated non-root account and non-empty password in the ignored `.env`.

The Phase 6 schedule-cancellation conflict remains unresolved; the user explicitly declined
the proposed schema change. No Phase 5/6 source, schema, database record, seed, or demo
account was changed.
FR-WS-06/07 and the other medium findings remain open, so the formal rejection recommendation
still stands.

**Phase 7 approval and Phase 8 readiness: not recommended until the formal conditions in the
approval assessment are resolved.**
