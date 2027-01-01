# Phase 2 Authentication API Contract Matrix

**Basis:** Source inspection only; no live endpoint calls. Route declarations are in `backend/routes/api.php`; `backend/core/Router.php` prefixes `/api/v1`.

## Common transport and envelope

- Use the already-configured centralized client in `frontend/js/api/client.js`; do not create another HTTP client.
- Send JSON for JSON request bodies. Protected calls use `Authorization: Bearer <token>`. Never send the token in the URL.
- The response envelope is `{ "status": "success" | "error", "message": "...", "data": ..., "errors": [...] }`.
- Source-confirmed success data differs per endpoint and is listed below. Error details are not guaranteed to be field-specific; authentication code commonly serializes an `errors` entry with `field: "body"`.
- All readiness values below are **2 — Implemented but runtime-unverified**. This planning task intentionally did not call an endpoint or mutate database state.

## Endpoint matrix

| Endpoint | Authentication | Request contract observed in source | Success response observed in source | Source-observed errors / constraints | Status |
|---|---|---|---|---|---|
| `POST /api/v1/auth/register` | Public | JSON canonical tourist body: `account_type: "tourist"`, `full_name`, `email`, `password`, `phone`, `country`. Guide body uses `account_type: "guide"`, `full_name`, `email`, `password`, `phone`, `license_number`, `languages`, `experience_years`, `specialization`, `biography`. No UI need to send legacy `role`/`user_type` aliases. | HTTP 201; `data.user` has `id`, `full_name`, `email`, `phone`, `country`, `role`, `status`; no access token. | 400 invalid/missing/unexpected fields, invalid email/password/account type; 409 duplicate email or unique-constraint conflict; 500 storage/internal failure. Tourist required field limits: name 1–150, email 3–255, password 8–255 plus letter/digit, phone 1–50, country 1–100. Guide fields/limits are documented in the backend audit. Error field mapping is not guaranteed. | **2 — Implemented but runtime-unverified** |
| `POST /api/v1/auth/login` | Public | JSON `{ "email": string, "password": string }`. The controller reads these fields but does not enforce an allowlist for extra keys; the UI should send only the two source-required fields. | HTTP 200; `data.token`, `data.expires_at`, `data.user`; user fields are `id`, `full_name`, `email`, `phone`, `country`, `role`, `status`. Token lifetime is 60 minutes. `expires_at` is returned as `Y-m-d H:i:s` without timezone metadata and is generated separately from the token-row expiry value. | 400 if email/password are absent or non-string; 401 generic `Invalid email or password.` for invalid credentials, deactivated account, or active lockout; 500 on internal failure. Five failures trigger a 15-minute lockout in source. | **2 — Implemented but runtime-unverified** |
| `POST /api/v1/auth/logout` | Valid bearer token required | No body is read or required by the source. Send `Authorization: Bearer <token>`. | HTTP 200; `data: []`; server marks the current token hash revoked. | 401 for missing, invalid, expired, or revoked token. Network failure means server revocation cannot be confirmed. | **2 — Implemented but runtime-unverified** |
| `GET /api/v1/users/me` | Valid bearer token; any authenticated role | No body. Send bearer token in Authorization header. | HTTP 200; `data.user` has the public identity fields. Manager additionally gets `data.user.guide_profile` with professional information. | 401 if token invalid/expired/revoked or account inactive; 404 if authenticated user record is missing; 500 internal failure. | **2 — Implemented but runtime-unverified** |
| `PUT /api/v1/users/me` | Valid bearer token; any authenticated role | JSON may contain `full_name`, `phone`, `country`; password change uses `current_password` and either `password` or `new_password`; Manager may update `license_number`, `languages`, `experience_years`, `specialization`, `biography`. Email and unexpected fields are rejected. | HTTP 200; `data.user` public identity fields. The response does not include `guide_profile`. | 400 unsupported/protected fields, email change, invalid fields or current password; 401 invalid session; 500 internal failure. Password change uses the same min-eight/letter/digit policy. | **2 — Implemented but runtime-unverified** |

## Registration field details

The service accepts `guide`/`tourist` as SRS-facing `account_type` values and maps them to `Manager`/`Customer`. It also accepts legacy aliases, but the planned UI should send only the canonical SRS-facing selector. Public Admin registration is not supported. Do not invent extra fields or values.

Tourist fields:

| Field | Required | Backend source validation |
|---|---:|---|
| `account_type` | Yes (or a legacy alias; do not use aliases in the UI) | `tourist` maps to Customer. |
| `full_name` | Yes | String, trimmed length 1–150. |
| `email` | Yes | String, 3–255; valid email; normalized lower-case; unique. |
| `password` | Yes | String, trimmed field length 8–255; raw password must include a letter and digit. |
| `phone` | Yes | String, trimmed length 1–50. |
| `country` | Yes | String, trimmed length 1–100. |

The backend owns final validation. The frontend may provide immediate hints, but must still display returned validation/conflict feedback without assuming errors map one-to-one to fields.

## Contract and integration gates

1. Reconfirm this source contract before implementation; source or SRS changes may alter it.
2. Obtain an approved isolated API/database test environment before running the existing auth test scripts, which write test accounts and auth state.
3. Verify success/error envelopes and each relevant HTTP status at runtime in that isolated environment.
4. Verify the deployed `API_BASE_URL`, reverse proxy path, CORS origin, and HTTPS. Do not invent a host or root mount.
5. Confirm the timezone semantics and difference tolerance for `expires_at`; no timezone offset is returned, and response/storage expiry values are computed separately.
6. Do not treat the incomplete `/api/v1/docs` endpoint as complete API documentation.
