# Phase 2B — Session Management and Logout Implementation Plan

**Status:** Proposed plan only. No Phase 2B implementation is authorized by this document.
Do not modify source until this plan is reviewed and approved.

## 1. Objective and scope

Plan the frontend session lifecycle around the existing PHP API: session persistence across a
same-tab page refresh, access-token handling, logout, session revalidation/expiry, 401/403
behavior, protected view guards, role-aware authentication navigation, and accessible
loading/error feedback.

Keep the current HTML/CSS/vanilla JavaScript architecture. Reuse the current API client,
authentication API module, session store, navigation and feedback components. Do not add a
framework, backend endpoint, or database change.

### Explicit exclusions

- Dashboards, tour browsing, booking, user/profile management, Admin management, and Manager
  management screens.
- Backend authentication changes, schema changes, seed/account changes, or new API routes.
- “Remember me” across browser restarts or cross-device sessions.
- Storing passwords, password hashes, tokens in URLs, or credentials in logs.

## 2. Existing behavior and contract

- [The current session store](../../js/auth/session.js) holds a reduced user object, token and
  `expiresAt` in a JavaScript closure; it supports snapshots and subscriptions, but not
  persistence.
- [The central API client](../../js/api/client.js) sends bearer tokens in `Authorization`,
  normalizes JSON envelopes and calls `onUnauthorized` for every HTTP 401 without identifying
  which request token failed. As written, a public login 401 could clear an already active
  session; Phase 2B should correct this without weakening 401 handling for protected calls.
- [The auth API](../../js/api/auth.js) currently exposes registration and login only.
- [The application shell](../../js/app.js) renders guest navigation and an in-memory signed-in
  state. There is no logout UI or session restoration.
- Backend source exposes `POST /api/v1/auth/logout` with bearer authentication and HTTP 200 on
  revocation. `GET /api/v1/users/me` is an existing protected read and can revalidate a
  restored token; no new endpoint is needed.
- The backend token lifetime is 60 minutes. Its `expires_at` is returned as a timezone-less
  `Y-m-d H:i:s` string, and the response and stored expiry timestamps are generated separately.
  Do not assume the response value is an exact UTC instant.
- The prior [session security design](phase2_session_security_design.md) and
  [architecture plan](phase2_authentication_architecture.md) specify memory-only sessions and
  prohibit browser storage absent separate approval. This Phase 2B scope requests refresh
  persistence, so that earlier decision must be explicitly superseded before implementation.

## 3. Token storage recommendation and approval gate

| Option | Refresh behavior | Main security properties | Assessment |
|---|---|---|---|
| Memory-only closure (current) | Lost on refresh | Least persistent exposure; a same-origin script can still access it while running. | Safest current choice, but fails the requested refresh persistence. |
| `sessionStorage` | Survives same-tab reload; scoped to the origin and top-level browsing context. Closing a tab normally ends it, though browser session-restore behavior can vary. | JavaScript-readable, so same-origin XSS can read and exfiltrate the bearer token. Not equivalent to HttpOnly storage. | **Recommended compromise**, pending explicit approval of the storage change and residual XSS risk. |
| `localStorage` | Survives tab and browser restarts | JavaScript-readable; longer-lived and broadly available to same-origin scripts; stale token exposure lasts longer. | Not recommended for this scope. |
| HttpOnly/Secure/SameSite cookie | Can persist across refresh without JavaScript reading the cookie | Better protection against direct JavaScript token theft, but the inspected API expects an Authorization bearer token. Cookie authentication, CSRF policy, CORS credentials, and backend changes are outside the approved scope. | Not available without a separately approved backend/API design change. |

If approved, persist only a versioned, minimal session record in `sessionStorage`: bearer token,
the returned expiry string as metadata, and the minimum user fields needed for navigation
(`id`, `full_name`, `role`). Do not persist email, guide profile, password, or unrelated
response fields. Use one namespaced key; validate its structure and supported role on restore.
Clear the record on logout, definitive 401, invalid/corrupt record, or explicit session clear.

If storage access is unavailable or throws, fail closed for persistence: keep at most an
in-memory session for the current page and clearly tell the user that refresh persistence is
unavailable. Do not silently claim persistence. Never fall back to `localStorage`.

**Decision required:** Approve the `sessionStorage` exception to the existing memory-only
design, or retain memory-only behavior and accept that the refresh-persistence requirement
cannot be met. No choice is implemented here.

## 4. Proposed feature plan

| Feature | SRS / contract | Existing implementation to reuse | Expected files | Expected behavior | Planned tests | Security considerations |
|---|---|---|---|---|---|---|
| Session persistence and restoration | FR-AUTH-05, FR-AUTH-08; EIR-CM-02 | `createSessionStore()` validation, snapshots/subscriptions; login response validator | Modify `frontend/js/auth/session.js`; `frontend/js/app.js`; add cases to `frontend/tests/session.test.js` and browser regression tests | On login, persist only the approved minimal record. On startup, validate record shape and supported role before use. Same-tab refresh restores into a pending/verification state, not directly into protected UI. | P2B-01–06 | Requires explicit storage approval; token remains readable to same-origin JS. Parse failures clear bad state; no raw record in error output. |
| Restored-session verification | Existing `GET /api/v1/users/me` contract; FR-AUTH-08, FR-USR-02 | Central `apiClient.request()` and session store | Extend `frontend/js/api/auth.js` with a current-user/session-validation operation; wire from `frontend/js/app.js`; mock tests | Send restored token only as bearer to `/users/me`. On 200, accept current supported role from server and mark session verified. On 401, clear memory and storage. On network/5xx, fail closed for protected views and show retryable verification feedback; do not invent a successful session. | P2B-03–07, P2B-24 | This uses an existing authenticated read, not a profile UI or new endpoint. Do not render more profile data than needed. |
| Session expiry handling | FR-AUTH-05, FR-AUTH-08 | Backend 60-minute expiry; existing `expiresAt` value; central 401 handler | `session.js`, `auth.js`, `app.js`, tests | Backend remains authoritative. Restore validation via `/users/me` and any protected-call 401 clear the session. Do not parse the timezone-less expiry string for authorization decisions until the server timezone/serialization contract is confirmed. A local timer is optional only after that decision. | P2B-05–08 | Browser clock and timezone can differ; never treat a local timer as the security boundary. Do not prolong or refresh a token client-side. |
| Logout API and UI | FR-AUTH-07; FR-TST-02; `POST /auth/logout` contract | Central API client, existing session clear/notifications, navigation and feedback | Extend `frontend/js/api/auth.js`; modify `frontend/js/app.js`, `frontend/js/components/navigation.js`, `frontend/assets/css/components.css`; add tests | Capture token in a function-local variable; clear memory/storage immediately and render guest navigation; send one POST with bearer header and no body. HTTP 200 confirms remote revocation. For 401, network or 5xx, remain locally signed out and accurately distinguish revocation status. No silent retry. | P2B-09–13 | Do not put token in URL, markup, logs or retry queue. Remote token may remain usable until expiry if the request cannot reach the server. |
| 401/403 handling | FR-AUTH-08; FR-USR-02; FR-WS-02/03 | Existing `ApiError`, response envelope validation and `onUnauthorized` callback | Modify `frontend/js/api/client.js`, `frontend/js/app.js`; `frontend/tests/api-client.test.js` | Pass the failed request's token to the unauthorized callback. Clear only when that token matches the currently active session. Do not clear an active session for a public login 401 or a stale request belonging to a replaced session. A 403 shows denial but keeps the session. Do not auto-retry. | P2B-14–17 | Backend remains the authorization boundary. Never treat client route guards as access control. |
| Route/view guards and role-aware auth navigation | FR-USR-01/02 | Supported-role validation, hash router, safe navigation helper | Modify `frontend/js/app.js`, `frontend/js/components/navigation.js`; add `frontend/js/auth/guards.js`; add tests | Guest sees Home/Register/Sign in. Verified authenticated sessions see Home, role identity, and Logout. Since dashboards and management pages are excluded, do not invent role-specific business links. Guard login/register state sensibly and fail closed for unmapped/protected route fragments. | P2B-18–19, P2B-24 | Roles come from validated login or server revalidation, never URL or form state. UI restrictions supplement, never replace, backend checks. |
| Loading, error and logout feedback | FR-WS-02/03; NFR-REL-01; EIR-UI-03 | Existing feedback component, `textContent` rendering, pending form patterns | Modify `frontend/js/app.js`, `frontend/js/components/navigation.js`, optionally `frontend/assets/css/components.css`; browser tests | Disable duplicate logout actions. Provide accessible busy/status feedback. Separate “signed out; server revocation confirmed” from “signed out locally; server revocation unconfirmed.” For session-restore network failure, withhold protected views and offer retry. | P2B-06, P2B-10–13, P2B-17, P2B-20–21 | Use generic 500/network text; do not echo token, password, raw exception, or authorization header. |
| Documentation and test maintenance | SRS traceability | Existing `frontend/README.md` and Phase 2A test conventions | Modify `frontend/README.md`; add/update `frontend/tests/session.test.js`, `api-client.test.js`, `auth-api.test.js`, `navigation.test.js`, and `phase2b-browser.js`/HTML if needed | Document tab-scoped session persistence, logout semantics, revalidation, limitations, and how to run mock tests. Keep all mock fixtures synthetic. | All P2B cases | Do not put real user data, passwords, bearer tokens, or production origins in tests/docs. |

## 5. Initialization, logout and error flows

### Startup / same-tab refresh

1. Construct one session store and the existing API client.
2. Read the namespaced `sessionStorage` entry only if storage is approved.
3. If absent, malformed, expired under an approved interpretation, or structurally invalid,
   clear it and render guest state.
4. If a valid record exists, withhold protected views and call existing `GET /users/me` with
   the bearer token. This confirms server token/account/role state after refresh.
5. On HTTP 200, validate the returned identity/role and update minimal session metadata.
6. On HTTP 401, clear memory and storage and render guest state with a sign-in message.
7. On network/5xx, do not show protected content or trust stale role UI. Keep the saved
   record only for an explicit retry; do not convert the failure to authenticated success.

### Logout

1. Capture the current token locally.
2. Clear the session store and approved storage immediately.
3. Render guest navigation and a pending sign-out status.
4. Send one `POST /auth/logout` through the existing API client using the captured token.
5. Report server revocation confirmed only for HTTP 200. For 401, explain the token is
   already rejected; for network/5xx, explain local sign-out succeeded but remote revocation
   was not confirmed.
6. Discard the captured token after the request outcome; never retry silently.

### Unauthorized requests

- Only a 401 for a token matching the current session may clear that session.
- A 401 from public login (no bearer token) must not clear an unrelated current session.
- A late 401 from an older token must not clear a newly authenticated session.
- 403 is an authorization denial, not an expired session; retain the session.
- Do not retry protected requests automatically.

## 6. Dependencies and unresolved decisions

1. Explicit approval of the `sessionStorage` recommendation, which changes the existing
   memory-only security decision.
2. Confirm that persistence means same-tab refresh only; this plan does not persist across
   browser restarts or devices.
3. Confirm the deployment API base URL, HTTPS expectation, and CORS origin for each target.
4. Confirm the timezone interpretation of backend `expires_at` before implementing a
   client-side countdown. The timezone-less value must not be guessed.
5. Confirm the UX for startup revalidation when the API is unavailable: proposed behavior is
   fail closed for protected views, preserve the saved token for an explicit retry, and show
   a clear retry state.
6. Confirm whether role-specific labels with only Home/Logout are sufficient while all
   dashboards and management pages remain excluded.
7. Confirm whether a 401 from logout should be presented as “already signed out” (recommended)
   or as a generic sign-out warning.
8. Use only a disposable or explicitly approved environment for any future live logout or
   token tests. Planning and mock tests do not require database writes.

## 7. Acceptance gates

Phase 2B implementation should not begin until this plan, the storage decision, and the
unresolved UX decisions are approved. Completion requires all planned mock/browser tests,
SRS traceability, no secret leakage in URLs/DOM/logs, verified session restoration and
logout behavior, and explicit reporting of any live tests not run. This plan itself is not
implementation, test evidence, or Phase 2 approval.
