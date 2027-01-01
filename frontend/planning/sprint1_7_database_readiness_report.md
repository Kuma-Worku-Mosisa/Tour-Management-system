# Sprint 1.7 — Database Readiness Report

**Verification date:** 2026-12-20  
**Mode:** Read-only configuration, connectivity, schema-visibility, and grant checks.

## Result

**Database readiness: Live PASS.** The current local API health endpoint returns HTTP 200
with `data.database.available: true`. A separate PHP CLI check loaded the application's
configuration, connected to the expected database using the dedicated non-root application
account, verified the existing tables, and confirmed the expected CRUD grants. No password,
token, or `.env` value was displayed or copied into this report.

## Configuration checks

| Check | Result |
|---|---|
| Root `.env` file | Present. Its contents were not opened or printed. |
| `.env` Git protection | `.gitignore` contains the exact `.env` ignore pattern. |
| `.env.example` | Not present. It is not required for this check because the real local `.env` is present and loaded. |
| Automatic environment loading | Implemented by `backend/config/database.php`; it loads the project-root `.env` before database access. |
| Required database variable names | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`. |
| Non-empty values | All five were present in the PHP process after the application loader ran. Values were not printed. |
| Effective host/port/database | `127.0.0.1:3306`, database `tour_management`. |
| Configured account guard | Account is non-empty and non-root. |
| Expected database | Connected database matched `tour_management`. |

The backend rejects a missing/blank account, the account name `root`, or a missing/blank
password before constructing PDO. The current configuration passes that guard.

## Connection and permission verification

| Probe | Result |
|---|---|
| PDO connection through `Database::connection()` | Live PASS |
| Connected account classification | Live PASS — non-root application account |
| Connected database | Live PASS — `tour_management` |
| `SHOW TABLES` | Live PASS — 11 existing tables visible |
| `SELECT 1 FROM users LIMIT 0` | Live PASS — read permission checked without returning user rows |
| Grant inspection | Live PASS — SELECT, INSERT, UPDATE, DELETE present; effective grants confined to `tour_management` |
| Application health | Live PASS — `GET /api/v1/health`, HTTP 200, success envelope, `data.database.available: true` |

Grant inspection returned only boolean summaries. It did not change grants. No table data,
password hashes, tokens, or personal records were selected. Although the account has write
privileges, no write statement was executed.

## Reconciling prior connectivity reports

The prior reports document different observations at different times:

1. [`phase7_database_connection_verification.md`](../../docs/phase7_database_connection_verification.md)
   recorded MariaDB error 1045 and health HTTP 500 at 17:17 on 2026-12-19. Its CLI check
   reported that all required variables loaded and the username passed the non-root account
   check, but authentication failed.
2. [`backend_verification_report.md`](../../docs/backend_verification_report.md), recorded
   later at 17:38 on 2026-12-19, reported successful non-root application-account
   connectivity, access to all 11 tables, and health HTTP 200.
3. Sprint 1.7 repeated the health and PDO checks on 2026-12-20; both passed.

The evidence is therefore time-dependent, not a current conflict: the latest two successful
checks agree that the local database is available. The reason for the earlier failed
authentication and subsequent recovery is unknown; no credential value was inspected or
changed, and no explanation is inferred.

## Integration boundary

Database readiness does not establish that authenticated Customer operations work. The
available frontend page reported **No authenticated session**. No Customer login was
attempted. Protected route checks without a bearer token returned the expected HTTP 401.
Authenticated reads and all profile/booking writes are addressed separately in the
[live integration report](./sprint1_7_live_integration_report.md).

## Safety confirmation

- No schema migration, seed script, account creation, grant change, password change, or
  database record mutation was performed.
- No complete `.env` contents, password, token, or sensitive account data was displayed.
- The only SQL probes were `SELECT`, `SHOW TABLES`, and `SHOW GRANTS`.
