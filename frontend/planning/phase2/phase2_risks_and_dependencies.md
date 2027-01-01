# Phase 2 Risks and Dependencies

**Status:** Open planning register. No risk remediation is implemented here.

| ID | Risk / source evidence | Impact | Mitigation or gate | Status |
|---|---|---|---|---|
| P2-R01 | Five auth/profile routes exist in source, but this planning task made no live calls. Historical Phase 4 assertions are not current runtime evidence. | UI integration could rely on stale or unavailable behavior. | Keep all endpoints classified as implemented but runtime-unverified; obtain safe isolated contract tests before real integration. | Open |
| P2-R02 | Existing Phase 4 auth tests create users and change lockout/token state; cleanup runs afterward. | Running against shared/demo DB could alter accounts or historical token records. | Do not execute against shared state. Require a disposable DB, test-owned accounts, baseline, and cleanup review. | Open |
| P2-R03 | Database config intentionally fails closed unless a non-root DB user and nonempty password are configured; prior Phase 7 review says runtime is pending owner credentials. | Database-backed endpoints may not be operational in the target environment. | Owner provisions credentials in the ignored environment config and verifies the API in a separately authorized environment. Never place secrets in frontend/docs. | Open |
| P2-R04 | `ErrorHandler` defaults `APP_ENV` to development and includes exception detail in HTTP 500 messages outside production. | Internal exception details could be shown to an auth user if the client blindly displays server text. | Use generic UI for 500; verify `APP_ENV=production` in deployment; do not claim client sanitization replaces server configuration. | Open |
| P2-R05 | `expires_at` is serialized as timezone-less `Y-m-d H:i:s`; login response and stored expiry values are generated separately and may differ slightly. `TOKEN_TTL_MINUTES` is not consumed by `TokenService` (fixed 60-minute constant). `LOGIN_LOCKOUT_ATTEMPTS`/`LOGIN_LOCKOUT_MINUTES` are also unused; source hard-codes the SRS values 5/15. | Client-side expiry countdown may be wrong; exact expiry comparisons or deployment overrides may be assumed when not guaranteed. | Treat server 401 as authoritative; do not parse naive expiry for security decisions. Test the response/storage difference with a documented tolerance; confirm/document any required configurable values separately. | Open |
| P2-R06 | Current CORS defaults are `http://localhost,http://127.0.0.1`; actual frontend origin and API deployment path are unknown. | Separate-origin browser requests may be blocked or API base may point at wrong route. | Prefer verified same-origin reverse proxy; otherwise configure only the approved origin. Confirm proxy preserves `/api/v1`; do not invent URLs. | Open |
| P2-R07 | `Router` adds `/api/v1`, but route declarations are suffixes and `.htaccess` rewrites inside `backend/public`. | Source route existence does not prove a specific web-server root path or public exposure. | Verify target document root/rewrite and endpoint route in approved deployment. Do not change server config in this task. | Open |
| P2-R08 | Memory-only token storage means hard refresh or document navigation discards the session. | Re-login is required; a multi-document page plan may appear to lose state. | Prefer same-document role views for ordinary navigation; state re-login on full refresh or document change. No persistence without separate approval. | Accepted design consequence |
| P2-R09 | Logout network failure prevents confirmation of remote token revocation. | Token may remain valid until server expiry even though this browser is signed out. | Clear local state first, make one revocation attempt, communicate unconfirmed remote invalidation; do not retain/retry token silently. | Open |
| P2-R10 | Frontend role navigation is bypassable; backend auth/role/ownership remains authoritative. | Unauthorized direct requests must still be blocked. | Test direct forbidden operations for 403; use client checks only for UX; no role impersonation. | Open |
| P2-R11 | Current-user Manager GET includes `guide_profile`, while PUT response returns only `user`; login response has no guide profile. | UI may assume absent profile data or display incorrect success details. | Use only fields present in each response; fetch GET `/users/me` only when needed and contract-verified. | Open |
| P2-R12 | Duplicate email returns 409 and may reveal that an address is registered; current SRS requires uniqueness but does not define privacy copy. | Registration UX could expose account existence. | Preserve source error behavior for now; ask product/instructor if a generic duplicate response is required before altering UX/API expectations. | Open decision |
| P2-R13 | The inspected `GET /users/me` and `PUT /users/me` are profile endpoints, not an explicit Phase 2 profile-page scope. | Auth planning could silently expand into profile functionality. | Record their contracts and test gates, but keep profile UI implementation out of scope unless separately approved. | Controlled |
| P2-R14 | Historical independent Phase 7 audit still recommends rejection pending its conditions; it also notes logging/production and deployment concerns. | Auth source presence may be mistaken for overall backend acceptance. | Do not claim Phase 7/backend approval. Resolve applicable backend/deployment conditions through a separate owner-approved process. | Open |
| P2-R15 | SRS NFR-SEC-03 requires HTTPS deployment; local source and CORS settings do not demonstrate production HTTPS. | Bearer token interception risk if deployed over HTTP. | Require HTTPS and secure host/proxy evidence before production integration; local testing must be isolated. | Open |

## Dependencies before implementation/integration

1. Separate explicit authorization to implement Phase 2.
2. Owner-approved isolated API/database environment and test data; no shared/demo writes.
3. Verified deployment base URL including `/api/v1`, proxy routing, HTTPS, and CORS.
4. Production error mode and safe operational logging confirmed.
5. Confirmed interpretation and acceptable response/storage drift for timezone-less `expires_at` (or continue to rely exclusively on server 401).
6. User acceptance of memory-only session behavior and re-login after full page refresh (no persistence is planned).
7. Test plan cases executed and evidence recorded only in the approved environment.

No dependency above is marked satisfied merely because corresponding source code exists.
