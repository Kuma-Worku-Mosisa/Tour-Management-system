# Phase 7 Independent Data-Preservation Audit

## Scope and limits

This review examined fixture creation/cleanup source and a read-only database snapshot. It
did not run booking, participant, concurrency, cleanup, migration, seed, or Phase 3–6
mutating tests. There is no before-test database baseline, so a present-day zero count cannot
prove that earlier tests preserved every historical record.

## Current observed snapshot

- MariaDB version: 10.4.32; database: `tour_management`.
- Eleven principal SRS tables are present.
- Phase 7 test fixture counts at the time of the read-only verification:
  - test tour plans: 0
  - test schedules: 0
  - test bookings: 0
  - test users: 0
- `api_logs` row count: 0.
- Demo Admin token rows: 70 total, of which 45 were active and 25 revoked.

These are snapshot facts only. Without a baseline, the audit cannot determine how many token
rows predated the tests or attribute any specific revoked row to a test.

## Test harness behavior and preservation risk

[phase7_test_support.php](../../tests/phase7_test_support.php) registers generated test users
and stores their IDs for targeted cleanup. Cleanup deletes bookings/schedules/plans and
related tokens for those generated IDs.

The participant test also invokes `p7_login_demo()` with the shared
`admin@tourmanagement.local` account. The cleanup loop calls logout for every fixture token,
which revokes the demo login token. The later deletion loop only deletes token rows for
`fixture['user_ids']`; the shared demo user's revoked token row is not deleted. Thus each run
can add a persistent revoked token record associated with the existing demo account. The
review did not run this test and did not revoke or delete any token.

The existing [phase7_cleanup_verification.php](../../tests/phase7_cleanup_verification.php)
checks generated plans, schedules, bookings, and users. It does not compare a before/after
baseline or verify demo token counts. It therefore cannot certify full preservation.

The test helper allows `P7_API_BASE` to override the local default. Before any future
mutating test, the target URL and database must be verified to be a disposable isolated test
environment.

## Preservation assessment

| Data category | Evidence | Assessment |
|---|---|---|
| Historical bookings and schedules | Current Phase 7 fixture counts are zero; tests use tracked generated schedule IDs for cleanup. No baseline available. | No current fixture residue observed; historical preservation is not independently proven. |
| Demo accounts | Test helper uses the shared Admin only for participant authorization. It does not delete that account. | Account row is not targeted by the Phase 7 cleanup path. |
| Demo authentication tokens | Logout revokes all fixture tokens; the demo user's token row is not deleted by the generated-user cleanup loop. Current 70/45/25 snapshot has no baseline. | Persistent shared-account token-row side effect is possible/expected when that test runs. |
| API logs | `api_logs` currently has zero rows; no request-logging writer was found. | Not a preservation issue, but it confirms FR-WS-07 is not evidenced. |
| Schema, indexes, seed records | Metadata was queried only; no migration/import/seed command was run in this audit. | No schema or seed changes made by this audit. |

## Recommendation

For future independently verifiable test runs, use a dedicated disposable database and
dedicated test Admin account, capture pre/post counts and identifiers, verify exact cleanup,
and keep all tests blocked from production/demo databases. Do not delete the existing
revoked-token rows to make current counts look clean; attribution is unknown and historical
rows must be preserved unless separately approved.

**Stage A change statement:** no database record, demo account, seed data, schema, or
application source was modified during the audit. The seven requested audit reports were
created.

**Subsequent authorized action:** the user later authorized two configuration remediations:
the workspace-root `.htaccess` now denies paths outside `backend/public`, and
`backend/config/database.php` rejects the insecure root/empty-password fallback. These
changes did not alter database records, demo accounts, seed data, or schema. A separate
schema approval is still required for the Phase 6 cancellation conflict.
