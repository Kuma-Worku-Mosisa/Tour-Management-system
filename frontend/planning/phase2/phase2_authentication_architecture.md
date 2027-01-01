# Phase 2 Authentication Architecture

**Status:** Proposed future design only. No pages, modules, or routes are created by this plan.

## 1. Architectural constraints

- Continue with HTML5, CSS3, vanilla JavaScript, and ES modules; no framework, bundler, dependency, or build step.
- The browser communicates only with the Group 9 REST API.
- Use `frontend/js/api/client.js` for all HTTP requests and `frontend/js/auth/session.js` for the one in-memory session.
- Do not add a competing API client, local/session storage, cookie-based token storage, or a token-in-URL mechanism.
- Backend role and ownership enforcement remains authoritative.

## 2. Proposed module boundaries

| Responsibility | Proposed owner | Boundary |
|---|---|---|
| HTTP transport, JSON envelopes, status/error normalization, bearer header | Existing `frontend/js/api/client.js` | Sole low-level request/fetch boundary. |
| Auth endpoint calls | Proposed `frontend/js/api/auth-api.js` | Thin functions for the source-verified register/login/logout/current-user routes; delegates all transport to the existing client. |
| Session state | Existing `frontend/js/auth/session.js` | Keep `setSession`, `getSession`, `clearSession`, and subscriptions; memory only. Do not persist the token. |
| Protected navigation/route affordances | Proposed `frontend/js/auth/guards.js`, existing navigation helper | Role-aware rendering/UX only; never treated as security enforcement. |
| Application lifecycle | Existing `frontend/js/app.js` | Create one session store and one API client, initialize as unauthenticated, subscribe navigation/status rendering. |
| Forms and feedback | Proposed auth page/view modules plus existing feedback component | Collect only approved request fields; use accessible messages and never echo secret values. |

Exact implementation filenames should be confirmed before Phase 2 code work; the module responsibilities above are the intended boundaries, not claims that those proposed files already exist.

For the main authenticated application, prefer role views within the same application document so the in-memory session survives ordinary in-app navigation. A full reload still clears it. If future views use separate HTML documents, each document must start unauthenticated and require login; do not add persistence to hide that behavior.

## 3. Registration flow

For either Customer/tourist or Manager/guide:

1. Present the appropriate SRS fields. Do not offer Admin self-registration.
2. Perform basic client-side validation for usability; submit the canonical `account_type` and source-confirmed body fields through the central API client.
3. On HTTP 201, show the server-confirmed registration result from `data.user`.
4. Direct the user to the login view.
5. Do not call `setSession`, do not infer authentication from `data.user`, and do not claim registration returned a token.

The approved SRS amendment explicitly confirms this separate account-access sequence. The actual registration API does not issue an access token.

## 4. Login flow

1. Submit only `email` and `password` to `POST /auth/login` through the central client.
2. Require the expected success envelope and source-confirmed `data.token`, `data.expires_at`, and `data.user` fields.
3. Validate the session-required fields before calling the existing store: nonempty token, valid user ID, full name, and one supported role. Reject malformed success data as an invalid response; do not create a success-shaped fallback session.
4. Pass token, expiry string, and the user identity to the existing `sessionStore.setSession()`.
5. Render navigation from the server-returned role as a UX hint and show authenticated home/dashboard content.
6. Clear form password values from view state after submission/outcome. Never write credentials to logs, URL, storage, or page text.

Because backend `expires_at` has no timezone offset, the initial implementation should not parse that string into a client expiry timer. The server's HTTP 401 response is the authoritative indication that a token is no longer accepted.

## 5. Logout flow

1. Capture the current token only in a local variable for the request.
2. Clear the session store and render unauthenticated navigation immediately.
3. Send `POST /auth/logout` with the captured bearer token through the central API client; no body is required by the inspected source.
4. On success, report that sign-out completed.
5. If the API returns 401, keep the local session cleared and treat the remote token as already unusable.
6. If network/5xx failure occurs, keep the local session cleared and report that local sign-out completed but server-side revocation could not be confirmed. Do not retain the token for a retry queue or claim remote revocation.

This order guarantees local sign-out even if the request fails. An unreachable server cannot be made to revoke the token; the residual remote token may remain usable until its 60-minute expiry.

## 6. Request and route flow

- Public requests: `POST /auth/register`, `POST /auth/login`.
- Protected requests: `POST /auth/logout`, `GET/PUT /users/me`, and the protected domain routes. Attach the current token in the Authorization header only.
- On HTTP 401, the existing API client's unauthorized callback clears the store; show sign-in and do not retry automatically.
- On HTTP 403, keep the valid session, show an access-denied state, and omit the forbidden action. Do not turn 403 into a logout.
- On network error, malformed JSON/envelope, or 5xx, render honest recoverable feedback. Do not fabricate an empty profile or successful login.
- Any post-login destination must be same-origin and validated by the existing navigation URL validator. Initially prefer a fixed authenticated home/dashboard destination rather than accepting arbitrary `returnUrl` values.

## 7. Role source and transition

The role source is the `user.role` returned by login/current-user responses, restricted to `Admin`, `Manager`, or `Customer`. Never take role from query parameters, form values, storage, or navigation URL. A public registration selector may choose only the SRS account types tourist or guide; it cannot assign Admin.

The backend reloads role/status as part of token authentication. If a role/status changes on the server while a page remains open, client navigation can be stale; a server 401/403 remains authoritative. Do not weaken backend responses to make the visible navigation appear successful.

## 8. Existing source limitations

- The current shell initializes an empty session and makes no API call.
- There is no login/registration/logout UI or auth API wrapper yet.
- Existing navigation is a static Home link; role-aware route rendering is planned only.
- Hard refresh clears the in-memory session; see `phase2_session_security_design.md`.
