# Phase 2 Backend Authentication Audit

**Audit method:** Read-only source inspection. No endpoint was called, no authentication test was executed, and no database connection or record was used.

## 1. Files inspected

### Requirements and planning baseline

- `Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf`
- `docs/Group_9_Tour_Management_SRS_Approved_NFR-USA-01_Amendment.pdf`
- All eight existing `frontend/planning/` documents.
- `frontend/planning/phase1_foundation_audit.md`
- `frontend/planning/phase1_remediation_report.md`

### Backend source and schema

- `backend/routes/api.php`
- `backend/core/Router.php`
- `backend/controllers/AuthController.php`
- `backend/services/AuthService.php`
- `backend/controllers/UserController.php`
- `backend/repositories/UserRepository.php`
- `backend/security/PasswordHasher.php`
- `backend/security/TokenService.php`
- `backend/middleware/AuthMiddleware.php`
- `backend/security/RoleGuard.php`
- `backend/core/Request.php`
- `backend/core/Response.php`
- `backend/core/ErrorHandler.php`
- `backend/core/Logger.php`
- `backend/config/app.php`
- `backend/config/database.php` (configuration logic only; no credentials were read)
- `backend/public/index.php`
- `backend/public/.htaccess`
- `database/schema.sql` (read-only)
- `tests/phase4_authentication_test.php` and `tests/phase4_lockout_closure_test.php` (source only)
- `docs/phase7_verification.md`
- `docs/phase7_independent_audit/phase7_security_audit.md`
- `docs/phase7_independent_audit/phase7_independent_audit_report.md`

## 2. SRS authentication requirements reviewed

The original SRS specifies:

- **FR-AUTH-01:** tour-guide registration with professional details.
- **FR-AUTH-02:** tourist registration with full name, unique email, password, phone, and country.
- **FR-AUTH-03:** valid/unique email and a password of at least eight characters with a letter and digit; reject invalid input descriptively.
- **FR-AUTH-04:** passwords stored only as salted hashes.
- **FR-AUTH-05:** login returns an access token expiring after 60 minutes.
- **FR-AUTH-06:** generic invalid-credential feedback and a 15-minute lockout after five consecutive failures.
- **FR-AUTH-07:** logout immediately invalidates the current token.
- **FR-AUTH-08:** protected requests with missing, invalid, or expired tokens return HTTP 401.
- **FR-USR-01/02:** exactly one of Admin, Manager, Customer; backend role enforcement and HTTP 403 for disallowed roles.
- **NFR-SEC-01/02/03:** hash passwords and tokens; validate on the server; deploy over HTTPS and never place tokens in URLs.

The approved NFR-USA-01 amendment explicitly excludes registration and login from the booking-action measurement. It confirms the registration-success → separate-login sequence and prohibits assuming automatic authentication after registration.

## 3. Observed registration behavior

`backend/routes/api.php` registers `/auth/register` without authentication. `AuthController::register()` passes the JSON body to `AuthService::register()`. `AuthService`:

- Accepts `account_type` (and legacy aliases `role`/`user_type`) and maps `guide` to `Manager`, `tourist` to `Customer`; `manager`/`customer` aliases are also accepted by source.
- Does not provide a public Admin registration path.
- For a tourist, requires exactly the user fields `full_name`, `email`, `password`, `phone`, and `country`, plus the account-type selector. It rejects unexpected fields.
- Validates trimmed string lengths: full name 1–150, email 3–255, phone 1–50, country 1–100. Email uses PHP email validation and is normalized to lowercase/trimmed before lookup/storage.
- Requires password length 8–255 (the string validator measures trimmed length), then requires at least one ASCII letter and one digit. The password itself is hashed with PHP `password_hash(..., PASSWORD_DEFAULT)`.
- Checks for duplicate email and responds 409. A database unique-constraint conflict maps to 409. The registration write and, for a guide, guide-profile creation run in a transaction.
- Creates the account with `Active` status.
- Returns HTTP 201 with the standard envelope and `data.user`; no token or authenticated session is returned.

For the guide/Manager flow, required professional fields are `license_number` (1–100), `languages` (string, 1–255), `experience_years` (integer 0–100), `specialization` (1–255), and `biography` (1–5000). A country field is not accepted for this account type by the current service. The UI should submit only the canonical `account_type` field and the fields for the selected flow; it should not depend on aliases.

Validation errors are produced as `InvalidArgumentException`s and serialized by `ErrorHandler`; the current error envelope uses an `errors` entry whose field is `body`, rather than guaranteed per-input-field mappings. The UI must not assume a field-specific `errors[].field` contract.

## 4. Observed login, token, and logout behavior

- `POST /auth/login` is public. The controller reads `email` and `password`, requires both to be strings, then calls the auth service.
- Unknown email, wrong password, a deactivated account, and a currently locked account all use HTTP 401 with the generic message `Invalid email or password.`.
- Five failed password checks set a lockout 15 minutes ahead; a successful login resets the failed count. Expired lockout state is reset on a later login attempt.
- `LOGIN_LOCKOUT_ATTEMPTS` and `LOGIN_LOCKOUT_MINUTES` are present in app configuration, but the inspected authentication service uses hard-coded values 5 and 15. These match the SRS defaults; changing the environment values would not change the behavior.
- Login creates 32 random bytes, encodes them as URL-safe Base64, stores only a SHA-256 token hash in `api_tokens`, and returns the raw token once. The result contains `token`, `expires_at`, and `user`.
- The user result contains `id`, `full_name`, `email`, `phone`, `country`, `role`, and `status`. Roles are `Admin`, `Manager`, or `Customer`.
- The expiry is generated as a server-local `Y-m-d H:i:s` timestamp without a timezone marker. The service uses a fixed 60-minute constant. `TOKEN_TTL_MINUTES` exists in app configuration but is not consumed by `TokenService`.
- The expiry value passed to the token-row insert and the `expires_at` returned in the login response are generated by separate calls to `TokenService::expiry()`. They can differ slightly; do not treat the response string as an exact copy of the stored token expiry until runtime/contract testing confirms acceptable behavior.
- `POST /auth/logout` requires a valid bearer token. It marks that token hash revoked and returns HTTP 200 with `data: []`. Invalid, expired, or already revoked token requests return 401.
- Authentication looks up the token hash on protected calls, rejects missing/revoked/expired tokens and non-Active users with 401, and retrieves the current role/status from the user row. Role changes are therefore server-authoritative on subsequent requests.

## 5. Current-user profile behavior

- `GET /users/me` requires a valid bearer token and allows any authenticated role. It returns `data.user` containing the public user fields. A Manager response additionally includes `guide_profile` with professional fields.
- `PUT /users/me` also requires a valid bearer token and allows any authenticated role. Source accepts `full_name`, `phone`, `country`, password-change fields, and Manager professional fields. Email and other unexpected fields are rejected. Password changes require `current_password` plus `password` or `new_password`.
- `PUT /users/me` returns `data.user`; it does not include the Manager `guide_profile` in the same response.
- These routes exist and are source-verified. They are profile routes, not evidence that a complete profile page is in Phase 2 scope.

## 6. Schema and protection observations

Read-only inspection of `database/schema.sql` found:

- `users` stores a unique email, salted password-hash column, one enumerated role, active/deactivated status, failed-login count, and lockout time.
- `api_tokens` stores a unique 64-character token hash, expiry, and revocation time, keyed to a user.
- `guide_profiles` stores guide professional fields and has unique user and license constraints.

The backend uses prepared PDO statements for auth/token/user repository operations. Bearer tokens are parsed from the Authorization header. The inspected routes do not put tokens in request paths or queries.

`ErrorHandler` logs exception messages and returns generic HTTP 500 text only when `APP_ENV=production`; the source default is `development`, where an exception message is included in the response. Auth failures are generic, but production configuration must be verified before deployment. `Logger` does not itself write request headers or bodies in the inspected code; do not infer that all exception messages are free of sensitive data.

`backend/config/app.php` defaults CORS to localhost origins and allows the Authorization header. The actual frontend deployment origin and reverse-proxy mapping are unknown. The Apache rewrite file is under `backend/public`; `Router::compilePattern()` supplies the `/api/v1` prefix. This source mapping does not prove a target deployment path or CORS configuration.

## 7. Endpoint verification matrix

| Endpoint | Source status | Required classification | Runtime evidence in this task |
|---|---|---|---|
| `POST /api/v1/auth/register` | Route, controller, service, hashing, validation, and response path found. No token returned. | **2 — Implemented but runtime-unverified** | Not called. |
| `POST /api/v1/auth/login` | Route, controller, service, token creation, generic auth failures, and lockout logic found. | **2 — Implemented but runtime-unverified** | Not called. |
| `POST /api/v1/auth/logout` | Authenticated route revokes current token hash. | **2 — Implemented but runtime-unverified** | Not called. |
| `GET /api/v1/users/me` | Authenticated current-user/profile handler found. | **2 — Implemented but runtime-unverified** | Not called. |
| `PUT /api/v1/users/me` | Authenticated current-user update/password handler found. | **2 — Implemented but runtime-unverified** | Not called. |

No requested endpoint is classified as missing or partially implemented based on source. “Implemented” does not mean operational in the selected environment.

## 8. Existing test evidence and limits

`docs/phase7_verification.md` records a historical result of 25 passing assertions for `tests/phase4_authentication_test.php`. That test source creates accounts, mutates login counters/token expiry, revokes tokens, and performs cleanup. `tests/phase4_lockout_closure_test.php` also writes lockout/user data. They were read but intentionally **not executed**, because this task prohibits database changes and those tests are not demonstrated to run against an isolated disposable database here.

Accordingly, historical test output is not fresh runtime verification. No endpoint was called, no DB credentials were read, and no database state was accessed or changed.

## 9. Audit conclusion

The auth contracts are sufficiently clear in source to support a future UI plan, with two important constraints: use a distinct login after registration and treat all five endpoints as runtime-unverified. Before real integration, verify a safe isolated runtime, production error mode, actual deployment route/CORS behavior, and the timezone interpretation of `expires_at`.
