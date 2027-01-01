# Admin Dashboard Implementation Report

## Status

The Admin dashboard is implemented in the existing HTML/CSS/vanilla JavaScript frontend. Backend routes and authorization boundaries were inspected before wiring the interface. Frontend role guards improve navigation only; the PHP API remains authoritative.

## User Management Data-Table Update — 2026-12-20

Replaced the individual user cards and inline selectors with a semantic, horizontally scrollable table. It displays User, Email, Phone, Country, Role, Account Status, Created Date, and Actions using API-returned users. Missing optional contact/date values render as `—`. The existing search and role filters retain the supported `GET /users?search=&role=` query, with a Clear filters action.

Each row now has an Edit action opening a native modal dialog. Full name, email, phone, and country are read-only; role and account status are editable. Save sends only changed `role` and/or `status` through the existing `PUT /users/{id}` API and updates the row from its validated response. Duplicate submits are blocked. The dialog supports Cancel, Escape, keyboard focus restoration, and accessible loading/error/success feedback. The existing warning for changes affecting the signed-in Admin's access is preserved.

The table keeps the user name and Actions column visible while scrolling on narrow screens. No user pagination or unsupported filters were added.

### Files changed for this update

- `frontend/js/pages/admin.js` — table rendering, filters, edit dialog, update feedback, and response-based row updates.
- `frontend/js/api/admin.js` — permits omitted optional phone/country fields and normalizes them for display; existing request and response validation remain in place.
- `frontend/assets/css/admin.css` — restrained table, badges, horizontal overflow, and modal styling using existing design tokens.
- `frontend/tests/admin-api.test.js` — coverage for omitted optional user fields.
- `frontend/tests/admin-ui.browser.js` — coverage for table semantics, filters, optional-value placeholders, modal editing, payload boundaries, duplicate submission, error feedback, loading/empty states, and overflow behavior.

### Latest verification

- Complete frontend Node suite — **78 passed, 0 failed**.
- JavaScript syntax checks — **37 files passed**.
- Admin mocked browser harness — **20 passed, 0 failed at each of 360px, 390px, 768px, 1024px, and 1440px**.
- Manager mocked browser harness — **7 passed, 0 failed at each of the same viewports**.
- Phase 2A authentication harness — **13/13 checks passed at each of the same viewports**.
- An interactive browser check confirmed Escape closes the edit dialog and returns focus to the row's Edit button.
- All user update outcomes, including validation, 401, 403, conflict, and network failures, were tested with mocks. No live user role or account-status changes were made.

## Implemented features

- Admin overview with user and tour-plan counts derived from API list responses and shortcuts to the Admin sections.
- Admin-only navigation for Overview, User Management, Places, Tour Plans, Schedules, Participants, My Profile, and Logout.
- User search by name/email and role, safe user details, and supported role/account-status updates.
- Place list, filters, details, create, edit, and confirmed delete. Backend conflicts are surfaced without cleanup or retries.
- Place photos render from each API-returned `image_url` on Admin place cards/details, plan itineraries, and the place form preview. Manager plan details and selected itinerary places use the same shared renderer; Customer discovery/place-detail pages retain image rendering through that component.
- Tour-plan list, supported filters and pagination, detail with ordered places and schedules, create, edit, and confirmed delete.
- Schedule listing, create, update, and guide assignment/reassignment using the distinct Admin endpoint.
- Paginated participants view showing only service-returned participant and schedule fields. No booking edit/cancel controls are provided.
- Profile view/update through the shared profile API; email is read-only and password controls are omitted.
- Loading, empty, retry, validation, success, permission, conflict, and network feedback through the existing API/error patterns.
- Responsive sidebar/content layout, visible keyboard focus inherited from the design system, and form labels tied to their inputs.

## API endpoints connected

All calls use the centralized JSON API client, configured API base URL, and bearer authentication. The API client processes the standard `status`, `message`, `data`, and `errors` envelope. UI mutations were tested with mocks only.

| Method and route | Use and response data consumed |
|---|---|
| `GET /users?search=&role=` | Admin user search; `data.users` with safe user fields. The backend has no user pagination or individual-user detail route. |
| `PUT /users/{id}` | Changes only supported `role` and `status` fields; consumes `data.user`. |
| `GET /places` | Place listing/search using the existing discovery API's supported filters and pagination. |
| `GET /places/{id}` | Place detail using the existing discovery API. |
| `POST /places` | Create a place using supported place fields; consumes `data.place`. |
| `PUT /places/{id}` | Update supported place fields; consumes `data.place`. |
| `DELETE /places/{id}` | Confirmed place deletion; service conflicts are shown to the Admin. |
| `GET /tour-plans` | Plan listing with backend-supported filters and `data.items`/`data.pagination`. |
| `GET /tour-plans/{id}` | Plan detail and ordered place/schedule data from `data.tour_plan`. |
| `POST /tour-plans` | Create a plan through the existing plan API wrapper. |
| `PUT /tour-plans/{id}` | Update a plan through the existing plan API wrapper. |
| `DELETE /tour-plans/{id}` | Confirmed deletion through the existing plan API wrapper; related-record conflicts are surfaced. |
| `POST /tour-plans/{id}/schedules` | Create a schedule with the selected plan and active Manager guide. |
| `PUT /schedules/{id}` | Update supported schedule fields. |
| `PUT /schedules/{id}/guide` | Assign or reassign a guide separately from schedule updates. |
| `GET /schedules/{id}/participants?page=&limit=` | Admin participant view; consumes schedule summary, participant records, and pagination. |
| `GET /users/me`, `PUT /users/me` | Read/update the signed-in Admin's profile using the shared profile API. |

Guide options are obtained with `GET /users?role=Manager`; only active Managers are offered as assignment targets. To populate the schedule list, the frontend loads plans and their details because the backend has no global schedule-list endpoint.

## Files added

- `frontend/js/api/admin.js` — Admin API operations, response validation, and source-supported request validation.
- `frontend/js/pages/admin.js` — Admin dashboard sections, forms, data rendering, and feedback states.
- `frontend/js/components/place-image.js` — shared safe image URL handling, lazy loading, no-referrer behavior, and broken-image fallback.
- `frontend/assets/css/admin.css` — Admin layout and responsive styles.
- `frontend/tests/admin-api.test.js` — mocked API request/response and validation tests.
- `frontend/tests/admin-ui.test.html` — isolated browser test harness.
- `frontend/tests/admin-ui.browser.js` — mocked Admin UI behavior and responsive assertions.
- `frontend/tests/fixtures/harbor.svg` — local image fixture used to verify actual browser rendering without external requests.
- `admin_dashboard_implementation_report.md` — this report.

## Files modified

- `frontend/index.html` — loads Admin dashboard styles.
- `frontend/js/app.js` — initializes the Admin API, routes, navigation, and page mounts.
- `frontend/js/pages/discovery.js` — reuses the shared place image renderer.
- `frontend/js/pages/manager.js` — renders returned place images in plan detail and ordered itinerary UI.
- `frontend/assets/css/manager.css` — styles images in Manager itinerary rows.
- `frontend/assets/css/admin.css` — styles Admin place cards, detail, itinerary, and image preview.
- `frontend/js/auth/guards.js` — recognizes Admin pages and restricts them to Admin sessions.
- `frontend/tests/guards.test.js` — verifies Admin route parsing and guest/Customer/Manager denial.
- `frontend/tests/admin-ui.browser.js` and `frontend/tests/manager-ui.browser.js` — verify image rendering from mocked API `image_url` values.
- `frontend/tests/sprint1-browser.js` — supplies the same local image URL in the mocked Customer place records.

## Previous implementation verification (historical baseline)

- **Node regression suite:** `node --test` over `frontend/tests/*.test.js` — **77 passed, 0 failed**.
- **JavaScript syntax:** `node --check` over all JavaScript files under `frontend/js` and `frontend/tests` — **37 files passed**.
- **Admin browser UI tests:** `frontend/tests/admin-ui.test.html` — **15 passed, 0 failed** at **360px**, **768px**, and **1440px** using mocked API records. Includes verifying that the returned image URL is assigned to an image and the local fixture loads successfully.
- **Manager browser UI tests:** `frontend/tests/manager-ui.test.html` — **7 passed, 0 failed** at **360px**, **768px**, and **1440px** using mocked API records.
- **Responsive checks:** Admin and Manager layouts rendered without horizontal overflow. Both use a single-column dashboard shell at 360px/768px and a two-column shell at 1440px.
- **Route protection:** source-level unit tests cover guest access, Admin access, and denial for Customer/Manager sessions. Backend route definitions were inspected for Admin-only user/place operations and shared role-authorized plan/schedule/participant operations.
- **Live integration:** **Not performed.** No live Admin API requests, destructive calls, or database operations were made. Browser and feature results above use mocked API data and a local image fixture; actual database image URLs and remote image hosting were not live-verified. Backend compatibility is source-inspected, not live-verified.

## Limitations and follow-up

- No individual-user detail endpoint exists; user details are shown in the Admin list.
- No global schedule-list endpoint exists. Schedule listing fetches plan summaries and then plan details sequentially; this may be slow for large datasets. A paginated Admin schedule endpoint would remove this limitation.
- Place and tour-plan deletes may be rejected when related records exist. The UI displays the backend response and does not bypass those restrictions.
- Schedule cancellation/deletion is intentionally not exposed. Guide assignment remains a separate operation.
- Admin profile email is read-only because the profile update contract does not support email changes.
- A place only displays a photo when its API record contains a valid, reachable HTTP(S) `image_url`. Missing or unsafe URLs are not replaced with invented images; failed image loads show an unavailable-image fallback.
- Confirm actual deployment API URL, credentials, CORS, and role-specific behavior through an approved live Admin test session before claiming live integration.

## Data and backend safety

No PHP backend code, database schema, seed data, credentials, or existing records were changed. No live mutation or destructive API operation was performed.
