# Group 9 Tour Management Frontend

The frontend is HTML5, CSS3, and vanilla JavaScript. It uses no framework, build step, or frontend application server. It sends HTTP requests through the shared JavaScript API client to the PHP REST API; it never connects directly to MariaDB.

## Run through XAMPP Apache

1. In the XAMPP Control Panel, start **Apache** and **MySQL** (MariaDB).
2. Open the frontend in Chrome:  
   `http://localhost/webservice_TourMngmt_project/frontend/index.html`
   - Open the Tourist/Manager registration page directly:  
     `http://localhost/webservice_TourMngmt_project/frontend/index.html#register`
3. The configured API base is:  
   `http://localhost/webservice_TourMngmt_project/backend/public/api/v1`
4. The backend health endpoint is:  
   `http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health`

The frontend URL assumes Apache serves the project under `/webservice_TourMngmt_project/`; the previously verified XAMPP setup uses an `htdocs` junction to this checkout. The root `.htaccess` allows the backend public path and frontend `index.html`, `assets/`, `js/`, and `tests/`, while its final rule denies other project paths. No Python server is needed for this standard workflow.

The XAMPP Control Panel labels the database service **MySQL**; this local installation is MariaDB. Configure the root `.env` with approved non-root database settings before relying on database-backed requests. See the [root README](../README.md) and [database setup guide](../database/README.md).

### Optional legacy task workflow

The VS Code **Start Frontend** and **Start Full Development Environment** tasks still start Python's `http.server` on port 8000. They are optional legacy helpers, not the standard XAMPP workflow; Python is not a frontend runtime dependency. The full task also starts its task-managed Apache backend, so do not run it alongside Apache already started in the XAMPP Control Panel.

## Authentication and session behavior

- Tourist/Customer and Manager registration are separate forms. Registration reports success and directs the user to sign in; it does not authenticate the new account.
- Login sends email and password to the existing API and uses the returned bearer token for protected calls.
- The token is held in memory and, for same-tab refresh, in a minimal versioned `sessionStorage` record. `sessionStorage` is accessible to same-origin JavaScript and can be exposed by successful XSS. It is not equivalent to `HttpOnly` cookie storage. The app does not use `localStorage` or promise persistence across browser sessions/devices.
- On page load, a stored token is not trusted by itself. The frontend calls `GET /users/me` before rendering authenticated routes. The server validates token expiry and revocation; the frontend treats `expires_at` as opaque metadata rather than enforcing an expiry timer.
- A matching token's HTTP 401 clears that session and returns the user to Home. A 403 does not by itself clear the session. These client behaviors are unit/mock tested; live expiry and unauthorized-request scenarios are not established by the reported frontend tests.
- Logout clears local session state first and then sends `POST /auth/logout`. The UI distinguishes confirmed server revocation from an unavailable/denied logout request. Live revocation was not verified in the reports.
- Route guards and role-specific navigation are convenience controls only. The PHP API remains authoritative for authentication, role, and ownership checks.

## Implemented frontend features and verification status

Implementation means the interface and API-client behavior exist. It does not imply live backend verification.

| Role / feature | Implementation | Evidence status |
| --- | --- | --- |
| Guest Home | Public Home, sign-in and registration navigation; guest startup makes no API requests. | Source and mocked browser tests; a prior Playwright check reported no startup API requests and no console/page errors. |
| Customer account | Tourist registration, login, validation, feedback, and role-protected navigation. | Unit/mock tested. A Phase 2A report records user-reported live registration/login success; it was not independently witnessed or repeated. |
| Customer Places | Search, country/city/category/keyword filters, and details. | A 2026-12-20 report records live authenticated list/filter/detail reads. Sprint 1.7 did not repeat authenticated reads. |
| Customer tours and schedules | Published-tour search/detail, itinerary, schedules, available-seat display, and read-only schedule selection. | Implemented and mock tested. The reported live tour list returned zero items, so tour details and schedule selection remain pending live data/verification. |
| Customer bookings | Booking submission, own booking list/detail, Confirmed-booking cancellation, and rebooking cancelled bookings when the published tour schedule has sufficient seats. | Implemented and mock tested; cancellation uses `PUT /bookings/{id}/cancel`, while rebooking reuses `POST /bookings` and refreshes tour/schedule availability. No live authenticated frontend booking flow is reported. |
| Customer profile | Own-profile view/update for supported fields, with optional password change; email is read-only. | Implemented and mock tested. Backend update atomicity has an isolated SQLite test, not a MariaDB integration result. Live authenticated profile update is unverified. |
| Manager dashboard | Overview, own plans, schedules, participants, guide profile, and logout navigation. | Implemented; unit and mocked browser results are reported. Live Manager API integration is unverified. |
| Admin dashboard | Overview, user management, places, plans, schedules, guide assignment, participants, own profile, and logout navigation. | Implemented; unit and mocked browser results are reported. Live Admin API integration is unverified. |
| Booking cancellation and rebooking | Booking detail reflects cancellation, refreshes the current schedule seats, and offers rebooking only while its published schedule is future, Scheduled, and has enough seats for the prior party. Rebooking prefills editable participant details and warns about the subsequent-cancellation unique-key conflict. | Uses Phase 7 `PUT /api/v1/bookings/{id}/cancel` and `POST /api/v1/bookings`. Schedule lookup resolves the published plan by the booking's title because the booking response does not include `tour_plan_id`; no direct Customer schedule-by-ID read route exists. UI/API behavior is mock tested; live authenticated writes are unverified. |
| External providers / Tourist Test Portal | No external provider journey is implemented. | Pending; no direct provider integration should be assumed. |

The Customer's Home/Overview is the public Home page with role-specific navigation, not a separate data-backed dashboard. Manager and Admin have dedicated dashboard overviews.

The approved NFR-USA-01 amendment measures the successful booking journey from the authenticated tourist Home page and excludes registration/login. The mocked journey was reported to complete in four deliberate actions. This does not establish live NFR-USA-01 acceptance; the reported live discovery run had no published tours.

## API configuration

The local API base URL is in the `api-base-url` metadata in `index.html`:

`http://localhost/webservice_TourMngmt_project/backend/public/api/v1`

The client in `js/api/client.js` validates the URL and sends feature requests beneath `/api/v1`. It centralizes JSON encoding, bearer headers, response-envelope validation, and error normalization. Do not put database credentials, tokens, or other secrets in HTML or JavaScript. For another deployment, use only its approved API origin/path ending in `/api/v1`; do not assume a host or add wildcard CORS.

## Testing

### Frontend unit tests

Node.js is required only for the existing unit tests. From the project root:

```powershell
$testFiles = Get-ChildItem -LiteralPath 'frontend\tests' -Filter '*.test.js' | ForEach-Object { $_.FullName }
node --experimental-default-type=module --test $testFiles
```

These tests use stubbed Fetch responses and in-memory storage adapters. They do not call the live backend or modify MariaDB. The most recent reported full-suite result is 78 passed, 0 failed; this is a prior report, not a run during the current documentation update.

### Mocked browser harnesses

Open the following through Apache; each harness uses synthetic or stubbed API responses and is not a live integration test:

- `http://localhost/webservice_TourMngmt_project/frontend/tests/phase2a-browser.html` — registration/login forms, validation, and feedback.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/sprint1-browser.html` — Customer Places and tour discovery.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/sprint1_6-browser.html` — mocked booking and profile flows.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/manager-ui.test.html` — Manager interface.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/admin-ui.test.html` — Admin interface.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/home-page.test.html` — Home and mocked logout feedback.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/dashboard-sidebar.test.html` — role menus and responsive sidebar.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/browser-regression.html` — startup and shared-component regressions.

Prior reports record responsive mocked checks at 360, 390, 768, 1024, and 1440 CSS pixels for the Admin, Manager, and authentication harnesses. Use Chrome DevTools' device toolbar to inspect other sizes. These checks do not constitute full WCAG certification.

### PHP syntax and API health

Lint PHP files with the XAMPP CLI; for example:

```powershell
C:\xampp\php\php.exe -l backend\public\index.php
```

This checks syntax only. Test the live backend separately at:

`http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health`

Confirm both HTTP 200 and `data.database.available: true`. Do not infer protected-route or feature health from this endpoint.

### Live frontend/backend integration

Use an already-authorized local test account and inspect Chrome Developer Tools → **Network** and **Console**. Check the actual status and response for each operation you need to verify. For example, sign in, then open My Profile (a protected `GET /users/me`) or Places (a protected discovery read). A successful login does not prove unrelated protected routes work.

Do not repeatedly submit incorrect credentials; the backend has lockout behavior. Do not create accounts, submit bookings, update profiles, or cancel bookings in shared data without an approved isolated identity and cleanup plan. The browser harnesses above are mocked and do not replace these live checks.

## Known verification boundaries

- A previous local Apache/Playwright check reported the frontend entry page, all eight linked stylesheets, the main JavaScript file, and the health endpoint returning HTTP 200. It also reported no console/page errors, no failed requests, and no guest-startup API requests. These results were not independently rerun during the current documentation update.
- A prior Customer live-discovery report recorded three returned Places and a zero-item Published tours response. No tour ID was available to test live tour details or schedules.
- A prior authenticated session check recorded `GET /users/me` returning HTTP 200. This was not a live profile-page update test and does not establish access to every protected endpoint.
- The latest reported Sprint 1.7 session had no authenticated Customer, so profile/booking writes and authenticated feature reads were not tested in that run.
- Phase 7 backend reports contain separate MariaDB-fixture test evidence; they do not prove the frontend booking flow works against a live authenticated session. Phase 7 is not described as formally approved.
- The backend token lifetime is 60 minutes and tokens are checked for expiry/revocation server-side. The frontend does not parse the expiry timestamp or implement a countdown.
- The existing booking database key can reject a second cancellation after a customer rebooks; the frontend reports the conflict and keeps the booking Confirmed until refreshed server data indicates otherwise.

For architecture, XAMPP startup, current feature status, and database setup safety, see the [root README](../README.md) and [database README](../database/README.md).
