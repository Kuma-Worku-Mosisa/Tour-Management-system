# Phase 7 Post-Audit Change Review

## 1. Git inventory

The requested commands were attempted from the workspace:

- `git status` — failed with “not a git repository”.
- `git diff --stat` — unavailable for the same reason.
- `git diff --name-status` — unavailable for the same reason.
- `git rev-parse --show-toplevel` — confirmed no repository root.

Accordingly, Git cannot independently establish a diff, status, or deletion list. The nine
audit/remediation files below are reconstructed from the preceding task history and current
workspace contents; they are not represented as a VCS-confirmed inventory.

### Nine audit/remediation files

| # | File | Category | Change and purpose |
|---|---|---|---|
| 1 | [`.htaccess`](../.htaccess) | Apache configuration | **Added.** Allows requests only beneath `backend/public`; rejects other project paths. |
| 2 | [`backend/config/database.php`](../backend/config/database.php) | PHP database configuration | **Modified.** Removed root/empty-password defaults; requires an explicit non-root username and non-empty password. |
| 3 | [`phase7_independent_audit_report.md`](phase7_independent_audit/phase7_independent_audit_report.md) | Audit documentation | **Added.** Executive findings, evidence and formal recommendation. |
| 4 | [`phase7_independent_requirement_matrix.md`](phase7_independent_audit/phase7_independent_requirement_matrix.md) | Audit documentation | **Added.** SRS requirement-to-evidence assessment. |
| 5 | [`phase7_security_audit.md`](phase7_independent_audit/phase7_security_audit.md) | Audit documentation | **Added.** Security findings and verification status. |
| 6 | [`phase7_transaction_concurrency_audit.md`](phase7_independent_audit/phase7_transaction_concurrency_audit.md) | Audit documentation | **Added.** Phase 5/6/7 lock and transaction review. |
| 7 | [`phase7_data_preservation_audit.md`](phase7_independent_audit/phase7_data_preservation_audit.md) | Audit documentation | **Added.** Fixture cleanup and shared-account preservation assessment. |
| 8 | [`phase7_critical_findings_and_remediation_plan.md`](phase7_independent_audit/phase7_critical_findings_and_remediation_plan.md) | Audit documentation | **Added.** Ranked findings and proposed actions; no schema migration was authorized. |
| 9 | [`phase7_formal_approval_assessment.md`](phase7_independent_audit/phase7_formal_approval_assessment.md) | Audit documentation | **Added.** Independent reject/defer assessment and readiness conditions. |

**Tests changed:** none. **Application business logic changed:** none. The PHP file listed
above is database configuration, not booking/application service logic. **Database/schema/
seed/demo-account changes:** none. **Deletions:** none known from the task history and
current inventory; Git could not independently confirm deletions.

This requested review is itself a tenth new file:
[phase7_post_audit_change_review.md](phase7_post_audit_change_review.md). It is not part of
the preceding nine-file inventory.

## 2. Security-fix review

### Root `.htaccess`

The file contains:

```apache
RewriteEngine On
RewriteRule ^backend/public(?:/|$) - [L]
RewriteRule ^ - [F,L]
```

For requests mapped beneath the project directory, the first rule passes only the
`backend/public` subtree to its own rewrite rules; the second denies the remaining paths.
The existing [public `.htaccess`](../backend/public/.htaccess) then rewrites non-file/non-
directory API paths to `index.php`. The public directory currently contains `index.php` and
its `.htaccess`, so the API routing entry point remains under the allowed prefix.

The local XAMPP configuration still has `AllowOverride All` for the document root, which
allows these rewrite directives to be applied. `httpd.exe -t` returned `Syntax OK`. In the
preceding remediation turn, an inert request outside `backend/public` returned HTTP 403.
During this review, a fresh HTTP check could not connect to `127.0.0.1:80`; therefore, the
prior 403 is not a current live verification of every existing project path. Static review
shows the denial rule covers them, but live route/public-resource access could not be
retested while Apache was unavailable.

The XAMPP configuration file was not edited in the remediation or this review. Syntax
validation confirms the current configuration parses; without Git or a baseline snapshot,
unchanged-from-baseline cannot be independently established.

### Database credential validation

[database.php](../backend/config/database.php) no longer defaults to `root` or an empty
password. It throws a fixed configuration error before opening PDO when the username is
missing/blank, is `root` (case-insensitive after trimming), or the password is missing/blank.
The message identifies the required environment variable names but does not include their
values. No credentials were added to source, `.env`, audit documents, or this report.

The repository's [ErrorHandler](../backend/core/ErrorHandler.php) logs exception messages.
The new configuration-validation exception is generic and contains no credentials. PHP/PDO
may include the attempted username or host in an authentication exception; no credentialed
connection was attempted to inspect that runtime message. No password value is interpolated
by the new validation code. Avoid logging supplied passwords or tokens in future changes.

No DB connection can currently be made by this configuration until the owner supplies a
dedicated non-root account and non-empty password in the ignored `.env`.

## 3. Remaining findings

“Phase 8” below means readiness to proceed to the next project phase, not a claim that the
finding is part of Phase 7's authorized implementation scope.

| ID | Severity | Requirement / impact | Actual source location | Required remediation | Blocks Phase 7 approval? | Blocks Phase 8? |
|---|---|---|---|---|---|---|
| F-02 (deployment configuration pending) | HIGH | DB-02; reliable operation also relates to NFR-REL-01. | [database.php](../backend/config/database.php); `.env` is absent. | Owner must configure a dedicated least-privilege non-root account and password, then perform authorized connection/API checks. Do not use root. | **Yes, pending runtime verification.** The insecure fallback is fixed, but no usable credentials are configured. | **Yes.** Database-backed functionality cannot be verified or used. |
| F-03 | HIGH | FR-SCH-03, FR-BKG-04/05, DB-02. Schedule cancellation must cancel confirmed bookings; the existing unique index can reject that update after a valid rebooking cycle. | [schema.sql](../database/schema.sql) (line 164); [ScheduleController.php](../backend/controllers/ScheduleController.php) (line 156); live index verified in the prior read-only audit. | Remains **blocked** after the user declined schema approval. Do not modify Phase 6 or the index. Obtain a new explicit decision and test the selected policy in a disposable database before any change. | **Yes.** | **Yes.** |
| F-04 | MEDIUM | FR-WS-06. | [api.php](../backend/routes/api.php) (lines 32-34). | Publish the complete endpoint/parameter/role/sample request-and-response reference at the API documentation endpoint and verify it. | **Yes.** Explicit SRS requirement remains unmet. | **Yes.** |
| F-05 | MEDIUM | FR-WS-07. | [Logger.php](../backend/core/Logger.php) (lines 30-45); no per-request `api_logs` writer found. | Log each completed request's time, method, path, attributable user and final status; exclude tokens and sensitive data. | **Yes.** Explicit SRS requirement remains unmet. | **Yes.** |
| F-06 | MEDIUM | FR-BKG-02/07 and FR-SCH-01 time comparisons; SRS timezone decision remains unresolved. | [app.php](../backend/config/app.php) (lines 7-12); [ScheduleService.php](../backend/services/ScheduleService.php) (lines 7-22); SQL `NOW()` in [ScheduleRepository.php](../backend/repositories/ScheduleRepository.php) (line 152) and [TourPlanRepository.php](../backend/repositories/TourPlanRepository.php) (lines 200-224). | Approve/document one system timezone and align PHP, MariaDB sessions, stored `DATETIME` interpretation and comparisons. Inventory existing value provenance first. | **Yes.** The 24-hour and future-schedule semantics depend on consistent instants. | **Yes.** |
| F-07 | MEDIUM | FR-PAR-02; related to consistent read behavior for participant totals/history. | [BookingService.php](../backend/services/BookingService.php) (lines 209-250); separate reads in [BookingRepository.php](../backend/repositories/BookingRepository.php) (lines 219-260). | Use a consistent read snapshot or equivalent query strategy and verify responses under concurrent changes. | **Yes, pending correction/evidence.** Current output may mix different committed states. | **Yes.** |
| F-08 | MEDIUM | Test/data-preservation evidence; affects confidence in FR-PAR-03 verification and regression cleanup. | [phase7_participants_test.php](../tests/phase7_participants_test.php) (line 13); [phase7_test_support.php](../tests/phase7_test_support.php) (lines 118-123, 224-252). | Use a dedicated test Admin and disposable DB; capture exact pre/post state and clean only test-owned records. Do not alter existing demo tokens without attribution/approval. | **Yes for independent verification** until tests can be run without shared-account side effects. | **Yes**, until a safe isolated regression process is established. |
| F-09 | LOW | No direct FR identifier; security hardening for internal-error handling. | [ErrorHandler.php](../backend/core/ErrorHandler.php) (lines 64-77). | Set `APP_ENV=production` in deployment; consider making all 500 responses generic while keeping diagnostic details in protected logs. | **Not a standalone Phase 7 blocker** if the runtime is correctly configured; current unset environment remains a release risk. | **Conditional.** Blocks deployment if development mode remains active; otherwise hardening remains recommended. |
| Lock-order evidence condition | MEDIUM | DB-02 and NFR-REL-01; deadlock/timeout rollback behavior. | Phase 5 unordered multi-row locks in [TourPlanRepository.php](../backend/repositories/TourPlanRepository.php) (lines 206-225); Phase 6 ordering in [ScheduleController.php](../backend/controllers/ScheduleController.php) (lines 107-153) and [GuideController.php](../backend/controllers/GuideController.php) (lines 20-65). | Resolve the documented stale-guide/overlap-lock risks or provide controlled MariaDB concurrency evidence; test real deadlock and timeout rollback. Do not claim global deadlock freedom. | **Yes**, until the approved compatibility condition is resolved or proven. | **Yes.** |
| Test evidence gaps | NOT RATED | NFR-PERF-01, NFR-PRT-01, DB-02 and complete FR-BKG/FR-PAR runtime behavior. | [phase7_concurrency_test.php](../tests/phase7_concurrency_test.php), [phase7_database_error_test.php](../tests/phase7_database_error_test.php), and test support; no MySQL 8 or 50-user load result available. | In a disposable environment, execute focused functional/regression tests, actual lock-failure tests, 50-user performance checks and MySQL 8 compatibility checks as required. | **Yes** for claims needing these results; prior reports are not fresh independent evidence. | **Yes** for the relevant compatibility/performance acceptance. |

## 4. Verification limitations and results

### Executed successfully in this review

- `php -l backend/config/database.php` — no syntax errors.
- Credential guard checks for missing user, missing password, empty password, and `root` with
  a non-empty password — all rejected before PDO connection.
- `C:\xampp\apache\bin\httpd.exe -t` — `Syntax OK`.
- Review of current Apache directives confirmed `AllowOverride All` is configured for the
  document root.

The preceding remediation turn also recorded an inert blocked-path HTTP request returning
403. This review's fresh HTTP requests returned curl status `000` because no server accepted
connections on `127.0.0.1:80`.

### Not executed

- No Phase 7 booking/participant write tests, cleanup tests, Phase 3–6 regressions, or
  database concurrency tests were run.
- No real MariaDB deadlock or lock-timeout scenario was reproduced.
- No schema migration, SQL write, seed import, or database-record operation was performed.
- No MySQL 8 compatibility or 50-concurrent-user performance test was run.

### Live API and database

Live API functionality could not be checked: the local Apache listener was unavailable during
this review, and no DB credentials are configured. The allowed public rewrite path is
statically consistent with the existing `backend/public/.htaccess`, but current API routing
and legitimate public-resource responses were not dynamically verified.

The tests in this report validate only syntax/configuration guard behavior and Apache config
parsing. They do not prove booking, participant, rollback, access-control, or concurrency
behavior. F-03 and the other unresolved findings remain open as listed above.

## 5. Change-scope confirmation

No application business logic, tests, schema, seed data, database records, demo accounts, or
XAMPP configuration were changed during this review. The only file created for this review is
this report. **Wait for explicit authorization before performing further remediation.**
