# Backend Verification Report

**Scope:** Read-only verification before frontend integration. No PHP/frontend source, database
records, accounts, schema, or seed data were changed.

## Environment verification

| Check | Result |
|---|---|
| Root `.env` | Present; contents were not displayed. |
| Required DB variables | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` all loaded and non-empty. The password was not printed. |
| Database selection/account | Connected to `tour_management` using the configured non-root application account. |
| Runtime versions | PHP 8.2.12; MariaDB 10.4.32. |
| API health | `GET /health` returned HTTP 200, success envelope, and `database.available=true`. |

These are observed results, not assumptions. The database connection used the existing
[database configuration](../backend/config/database.php).

## Database table verification

All eleven expected tables were accessible to the application account using read-only
`SELECT 1 ... LIMIT 0` checks:

`users`, `guide_profiles`, `api_tokens`, `places`, `tour_plans`, `tour_plan_places`,
`schedules`, `bookings`, `partner_services`, `external_bookings`, and `api_logs`.

The checks did not retrieve password hashes or token values and did not modify records.

Demo-account presence was verified without selecting names, password hashes, or tokens:
three accounts on the demo domain are present, with one active account for each of Admin,
Manager, and Customer. The expected Admin demo account exists.

## Authentication endpoint and implementation review

The [route definitions](../backend/routes/api.php) match the SRS endpoint contract (SRS
v1.5, pages 18–19):

| Endpoint | Contract and inspected implementation | Runtime test |
|---|---|---|
| `POST /auth/register` | Public registration for tourist/Customer or guide/Manager. Required fields, email format/uniqueness, password policy, salted password hashing, and guide profile creation are implemented. Success returns HTTP 201 and a public user object, not a token. | Not called: creates a user (and may create a guide profile). |
| `POST /auth/login` | Accepts email/password; generic 401 on invalid credentials; five failed attempts cause a 15-minute lockout; successful login issues a 60-minute token and stores only its hash. Deactivated users are rejected. | Not called: failed attempts update user state; successful login inserts a token. |
| Protected request authentication | Bearer token is hashed before lookup; missing, invalid, expired, revoked, or inactive-user tokens are rejected with HTTP 401. | `GET /users/me` without a token returned HTTP 401. Successful token authentication was not attempted. |
| `POST /auth/logout` | Requires a valid bearer token and marks that token revoked. | Not called: mutates token state. |
| `GET /users/me` | Protected own-profile read; response uses public fields and includes guide-profile details for Managers. | Missing-token behavior returned 401; successful authenticated read not tested because no token was used. |
| `PUT /users/me` | Protected profile/password update; email changes are rejected; password change requires the current password. | Not called: changes account data. |

Source review is consistent with FR-AUTH-01–08 and FR-USR-01–04 for the inspected
registration, login, token, logout, and profile behavior. Password hashing uses PHP
`password_hash`/`password_verify`; token generation uses cryptographic random bytes and
SHA-256 storage. Actual registration, login, successful token authentication, logout, and
profile mutations were deliberately not exercised under the no-write restriction.

**Profile update caveat:** In [UserController::updateMe](../backend/controllers/UserController.php),
the password can be updated before later profile-field validation and updates complete. A
request combining a valid password change with an invalid profile field could return an error
after the password was already changed. This is a partial-update risk for FR-USR-04 and should
be resolved or explicitly tested before relying on combined profile/password updates.

## Frontend integration readiness

- The frontend [API base URL](../frontend/index.html) is
  `http://localhost/webservice_TourMngmt_project/backend/public/api/v1`, matching the stated
  backend URL and ending in `/api/v1`.
- The [API client](../frontend/js/api/client.js) sends JSON and bearer credentials in the
  `Authorization` header. The [authentication client](../frontend/js/api/auth.js) implements
  registration and login.
- The frontend currently has no logout or profile API operation/UI; its current session is
  in-memory. Backend logout and profile routes exist, but those frontend flows are not
  integrated.
- Port 8000 was not listening during verification; `http://localhost:8000/` could not be
  reached. The frontend server was not started. Therefore, a browser-based end-to-end
  frontend/backend flow remains unverified.
- `GET /health` and `GET /docs` returned HTTP 200. `/docs` currently describes the API
  documentation as foundation-only; it is not the complete endpoint contract required by
  FR-WS-06.

## CORS verification

`http://localhost:8000` is present in the configured allowed origins. A live preflight
`OPTIONS` request from that origin returned HTTP 204 with:

- `Access-Control-Allow-Origin: http://localhost:8000`
- methods including GET, POST, PUT, DELETE, OPTIONS
- headers including Content-Type and Authorization

The browser's full fetch flow was not tested because the frontend server is unavailable.

## Safe endpoints and checks

Read-only checks performed:

- `GET /health` — HTTP 200; database availability reported true.
- `GET /docs` — HTTP 200; documentation remains incomplete.
- `GET /users/me` without bearer token — HTTP 401; no record change.
- `GET /places` without bearer token — HTTP 401; no record change.
- CORS preflight `OPTIONS /auth/login` — HTTP 204; no record change.
- PDO identity and table privilege checks — read-only queries only.

Other GET operations are read-only by source inspection, but protected reads require a valid
token and were not called. The following were not called because they may mutate records:
registration, login (failed-login counters/token creation), logout (token revocation), and
profile update.

## Tests and failed/unverified checks

**Executed successfully:**

- Frontend unit tests using mock API responses: **27 passed, 0 failed**.
- PHP syntax checks for 10 authentication, route, and configuration files: **10 passed**.
- PDO connection and read-only access checks: **PASS**, including all 11 expected tables.
- Live health endpoint and CORS preflight: **PASS**.

**Not executed / not verified:**

- Successful live authentication, registration, logout, or profile update; these can alter
  users, failed-login state, or tokens.
- Full browser integration: frontend service was not running on port 8000.
- Combined password/profile update rollback behavior; the source review found the partial
  update risk noted above.
- The full public endpoint documentation contract (FR-WS-06); `/docs` is currently incomplete.
- Booking/schedule concurrency scenarios; they are outside this read-only authentication
  check.

## Remaining blockers and recommended next action

1. Start the frontend only through the user's normal development workflow, then verify the
   browser can call the already-running backend. No service was started or stopped here.
2. Before integrating account settings, resolve or explicitly test the non-atomic combined
   profile/password update behavior.
3. Implement/plan frontend logout and profile flows if they are required for the live
   integration scope; backend routes already exist.
4. Publish the complete API reference required by FR-WS-06.
5. After obtaining explicit authorization for state-changing tests, run registration/login/
   logout/profile integration tests using dedicated test accounts in a disposable database.

**Overall:** Database connectivity, table access, API health, and CORS for the specified
frontend origin are verified. The backend is reachable and configured for the frontend URL,
but full live integration is **not yet verified** because the frontend server is unavailable
and auth/write flows were not executed. No implementation phase was started.
