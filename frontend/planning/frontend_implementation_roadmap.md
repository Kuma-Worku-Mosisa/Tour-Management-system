# Frontend Implementation Roadmap

**Current state (2026-12-21):** The vanilla frontend foundation, Customer/Manager registration and login, persisted-session handling, Customer discovery/booking/profile pages, and Manager/Admin dashboards are implemented. Frontend API and UI behavior is unit/mock tested. Manager/Admin live API integration and authenticated Customer booking/profile writes remain unverified. A Phase 2A report records user-reported live registration/login success; it was not independently witnessed. A 2026-12-20 Customer discovery report records live Places reads, but the Published-tour list was empty, so live tour details and schedules remain unverified. The frontend does not expose booking cancellation; the backend's existing unique key can reject a later cancellation after cancel/rebook.

The Sprint 1.7 database readiness report records **Live PASS** at that time: PDO connected to `tour_management`, all 11 existing tables were visible, grants were scoped to that database, and health returned HTTP 200 with `database.available: true`. No credentials or `.env` values were disclosed. The current workspace contains `.env.example`; the Sprint 1.7 report's statement that it was absent describes that earlier check, not the current workspace.

The database evidence discrepancy is historical, not current: [phase7_database_connection_verification.md](../../docs/phase7_database_connection_verification.md) recorded MariaDB error 1045/HTTP 500 at 17:17 on 2026-12-19; the later [backend_verification_report.md](../../docs/backend_verification_report.md) recorded a successful non-root database connection and HTTP 200 at 17:38. The cause of the earlier failure/recovery was not established and is not inferred here.

During Sprint 1.7, no authorized Customer session was active in the available frontend page. Protected routes returned the expected 401 without a token; authenticated reads and live profile/booking writes were not tested in that run. No Customer data was changed.

Sprint 1.7 evidence: [database readiness](./sprint1_7_database_readiness_report.md), [live integration](./sprint1_7_live_integration_report.md), and [test results](./sprint1_7_test_report.md).

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

The implementation prompt's phase numbering is distinct from this roadmap's earlier ten-step planning sequence. The initial Phase 1-only status below is retained as historical context, not as the current project state. The earlier phrase “memory-only session store” was inaccurate: `frontend/js/auth/session.js` writes the session token and minimal user record to tab-scoped `sessionStorage`. This differs from the [Phase 2 session-security design](./phase2/phase2_session_security_design.md), which specifies memory-only storage. The existing session behavior is unit tested but was not changed in Sprint 1.7.

Historical Phase 1 baseline: the first foundation verification passed 10 Node tests, checked HTML/local assets, and inspected the page at 360 CSS px. At that point authentication pages, Customer booking, and live API integration had not yet been implemented. Subsequent phase/sprint work and evidence are summarized above and in the reports linked below.

## Phase gates

| Phase | Scope and exit evidence | Prerequisites / current disposition |
|---|---|---|
| 1. SRS and backend inspection | Read approved SRS/amendment; inspect backend routes and record constraints. | Completed in earlier phases; later sprints have added source and runtime evidence without replacing the SRS. |
| 2. Frontend architecture and design system | Separate vanilla frontend, shared styles, page inventory, role boundaries and traceability. | Implemented and approved/closed in Phase 1. |
| 3. Frontend foundation and shared components | Static HTML, modular CSS/JS, centralized client and feedback states. | Implemented; not merely planned. Phase 1 baseline tests are historical; current tests are recorded in Sprint 1.7 test report. |
| 4. Authentication and role navigation | Registration/login, session, 401/403 handling and role-aware navigation. | Phase 2A registration/login and Phase 2B session behavior are implemented and unit tested. The session implementation persists in `sessionStorage`, contrary to the memory-only design; no live auth request was made in Sprint 1.7. Logout/session network behavior remains at its existing implementation/test boundary. |
| 5. Customer and public tourism pages | Places/tours discovery, Customer booking, own booking records, own profile. | Implemented and unit/mock tested. Historical live Places reads passed; the live Published-tour list was empty. Authenticated booking/profile integration remains unverified; cancellation is not exposed in the frontend and has a known backend/database conflict. |
| 6. Manager interface | Own plans, schedules, participants and guide profile. | Implemented and unit/mock tested. Live Manager API integration and authenticated role/ownership checks remain unverified. |
| 7. Administrator interface | Users, places, plans, schedules, guide assignment and participants. | Implemented and unit/mock tested. Live Admin API integration remains unverified; no Admin booking management is present. |
| 8. Separate Tourist Test Portal | Group 9 search/book/history and agreed external provider journeys. | Not started; FR-CON external flows remain blocked pending gateway/adapters and provider contracts. |
| 9. Real API integration | Contract verification, configured base URL, authorization and runtime checks. | Local API base is configured in `frontend/index.html`; a prior health/database readiness check passed. Some Customer Places reads were historically live-tested. Manager/Admin calls and authenticated Customer booking/profile writes remain unverified. |
| 10. Functional, responsive, security and E2E testing | Automated, responsive, accessibility, authorization and live integration checks. | Mocked browser and automated suites pass at their recorded coverage; full authenticated end-to-end acceptance and accessibility certification remain incomplete. |

## Per-endpoint integration gate

Before connecting a page to a route, record:

1. Route exists in actual backend source and target deployment.
2. Exact HTTP method, path, query fields, body fields and allowed values are confirmed from controller/service/docs.
3. Response envelope and required data shape are confirmed from actual response or isolated contract test.
4. Required bearer token and role/ownership scope are verified.
5. Current operational status is labelled operational, blocked or unverified, with dated evidence.
6. Known backend issue is recorded; blocked routes receive no real integration.
7. Error cases (400, 401, 403, 404, 409, 500/network) have honest UI states.
8. The API client test proves tokens never enter URLs and external calls originate only from Group 9.

## Suggested acceptance evidence by feature

- Auth: registration/login implementation and mocked validation tests exist. A prior report records user-reported live registration/login success, but does not establish lockout, expiry, logout revocation, or all protected routes. Session persistence and 401 handling have unit/mock evidence; do not equate it with live authentication.
- Customer: Sprint 1.5 historically verified live `/users/me`, Places filters/details, and a Published-tour list that was empty. Sprint 1.7 reverified only the no-token 401 boundary. Current authenticated filters/details and booking/profile endpoints were not exercised.
- Sprint 1.6: booking create/list/detail and Customer profile view/update use the existing API client; frontend mocks pass and profile atomicity is covered by isolated SQLite tests. Live writes remain untested. Booking cancellation/rebooking is not presented as supported.
- Manager: plans, schedules, participants and profile interfaces are implemented and mocked-tested. Verify live plan/schedule ownership and participant access with an approved Manager identity before claiming integration.
- Admin: user search/role/status, places, plans, schedules, guide assignment, participants and profile interfaces are implemented and mocked-tested. Verify live operations with an approved Admin identity; there is no Admin booking management.
- Tourist Test Portal: every action yields actual Group 9 response feedback; provider reference only if returned; browser network trace contains no provider host.
- Responsive/accessibility: 360 px baseline, keyboard-only flows, visible focus, labels/errors, screen-reader status announcements, zoom and contrast.
- API resilience/security: invalid/expired token handling, role denial, structured errors, network outage, no token URL/log leakage, no direct database/provider connection.

## NFR-USA-01 booking acceptance test

The approved amendment applies the five-action limit to the normal successful Group 9 schedule-booking journey, starting from the authenticated tourist-facing Home page and ending when the booking outcome is displayed. Registration and login are separate account-access activities and excluded. A deliberate user interaction counts; completing and submitting one form is one action, while separate decisions remain separate. Keystrokes, focus changes, automatic loading, background API requests, and system responses do not count. Additional required confirmations count. An unsuccessful booking must provide understandable feedback; the five-action limit does not apply to that failure journey.

| Test | Scenario and pass condition |
|---|---|
| USA-01A | Already-authenticated tourist starts on Home; search → select tour → select schedule → submit booking details. A mocked browser run displayed the returned outcome in four actions; live acceptance remains unverified. |
| USA-01B | Existing tourist logs in first; login is excluded. Starting at authenticated Home, the successful booking outcome is displayed in no more than five actions; protected reads follow authentication. Live acceptance remains unverified. |
| USA-01C | First-time tourist registers, sees the server-confirmed result, logs in separately, then starts at authenticated Home. Registration/login are excluded; successful booking outcome is displayed in no more than five actions. Live acceptance remains unverified. |
| USA-01D | Booking cannot be completed; a mocked 409 browser run displayed an accessible failure without a false success. Live acceptance remains unverified. |

Record action counts from the authenticated tourist-facing Home checkpoint through the displayed outcome, at desktop and 360 px widths. A source-isolated browser harness verified the normal four-action mock journey and mocked conflict feedback, but NFR-USA-01 remains unverified until the applicable acceptance cases pass with the actual backend and available schedule.

## Platform portability gate

Before overall portability acceptance, verify the backend against the SRS-specified PHP 8.x and MySQL 8.x platform, or record instructor/team acceptance of the alternative. The development environment was identified as MariaDB 10.4.32; compatibility with MySQL 8.x has not been demonstrated. Frontend planning does not satisfy NFR-PRT-01.

## Sprint 1.7 scope and remaining work

- Database readiness was checked with the existing ignored `.env`, application loader, health endpoint, and read-only PDO/privilege probes. No credentials were changed or exposed.
- No authenticated Customer session was available in the frontend page. No login, registration, booking, cancellation, profile update, or logout request was made.
- No schema migration, seed rerun, account/grant change, historical booking cleanup, or unrelated application refactor was performed.
- Live authenticated integration requires a confirmed authorized Customer test session; booking writes additionally require an isolated schedule/customer and approved cleanup plan.
- External provider work remains blocked until Group 9 gateway routes and provider contracts are available. No provider endpoint is called directly by the browser.

