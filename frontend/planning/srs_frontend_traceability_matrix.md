# SRS-to-Frontend Traceability Matrix

> **Status notice (2026-12-21):** This document preserves a planning-era, requirement-level snapshot. Its row statuses predate the Manager and Admin dashboard implementations and later integration reports; do not treat “Planned” or the evidence descriptions below as current project status. The requirement IDs and design mappings remain useful. For current implementation and evidence status, use the [root README](../../README.md), [frontend README](../README.md), and the later implementation/integration reports.

**Status key**

Current high-level status: Customer registration/login, Places/tours discovery, Customer booking/list/detail and profile pages, and Manager/Admin dashboards are implemented. Frontend feature tests and browser harnesses use mocks; live integration status varies by feature and is summarized in the current READMEs and dated reports. The frontend does not expose booking cancellation because the existing unique key can conflict after cancel/rebook.

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

- **Planned:** page/component is assigned below; no frontend implementation exists yet.
- **Implemented / mocked:** frontend behavior exists and has passed the identified isolated tests; this does not establish live API behavior.
- **Source contract / runtime unverified:** request and response shapes were checked against backend source, but the live endpoint was not called.
- **Backend-owned:** frontend can present the API result, but the requirement is enforced or proven by the PHP backend, provider adapter, deployment or test evidence.
- **Blocked:** actual backend route/contract or provider integration is absent or has a known compliance gap.
- **N/A to UI:** requirement is a backend/deployment property; a screen alone cannot satisfy it.

Page IDs are defined in `frontend_page_inventory.md`. Listing a page is not evidence that the SRS requirement is implemented or passed.

## Historical row-status snapshot

The tables below retain the original planning assessment so the requirement mappings are not lost. Later implementation and test reports supersede their per-row status claims.

## External interface requirements

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| EIR-UI-01 | MGR-01–06; ADM-01–07 | Planned guide/admin interface. E2E role tests and backend authorization still required. |
| EIR-UI-02 | TST-01–07 | Planned separate portal entry and UX. FR-TST server integration blocked for external services. |
| EIR-UI-03 | Shared form/status components; every page | Sprint 1 discovery views passed prior mocked browser checks at 360, 768 and 1440 px. Sprint 1.6 booking/profile pages passed mocked browser checks at 360 and 1440 px, with accessible labels, status/alert announcements, and no horizontal overflow. Full WCAG contrast/screen-reader certification remains outstanding. |
| EIR-HW-01 | All entry points | N/A to UI implementation; browser/server deployment compatibility test required. |
| EIR-SW-01 | None (server-side PDO) | Backend-owned; do not connect browser to database. |
| EIR-SW-02 | TST-04–07 only through Group 9 API | Backend-owned cURL gateway; blocked until adapters/contracts are implemented. |
| EIR-CM-01 | `api/client.js` for Group 9 JSON calls | Planned; verify UTF-8 JSON on every integration path. |
| EIR-CM-02 | `api/client.js`, `auth/session.js` | Planned Bearer header; backend token validation remains authoritative; token never in URL. |

## Functional requirements: authentication and users

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| FR-AUTH-01 | Manager registration flow (AUTH-01) | Planned fields; display the server-confirmed result then direct to separate login. Register returns no token; backend registration/unique email behavior is backend-owned. |
| FR-AUTH-02 | AUTH-01 | Planned tourist fields; display the server-confirmed result then direct to separate login. Register returns no token; no automatic login. |
| FR-AUTH-03 | AUTH-01, shared validation | Planned feedback; backend validation/uniqueness is authoritative. |
| FR-AUTH-04 | AUTH-01 | Backend-owned salted hashing; no frontend password storage. |
| FR-AUTH-05 | AUTH-02; session manager | Submit login after registration/result or sign-in entry; obtain token from login response and then establish session. Planned 60-minute expiry UX; backend-issued token is authoritative. |
| FR-AUTH-06 | AUTH-02 | Generic feedback and lockout message planned; backend lockout logic is backend-owned. |
| FR-AUTH-07 | AUTH-03; session manager | Planned API logout and local clear; server invalidation must be verified. |
| FR-AUTH-08 | API client/session manager; backend route middleware | A missing-token `GET /places` returns HTTP 401 in an isolated route test and read-only local HTTP check. Invalid/expired-token runtime validation still requires working database configuration and remains unverified. |
| FR-USR-01 | Role navigation and account/session model | Planned three-role UI; single-role constraint belongs to backend. |
| FR-USR-02 | Role guards/navigation and all protected actions | Planned denial UX; backend 403 enforcement is backend-owned. |
| FR-USR-03 | PROF-01; MGR-07; shared profile entry | Customer own-profile view implemented; mocked profile response test and browser rendering pass. Admin/Manager profile pages remain outside Sprint 1.6. |
| FR-USR-04 | PROF-01; MGR-07 | Customer name/phone/country updates and optional current-password password change implemented using source-supported fields; email read-only. Backend validates all fields before writes and applies updates transactionally; isolated SQLite atomicity tests pass. Live update is not tested. Admin/Manager UI remains outside scope. |
| FR-USR-05 | ADM-02 | Planned search by name/email text and role; API list is not paginated in inspected source. |
| FR-USR-06 | ADM-02 | Planned role/status actions; historical retention/login prevention are backend-owned. |

## Places, plans, schedules and guide assignment

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| FR-PLC-01 | PLC-01 | Implemented paginated Customer list; `GET /places` requires an authenticated token. API request/response tested with mocks; live route remains unverified. |
| FR-PLC-02 | PLC-01 | Implemented country/city/category filters; source-supported query construction covered by discovery API tests. |
| FR-PLC-03 | PLC-01 | Implemented keyword search using the supported `keyword` parameter; source searches name/description. |
| FR-PLC-04 | PLC-02 | Implemented place detail using `GET /places/{id}` with explicit error/retry feedback; live 404 behavior remains unverified. |
| FR-PLC-05 | ADM-03 | Planned Admin CRUD and referenced-delete conflict; backend enforcement required. |
| FR-TPL-01 | MGR-03; ADM-04 | Planned full plan form/ordered places; Admin creation clarified in addendum. |
| FR-TPL-02 | MGR-03; ADM-04 | Client hints only; validation remains backend-owned. |
| FR-TPL-03 | MGR-03; ADM-04 | Planned edit; Manager own / Admin any. |
| FR-TPL-04 | MGR-02; ADM-04 | Planned confirm/delete and 409 feedback; deletion business guard/backend risks remain. |
| FR-TPL-05 | MGR-02 | Planned own-plan list/status filter. |
| FR-TPL-06 | TPL-02; MGR-02; ADM-04 | Customer tour detail implements ordered places, itinerary, returned plan-owner professional information, upcoming schedules, available seats, and plan price/currency. Assigned schedule guide name is obtained separately and labelled distinctly. Mocked contract/browser tests passed; live behavior unverified. |
| FR-TPL-07 | TPL-01 | Implemented Customer filters (keyword, country, city, price range, duration, departure range). API request omits unsupported customer status filters; client rejects any non-Published result, while backend remains authoritative. |
| FR-TPL-08 | ADM-04 | Planned Admin all-status listing. |
| FR-SCH-01 | MGR-04; ADM-05 | Planned create/default seats; Manager own-plan scope. |
| FR-SCH-02 | MGR-04; ADM-05 | Planned edit and seat warning; server owns seat rule. |
| FR-SCH-03 | MGR-04; ADM-05 | Planned cancellation confirmation; cancellation failure after valid rebooking is a known backend risk. |
| FR-SCH-04 | MGR-04; ADM-05; ADM-06 | Present server conflict; overlapping-schedule enforcement backend-owned and not independently proven here. |
| FR-SCH-05 | TPL-02; MGR-04; ADM-05 | Customer detail displays upcoming schedules and API-returned availability with read-only schedule selection. The endpoint has no pagination; no unsupported pagination query is sent. Live response remains unverified. |
| FR-GDE-01 | MGR-04; ADM-05; ADM-06 | Planned assigned guide display; exact-one/default-owner rule backend-owned. |
| FR-GDE-02 | ADM-06 | Planned assignment/reassignment; Admin-only backend authorization. |
| FR-GDE-03 | ADM-06 | Planned overlap conflict feedback; backend-owned. |
| FR-GDE-04 | MGR-05 | Planned assigned schedule list. |
| FR-GDE-05 | TPL-02; authenticated guide profile card | Planned approved professional fields for authenticated users; backend route requires authentication, so no anonymous access is implied. |

## Bookings and participant views

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| FR-BKG-01 | BKG-01 | Customer participant-count/name/contact form implemented; exact source-supported request fields are covered by mocked API and browser tests. Backend validation remains authoritative; no live booking submitted. |
| FR-BKG-02 | BKG-01; TPL-02 | Customer can select a returned Scheduled option and submit using the displayed seat count as a client hint. Backend Published/future/capacity checks and transaction are source-inspected, not freshly runtime-tested. |
| FR-BKG-03 | BKG-02 | Booking confirmation displays only the returned reference and total; price calculation/reference generation remain backend-owned. Mock response tested; no live booking. |
| FR-BKG-04 | BKG-02; BKG-03; BKG-04 | Booking list/detail display returned Confirmed/Cancelled statuses. No status transition is initiated in this UI. |
| FR-BKG-05 | BKG-01; BKG-03 | Server 409 is shown without a false success; mocked conflict browser test passes. Duplicate protection is backend-owned; historical Phase 7 tests were not rerun. |
| FR-BKG-06 | BKG-03; BKG-04 | Customer booking list and owner-scoped detail implemented and mocked-tested. Backend ownership filters are source-inspected; live ownership is unverified. |
| FR-BKG-07 | BKG-04 | **Blocked in UI.** The current unique key allows only one Cancelled booking row per Customer/schedule; after rebooking, another cancellation can conflict. No cancel control/request is implemented pending an approved schema/product resolution. |
| FR-BKG-08 | API client integration | Requests use the existing Customer bearer token and do not send customer identity fields. Mocked request construction passes; third-party live consumers are not tested. |
| FR-PAR-01 | MGR-06; ADM-07 | Planned exact participant fields; role/ownership enforced by backend. |
| FR-PAR-02 | MGR-06; ADM-07 | Planned confirmed total and remaining seats; aggregation consistency backend-owned. |
| FR-PAR-03 | ADM-07 | Planned Admin any-schedule view; backend authorization required. |
| FR-PAR-04 | MGR-06 | Planned forbidden state for unrelated Manager; backend 403 required. |

## Web service provider requirements

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| FR-WS-01 | API modules used by pages above | Backend route completeness is backend-owned; inspected routes cover several functions but external services are absent. |
| FR-WS-02 | API client status handling | Backend HTTP methods/status mapping is backend-owned; client must not suppress statuses. |
| FR-WS-03 | `api/client.js` envelope parser | Backend envelope is present in source; verify live endpoints. |
| FR-WS-04 | API client; deployment config | Backend independence/CORS is backend/deployment-owned; cross-origin origin not verified. |
| FR-WS-05 | PLC-01, TPL-01, BKG-03, MGR-02/04/05/06, ADM-02/04/05/07 | Server-side `page`/`limit` are used only where supported. `GET /users`, `GET /tour-plans/{id}/schedules`, and `GET /guides/me/schedules` lack server-side pagination in inspected source; **FR-WS-05 is not fully satisfied** until these backend gaps are remediated and verified. Client-side slicing/pagination is presentation-only and does not satisfy this API requirement; do not send unsupported query parameters. |
| FR-WS-06 | No UI page can satisfy it; integration documentation link may be exposed only after corrected | **Blocked:** `/docs` currently returns an index/status, not every endpoint/roles/parameters/examples. |
| FR-WS-07 | No UI page can satisfy it | **Backend-owned and reported unmet** by independent audit; per-request logging is not a frontend feature. |

## Consumer gateway and Tourist Test Portal

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| FR-CON-01 | TST-04–07 Hotel search/reservation | **Blocked:** no server routes/adapters or agreed provider contract verified. |
| FR-CON-02 | TST-04–07 Restaurant search/reservation | **Blocked:** no server routes/adapters or agreed provider contract verified. |
| FR-CON-03 | TST-04–07 Taxi search/order | **Blocked:** no server routes/adapters or agreed provider contract verified. |
| FR-CON-04 | TST-04–07 external Tour search/book | **Blocked:** no server routes/adapters or agreed provider contract verified. |
| FR-CON-05 | No direct UI mapping; provider selection presented only after server operation exists | Backend configuration/fallback policy; current config is mock and cannot prove fallback. |
| FR-CON-06 | TST-04–06 feedback | Server-side 10-second timeout/failure handling required; no gateway route verified. |
| FR-CON-07 | No direct UI mapping | Backend adapter normalization; provider contracts required. |
| FR-CON-08 | TST-07 | Backend persistence/history owner scope; external booking routes absent. |
| FR-CON-09 | No UI page can satisfy provider agreement | **Blocked gate:** written contract required before adapter/client integration; do not invent fields. |
| FR-CON-10 | TST-07 | Backend owner association and history route absent/unverified. |
| FR-CON-11 | TST-06 | Backend persistence-failure/reconciliation behavior absent/unverified; UI must not claim local confirmation. |
| FR-CON-12 | TST-07 | Backend Customer-only owner scope absent/unverified; no Admin global view. |
| FR-TST-01 | Separate `tourist-portal/index.html`; TST-01–07 | Planned vanilla HTML/CSS/JS and Group 9-only network boundary. |
| FR-TST-02 | TST-02 | Planned same Group 9 auth endpoints; display registration result, then require a separate login submission. Only login returns a token and establishes the session. |
| FR-TST-03 | TST-01; TST-03 | Planned place browsing by country/city. |
| FR-TST-04 | TST-01; TST-03; TST-04 | Group 9 place/tour search source exists; external search blocked. |
| FR-TST-05 | TST-03; TST-05 | Group 9 schedule booking planned; external Tour branch blocked. |
| FR-TST-06 | TST-04–06 | **Blocked** with Hotel gateway/provider contract. |
| FR-TST-07 | TST-04–06 | **Blocked** with Restaurant gateway/provider contract. |
| FR-TST-08 | TST-04–06 | **Blocked** with Taxi gateway/provider contract. |
| FR-TST-09 | TST-06; TST-07 | Group 9 own bookings source-backed; cross-service history blocked. Each action needs explicit feedback. |
| FR-TST-10 | TST-01–07 | Planned acceptance flow; full end-to-end cannot pass until gateway/providers exist. |
| FR-TST-11 | API client network boundary; TST-01–07 | Planned inspection criterion: browser calls Group 9 only; provider calls server-side only. |

## Applicable non-functional requirements

| Requirement | Frontend mapping | Verification boundary/status |
|---|---|---|
| NFR-PERF-01 | Shared loading states; paginated lists | **N/A to page design alone:** 50-concurrent performance test belongs to full system/backend. External service time excluded by SRS. |
| NFR-SEC-01 | Forms, safe DOM rendering, token handling | Password/token hashing, prepared statements and server output controls backend-owned; frontend must escape/untrusted text safely. |
| NFR-SEC-02 | All forms | Client checks are supplemental; server validation is required and backend-owned. |
| NFR-SEC-03 | API client/session manager | No token in URLs; HTTPS deployment configuration must be verified. |
| NFR-REL-01 | Shared API error/loading states | Client recoverable errors planned; server structured failure behavior is backend-owned. |
| NFR-REL-02 | All pages | Availability during demo is system/deployment acceptance, not UI-only. |
| NFR-USA-01 | PUB-01, TPL-01/02, BKG-01/02, AUTH-01/02 | Approved amendment: authenticated Home → search → select tour → select schedule → submit details → displayed outcome, in no more than five deliberate actions; registration/login are excluded. Mocked browser harness completed the successful journey in four actions and presented a mocked 409 without false success. USA-01A–D remain unverified against the actual backend and available schedule. Approval authority: Instructor; approval date and separate evidence reference require confirmation. |
| NFR-MNT-01 | Modular vanilla JS/CSS plan | PHP layering/no-framework is backend-owned; frontend framework prohibition comes from Section 2.5. |
| NFR-PRT-01 | API base configuration | Backend/deployment portability: SRS specifies PHP 8.x and MySQL 8.x; development environment identified as MariaDB 10.4.32. MySQL 8.x compatibility is not demonstrated. Verify on the specified version or obtain documented instructor/team acceptance; do not infer compliance from MariaDB compatibility. |
| NFR-INT-01 | Central API client configured by `API_BASE_URL` | Use the configured actual deployment origin/path including `/api/v1`; no web-server-root mount is assumed. API evolution and deployment path remain backend/deployment-owned. |

