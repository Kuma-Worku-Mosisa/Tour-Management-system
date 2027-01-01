# Backend API Mapping and Integration Readiness

**Inspection basis:** Source inspection of `backend/routes/api.php`, routed controllers/services/repositories, `backend/core/Response.php`, `backend/config/app.php`, `backend/config/providers.php`, and Phase 5–7 API/audit documentation.  
**Important:** Contract descriptions below are source-inspected. The dated Sprint 1.5 and Sprint 1.7 live checks are recorded separately; mocked or source-inspected behavior is not promoted to live status without a real request.

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

## 1. Contract status key

- **Unverified (source present):** route and relevant implementation were found, but this planning pass did not freshly call the endpoint or run a frontend contract test. Prior test reports are historical evidence only.
- **Blocked:** required endpoint/service is absent, its documented contract is incomplete, or a known dependency prevents integration.
- **Source contract:** request/response details below reflect inspected code/docs; re-confirm during API integration before wiring UI.

Sprint 1 discovery views use the source-inspected `GET /places`, `GET /places/{id}`,
`GET /tour-plans`, `GET /tour-plans/{id}`, and `GET /tour-plans/{id}/schedules`
contracts through the existing API client. The initial implementation was mock/source-tested.
Sprint 1.5 later performed read-only live checks with an already-authorized Customer session:
`GET /users/me`, Places listing/filters/details, and the Published tour list returned HTTP
200; the tour list was empty, so tour detail/schedules were not tested. See
[the Sprint 1.5 live integration report](./sprint1_5_live_integration_report.md) for the dated evidence and the anonymous Places 500
observed then.

Sprint 1.6 adds mocked frontend integration for Customer booking creation/list/detail and own
profile read/update. The new API modules use the existing client and source-verified fields.
Isolated tests cover the route, request/response validation, profile update atomicity, and
missing-token rejection. A no-token live `GET /places` now returns HTTP 401 after route
dependencies were made lazy; booking and profile live writes were not attempted.

### Sprint 1.7 database and live-check status (2026-12-20)

- `backend/config/database.php` loads the root `.env`; `.env` exists and is excluded by
  `.gitignore`. Required names `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`
  were present/non-empty without displaying their values.
- The application health request returned HTTP 200 with a success envelope and
  `data.database.available: true`. A separate PHP CLI PDO probe connected to
  `tour_management` using the configured non-root application account; 11 tables were
  listed, a no-row `users` SELECT permission probe passed, and
  SELECT/INSERT/UPDATE/DELETE grants were confirmed scoped to `tour_management`.
- No authorized Customer session was active in the available frontend page. Authenticated
  `/users/me`, `/bookings`, `/places`, and `/tour-plans` reads were therefore not tested in
  Sprint 1.7. Their no-token GETs returned HTTP 401 with the standard error envelope.
- Historical database evidence is time-dependent:
  [`phase7_database_connection_verification.md`](../../docs/phase7_database_connection_verification.md)
  recorded driver error 1045 / health HTTP 500 at 17:17 on 2026-12-19; the later
  [`backend_verification_report.md`](../../docs/backend_verification_report.md) recorded
  successful non-root database connectivity / HTTP 200 at 17:38; Sprint 1.7 later reported
  successful health and PDO probes. The cause of the earlier failure and recovery is
  unknown; no credential values were inspected or changed.

The Phase 7 independent audit recommends rejection pending remediation/review; Phase 7 remains unapproved, with unresolved backend risks and unmet FR-WS-06/07. Do not treat this frontend plan as backend approval.

## 2. Common client contract

- The current local `API_BASE_URL` in `frontend/index.html` is `http://localhost/webservice_TourMngmt_project/backend/public/api/v1`. Feature modules pass route suffixes through the centralized client. Verify the static-host/Apache mapping for any different deployment; do not assume `/api/v1` is mounted at the web-server root.
- Sprint 1.5 previously verified a CORS preflight from `http://localhost:8000` (HTTP 204, expected origin and headers). That is historical local evidence, not proof for a different deployment origin.
- Content type: JSON; protected requests use `Authorization: Bearer <token>`.
- Envelope in `backend/core/Response.php`: `{ "status": "success"|"error", "message": "...", "data": ..., "errors": [...] }`.
- Recognized statuses required by SRS: 200, 201, 400, 401, 403, 404, 409, 500. The router also supports 405.
- Lists with implemented pagination use positive `page` and `limit`, default 20 and maximum 100 where documented; invalid values return 400.
- Never infer missing data as success. Render an explicit error/loading/empty state.

## 3. Source-verified routes

| Method/path | Source-observed contract and roles | Readiness |
|---|---|---|
| `POST /auth/register` | Public. Body: `account_type` (`guide`/`tourist`), `full_name`, `email`, `password`, `phone`; Customer also `country`; Manager also `license_number`, `languages`, `experience_years`, `specialization`, `biography`. `201`, `data.user`; no token returned by registration. | Unverified (source present). |
| `POST /auth/login` | Public. Body `email`, `password`; success `data` contains `token`, `expires_at`, `user`; token TTL is 60 minutes. Invalid credentials 401. | Unverified (source present); historical Phase 4 tests are documented, not rerun here. |
| `POST /auth/logout` | Authenticated Any. Bearer token; success `data: []`; invalid/revoked token 401. | Unverified (source present). |
| `GET /users/me` | Authenticated Any. `data.user`; Manager also gets `guide_profile` in the profile response. | Historical Sprint 1.5 Customer read returned HTTP 200. Sprint 1.7 authenticated read was not tested; available page had no active session. |
| `PUT /users/me` | Authenticated Any. Supported profile fields: `full_name`, `phone`, `country`; password change requires `current_password` plus `password` or `new_password`; Manager professional fields are supported. Email is explicitly not changeable. | Customer UI and mocked contract tests pass. Backend validates all supplied fields before writing and applies profile/password changes transactionally; isolated SQLite regressions pass. Live profile/password write not tested. |
| `GET /users` | Admin. Query `search` (matches full name or email) and `role`; returns `data.users`. No `page`/`limit` support found. | **Blocked for full FR-WS-05 compliance**; source present but no pagination. |
| `PUT /users/{id}` | Admin. Body supports `role` (`Admin`, `Manager`, `Customer`) and/or `status` (`Active`, `Deactivated`); `data.user`. | Unverified (source present). |
| `GET /places` | Authenticated Any. Query `page`, `limit`, `country`, `city`, `category`, `keyword` or `search`; returns `data.items` and `data.pagination`. | Historical Sprint 1.5 authenticated list/filters returned HTTP 200 with 3 records. Sprint 1.7 no-token GET returned expected HTTP 401; no active Customer session for authenticated retest. |
| `GET /places/{id}` | Authenticated Any; returns `data.place`. | Historical Sprint 1.5 detail reads for place IDs 1–3 returned HTTP 200; no authenticated Sprint 1.7 retest. |
| `POST /places` | Admin. Required `name`, `country`, `city`, `category`; optional descriptions/image URL; 201 `data.place`. | Unverified (source present). |
| `PUT /places/{id}` | Admin. Supported place fields; `data.place`. | Unverified (source present). |
| `DELETE /places/{id}` | Admin; success `data: []`; referenced place can return 409. | Unverified (source present). |
| `GET /tour-plans` | Authenticated Any. Query: `page`, `limit`, `keyword`/`search`, `country`, `city`, `min_price`, `max_price`, `duration`, `departure_from`, `departure_to`, `status`; results `data.items` and `data.pagination`. Customer sees Published only; Manager sees own; Admin sees all. | Historical Sprint 1.5 authenticated list returned HTTP 200 with zero Published items. Sprint 1.7 no-token GET returned expected HTTP 401; no active Customer session for authenticated retest. |
| `POST /tour-plans` | Admin or Manager. Required title, duration, price, currency, max participants, status and ordered `places` or `place_ids`; owner is the authenticated creator. Success 201 `data.tour_plan`. | Unverified (source present). |
| `GET /tour-plans/{id}` | Authenticated Any; Customer Published only, Manager own plans, Admin any; returns `data.tour_plan` with ordered places, a guide profile looked up from the plan owner, schedules and plan-level available seats. | Unverified (source present); the returned guide is not necessarily the guide assigned to each schedule, and an Admin-owned plan may not have a guide profile. Confirm the display contract before presenting guide information as assigned-guide data. |
| `PUT /tour-plans/{id}` | Admin or owning Manager. Supported plan fields and optional `places`/`place_ids`; `data.tour_plan`. | Unverified (source present). |
| `DELETE /tour-plans/{id}` | Admin or owning Manager; 409 when deletion is disallowed by bookings/related records. | Unverified (source present); known cross-phase lock-order risks remain. |
| `POST /tour-plans/{id}/schedules` | Admin or owning Manager. Body: start/end datetime, meeting point, optional total seats and guide ID; seat default from plan maximum. 201 `data.schedule`. | Unverified (source present). |
| `GET /tour-plans/{id}/schedules` | Authenticated Any. Returns `data.schedules`; source repository returns upcoming `Scheduled` records and computes available seats. No pagination parameters found. | **Blocked for full FR-WS-05 compliance**; source present but no pagination. |
| `PUT /schedules/{id}` | Admin or owning Manager. Update start/end together, meeting point and/or seats; rejects seats below confirmed participant count. | Unverified (source present). |
| `DELETE /schedules/{id}` | Admin or owning Manager. Cancels schedule and Confirmed bookings in a transaction; known rebooking/unique-key collision can make cancellation fail with 409 (see risks). | Unverified (source present); known business conflict. |
| `PUT /schedules/{id}/guide` | Admin only. Body `guide_id`; active registered Manager and non-overlap checks; returns schedule. | Unverified (source present). |
| `GET /guides/me/schedules` | Manager only; returns `data.schedules`; no pagination found. | Unverified (source present); pagination gap if classified as an FR-WS-05 list. |
| `GET /guides/{id}` | Requires an authenticated bearer token; returns approved professional profile information (name, languages, experience, specialization and biography) without contact credentials. | Unverified (source present); not anonymously accessible. |
| `POST /bookings` | Customer only. Body `schedule_id`, `participant_count`, `participant_names`, `contact_phone`; server uses authenticated customer identity. 201 `data.booking`; checks Published plan/future Scheduled departure/capacity and reserves transactionally. | Frontend implemented and mocked-tested against the source contract. No live booking was submitted; no isolated Customer/schedule plus cleanup plan was available. |
| `GET /bookings` | Customer only. `page`, `limit`; returns `data.items` and `data.pagination`, scoped to the authenticated Customer. | Frontend implemented and mocked-tested. Sprint 1.7 no-token GET returned expected HTTP 401; authenticated live read not tested because no active Customer session. |
| `GET /bookings/{id}` | Customer only; own booking or 404; `data.booking`. | Frontend implemented and mocked-tested. No authenticated live read or cross-Customer ownership test was performed. |
| `PUT /bookings/{id}/cancel` | Customer only; empty JSON accepted; own Confirmed booking, departure at least 24 hours away; success `data.booking`; conflicts 409. | Frontend intentionally does not expose or call cancellation. The current unique key permits only one Cancelled row per Customer/schedule, so a later valid rebooking cannot safely be cancelled again. Schema/product resolution is required; no workaround is authorized. |
| `GET /schedules/{id}/participants` | Admin or Manager who owns plan/is assigned; `page`, `limit`; returns schedule totals, participant history and pagination. Admin any schedule. | Unverified now; historical Phase 7 tests exist. Response is assembled by separate reads; consistency risk remains. |
| `GET /health` | No auth in route. Returns core/API version/database status envelope. | Sprint 1.7 Live PASS: HTTP 200 success envelope; `data.database.available: true`. PDO connection and read-only database/grant checks also passed. |
| `GET /docs` | No auth in route; returns only base path and “foundation only” documentation status. | **Blocked for FR-WS-06**: not the required full endpoint reference. |

Source inspection, mocked tests, and the historical/live checks above have distinct
verification status. The current local database is operational, but a successful anonymous
401 is not evidence that a protected route works with a valid Customer token. Before
claiming current authenticated integration, use an approved active Customer test session
and record sanitized HTTP/response evidence; do not perform profile or booking writes
without an isolated test identity and approved restoration/cleanup plan.

## 4. External consumer gateway: blocked

SRS Section 3.4 names the intended Group 9 endpoints:

| Intended operation | SRS path | Current backend inspection |
|---|---|---|
| Hotel search/reserve | `GET /external/hotels`, `POST /external/hotels/reserve` | No route/controller/service adapter found. |
| Restaurant search/reserve | `GET /external/restaurants`, `POST /external/restaurants/reserve` | No route/controller/service adapter found. |
| Taxi search/order | `GET /external/taxis`, `POST /external/taxis/order` | No route/controller/service adapter found. |
| External Tour search/book | `GET /external/tours`, `POST /external/tours/book` | No route/controller/service adapter found. |
| Tourist external booking history | `GET /external/bookings` | No route/controller/service found. |

`backend/config/providers.php` lists `*MockAdapter` names, mock localhost base URLs and `contract_status: Mock`; those are not agreed provider contracts or working API endpoints. Hotel provider assignment is provisional in the SRS. FR-CON-09 requires base URL, paths, methods, request/response fields, auth, errors and reference/status semantics to be agreed before adapter integration.

**Disposition:** No external API module is wired to live providers in the frontend until routes, adapter implementations, provider contracts, persistence/ownership behavior and test services are verified. No direct browser-provider requests.

## 5. Backend contract gaps that block claims

1. `/api/v1/docs` does not publish the complete contract (FR-WS-06).
2. The independent audit reports request logging (FR-WS-07) is not implemented; this is backend-owned and cannot be “completed” by a frontend page.
3. `GET /users`, `GET /tour-plans/{id}/schedules`, and `GET /guides/me/schedules` have no page/limit handling in inspected code, despite the broad FR-WS-05 list requirement. Client-side slicing of a fully fetched response, or pagination of only the currently loaded subset, is presentation behavior and does not satisfy server-side API pagination.
4. Current place/tour browse calls require an authenticated token, although the product has a public home and tourist browsing expectation. Anonymous live browse is not provided by the inspected routes.
5. Local CORS for `http://localhost:8000` passed a historical Sprint 1.5 preflight; other origins remain unverified. `backend/config/app.php` defaults to localhost origins.
6. Database connectivity is Live PASS as of 2026-12-20: health HTTP 200, successful non-root PDO connection, 11 tables, and scoped CRUD grants. Earlier 1045/HTTP 500 evidence from 2026-12-19 is preserved in the prior report; the cause of the later recovery is unknown. Authenticated API runtime remains unverified in Sprint 1.7 because no active authorized Customer session was available.
7. A single `API_BASE_URL` must be configured for the real deployment path. The current backend route prefix does not prove that the web server exposes the API at the origin root; verify reverse-proxy routing and path preservation before integration.

