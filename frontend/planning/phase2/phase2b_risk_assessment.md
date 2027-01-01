# Phase 2B — Risk Assessment and Dependencies

**Status:** Updated after implementation and independent review. This document records
residual risks and later-phase verification obligations; it is not a formal Phase 2B approval.

## 1. Risk register

| ID | Risk / evidence | Likelihood / impact | Proposed mitigation | Residual risk / gate |
|---|---|---|---|---|
| P2B-R01 | The prior security design was memory-only; Phase 2B requested same-tab refresh persistence. | High / High | The user explicitly approved minimal `sessionStorage` persistence, with the XSS exposure documented. | Decision satisfied for this scope; `sessionStorage` remains readable by same-origin JavaScript and is not HttpOnly. |
| P2B-R02 | Any bearer token in browser storage is readable by same-origin JavaScript and can be stolen by successful XSS. | Medium / High | `sessionStorage` rather than `localStorage`; no third-party scripts; safe DOM text rendering; avoid adding dependencies; deploy HTTPS and suitable CSP/security headers. | XSS can still read `sessionStorage`; storage is not HttpOnly. Instructor/owner must accept residual risk. |
| P2B-R03 | Session data can be malformed, stale, or manually modified in devtools. | Medium / Medium | Treat saved role/identity as hints only; require a non-empty expiry string and valid record shape; revalidate via existing `/users/me` before rendering authenticated state. | Client-side validation cannot make stored data trustworthy; backend remains authoritative. Null/empty expiry metadata is rejected by the remediation. |
| P2B-R04 | Backend `expires_at` is timezone-less and response/storage expiry values are generated separately. | High / Medium | Avoid parsing it for authorization or countdown until its timezone and tolerated drift are confirmed. Revalidate restored sessions with server and clear on 401. | **Open contract decision:** no reliable proactive client timer without an approved interpretation. |
| P2B-R05 | A persisted token may have expired or been revoked while the application is closed. | Medium / Medium | On refresh, verify with existing `GET /users/me`; on protected API 401, clear the matching current session; do not retry in a loop. | Until revalidation completes, protected UI must remain unavailable. |
| P2B-R06 | API outage during restore prevents determining whether the token is valid. | Medium / Medium | Fail closed for protected views, show retryable feedback, and retain the saved record only for explicit retry. Do not claim authentication. | This leaves a token in the current tab's `sessionStorage` until the user clears it or verification succeeds. UX approval needed. |
| P2B-R07 | Logout request can fail after local session is cleared; server may not revoke the token. | Medium / Medium | Clear locally first, send one logout request, distinguish confirmed revocation from network/5xx uncertainty, never queue or silently retry. | Remote bearer may remain usable until expiry if request did not reach server. |
| P2B-R08 | Existing API client calls its unauthorized callback for all 401 responses without identifying the request token. | Medium / Medium | Pass the failed request token to the callback; only clear a matching current session. Do not clear on public login 401 or stale token response. | Concurrent requests and session replacement need explicit regression tests. |
| P2B-R09 | A 403 can be incorrectly interpreted as an expired session, or a future API caller may fail to show denial feedback. | Low / Medium | Keep 403 distinct from 401; do not invoke automatic session clearing. Restore and explicit logout paths have distinct feedback. | No ordinary authenticated protected action exists in Phase 2B to exercise active-session 403 UI. When one is added, its caller must show access denied while preserving the validated session and role navigation; this is a later-phase test gate. |
| P2B-R10 | Session role may be stale after server-side role/status change. | Medium / Medium | Refresh/revalidate from `/users/me`; use the server-returned role; treat subsequent 401/403 as authoritative. | Navigation can be stale between validation calls; backend remains the control. |
| P2B-R11 | `sessionStorage` is tab-scoped; logout in one tab does not erase another tab's session copy. | Medium / Medium | Revoke server token; other tab will clear on its next 401/revalidation. Do not claim synchronized cross-tab logout. | A dormant tab can display stale authenticated navigation before another server check. Decide whether cross-tab broadcast is required; it is not in this scope. |
| P2B-R12 | Browser storage may be disabled, unavailable, or throw. | Low / Medium | Catch only storage access failures at the storage boundary; report persistence unavailable; never silently use `localStorage`; preserve only current-page in-memory behavior if safe. | Refresh persistence cannot be delivered in that browser. |
| P2B-R13 | Role navigation could imply out-of-scope dashboards or security privileges. | Medium / Medium | Render only existing Home/authentication views plus role identity and Logout; do not add business routes. Apply guards to unmapped routes and retain backend checks. | Role-aware business menus remain deferred with their pages. |
| P2B-R14 | Future developers may treat mock tests or reported-only browser checks as proof of live backend or deployment behavior. | Medium / Medium | Distinguish independently reproduced Node tests from browser checks reported by the implementation report and from live integration. | Most app-level Playwright evidence is not reproducible from committed test files; CORS, HTTPS, API availability and remote revocation remain unverified. |
| P2B-R15 | Logout or restore errors may expose token, credentials, or development exception details. | Low / High | Use generic network/500 feedback; do not render raw server exceptions; keep token out of URL, DOM attributes, console/logs, and unrelated storage. | Production error mode and deployment logging remain operational prerequisites. |
| P2B-R16 | Existing Phase 2A live success evidence covers registration/login, not Phase 2B session persistence or remote logout. | Medium / Medium | Preserve Phase 2A behavior; distinguish the combined Node suite from Phase 2A-only browser checks and Phase 2B mocked scenarios. | No live Phase 2B restore/logout evidence. Prior browser results remain reported-only in the remediation. |
| P2B-R17 | Cross-origin browser requests can fail if API base URL, CORS or HTTPS differs from the verified local setup. | Low / High | Reuse the current API client and configured base URL; verify approved deployment origin, CORS and HTTPS before live integration. | A plan or mock test cannot establish deployment readiness. |

## 2. Decisions and constraints after implementation

1. **Token persistence:** Same-tab `sessionStorage` was explicitly approved. This does not
   remove the documented XSS exposure.
2. **Persistence duration:** Limited to same-tab refresh; no browser-restart, separate-tab,
   or device-wide persistence/synchronization is claimed.
3. **Expiry semantics:** The timezone of `expires_at` remains unresolved. Continue server
   revalidation/401 handling; do not parse the value or add a local countdown.
4. **Restore failure UX:** Fail closed on network/5xx; retain the record for explicit retry
   and do not render authenticated UI before successful validation.
5. **Role navigation:** Only role identity plus Home/Sign out is in scope; dashboards and
   management screens remain excluded.
6. **Logout 401 wording:** The implementation reports that the token was already rejected;
   this does not assert a fresh revocation.
7. **Cross-tab behavior:** Cross-tab synchronization is out of scope. A dormant tab may
   display stale navigation until its next server validation/request.

## 3. Dependencies and implementation gates

- Phase 2B implementation authorization has been granted. Independent review and the
  unresolved constraints above remain before any formal approval or closure.
- Continue using the existing API base URL/client and confirmed endpoint contracts; do not add
  an endpoint.
- Verify target HTTPS, CORS origin and reverse-proxy/API path before live browser integration.
- Use only mocked automated tests by default. Any live logout or restore check that exercises
  real tokens needs separate approval and an isolated, safe test account/environment.
- Maintain the current registration/login flow and avoid state-changing authentication tests
  against demo/shared accounts.
- Review the deployment's CSP, script origins, error handling and log policy before treating
  browser token persistence as production-ready.

## 4. Residual risk assessment

The requested refresh persistence conflicts with the earlier memory-only security decision.
The approved implementation uses a **minimal `sessionStorage` record plus server revalidation
on every restored session**. Do not use `localStorage`, cookies, or a backend auth change in
Phase 2B.

Proactive local expiry remains blocked pending the timezone contract. The active-session 403
feedback requirement remains a later-phase acceptance gate when an authenticated protected
action is introduced. Test evidence is classified in the updated
[phase2b_test_plan.md](./phase2b_test_plan.md); reported-only browser results are not live
integration evidence. Nothing here marks Phase 2B complete, approved, or closed.
