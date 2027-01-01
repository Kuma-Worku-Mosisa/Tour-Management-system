# Phase 2B — Session Lifecycle and Logout Implementation Report

**Status:** Implementation and available automated checks completed; submitted for review.
This does **not** formally approve or close Phase 2B.

## 1. Implementation summary

- Added a versioned `sessionStorage` record at `group9.auth.session.v1`, containing only the
  bearer token, opaque `expiresAt` metadata, and the minimum user identity fields (`id`,
  `full_name`, `role`). `expiresAt` must be a non-empty string but is not parsed. Passwords,
  email, and profile fields are not stored.
- A saved record is treated as untrusted. On same-tab startup, the app calls the existing
  `GET /users/me` route and renders authenticated navigation only after a valid response.
  Server-returned identity and role replace stored values.
- Added the existing-contract `POST /auth/logout`. The app clears local memory/storage first,
  sends one request, blocks duplicate submissions, and distinguishes confirmed revocation,
  an already-rejected token, and an unconfirmed remote revocation.
- HTTP 401 callbacks now receive the token used by that request. Only a matching active or
  pending session is cleared. Public login 401s and stale responses cannot clear a newer
  session. HTTP 403 does not trigger automatic session clearing and displays access-denied
  feedback during restored-session validation. For an explicit logout returning 403, local
  logout remains in effect and remote revocation is reported as unconfirmed.
- Added allowlisted route guards for the only existing views. Role identity is shown, but no
  dashboards or role-specific business screens were added.
- No local expiry countdown or timezone assumption was introduced. Server validation and 401
  responses remain authoritative.

`sessionStorage` is JavaScript-readable and remains exposed to successful same-origin XSS.
Persistence is limited to the current tab/session; no browser-restart, cross-device, or
cross-tab synchronization is provided.

## 2. Files created or modified

| File | Change |
|---|---|
| [session.js](../../js/auth/session.js) | Added minimal versioned persistence, untrusted-record loading, token-matched clearing, storage-failure status, and non-empty expiry validation. |
| [guards.js](../../js/auth/guards.js) | Added an allowlist guard for the currently implemented routes. |
| [client.js](../../js/api/client.js) | Passes the failed request token to the unauthorized callback. |
| [auth.js](../../js/api/auth.js) | Added current-user validation and logout calls through the existing API client. |
| [app.js](../../js/app.js) | Added restore/retry, logout, role identity/navigation, route guarding, and 401/403 feedback, including explicit logout-403 messaging. |
| [navigation.js](../../js/components/navigation.js) | Supports an accessible action button for logout while retaining safe-link validation. |
| [auth.js](../../js/pages/auth.js) | Reports whether refresh persistence is available after login and returns to Home. |
| [components.css](../../assets/css/components.css) | Styles the logout action consistently with navigation and exposes disabled state. |
| [README.md](../../README.md) | Documents storage scope, restore validation, logout semantics, and the expanded test command. |
| [session.test.js](../../tests/session.test.js) | Added minimal-record, invalid-record, null/empty-expiry, stale-token, matching-token, and storage-failure tests. |
| [api-client.test.js](../../tests/api-client.test.js) | Added callback-token, public-login-401, matching-session-401, and 403-retention tests; session fixtures use valid expiry strings. |
| [auth-api.test.js](../../tests/auth-api.test.js) | Added current-user and logout contract tests. |
| [guards.test.js](../../tests/guards.test.js) | Added guest/authenticated route guard tests. |
| [phase2a-browser.js](../../tests/phase2a-browser.js) | Isolated Phase 2A browser fixtures with in-memory storage adapters so tests do not alter real tab storage. |
| [phase2b_test_plan.md](./phase2b_test_plan.md) | Reconciled all P2B-01–24 statuses as independently reproduced, mixed, reported-only, or deferred. |
| [phase2b_srs_traceability.md](./phase2b_srs_traceability.md) | Updated requirement-to-test evidence classifications and the deferred active-session 403 gate. |
| [phase2b_risk_assessment.md](./phase2b_risk_assessment.md) | Updated residual storage/test risks and later-phase 403 requirement. |
| [phase2b_implementation_report.md](./phase2b_implementation_report.md) | Added this implementation and verification report. |

No backend PHP, database schema, seed, demo-account, or application configuration files were
modified.

## 3. Session format and lifecycle

The approved storage record is equivalent to:

```json
{
  "version": 1,
  "token": "<bearer token>",
  "expiresAt": "<server-provided string, retained without interpretation>",
  "user": {
    "id": 0,
    "full_name": "Validated display name",
    "role": "Customer"
  }
}
```

The `expiresAt` value must be a non-empty string; it remains opaque and is not parsed.
On login, the validated response is written to memory and `sessionStorage`. If browser
storage is unavailable, the in-memory session remains usable for the current page and the UI
states that refresh persistence is unavailable. On refresh, the record is structurally
validated but is not installed as an authenticated session until `GET /users/me` succeeds.
Malformed records are removed. A restore network/5xx failure withholds authenticated views,
retains the record for explicit retry, and gives recovery feedback. A restore 401 clears the
matching saved record.

The backend's timezone-less expiry string is not parsed. There is no client-side timer or
token refresh behavior.

## 4. Logout, authorization, and routing

- Logout captures the current token locally, clears the active session immediately, then
  sends one body-free `POST /auth/logout` with bearer authorization.
- HTTP 200 confirms remote revocation. HTTP 401 is reported as an already-rejected token.
  Network/5xx errors leave the page locally signed out and report remote revocation as
  unconfirmed. HTTP 403 leaves the user locally signed out because logout was explicitly
  requested, but says access was denied and remote revocation is unconfirmed. If browser
  storage removal throws, the UI does not claim the saved record was removed.
- A 401 clears a session only when the failed request's token matches that active or
  restoring session. A public login 401 has no request token and is ignored by the global
  session-clearing handler. A late 401 for an older token cannot remove a newer saved session.
- A 403 does not clear an authenticated session. If the restore validation request receives
  403, protected views remain unavailable and access-denied feedback is shown.
- Guests see Home, Sign in, and Register. Authenticated users see Home, their validated role
  identity, and Sign out. Unknown routes and authenticated access to the guest auth routes
  return to Home. No business views were added.

## 5. Automated and browser test results

### Independently reproduced in this remediation

From `frontend/`:

```powershell
node --experimental-default-type=module --test tests\api-client.test.js tests\auth-api.test.js tests\auth-validation.test.js tests\session.test.js tests\navigation.test.js tests\guards.test.js
```

**Result after the expiry-validation change:** 42 passed, 0 failed, 0 skipped.

Syntax checks passed for the changed JavaScript files:

```powershell
node --experimental-default-type=module --check js\auth\session.js
node --experimental-default-type=module --check tests\session.test.js
node --experimental-default-type=module --check tests\api-client.test.js
```

### Prior browser results (reported-only in this remediation)

- The prior report records Phase 2A **13/13** and Phase 1 **6/6** mocked browser checks as
  passed. The committed browser fixtures contain those cases, but neither browser suite was
  rerun in this remediation; these counts are **reported-only**, not independently reproduced
  here.

The prior report also records app-level Playwright checks using mocked Fetch for restoration,
logout outcomes, races, navigation, and secret exposure. **Those results are reported-only:**
the app-level harness and per-case execution artifact are not committed and were not
reproduced in this remediation. They are mocked results, not live API or revocation evidence.

### P2B-01–24 evidence status

The detailed procedure/status entries are in [phase2b_test_plan.md](./phase2b_test_plan.md).
The table below supersedes the earlier blanket “24 passed” claim:

| Test ID | Current status |
|---|---|
| P2B-01 | Reported-only |
| P2B-02 | Mixed: storage unit test independently reproduced; app reload reported-only |
| P2B-03 | Mixed: endpoint/header parsing independently reproduced; app gating reported-only |
| P2B-04 | Mixed: malformed JSON, unsupported version/role, and null/empty expiry clearing independently reproduced; missing/empty token and full app request/UI assertions reported-only |
| P2B-05 | Mixed: matching-token unit behavior independently reproduced; restore UI reported-only |
| P2B-06 | Reported-only |
| P2B-07 | Reported-only; source inspection confirms expiry is not parsed |
| P2B-08 | Mixed: throwing storage adapter independently reproduced; inaccessible browser storage reported-only |
| P2B-09 | Mixed: logout request contract independently reproduced; app clear-order reported-only |
| P2B-10 | Reported-only |
| P2B-11 | Reported-only |
| P2B-12 | Reported-only |
| P2B-13 | Reported-only |
| P2B-14 | Mixed: 401 callback/session clearing independently reproduced; app UI reported-only |
| P2B-15 | Mixed: unrelated-session 401 retention independently reproduced; combined app login behavior reported-only |
| P2B-16 | Mixed: store token matching independently reproduced; delayed app race reported-only |
| P2B-17 | Partial: API-client 403 callback suppression independently reproduced; restore/logout UI reported-only; active protected-action behavior deferred |
| P2B-18 | Mixed: supported role validation independently reproduced; role navigation reported-only |
| P2B-19 | Mixed: route resolver independently reproduced; browser route rendering reported-only |
| P2B-20 | Mixed: API envelope/current-user validation independently reproduced; full app feedback reported-only |
| P2B-21 | Mixed: API error redaction independently reproduced; Phase 2A login and app restore/logout secret checks reported-only |
| P2B-22 | Mixed: combined 42-test Node suite independently reproduced; 13 Phase 2A and 6 Phase 1 browser counts reported-only |
| P2B-23 | Reported-only for app request counts; source inspection found no automatic retry |
| P2B-24 | Mixed: current-user data validation independently reproduced; app role replacement reported-only |

These statuses do not sum to a “24 passed” result. Several app-level checks remain
reported-only, and P2B-17's active protected-action portion is deferred.

## 6. Verification limits and incident disclosure

- No authorized live logout, token revocation, registration, or database test was performed.
- During browser test setup, one login attempt was submitted before the fetch mock took
  effect. It reached the live API and returned HTTP 401. The credentials were synthetic; no
  account was created and no token was issued. The reviewed backend returns 401 without a
  counter update for an unknown/deactivated account or active lockout; a wrong password for
  an eligible existing account increments `failed_login_attempts` and can trigger lockout.
- The existing `logs/application.log` was inspected without displaying its contents or
  identifiers. Its exception records contain timestamps and backend source file/line, but no
  request route or correlation ID tying a particular record to the accidental browser
  request. The date's aggregated authentication failure records include both the unknown
  email path and the wrong-password path. They cannot establish which, if any, belongs to the
  accidental request. Account impact therefore remains **unresolved**; no claim that no
  account was affected is made. No database lookup or additional authentication request was
  performed.
- An earlier logout-click attempt used a synthetic mock token before the page fetch mock was
  correctly installed; it remained pending and the page was reloaded. No successful
  revocation response was observed. Because that token was synthetic, it was not a real
  account token; this attempt is not evidence of live logout behavior.
- During development, an initial mocked restore-failure check exposed an unbound error
  variable. It was fixed, and final restore network/500/403 browser checks passed.
- Server timezone semantics for `expires_at`, real deployment CORS/HTTPS behavior, remote
  logout, and real server lockout behavior remain unverified.

The implementation and remediation made no backend, schema, seed, account, or configuration
changes and issued no intentional database writes. Because of the accidental live 401 login
attempt, this report does **not** claim that backend authentication counters were certainly
unchanged.

## 7. Requirement traceability and deviations

Implemented requirements: **FR-AUTH-05, FR-AUTH-07, FR-AUTH-08, FR-USR-01/02, FR-TST-02**,
with shared API envelope/status handling under **FR-WS-02/03** and security/reliability
constraints under **NFR-SEC-03 / NFR-REL-01**. The test mapping and requirement descriptions
are recorded in [phase2b_srs_traceability.md](./phase2b_srs_traceability.md). The full
combined Node suite includes both Phase 2A and Phase 2B tests; its count is not a
Phase 2A-only regression count. Active-session 403 UI coverage is deferred until an
authenticated protected action is introduced.

Deviations:

- The approved plan's proposed current-user revalidation and logout wrappers were implemented
  in the existing `auth.js` API module; no second API client or endpoint was added.
- The prior standalone-app checks used browser-injected Fetch mocks but did not leave a
  committed app-level browser harness or per-case execution artifact. Their outcomes remain
  reported-only; see the per-case evidence status above and the updated test plan.
- Storage failure preserves the current-page in-memory session and reports that refresh
  persistence is unavailable, as specified.

No formal Phase 2B approval or closure is claimed. Submit these changes for review.
