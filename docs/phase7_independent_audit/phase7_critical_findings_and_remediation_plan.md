# Phase 7 Critical Findings and Remediation Plan

This plan records the Stage A findings and recommendations. No remediation was implemented
during Stage A.

## Ranked findings

### F-01 — High: project tree is reachable beneath Apache document root

**Evidence:** `C:\xampp\apache\conf\httpd.conf:252-278` sets `C:/xampp/htdocs` as the document
root, enables indexes and follows links, and grants all clients access. The project directory
is a junction beneath that root. The only project `.htaccess` is
[backend/public/.htaccess](../../backend/public/.htaccess); it does not restrict the sibling
`database`, `tests`, `logs`, or `docs` directories. The test scripts have top-level executable
code and no CLI-only guard. No sensitive URL was probed.

**Impact:** Depending on network reachability, unauthenticated clients may retrieve project
artifacts and may cause a test script to execute against the configured application/database.
The host firewall and external reachability were not tested.

**Recommended action:** Configure Apache to use `backend/public` as the document root, or
move non-public folders outside the served tree and add explicit deny rules. Disable directory
indexes and CGI where unnecessary. Verify intended bind addresses/firewall rules and test
only in an authorized environment. This requires environment-owner approval; it was not
changed.

### F-02 — High: database connection falls back to root with an empty password

**Evidence:** [database.php](../../backend/config/database.php) defaults `DB_USER` to `root`
and `DB_PASSWORD` to an empty string. The project `.env` file is absent; in the audit PHP
process both variables were unset and `SELECT CURRENT_USER()` returned `root@localhost`.
The Apache process environment was not separately inspected.

**Impact:** If deployed without explicit least-privilege credentials, application compromise
could expose a database principal with excessive authority. This is a deployment blocker,
not evidence that the database listener itself is externally reachable.

**Recommended action:** Require explicit deployment credentials for a dedicated least-
privilege application user; fail closed rather than falling back to root/empty password.
Rotate/configure credentials only under owner approval and do not include secret values in
reports or source.

### F-03 — High: Phase 6 schedule cancellation can fail after valid rebooking

**Evidence:** The live unique index is
`uq_bookings_customer_schedule(customer_id,schedule_id,status)`. Phase 7 permits a new
Confirmed booking after an earlier booking is Cancelled. Phase 6
[ScheduleController::cancel](../../backend/controllers/ScheduleController.php) then changes
all Confirmed bookings for the schedule to Cancelled. The second row's new unique tuple
conflicts with the older Cancelled tuple. The existing transaction rolls back schedule and
booking updates.

**Impact:** A manager's schedule cancellation fails in this state; it is not the documented
customer second-cancellation case and should not be silently treated as an accepted limitation.

**Recommended action:** Obtain a separate explicit product/schema decision before changing
the index or Phase 6 implementation. Preserve historical rows. In a disposable DB, first
reproduce the conflict and verify rollback. If no schema change is approved, define and
approve a safe policy for schedule cancellation that does not silently drop history or leave
Confirmed bookings on an ostensibly cancelled schedule. Phase 6 changes are outside the
current authorization.

**Minimal schema option for explicit approval:** replace the status-based unique key with a
generated nullable active-booking key that is `1` for `Confirmed` and `NULL` for `Cancelled`,
then uniquely index `(customer_id, schedule_id, active_booking_key)`. MariaDB permits
multiple `NULL` values in a unique index, so this preserves at most one Confirmed booking
while allowing multiple Cancelled historical rows. Add the new unique key before dropping
the old one; verify existing active data and take a backup first. Do not delete historical
rows. To preserve the separately approved Phase 7 second-cancellation HTTP 409 behavior,
Phase 7 cancellation would need an explicit historical-cancel check before updating; relying
on the old database conflict would no longer work. The generated column/index change must be
made both in the schema source and by an approved migration.

Rollback is safe only before new duplicate Cancelled tuples are created. After that point, the
old unique index cannot be restored without changing or deleting historical records. This is
a real rollback limitation and must be accepted before approval. No migration or schema
change has been executed.

### F-04 — Medium: FR-WS-06 published documentation is incomplete

**Evidence:** Live `GET /api/v1/docs` returned HTTP 200 but only a status/index message. The
route in [routes/api.php](../../backend/routes/api.php) does not publish the complete set of
endpoints, parameters, role permissions, and sample requests/responses required by FR-WS-06.

**Recommended action:** Publish the complete generated or maintained API reference at the
documented endpoint, verify every route and role, and add contract checks. The local Markdown
file alone is not the published documentation page.

### F-05 — Medium: FR-WS-07 per-request logging is not implemented

**Evidence:** [Logger.php](../../backend/core/Logger.php) is invoked by
[ErrorHandler.php](../../backend/core/ErrorHandler.php) for unhandled exceptions; no writer
for every request to the SRS `api_logs` table was found. The observed `api_logs` row count was
zero.

**Recommended action:** Add request completion logging with time, method, path, attributable
user, and final status, while excluding bearer tokens and sensitive request data. Define
retention/access rules. This is not a request to modify the database schema.

### F-06 — Medium: timezone mismatch across application and database lifecycle queries

**Evidence:** [app.php](../../backend/config/app.php) defaults `APP_TIMEZONE` to UTC and sets
PHP's default timezone when no `.env` is present. The project [`.env.example`](../../.env.example)
instead proposes `Africa/Addis_Ababa`. Live MariaDB reports system/session timezone
`Africa/Nairobi`/`SYSTEM`.
[ScheduleService.php](../../backend/services/ScheduleService.php) normalizes schedule values
using PHP time; Phase 5/6 queries in [ScheduleRepository.php](../../backend/repositories/ScheduleRepository.php)
and [TourPlanRepository.php](../../backend/repositories/TourPlanRepository.php) compare
DATETIME values with SQL `NOW()`.

**Impact:** If schedule DATETIME values are stored as UTC, Phase 5/6 future-schedule filters
can differ by the timezone offset. Phase 7's PHP-based checks and Phase 5/6's SQL checks can
therefore disagree. Historical/direct-SQL data timezone provenance is unknown.

**Recommended action:** Approve and document a single system timezone; configure PHP and DB
sessions consistently, or use explicit UTC instants/conversion on all boundaries. Before
changing data or configuration, inventory existing values and assess migration risk. No
timezone or data change was made.

### F-07 — Medium: participant reads are not a consistent snapshot

**Evidence:** `BookingService::getParticipants()` reads schedule aggregate, total history,
and a page of history in separate statements without a transaction. The SQL resides in
[BookingRepository.php](../../backend/repositories/BookingRepository.php).

**Impact:** A concurrent booking/cancellation between statements can make total-confirmed
participants, remaining seats, total count, and page rows describe different committed
states.

**Recommended action:** Use a read-only consistent snapshot transaction or a query design
with a documented snapshot guarantee. Add a concurrency test proving the response is
internally consistent without locking rows unnecessarily.

### F-08 — Medium: demo Admin token cleanup is not baseline-safe

**Evidence:** `phase7_participants_test.php` logs in as the shared demo Admin.
`p7_cleanup()` revokes every fixture token but only deletes token rows for generated fixture
user IDs. The cleanup verifier does not compare demo-token counts before and after.

**Impact:** Runs can leave revoked token rows on the shared Admin account; existing 70/45/25
counts cannot be attributed without a baseline.

**Recommended action:** Use a dedicated test Admin in a disposable isolated database, capture
before/after state, and verify cleanup by exact test-owned identifiers. Do not delete existing
token rows without attribution and approval.

### F-09 — Low: development-mode 500 responses include exception messages

**Evidence:** [ErrorHandler.php](../../backend/core/ErrorHandler.php) treats an unset
`APP_ENV` as development and appends the exception message to HTTP 500 responses.

**Recommended action:** Ensure deployed environments explicitly set production mode and
consider returning only a stable public error identifier/message for 500 responses.

## Conditions for another approval review

1. Resolve the Apache serving boundary and verify it without exposing sensitive files.
2. Replace root/empty-password fallback with explicit least-privilege deployment credentials.
3. Resolve or formally accept the Phase 6 schedule-cancellation/rebooking collision.
4. Complete FR-WS-06 and FR-WS-07, then verify their actual behavior.
5. Resolve the timezone source-of-truth and data provenance question.
6. Establish a disposable test DB and test account; capture pre/post snapshots.
7. Run real isolated booking rollback, participant authorization, MariaDB deadlock/timeout,
   and concurrency tests. Report actual results; do not infer them from synthetic tests.
8. Re-run Phase 3–6 regressions only in the isolated environment and review the known
   cross-operation lock-order risks.

Do not claim global deadlock freedom. No code, schema, database records, or configuration was
changed in preparing this Stage A plan.

## Subsequent authorized remediation status

The user later selected the Apache exposure and DB root/empty-password fallback for
remediation:

| Finding | Status after separate authorization | Verification |
|---|---|---|
| F-01 Apache document-root exposure | Added workspace-root `.htaccess` that denies all project paths except `backend/public`. | `httpd.exe -t`: Syntax OK; inert non-public sentinel request: HTTP 403. |
| F-02 DB root/empty-password fallback | `database.php` now requires a non-root account and non-empty password; no secret was added. | `php -l`: no syntax errors; current environment correctly rejected missing credentials. |
| F-03 Phase 6 schedule-cancellation collision | **Blocked.** The user explicitly declined the proposed schema/index change. | No Phase 5/6 code or database mutation occurred. |

The application will not connect to the database until the owner configures a dedicated
non-root account and password in `.env`. F-03, FR-WS-06/07, timezone alignment, snapshot consistency, and isolated end-to-end testing
remain unresolved. The Phase 7 rejection recommendation therefore remains.
