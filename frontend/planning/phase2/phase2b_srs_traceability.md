# Phase 2B — SRS and Test Traceability

**Status:** Updated for the completed Phase 2B implementation and remediation.
**Verification status:** Node tests were independently reproduced; browser outcomes retained
from the implementation report are reported-only unless explicitly stated otherwise. See
[phase2b_test_plan.md](./phase2b_test_plan.md).

## 1. Functional requirement traceability

| SRS requirement | Requirement intent relevant to Phase 2B | Implemented behavior / file responsibility | Test coverage and evidence | Exclusions / evidence boundary |
|---|---|---|---|---|
| FR-AUTH-05 | Login provides an access token with a 60-minute lifetime. | Reuse validated login response and persist only the approved token, expiry string, and minimal identity in same-tab `sessionStorage`. Expiry remains opaque; backend revalidation is authoritative. | P2B-02/03/07/24: unit portions independently reproduced; app restore/reload portions reported-only. P2B-04 now independently covers null/empty expiry rejection. | No token refresh endpoint, new token, local countdown, or backend lifetime change. |
| FR-AUTH-07 | Logout immediately invalidates the current token. | Existing `POST /auth/logout` wrapper sends one bearer request after local clear; UI distinguishes confirmed and unconfirmed remote revocation. | P2B-09: request contract independently reproduced. P2B-10–13: app outcomes reported-only. | No live revocation. Network/5xx/403 cannot confirm server revocation; no retry queue. |
| FR-AUTH-08 | Protected requests reject missing, invalid or expired tokens with HTTP 401. | Existing `/users/me` revalidates restored sessions. A matching 401 clears the corresponding session; stale/public 401s do not clear unrelated sessions. Client guards remain supplemental. | P2B-03–05, 14–16, 19–20, 23–24: unit portions independently reproduced; relevant app behavior is reported-only where identified in the test plan. | No backend middleware change. Active protected-action 403 UX is deferred until such an action exists. |
| FR-USR-01 | System roles are Admin, Manager and Customer. | Login/current-user validation accepts supported roles; only validated identity and authentication navigation are rendered. | Role validation/current-user parsing portions independently reproduced; role-specific browser navigation is reported-only (P2B-18/24). | No role assignment or role-specific management page. |
| FR-USR-02 | Backend enforces role permissions and returns authorization denial for disallowed access. | The API client treats 403 separately from 401; restore and explicit logout have denial feedback. An ordinary active-session protected action is not part of Phase 2B. | P2B-17: client callback suppression independently reproduced; app denial outcomes reported-only. Active protected-action feedback is deferred and required in a later phase. | API permissions remain server-side; no administrative or Manager UI or endpoint added. |
| FR-TST-02 | Tourist/customer user can register, log in, and log out. | Phase 2A registration/login behavior is retained; the existing-contract logout action clears local state first. | P2B-09 independently reproduces request construction. P2B-10–13 and Phase 2A browser regression outcomes are reported-only from prior execution evidence. | No live registration, login, or logout in this remediation. |

## 2. Cross-cutting requirement traceability

| SRS / contract requirement | Phase 2B application | Test IDs / current evidence | Notes |
|---|---|---|---|
| FR-WS-02 | Use existing API paths and HTTP methods; logout is POST; revalidation is existing GET `/users/me`. | P2B-03/09: request contract independently reproduced; app flows reported-only. | No new endpoint is introduced. |
| FR-WS-03 | Preserve the common JSON response envelope and distinguish errors. | P2B-17/20: API-client and parser portions independently reproduced; visible app feedback reported-only. | No success-shaped fallback found. |
| NFR-SEC-03 | Keep tokens out of URLs; use bearer authorization; record storage/XSS risk. | P2B-02/08/09/21: unit portions independently reproduced; app-level secret checks reported-only. | `sessionStorage` was explicitly approved and remains JavaScript-readable. |
| NFR-REL-01 | Handle API/network failures honestly; do not claim unconfirmed revocation. | P2B-06/10–13: reported-only app outcomes. | Restore failure fails closed for protected views. |
| Existing API contract: `GET /users/me` | Revalidate token and current role on session restoration. | P2B-03/20/24: request/data parsing independently reproduced; restore UI reported-only. | Existing endpoint; no profile feature added. |
| Existing API contract: `POST /auth/logout` | Revoke current bearer token. | P2B-09 independently reproduced; P2B-10–13 reported-only. | No live revocation. HTTP 200 confirms; 401 is already rejected; network/5xx/403 is unconfirmed. |

## 3. Feature-to-test mapping

| Feature | Files | Test IDs / evidence | SRS coverage |
|---|---|---|---|
| Persist and validate minimal session record | `frontend/js/auth/session.js`, `frontend/js/app.js` | P2B-01–08, P2B-20–22; see evidence classifications in test plan | FR-AUTH-05, FR-AUTH-08, NFR-SEC-03 |
| Revalidate restored token with current-user route | `frontend/js/api/auth.js`, `frontend/js/app.js` | P2B-03–07, P2B-24; unit portions independently reproduced | FR-AUTH-08, FR-USR-01/02 |
| Add logout API operation and user action | `frontend/js/api/auth.js`, `frontend/js/app.js`, `frontend/js/components/navigation.js` | P2B-09–13, P2B-21, P2B-23; app outcomes reported-only | FR-AUTH-07, FR-TST-02, FR-WS-02/03 |
| Match 401 to the request/session token and retain session for 403 | `frontend/js/api/client.js`, `frontend/js/app.js` | P2B-14–17, P2B-23; ordinary active-session 403 UI deferred | FR-AUTH-08, FR-USR-02 |
| Guard available views and render role-aware authentication navigation | `frontend/js/auth/guards.js`, `frontend/js/app.js`, `frontend/js/components/navigation.js` | P2B-18–19, P2B-24; guard unit tests independently reproduced | FR-USR-01/02 |
| Loading, error, and secret-safe status messages | `frontend/js/app.js`, navigation/feedback components, CSS | P2B-06, P2B-10–13, P2B-17, P2B-20–21; app-level checks reported-only | FR-WS-03, NFR-REL-01, NFR-SEC-03 |
| Preserve existing Phase 2A behavior | Existing auth API and registration/login views | P2B-22; combined Node suite independently reproduced, browser counts reported-only | FR-AUTH-01–06; Phase 2A scope |

## 4. Requirement status convention

| Status | Meaning |
|---|---|
| Implemented | Source behavior exists; this is not by itself a test result. |
| Independently reproduced | The relevant committed Node test was executed during remediation and passed. |
| Reported-only | An earlier report records execution, but the app-level test evidence is not reproducible from committed test files and was not rerun here. |
| Mixed / partial | Unit behavior was independently reproduced, while some app-level behavior remains reported-only or uncovered. |
| Deferred / not verified | No applicable behavior/test exists in Phase 2B; do not count as a pass. |

The full P2B-01–24 evidence classification is in
[phase2b_test_plan.md](./phase2b_test_plan.md). The combined Node suite now has 42 passing
tests after the null-expiry regression test; it includes both pre-existing Phase 2A coverage
and Phase 2B coverage, and is not a Phase 2A-only count. The prior 13 Phase 2A browser and
6 Phase 1 browser results remain reported-only in this remediation. No live authentication,
logout, revocation, or database test is claimed.

## 5. Scope boundary

This traceability matrix covers session lifecycle and logout only. It does not claim
implementation of profile management, dashboards, browsing, bookings, role administration,
or backend authorization. The current Phase 2A registration/login behavior remains a
regression constraint, not a Phase 2B feature to rewrite. When a later phase introduces an
authenticated protected action, its 403 response must show access-denied feedback while
retaining the validated session and role navigation; this active-session UI case is deferred
because Phase 2B introduces no such action.
