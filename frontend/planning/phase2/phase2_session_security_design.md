# Phase 2 Session Security Design

**Status:** Proposed security design for future implementation; no session code changes are included.

## 1. Security objectives

- Keep the access token in the existing in-memory store only.
- Keep credentials and tokens out of URLs, browser storage, cookies, logs, status messages, and rendered HTML.
- Clear local session on logout and any HTTP 401.
- Treat the backend as authoritative for expiry, token validity, account status, role, and permissions.
- Preserve useful validation feedback while preventing credential disclosure.

## 2. Session data and initialization

The existing `createSessionStore()` retains `token`, `expiresAt`, and a reduced user object (`id`, `full_name`, `role`) in a closure. It provides snapshots, subscriptions, `setSession()`, and `clearSession()`. Use this store; do not create a parallel session model.

At document initialization:

- Create the store with no session.
- Render public navigation and unauthenticated status.
- Do not attempt to restore a session from localStorage, sessionStorage, cookies, URL parameters, or a persisted cache.
- Do not call `/users/me` with a missing token.

After login, validate the API success data and then set the in-memory session. If the response lacks required fields or has an unsupported role, reject it as an invalid API response and remain unauthenticated.

## 3. Page refresh and navigation

Memory-only storage intentionally means:

- A full browser reload creates a new JavaScript realm and loses the token/session.
- Opening a separately loaded HTML page also starts with an empty store.
- The user must sign in again after a reload; do not make a false “remember me” promise.
- In-page view changes may preserve the session only while the same application document and store remain alive.

If future navigation uses separate documents, plan for the expected re-login instead of secretly persisting the token. Any proposal to persist tokens requires explicit security/instructor approval and a separate threat review.

## 4. Expiration and unauthorized responses

The backend issues 60-minute tokens and stores expiry as a timezone-less `Y-m-d H:i:s` string. The login response expiry and persisted token expiry are computed separately and may differ slightly. Avoid client-side parsing/countdown assumptions until the backend returns a timezone-defined contract and runtime tests establish the discrepancy tolerance. The server check remains authoritative.

- A protected request returning 401 clears the session through the existing API-client callback.
- Render a concise sign-in-required notice and navigate to the authentication view once.
- Do not retry the same protected request in a loop.
- Do not clear the session for 403; show an access-denied message and keep the user signed in.
- If an account is deactivated, backend authentication rejects the token with 401.
- A 404 for `/users/me` is not a successful empty profile; show a safe unavailable-account state and require explicit recovery/sign-in behavior after review.

## 5. Logout, including network failure

Capture the current token in a function-local variable; clear session state and role navigation immediately; then attempt server logout using that captured token in the Authorization header. Always remain locally signed out after success, 401, network failure, or 5xx.

Feedback must distinguish:

- **HTTP 200:** local session cleared and server revocation confirmed.
- **HTTP 401:** local session cleared; server already considers the token invalid.
- **Network/5xx:** local session cleared; server revocation could not be confirmed. No claim that the remote token was invalidated.

Do not store the token for an automatic logout retry. If the API is unreachable, the remote token can remain valid until its server expiry (60 minutes).

## 6. Credential handling and error rendering

- Password values exist only in form controls and request construction for the immediate operation; clear them after completion.
- Attach tokens only as `Authorization: Bearer ...`; never include them in query strings, paths, redirects, HTML attributes, analytics, console output, or error text.
- The existing API client redacts the request bearer value and common credential-shaped values in server error messages and structured errors. This is a defense-in-depth measure, not a guarantee against every secret format.
- Preserve useful safe server messages such as duplicate-email or password validation feedback.
- For HTTP 500, show a generic recovery message rather than reflecting development exception details. `ErrorHandler` includes exception text in 500 responses unless `APP_ENV=production`.
- Render server strings with `textContent`/text nodes, not HTML injection.
- The backend currently logs exception messages but the inspected authentication path does not log request bodies or raw Authorization headers. Verify server log ACL/retention and ensure future logging excludes credentials.

## 7. CSRF, XSS, CORS, and transport

- The observed API uses an explicit bearer Authorization header, not an ambient authentication cookie. Classic cross-site form submission does not automatically attach the in-memory bearer token; CSRF risk is therefore reduced compared with cookie auth.
- CORS is not an authorization boundary. The deployed API must allow only the approved frontend origin if cross-origin hosting is used. Current source defaults to localhost origins; deployment is unverified.
- Use HTTPS in deployment. HTTP development may be used only in an explicitly isolated local environment; never send a production bearer token over HTTP.
- Memory-only storage limits persistence but does not stop same-origin XSS from reading the token. Avoid third-party scripts, render untrusted values as text, maintain CSP/security headers at deployment, and keep dependencies absent unless separately approved.
- Server-side role checks, validation, token revocation, and rate/lockout rules remain backend responsibilities.

## 8. Security acceptance conditions

Before auth implementation is considered ready for review:

1. Unit/browser tests prove token absence from URLs, storage, logs, and rendered errors for representative credential formats.
2. 401 clears the in-memory session; 403 does not.
3. Logout clears local state even when fetch rejects or returns 500.
4. A hard refresh shows an unauthenticated state and does not restore a token.
5. Auth forms do not echo password values or expose credential response fields.
6. Deployment verifies HTTPS, CORS/reverse proxy, and production error configuration.
