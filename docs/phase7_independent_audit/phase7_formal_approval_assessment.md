# Phase 7 Formal Approval Assessment

## Recommendation

**REJECT – REMEDIATION REQUIRED.**

This is the independent audit recommendation only. Phase 7 remains not formally approved;
this report does not change project approval status.

## Basis

Approval is not recommended because:

1. The local Apache configuration serves the project root through a junction under the active
   document root, with directory indexes and broad access enabled. The audit did not probe
   any sensitive path, and external reachability remains unverified, but the configuration
   is unsafe for any network-accessible deployment.
2. The database connection configuration defaults to `root` with an empty password. In the
   current audit PHP process those overrides were absent and the database authenticated as
   `root@localhost`; the Apache process environment was not separately verified.
3. A valid Phase 7 booking sequence (cancel, then rebook) creates a state in which Phase 6
   schedule cancellation attempts to write a second Cancelled tuple under the live unique
   index and rolls its transaction back. This is a high-impact cross-phase correctness issue.
4. Explicit SRS requirements FR-WS-06 and FR-WS-07 are not met by the published docs route
   and observed logging implementation.
5. There is no independent, fresh evidence for database-backed booking/participant behavior,
   true concurrent overlap, or actual MariaDB deadlock/timeout rollback. The audit did not run
   those tests because their harness mutates database records and uses a shared demo Admin,
   and no baseline/disposable environment was established.
6. Application UTC and database `SYSTEM`/Africa-Nairobi behavior are inconsistent for
   Phase 5/6 `NOW()` comparisons; historical datetime provenance is unknown.

## Findings that do not alone establish rejection

- Phase 7 source uses the corrected plan-first sequence, prepared statements, participant
  totals based on `SUM(participant_count)`, and rollback handling.
- The current live database has the eleven principal tables and the expected existing unique
  index. No schema change is authorized or recommended in this audit.
- The exact 24-hour boundary passed a pure boundary check, but API/database behavior was not
  independently exercised at that boundary.
- A security-review agent found no Phase 7 application vulnerability in its reviewed code.
  The separate Apache environment finding is not covered by that code-focused result.

These positive observations do not outweigh the decision-driving issues above.

## Phase 8 readiness

**Not ready.** Resolve the blockers in
[phase7_critical_findings_and_remediation_plan.md](phase7_critical_findings_and_remediation_plan.md),
then conduct a separately authorized implementation/retest/review cycle. Keep the existing
SRS scope and schema constraints. Any proposed schema or Phase 5/6 code change requires its
own explicit approval. Do not claim global deadlock freedom.

## Evidence limitations

- No Phase 7 write, participant, or concurrency tests were freshly run.
- No real MariaDB deadlock or lock-timeout was induced.
- No full performance test was run.
- No MySQL 8 compatibility run was performed; the observed server is MariaDB 10.4.32.
- No pre-test snapshot exists for attributing demo token rows or proving historical-record
  preservation across earlier test runs.
- External network reachability of the local Apache listener was not tested.

## Change statement

During Stage A, only the seven new audit documents were created. No application source,
existing Phase 3–6 files, schema, indexes, seed data, database records, demo accounts, or
configuration was changed. No migration or destructive test was run.

## Subsequent authorized remediation

After this assessment, the user explicitly selected the Apache exposure and DB credential
fallback for remediation. A workspace-root `.htaccess` now denies paths outside
`backend/public`, and `database.php` now requires a non-root account and non-empty password.
Apache syntax, a non-sensitive blocked-path check, PHP syntax, and the fail-closed credential
check passed. No secret was configured, so database-backed API operation awaits owner
configuration. The Phase 6 schedule-cancellation issue remains unchanged after the user
declined schema approval. FR-WS-06/07 and other audit findings remain open; the rejection
recommendation therefore remains in effect.
