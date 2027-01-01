# Sprint 1.7 — Test Report

## Verification summary

| Area | Result |
|---|---|
| Root `.env` and loader | Present; automatically loaded by `backend/config/database.php`; values not printed. |
| `.env` ignore protection | `.gitignore` contains `.env`. |
| Required DB variable names | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`; all non-empty after application loading. |
| Non-root DB connection | Live PASS using the configured application account to `tour_management` at `127.0.0.1:3306`. |
| Database access | Live PASS; 11 tables visible and `SELECT 1 FROM users LIMIT 0` passed. |
| Database grants | Live PASS; SELECT/INSERT/UPDATE/DELETE present and scoped to `tour_management`. |
| Health endpoint | Live PASS; HTTP 200 success envelope and `database.available: true`. |
| Protected endpoint negative-auth checks | Live PASS; all four GETs without a token returned HTTP 401 with the standard error envelope. |
| Authenticated Customer operations | Not tested; current frontend page had no authenticated session. |
| Profile/booking writes | Not tested; no safe isolated customer/write restoration or cleanup setup. |
| Frontend automated suite | 57 passed, 0 failed. |
| PHP regression tests | 7 passed. |
| PHP syntax checks | 5 files passed. |

## Commands and checks performed

The database checks used the actual application configuration. The PHP command emitted only
variable-presence booleans, effective non-secret host/database metadata, account-class
booleans, table count, privilege booleans, and sanitized success/error categories. It did
not output the password or any `.env` line.

Read-only database probes:

- In a separate CLI process, remove inherited `DB_*` variables, require
  `backend/config/database.php`, and confirm all five required values are supplied by the
  root `.env` loader. Output was limited to variable-presence and expected-value booleans.
- Require `backend/config/database.php` and call `Database::connection()`.
- `SELECT DATABASE(), CURRENT_USER()`; output reduced to expected-database and non-root-account
  booleans.
- `SHOW TABLES`; output reduced to count (11).
- `SELECT 1 FROM users LIMIT 0`; no user records returned.
- `SHOW GRANTS FOR CURRENT_USER`; output reduced to CRUD privilege booleans and whether
  effective grants are confined to `tour_management`.
- `GET /api/v1/health`; response reduced to HTTP status, envelope status/keys, and database
  availability.

Protected endpoint GETs without credentials:

```text
GET /api/v1/users/me      -> 401
GET /api/v1/bookings      -> 401
GET /api/v1/places        -> 401
GET /api/v1/tour-plans    -> 401
```

Only status and sanitized envelope shape were retained; server messages were not printed.

Automated regression command:

```powershell
node --experimental-default-type=module --test frontend\tests\api-client.test.js frontend\tests\auth-api.test.js frontend\tests\auth-validation.test.js frontend\tests\bookings-api.test.js frontend\tests\discovery-api.test.js frontend\tests\guards.test.js frontend\tests\navigation.test.js frontend\tests\profile-api.test.js frontend\tests\session.test.js
```

**Actual result:** 57 tests passed, 0 failed. Coverage includes API URL/token behavior,
credential redaction, authentication/session behavior, booking/profile request validation,
and route guards. Session tests confirm the current store's `sessionStorage` behavior; they
do not make it memory-only.

Isolated backend checks:

```powershell
C:\xampp\php\php.exe tests\sprint1_6_auth_route_test.php
C:\xampp\php\php.exe tests\sprint1_6_profile_atomicity_test.php
```

**Actual result:** 7 passed: four missing-token routes return 401 before database-backed
service initialization; three profile cases cover invalid combined updates, simulated
transaction rollback, and invalid Manager fields. The atomicity test uses an isolated
in-memory SQLite fixture, not MariaDB.

Syntax checks passed for:

- `backend/middleware/AuthMiddleware.php`
- `backend/routes/api.php`
- `backend/controllers/UserController.php`
- `tests/sprint1_6_auth_route_test.php`
- `tests/sprint1_6_profile_atomicity_test.php`

## Scope and limitations

- The current browser page showed no authenticated session. No login attempt was made, and
  no Customer token was acquired or inspected.
- Sprint 1.5's earlier live Customer reads are preserved in its report; Sprint 1.7 did not
  reproduce them with a currently active session.
- No authenticated live read, profile write, password change, booking, cancellation, or
  cross-Customer access test was performed.
- No DB schema, account, grant, seed, or record was changed. The only SQL was read-only.
- No logs or `.env` contents were read. No credential or token value was emitted.
- Source inspection found no frontend `console` logging; the backend exception handler logs
  exception messages but not request bodies or the Authorization header. Runtime log
  contents were not inspected, so universal token exclusion from logs remains unverified.

The operation-by-operation dispositions are in
[`sprint1_7_live_integration_report.md`](./sprint1_7_live_integration_report.md); database
readiness evidence and historical discrepancy are in
[`sprint1_7_database_readiness_report.md`](./sprint1_7_database_readiness_report.md).
