# Phase 2A — Registration and Login Implementation Report

**Scope:** Tourist registration, Manager (Tour Guide) registration, login, validation, feedback, and focused tests only.  
**Result:** Implemented and verified with stubbed browser/API responses. No live backend integration is claimed.

> **Historical scope note:** This report captures Phase 2A before later session, dashboard, and deployment work. Its statements that the API base URL was empty and that session storage/logout were not implemented describe that phase only. The current API URL, `sessionStorage` behavior, and later user-reported live registration/login evidence are documented in the [frontend README](../../README.md) and [Phase 2A live integration report](phase2a_live_integration_report.md).

## 1. Implemented features

- Added same-document Home, Register, and Sign in views using the existing HTML/CSS/vanilla JavaScript architecture. Hash navigation keeps the current in-memory session across view changes; it does not place credentials or tokens in the URL.
- Added distinct Tourist and Manager registration choices. The Tourist form submits only `account_type: "tourist"` and its required fields. The Manager form submits `account_type: "guide"` and the backend-supported professional fields; it omits `country`.
- Added client-side field validation using the source-observed limits, password policy, and integer experience range. Server validation and conflict feedback remains visible without assuming server errors map to particular fields.
- Added login validation and generic HTTP 401 feedback. Successful login requires the expected token, expiry string, active user, and supported role before populating the existing in-memory session store.
- Registration success displays a separate sign-in step and never sets a session, including if an unexpected token field is present in a response.
- Added loading, success, validation, server-error, and network feedback; pending forms prevent repeated submissions and clear password inputs after request completion.
- Kept the API base URL empty. The page makes no API request at startup and clearly indicates that submission requires an approved API URL.
- Did not add logout, profile pages, dashboards, protected domain routes, or later Phase 2 work.

## 2. Changed files

| File | Reason |
|---|---|
| `frontend/index.html` | Added the application route and API-status roots while preserving the existing design assets and landmarks. |
| `frontend/js/app.js` | Added same-document navigation, guest/session status rendering, and registration/login view wiring; startup remains request-free. |
| `frontend/js/api/auth.js` | Added thin register/login functions that use the central API client, enforce canonical field sets, and validate source-confirmed response data. |
| `frontend/js/auth/validation.js` | Added registration/login validation helpers aligned with backend source limits. |
| `frontend/js/pages/auth.js` | Added accessible Tourist, Manager, and login forms, field-level errors, pending state, safe feedback, and separate registration/login success states. |
| `frontend/assets/css/components.css` | Added authentication form, control, error, button, and account-choice styles using the established tokens. |
| `frontend/README.md` | Documented the auth views, empty deployment configuration, Node test command, and browser regression pages. |
| `frontend/tests/auth-api.test.js` | Added stubbed API-client tests for request payloads, response validation, errors, and no registration token/session. |
| `frontend/tests/auth-validation.test.js` | Added focused Tourist, Manager, experience-range, and login validation tests. |
| `frontend/tests/phase2a-browser.html` | Added a dependency-free browser test page. |
| `frontend/tests/phase2a-browser.js` | Added DOM-level auth, feedback, pending-state, credential, and accessibility checks with stubbed responses. |
| `frontend/planning/phase2/phase2a_implementation_report.md` | Recorded implementation boundaries, evidence, traceability, and limitations. |

No Phase 1 planning documents or existing test files were changed. The shared `index.html`, `app.js`, and CSS foundation files were extended only as needed to integrate these views. Existing Phase 1 navigation, feedback, session, and API-client behavior remains covered by its regression tests.

## 3. API contract compliance

The implementation was checked against the approved SRS, approved NFR-USA-01 amendment, Phase 2 planning documents, and the current `AuthController`, `AuthService`, route, response, and password-hasher source.

| Operation | Implemented request behavior | Success handling | Verification boundary |
|---|---|---|---|
| Tourist registration | `POST /auth/register`; canonical `account_type: "tourist"` with `full_name`, `email`, `password`, `phone`, and `country`. | Requires a valid returned Customer user; displays confirmation and directs to sign in. Does not use any returned token or create a session. | Request and response behavior tested with stubs. Backend source observed; no live call. |
| Manager registration | `POST /auth/register`; canonical `account_type: "guide"` with `full_name`, `email`, `password`, `phone`, `license_number`, `languages`, numeric `experience_years`, `specialization`, and `biography`. No `country`. | Requires a valid returned Manager user; displays confirmation and directs to sign in. | Request and response behavior tested with stubs. Backend source observed; no live call. |
| Login | `POST /auth/login`; body contains only `email` and `password`. | Requires token, timezone-less `expires_at`, and active supported user data before calling the existing `sessionStore.setSession()`. Expiry is retained as a string and is not parsed as an authorization decision. | Request and response behavior tested with stubs. Backend source observed; no live call. |

All requests use `frontend/js/api/client.js`. Feature code does not call Fetch directly. The shared client preserves safe 400/409 feedback, normalizes network and malformed-response errors, and redacts recognizable credentials. The UI replaces all HTTP 500 details with a generic message and maps every login 401 to the same generic message.

The backend’s `expires_at` timezone and response/storage expiry drift remain runtime-unverified. The configured API URL is intentionally still empty; CORS, deployment routing, HTTPS, and live endpoint behavior were not tested.

## 4. Tests and actual results

### Node tests

The exact command documented in `frontend/README.md` was run:

```powershell
node --experimental-default-type=module --test frontend/tests/api-client.test.js frontend/tests/auth-api.test.js frontend/tests/auth-validation.test.js frontend/tests/session.test.js frontend/tests/navigation.test.js
```

**Final result: 27 passed, 0 failed.** The tests use stubbed Fetch responses only.

Coverage includes:

- Canonical Tourist and Manager request bodies, including Manager field exclusions.
- Successful login data validation and session-safe user fields.
- Missing/invalid fields, password policy, professional fields, experience boundaries, duplicate email, and mismatched response role.
- Generic 401 behavior, 400/409 feedback, server/network failures, invalid envelopes, and incomplete login responses.
- No automatic session from registration; unsupported fields rejected before a request.
- Existing API-client envelope, HTTP 200/201, bearer-header, and credential-redaction tests.

### Browser checks

- `frontend/tests/phase2a-browser.html`: **13/13 passed**. All authentication responses were stubbed. Checks cover Tourist/Manager submissions, field errors, duplicate/server/network feedback, login success/401/missing credentials, pending-submit protection, invalid envelopes, password/token exposure, storage/log behavior, and field labeling.
- Existing `frontend/tests/browser-regression.html`: **6/6 passed**, including startup making no API request, feedback transitions, navigation URL validation, and 360px/1440px no-overflow checks.
- Actual app flow was exercised with Playwright route stubs against a non-routable `.test` host: registration sent the canonical body and left the session unauthenticated; sign-in sent only email/password and populated the memory session; in-app navigation retained it; a full refresh cleared it. Only the two stubbed auth requests occurred. No live Group 9 endpoint was called.
- At 360px, document/body width was 345px; at 1440px it was 1425px. Both fit their viewports. The Manager form fieldset measured 271px wide at 360px with no internal overflow.
- Keyboard verification found the initial Tab focus on the visible “Skip to main content” link with a solid focus outline. Route changes focus the page heading. Controls have accessible labels; reduced-motion support remains in the existing base stylesheet.

## 5. Security checks

- No application-source use of `localStorage`, `sessionStorage`, cookies, console logging, or `innerHTML` was found. The token is passed to the existing memory-only session store and is not rendered.
- Registration and login forms use `method="post"`; credentials are not placed in URLs. Route fragments contain only view names.
- Registration never authenticates; login success is rejected if required response fields are absent, the user is inactive, or the role is unsupported.
- Passwords are input as password controls and are cleared after request completion. Errors do not echo the form values; login 401 and HTTP 500 feedback is generic.
- Duplicate-email and safe server validation messages are retained. The API client’s credential redaction is defense in depth and does not replace safe backend error handling.
- UI role visibility is limited to guest versus signed-in navigation; no role-specific permission areas or frontend authorization claims were added.

## 6. SRS traceability

| Requirement | Phase 2A contribution | Verification status |
|---|---|---|
| FR-AUTH-01 | Manager/guide registration fields and canonical `guide` type. | Frontend implemented; stub-tested; backend source verified; runtime integration unverified. |
| FR-AUTH-02 | Tourist registration fields and canonical `tourist` type. | Frontend implemented; stub-tested; backend source verified; runtime integration unverified. |
| FR-AUTH-03 | Client-side email/password/length checks; safe server validation and conflict feedback. | Frontend implemented and stub-tested; server remains authoritative; runtime integration unverified. |
| FR-AUTH-04 | Frontend does not persist or render passwords/hashes. | Frontend behavior tested; PHP source uses salted password hashing; database/runtime hashing was not tested in this task. |
| FR-AUTH-05 | Login validates the response and sets the existing in-memory session; does not parse `expires_at`. | Frontend implemented and stub-tested; token lifetime/expiry behavior source-observed only; runtime unverified. |
| FR-AUTH-06 | Generic login 401 feedback for invalid, inactive, or lockout-style responses. | Frontend implemented and stub-tested; five-attempt/15-minute lockout remains backend-owned and runtime-unverified. |
| Relevant NFR-SEC requirements | Uses central API client, avoids token URLs/persistent storage/logging, and provides safe error output. | Source and stub/browser evidence only; deployment HTTPS/CORS and backend enforcement remain unverified. |
| NFR-USA-01 amendment | Registration and login remain separate account-access activities. | No booking journey was implemented or claimed verified. |

Frontend presence and stub tests do not establish backend runtime integration, password hashing in a live database, token expiry, account lockout, or the booking usability threshold.

## 7. Remaining limitations and phase boundary

- The API base URL remains empty; registration/login requests cannot complete until the approved deployment URL is configured.
- No live endpoint, demonstration account, database-mutating test, migration, seed, or backend integration test was used.
- Logout, full session lifecycle, profile pages, dashboards, protected role areas, and role-specific navigation remain out of scope.
- The in-memory session is lost on full reload by design. Logout and protected-request behavior require a later, separately authorized phase.
- Backend status, CORS, HTTPS, `APP_ENV=production`, and token-expiry time semantics still require runtime/deployment verification.

**Backend/database confirmation:** Backend code and routes were inspected read-only and were not changed. No backend configuration, database schema, records, migrations, or seed data were changed; no database connection or record access occurred.  
**Phase boundary confirmation:** Phase 2A only was implemented. Phase 2B, 2C, 2D, and 2E have not started.
