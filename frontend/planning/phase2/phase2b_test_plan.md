# Phase 2B — Session Management and Logout Test Plan

**Status:** Execution evidence reconciled — see the per-case statuses below.
**Test mode:** Automated unit/browser tests with mocked API responses and synthetic tokens.
No live API, database, or state-changing test is authorized by this plan.

## 1. Test objectives

Verify same-tab session restoration (if `sessionStorage` is approved), server-backed
revalidation, logout outcomes, request-token-aware 401 handling, 403 behavior, route guards,
role-aware navigation, accessible feedback, and absence of accidental secret exposure.
Preserve Phase 2A registration/login behavior.

Use the existing test runner and patterns in
`frontend/tests/session.test.js`, `api-client.test.js`, `auth-api.test.js`, and navigation
tests. Mock `fetch`, `sessionStorage`, browser time, and DOM as appropriate. Do not use real
accounts, passwords, bearer tokens, API credentials, or database state.

## 2. Execution status definitions

- **Independently reproduced:** The relevant committed Node test was run in the remediation
  and passed. This status proves only the behavior asserted by that test.
- **Reported-only:** The prior implementation report records a mocked browser test as
  executed, but its app-level test code/output is not committed and was not independently
  reproduced during remediation.
- **Mixed:** A committed unit-level behavior was independently reproduced, while the
  app-level/browser portion remains reported-only.
- **Deferred / not verified:** The behavior has no applicable committed test or is reserved
  for a later protected-action feature. It must not be counted as a pass.

The combined Node suite is not a Phase 2A-only suite. The 13 Phase 2A and 6 Phase 1 browser
check results are prior reported results; they were not run during this remediation.

## 3. Test cases and evidence

| ID | Requirement / area | Test procedure | Expected result | Status |
|---|---|---|---|---|
| P2B-01 | FR-AUTH-05, FR-AUTH-08; no saved session | Start the app with an empty session store/storage. | Guest navigation renders; no protected API request is sent; no session is fabricated. | Reported-only: prior Phase 1 browser startup check; not rerun in remediation. |
| P2B-02 | Session persistence; FR-AUTH-05 | Complete a mocked successful login, inspect storage through the test stub, and reload the app in the same tab. | Only the minimal approved session record is stored; no password is stored; reload begins in a verification-pending state. | Mixed: minimal-record store test independently reproduced; app login/reload scenario reported-only. |
| P2B-03 | FR-AUTH-08; restored-session validation | Restore a structurally valid synthetic record and return a valid `GET /users/me` success envelope. | Request uses `Authorization: Bearer <synthetic token>` and correct method/path; server-returned supported role becomes authoritative; authenticated navigation appears only after validation. | Mixed: route, bearer header and parsed user independently reproduced; app gating/role replacement reported-only. |
| P2B-04 | FR-AUTH-08; corrupt storage | Test invalid JSON, missing fields, wrong field types, unsupported role, empty token, and unsupported record version. | Record is cleared; app renders guest state; no bearer request is made; diagnostic output contains no stored token. | Mixed: malformed JSON, unsupported version/role, and null/empty expiry clearing independently reproduced; missing/empty token and full app no-request behavior reported-only. |
| P2B-05 | FR-AUTH-08; expired/revoked restored token | Return HTTP 401 from the restore-time `/users/me` call. | Memory and storage are cleared; guest navigation and sign-in feedback appear; no request retry loop occurs. | Mixed: matching-token 401 clearing independently reproduced; restore UI and retry behavior reported-only. |
| P2B-06 | NFR-REL-01; API unavailable on restore | Make restore-time `fetch` reject or return HTTP 500. | Protected views remain inaccessible; no successful session is claimed; stored record is retained only for an explicit retry; retry/error feedback is accessible and non-sensitive. | Reported-only: app restore network/500/retry scenarios are described in the implementation report; not reproducible from committed tests. |
| P2B-07 | FR-AUTH-05; expiry contract | Provide a timezone-less `expires_at` value, then return a mocked 200 or 401 from server revalidation. | Client does not guess local/UTC time or treat an unverified local deadline as authority; 401 clears state. Any future local timer remains gated on timezone approval. | Reported-only for app behavior; source inspection confirms expiry is not parsed. |
| P2B-08 | Storage failure; storage decision | Make `sessionStorage` read/write/clear operations throw. | No silent `localStorage` fallback; current-page behavior remains honest, refresh persistence is reported unavailable, and failed removal does not produce a false “storage cleared” claim. | Mixed: throwing storage adapter independently reproduced; inaccessible browser storage scenario reported-only. |
| P2B-09 | FR-AUTH-07; FR-TST-02 logout request | Click logout for a valid synthetic session and inspect request arguments. | State/storage clear before the response; exactly one `POST /auth/logout`; bearer header only; no request body required; token absent from URL. | Mixed: API method, bearer header and body-free request independently reproduced; app clear-before-response/order reported-only. |
| P2B-10 | FR-AUTH-07 successful logout | Return HTTP 200 success envelope. | Guest state persists; feedback confirms local logout and server revocation; no token remains in memory/storage. | Reported-only: app logout-200 scenario; no committed app-level test. |
| P2B-11 | FR-AUTH-07; logout HTTP 401 | Return HTTP 401 to logout. | Remain locally signed out; report that the token is already rejected/already signed out; do not claim a new successful revocation. | Reported-only: app logout-401 scenario; no committed app-level test. |
| P2B-12 | FR-AUTH-07; logout network/5xx | Reject `fetch` and separately return HTTP 500. | Remain locally signed out; feedback says remote revocation could not be confirmed; token is not retained for retry and is not displayed. | Reported-only: app logout network/500 scenarios; no committed app-level test. |
| P2B-13 | Logout interaction and accessibility | Double-click logout; inspect busy/status roles and keyboard access. | Only one revocation request is sent; control is disabled while pending; completion/error is announced accessibly and navigation remains usable. | Reported-only: duplicate/keyboard/logout feedback scenarios; not independently reproduced from committed tests. |
| P2B-14 | FR-AUTH-08; protected-call 401 | Send a protected mock request using the current session token and return 401. | The matching current session and persistence are cleared once; guest UI appears; the protected request is not retried. | Mixed: client callback token matching and store clearing independently reproduced; app UI result reported-only. |
| P2B-15 | FR-AUTH-08; public login 401 | Keep an active synthetic session, submit an invalid public login and return 401 without a bearer token. | Login error is shown; the unrelated active session is not cleared by the global unauthorized callback. | Mixed: unrelated-session retention independently reproduced at client layer; app form feedback combination reported-only. |
| P2B-16 | Stale-request race | Start a request with token A, replace the session with token B, then return 401 for token A. | Token B remains active and persisted; stale response cannot clear the new session. | Mixed: stale store-token removal independently reproduced; delayed app restore/login race reported-only. |
| P2B-17 | FR-USR-02; HTTP 403 | Return 403 from a denied request for an authenticated session. | Access-denied feedback is shown; session and role navigation remain; no logout or retry occurs. | Partial: API-client callback suppression independently reproduced; restore/logout UI scenarios reported-only. Active protected-action feedback is deferred until such an action exists. |
| P2B-18 | FR-USR-01/02; role-aware navigation | Render guest, Customer, Manager and Admin states from validated server identities. | Guest sees Home/Register/Sign in. Each authenticated role sees Home, a correct role identity indicator, and Logout. No dashboard/profile/management/booking links are added. | Mixed: supported role validation independently reproduced; app navigation rendering for each role reported-only. |
| P2B-19 | Protected route/view access | Navigate directly to login/register while authenticated and to unmapped/protected fragments while guest. | Only currently implemented views render; unauthenticated or unmapped protected destinations fail closed to a safe public view. No excluded page is introduced. | Mixed: route-resolution rules independently reproduced; browser hash/DOM behavior reported-only. |
| P2B-20 | FR-WS-02/03; malformed responses | Return malformed JSON, invalid envelope, missing user identity, or unsupported server role from login/restore/logout mocks. | No success-shaped fallback or session is created; safe invalid-response feedback appears; invalid stored state is cleared. | Mixed: envelope and current-user parsing failures independently reproduced; full app feedback cases reported-only. |
| P2B-21 | NFR-SEC-03; secret handling | Use synthetic password/token values and inspect URLs, rendered DOM, error messages, captured console/log output and unrelated storage. | Password is never persisted; token is limited to the in-memory session, Authorization header, and specifically approved sessionStorage record; no secret appears in URL, markup, logs, status text, or error detail. | Mixed: API error redaction independently reproduced; login DOM checks reported-only; restore/logout DOM and log checks are not independently verified. |
| P2B-22 | Phase 2A regression | Run existing mock registration/login cases, including valid login and invalid credentials. | Existing registration/login UX and request contracts remain unchanged; registration does not create a session; valid login installs the validated session. | Mixed: combined Node suite independently reproduced (42 total, includes Phase 2B); prior Phase 2A browser 13/13 and Phase 1 browser 6/6 results are reported-only. |
| P2B-23 | No automatic retry | Return 401 from protected read and logout; observe all fetch calls. | Each user action causes at most its intended request; no automatic replay or infinite authentication loop occurs. | Reported-only for app-level request counts; source inspection found no retry implementation. |
| P2B-24 | Revalidation response consistency | Return `/users/me` 200 with a valid current role and a different role than the stored hint; then test missing/unsupported identity. | Valid server role replaces the stale hint; invalid identity fails closed. No client-stored role grants backend permissions. | Mixed: current-user response validation independently reproduced; app session replacement/display reported-only. |

## 4. Execution and evidence rules

1. The user explicitly approved same-tab `sessionStorage`; P2B-02 and P2B-08 are applicable.
2. The independently reproduced Node command was:

   ```powershell
   node --experimental-default-type=module --test tests\api-client.test.js tests\auth-api.test.js tests\auth-validation.test.js tests\session.test.js tests\navigation.test.js tests\guards.test.js
   ```

   Result after expiry validation remediation: **42 passed, 0 failed, 0 skipped**.
   Syntax checks for `js\auth\session.js`, `tests\session.test.js`, and
   `tests\api-client.test.js` passed. No browser tests were run during this remediation.
3. Keep all tokens/passwords in tests synthetic and non-production. Avoid logging test
   secrets even when they are fake.
4. Do not run auth integration scripts that create users, revoke tokens, change lockout state,
   or otherwise mutate a shared database.
5. Any future live logout or restore check requires separate authorization and an approved
   isolated environment. The planned mocked tests do not establish live API/CORS behavior.
6. Report separately: independently reproduced results, prior reported-only results, deferred
   behavior, and untested behavior. Never describe a reported-only or planned case as
   independently reproduced.

## 5. Exit criteria

- All applicable P2B tests pass in the approved frontend test environment.
- Existing Phase 2A mock tests remain passing.
- The storage choice and timezone/expiry behavior are recorded.
- 401, 403, logout failure, and storage failure behavior match this plan.
- No passwords or tokens leak to URLs, DOM, console/log output, or unauthorized storage.
- Requirement-to-test status is recorded in
  [phase2b_srs_traceability.md](./phase2b_srs_traceability.md).
- When an authenticated protected action is added in a later phase, its HTTP 403 response
  must display access-denied feedback while preserving the validated session and role
  navigation. This behavior is deferred because Phase 2B adds no such protected action.

This plan records both the original cases and available execution evidence. Reported-only
checks remain distinct from independently reproduced tests; neither category alone formally
approves or closes Phase 2B.
