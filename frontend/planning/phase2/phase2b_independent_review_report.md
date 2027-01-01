# Phase 2B — Independent Code Review and Verification Audit

**Review date:** 2026-12-19  
**Recommendation:** **ACCEPT WITH CONDITIONS**  
**Status:** Audit report submitted for human review. This does not formally approve or close
Phase 2B.

## 1. Scope and method

This was a read-only review of the approved Phase 2B implementation plan, test plan, SRS
traceability, risk assessment, implementation report, source, and test implementations.
No application, test, configuration, or database files were changed. No live authentication,
logout, token-revocation, or database operation was performed.

Reviewed planning/report documents:

- [phase2b_implementation_plan.md](./phase2b_implementation_plan.md)
- [phase2b_test_plan.md](./phase2b_test_plan.md)
- [phase2b_srs_traceability.md](./phase2b_srs_traceability.md)
- [phase2b_risk_assessment.md](./phase2b_risk_assessment.md)
- [phase2b_implementation_report.md](./phase2b_implementation_report.md)

Reviewed frontend implementation: `js/app.js`, `js/auth/session.js`, `js/auth/guards.js`,
`js/api/client.js`, `js/api/auth.js`, `js/pages/auth.js`, `js/components/navigation.js`,
`js/components/feedback.js`, `index.html`, `assets/css/components.css`, and `README.md`.

Reviewed tests: `tests/session.test.js`, `tests/api-client.test.js`, `tests/auth-api.test.js`,
`tests/auth-validation.test.js`, `tests/guards.test.js`, `tests/navigation.test.js`,
`tests/phase2a-browser.js`, and `tests/browser-regression.js`.

For the accidental login investigation, reviewed `backend/controllers/AuthController.php`,
`backend/services/AuthService.php`, `backend/repositories/UserRepository.php`, and
`backend/routes/api.php`. The audit did not inspect database records or logs.

## 2. Findings

| ID | Severity | Finding |
|---|---|---|
| F-01 | Medium | The accidental live 401 could have incremented an existing account's failed-login counter; impact cannot be determined without account-specific evidence. |
| F-02 | Low | Test and traceability documents still say tests were not executed, while the implementation report marks all 24 cases passed; most app-level browser evidence is not reproducible from committed test files. |
| F-03 | Low | A stored session with `expiresAt: null` passes structural validation, although the approved record specifies the server-returned expiry string. Server revalidation still prevents this from authenticating a rejected token. |
| F-04 | Informational | The committed 403 test verifies session retention at the API-client layer, but does not verify access-denied UI for an already authenticated session and ordinary protected request. |

No Critical or High findings were identified in the reviewed Phase 2B code.

### F-01 — Possible failed-login counter change remains unresolved

The backend normalizes the submitted email and looks up a user in
[AuthService::login](../../../backend/services/AuthService.php:141). An unknown email
returns HTTP 401 before counter mutation (lines 143–146). For a found, non-deactivated user
who is not currently locked out, a password mismatch increments `failed_login_attempts`;
at five attempts it sets a 15-minute lockout (lines 164–170). The update is persisted by
[UserRepository::recordFailedLogin](../../../backend/repositories/UserRepository.php:65).
An account already under active lockout also returns 401 without incrementing; an expired
lockout is reset before a failed password can increment it.

Therefore, the implementation report's conditional statement is accurate: if the synthetic
email matched an eligible existing account, that request could have changed the counter and
could have caused a lockout if it reached the threshold. If it did not match, no counter was
changed. The available non-sensitive evidence identifies the credentials as synthetic and
the response as HTTP 401, but does not establish whether the email matched an account or
what its counter was. That impact remains **unresolved**. No second login or database query
was attempted.

**Required follow-up:** Before formal closure, have the system owner assess any safely
available, pre-existing operational evidence under separate authorization. Do not retry the
login or reset a counter speculatively. If impact cannot be established, retain the
uncertainty in the project record.

### F-02 — Test evidence and traceability status conflict

[phase2b_test_plan.md](./phase2b_test_plan.md:3) still states that no Phase 2B tests have
been executed and marks P2B-01–24 as “Planned — not executed.” The
[traceability document](./phase2b_srs_traceability.md:3) likewise labels itself a planning
baseline with no implementation or tests. In contrast,
[phase2b_implementation_report.md](./phase2b_implementation_report.md:159) reports 24/24
cases passed and says results are in that report.

The report describes additional app-level Playwright checks, but no Phase 2B browser
harness or per-case execution artifact is committed in the reviewed test directory. Those
checks may have been executed as reported, but this audit could not reproduce or independently
verify most of them from the repository. The committed unit tests provide useful coverage
for API token matching, public login 401, 403 callback suppression, minimal session fields,
storage failures, route guards, current-user parsing, and logout request construction.

There is also a test-labeling discrepancy:
[P2B-22](./phase2b_implementation_report.md:155) calls “41 unit tests and 13 browser
checks” Phase 2A regressions. The 41 is the entire current Node suite, which includes
Phase 2B additions (session, guard, current-user, logout, and unauthorized-callback tests);
it should not be represented as 41 Phase 2A-only regression tests. The checked-in
Phase 2A browser fixture has 13 cases and the Phase 1 fixture has 6.

**Required follow-up:** Align the plan and traceability status with the actual results, retain
reproducible app-level tests or their approved execution evidence, and distinguish the full
41-test suite from Phase 2A-only regression coverage.

### F-03 — Null expiry metadata is accepted in stored records

[createSession](../../js/auth/session.js:5) permits `expiresAt` to be `null` (line 21),
and [readStoredSession](../../js/auth/session.js:162) checks only that the property exists
(line 185) before passing it through that validator. Thus a version-1 record with a valid
token and identity but `expiresAt: null` is returned as structurally valid and causes the
app's `/users/me` revalidation request.

The login API itself requires non-empty expiry data, and the server remains authoritative
during restoration, so this does not let a revoked or expired token become authenticated.
It does mean malformed/tampered metadata is not rejected as strictly as the plan's
server-returned expiry-string record specifies. The current malformed-record test checks a
non-string expiry but not `null`
([session.test.js](../../tests/session.test.js:120)).

**Required follow-up:** Require a non-empty string for persisted/restored expiry metadata
(without parsing its timezone), and add a stored-`null` test. Preserve the existing
server-side revalidation as the authorization decision.

### F-04 — 403 user-facing coverage is incomplete in committed tests

The client invokes the unauthorized callback only for HTTP 401; its 403 test checks that the
callback is not invoked and a stored in-memory session remains
([api-client.test.js](../../tests/api-client.test.js:170)). The app displays denial feedback
for restore-time 403 in [restoreSavedSession](../../js/app.js:203), while explicit logout
403 has its own outcome in [logout](../../js/app.js:268). However, the committed tests do
not exercise a 403 from an ordinary protected request while the app is already authenticated
and assert both visible denial feedback and retained role navigation. No such protected
business view is currently in Phase 2B, so this is a coverage boundary rather than evidence
that a 403 logs a user out.

**Required follow-up:** Record this limitation for Phase 2B review. When an authenticated
protected action is introduced, its caller must render the `FORBIDDEN` error without clearing
the session, and add an app-level test. Do not add a new endpoint or business feature solely
for this audit.

## 3. Security and correctness assessment

- **Session storage:** The record is versioned and minimal; it stores only token, expiry
  metadata and `id`/`full_name`/`role`. Stored identity is not installed into the active
  session until `/users/me` succeeds. The remaining `sessionStorage` XSS exposure is
  explicitly accepted in the authorization and report; it is JavaScript-readable and not
  equivalent to an HttpOnly cookie.
- **Restore and failures:** Startup reads the record as unverified, withholds authenticated
  navigation pending server validation, uses the server-returned identity and role, clears
  matching rejected records, and offers explicit retry for unavailable validation. No
  client-side timezone assumption or expiry countdown was found.
- **Logout:** The existing API client constructs one body-free `POST /auth/logout` with the
  captured bearer header. The app clears local state before awaiting the response, prevents
  duplicate logout actions, and differentiates 200, 401, 403, network and 5xx outcomes.
  A 403 after a user-requested logout still leaves the user locally signed out; it is
  accurately reported as unconfirmed remote revocation.
- **401, stale requests and public login:** The request token is passed to the 401 handler.
  Session clearing is token-matched; the public login 401 has no request token; late
  responses for replaced sessions do not clear the newer session. No automatic retry was
  found in the reviewed paths.
- **403:** A 403 does not invoke the global unauthorized callback. Restore and logout have
  explicit user-facing handling. Ordinary active-session protected-request UI is the
  coverage limitation described in F-04.
- **Roles and route guards:** Login/current-user validation accepts only Admin, Manager or
  Customer. The server-validated user replaces the stored role. The current allowlist
  contains only Home, Sign in and Register; the client guards are supplemental and do not
  replace backend authorization. No excluded dashboard or management feature was found.
- **Secret exposure:** The reviewed code uses `textContent` for user-provided identity and
  feedback; tokens are sent in the Authorization header and are not intentionally placed in
  URLs or rendered content. The API client blocks sensitive query keys and redacts common
  credentials from response messages/details. No logging of credentials or tokens was
  found. The security tests cover selected API error redaction and Phase 2A login rendering;
  broader restore/logout log and DOM checks rely on the uncommitted browser evidence noted
  in F-02.
- **Scope:** The reviewed Phase 2B implementation remains plain HTML/CSS/JavaScript and
  reuses existing endpoints. No framework, backend endpoint, schema, or business screen was
  introduced. The backend files were inspected only to understand the reported 401 effect;
  they were not changed.

## 4. Verification performed and limitations

This audit executed the dependency-free mocked Node suite from `frontend/`:

```powershell
node --experimental-default-type=module --test tests\api-client.test.js tests\auth-api.test.js tests\auth-validation.test.js tests\session.test.js tests\navigation.test.js tests\guards.test.js
```

**Observed result:** 41 passed, 0 failed, 0 skipped. The suite uses stubbed Fetch responses
and in-memory storage; it did not contact the backend or database.

The browser regression fixtures and tests were inspected but not run during this audit. No
PHP tests, live API calls, authentication attempts, logout/revocation calls, or database
queries were performed. The prior implementation report's browser results are cited as
reported evidence, not as tests freshly executed or independently reproducible here.

## 5. Final recommendation

**ACCEPT WITH CONDITIONS.** The core session lifecycle, server-side restoration check,
token-matched 401 handling, logout behavior, route scope, and secret handling are sound in
the reviewed implementation. No Critical or High code defect was identified.

Before formal closure, the human reviewer should:

1. Disposition the unresolved accidental-401 counter impact without repeating authentication
   or making an unauthorized database change.
2. Resolve the stale test-plan/traceability statuses and correct the test-result attribution;
   preserve reproducible evidence for the reported app-level Phase 2B browser cases.
3. Address the null-expiry validation gap or explicitly document its accepted behavior.
4. Record the active-session 403 UI test boundary for the later phase that introduces
   protected API actions.

This recommendation is not formal Phase 2B approval or closure.
