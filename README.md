# Group 9 Tour Management System

## Architecture

- **Frontend:** HTML5, CSS3, and vanilla JavaScript.
- **Backend:** PHP 8.x REST API using JSON and bearer-token authentication.
- **Database:** MySQL 8.0.46 through PHP PDO MySQL.
- **Web server:** Apache through XAMPP.
- **Editor/browser:** Visual Studio Code and a current browser such as Chrome.

The browser calls the PHP API over HTTP. It must not connect directly to MariaDB. No frontend framework or application runtime is required. Node.js is used only for the existing JavaScript test suite.

The approved SRS specifies PHP 8.x and MySQL 8.x. The configured local PHP runtime has `pdo_mysql`, and the project connection check now verifies MySQL 8.0.46. Earlier MariaDB verification records describe a different local setup.

## Run locally with XAMPP

The frontend URL assumes Apache can see the project at `/webservice_TourMngmt_project/`. In the previously verified setup, `C:\xampp\htdocs\webservice_TourMngmt_project` is a junction to this checkout. On a new machine, place the project at that path or have the local administrator create the equivalent project mapping; do not change Apache ports or add another Apache configuration.

1. Open the **XAMPP Control Panel**.
2. Start **Apache**.
3. Start the local MySQL 8.0.46 service.
4. Configure the root `.env` for the approved local database account as described in [database/README.md](database/README.md). Never commit `.env` or put database credentials in frontend files.
5. Open the frontend in Chrome:  
   `http://localhost/webservice_TourMngmt_project/frontend/index.html`
6. Check the API health endpoint:  
   `http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health`
7. Test a real authenticated feature only with an already-authorized local test account. Avoid registration, booking, profile changes, cancellations, or other writes unless an isolated test record and approved cleanup plan are available.

The health endpoint should return HTTP 200 and JSON with `data.database.available: true`. HTTP 200 alone is not enough if the database availability field is false.

```powershell
$health = Invoke-RestMethod -Uri 'http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health'
$health.status
$health.data.database.available
```

### URLs

| Service | URL |
| --- | --- |
| Frontend | `http://localhost/webservice_TourMngmt_project/frontend/index.html` |
| Registration | `http://localhost/webservice_TourMngmt_project/frontend/index.html#register` |
| API base | `http://localhost/webservice_TourMngmt_project/backend/public/api/v1` |
| API health | `http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health` |

The project-root `.htaccess` allows the `backend/public` path and the frontend entry page, `assets/`, `js/`, and `tests/`. Its final rule denies other project paths. The PHP API continues to use its existing `backend/public/.htaccess` rewrite. No route, schema, port, or XAMPP-wide Apache configuration change is needed for these URLs.

### Database environment

The backend reads the project-root `.env`; `.env.example` is the template. Configure `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for the local MySQL instance. The connection code defaults the host, port, and database name, and requires a non-empty `DB_USER` and `DB_PASSWORD`. This local setup uses the supplied MySQL root credentials; use a restricted non-root account outside local development.

Do not disclose or commit credentials or place them in JavaScript. Do not import `database/schema.sql` or `database/seed.sql` as routine startup steps. See [database/README.md](database/README.md) before any database provisioning.

## Implemented features and evidence status

“Implemented” describes current source, not proof of live integration. Mocked tests, isolated database tests, and live HTTP checks are separate evidence types.

| Area | Current implementation | Verification boundary |
| --- | --- | --- |
| Registration and login | Customer and Manager registration, sign-in, validation, and feedback. Registration and login are separate. | Unit/mock tested. A Phase 2A report records user-reported live registration/login success; it was not independently witnessed or repeated. Other authentication edge cases remain unverified live. |
| Session and logout | Bearer token in memory and tab-scoped `sessionStorage`; restored sessions are checked through `GET /users/me`; role-aware routes and logout are implemented. | Store/API behavior is unit/mock tested. Live expiry, unauthorized responses, and server-side logout revocation were not established by the reported frontend tests. See [frontend/README.md](frontend/README.md). |
| Customer Places | Search, filters, and details. | A 2026-12-20 live report records successful authenticated list/filter/detail reads. Sprint 1.7 later tested unauthenticated responses, not a fresh authenticated session. |
| Customer tours and schedules | Published-tour search/details, schedule display/selection, and booking form are implemented. | The reported live tour list returned HTTP 200 with zero published records. Tour detail and schedules could not be exercised with live data; mocked tests are not live verification. |
| Customer bookings and profile | Booking submission, own-booking list/detail, and own-profile view/update are implemented. | Frontend tests are mocked; backend contracts were source-checked. A historical session check read `GET /users/me`, but the profile page flow/update and authenticated frontend booking flow remain unverified live. Profile atomicity tests used isolated SQLite, not MariaDB. |
| Booking cancellation | The PHP API route exists, but the frontend has no cancellation control or request. | The Phase 7 report records a successful first cancel/rebook and a later cancellation rejected with HTTP 409 and rollback because of the existing unique key. The complete cancellation lifecycle remains blocked; Phase 7 is not described as formally approved. |
| Manager dashboard | Own tour plans, schedules, participants, and professional profile features. | Unit and mocked browser tests are reported; live Manager API integration is unverified. |
| Admin dashboard | User, place, plan, schedule, assignment, participant, and profile features. | Unit and mocked browser tests are reported; live Admin API integration is unverified. |
| External providers / Tourist Test Portal | No completed frontend/provider integration is present. | Pending; provider APIs and the Group 9 gateway must not be represented as implemented. |

The Customer has role-based navigation for Home, Places, Tours, My Bookings, and My Profile; Home is not a separate data-backed Customer dashboard. Manager and Admin have their own dashboard overviews and role-specific tools. Frontend guards improve navigation but do not replace backend authorization.

The Phase 7 backend report records a separate suite of PHP booking/participant tests against MariaDB fixtures. Those results are not a live frontend workflow, were not rerun for this documentation update, and remain subject to the independent review/approval conditions in the Phase 7 reports.

The approved NFR-USA-01 amendment measures the normal successful booking journey from the authenticated tourist Home page. Login and registration are excluded; the successful journey must take no more than five deliberate actions. The mocked browser journey was reported as four actions. Live acceptance remains unverified because no published tour/schedule was available in the reported live discovery check.

## Previously reported local verification

The following are results reported before this documentation update; they were **not independently rerun during this documentation task**:

- Apache frontend entry page: HTTP 200.
- All eight linked CSS files and the main JavaScript file: HTTP 200.
- PHP health endpoint: HTTP 200 with database availability reported.
- Playwright browser reload: no reported console errors, page errors, or failed requests; guest startup made no API requests.
- Frontend Node suite: 78 passed, 0 failed, as recorded by the Admin dashboard implementation report.

These results verify local serving and the cited test suite, not every protected feature or live workflow. See [frontend/README.md](frontend/README.md) and the implementation/integration reports for feature-specific boundaries.

## Tests and verification

### Frontend unit tests

Node.js is needed only for these tests. From the project root, run all existing `*.test.js` files:

```powershell
$testFiles = Get-ChildItem -LiteralPath 'frontend\tests' -Filter '*.test.js' | ForEach-Object { $_.FullName }
node --experimental-default-type=module --test $testFiles
```

The tests use stubbed API responses; they do not prove live PHP/MariaDB integration. The repository has no `package.json` test script.

### Mocked browser harnesses

Open these pages through the Apache frontend URL. They use synthetic or stubbed API data and do not perform live feature integration:

- `http://localhost/webservice_TourMngmt_project/frontend/tests/phase2a-browser.html` — registration/login form behavior.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/sprint1-browser.html` — Customer discovery.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/sprint1_6-browser.html` — booking and profile UI.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/manager-ui.test.html` — Manager UI.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/admin-ui.test.html` — Admin UI.
- `http://localhost/webservice_TourMngmt_project/frontend/tests/home-page.test.html` and `dashboard-sidebar.test.html` — public Home and shared navigation.

### PHP syntax checks

Use the XAMPP PHP CLI to lint a PHP file; this checks syntax only:

```powershell
C:\xampp\php\php.exe -l backend\public\index.php
```

Use the same `-l` command for another PHP source or test file as needed. Backend test scripts may create fixtures or connect to a database; inspect each test's setup and run only against an approved disposable test database, not the team's working data.

### Live integration

1. Confirm the health endpoint returns HTTP 200 and `data.database.available` is true.
2. Use an already-authorized test account; avoid repeated failed logins because the backend has lockout behavior.
3. In Chrome Developer Tools, inspect **Network** and **Console**. Check the result of the specific operation being tested (for example, login followed by a read-only profile or Places request). A successful login or health request does not verify every protected endpoint.
4. Do not submit a booking, change a profile, cancel a booking, or create accounts in shared data without an approved isolated test identity and cleanup plan.

For responsive checks, use Chrome DevTools' device toolbar and the mocked browser harnesses at the documented viewport sizes. Responsive mock results do not prove live API integration or full accessibility conformance.

## Optional legacy VS Code tasks

The standard XAMPP Control Panel workflow above does not require Python. The existing VS Code task definitions are still present: **Start Frontend** and **Start Full Development Environment** use the Python server on port 8000, and the environment-check task also checks for Python. Treat those tasks as optional legacy helpers, not as the primary Apache frontend workflow. **Start Backend (XAMPP Apache)** starts a task-managed Apache instance on ports 80/443; do not run it at the same time as Apache already started in the XAMPP Control Panel. No VS Code task implementation was changed for this documentation update.

## Related documentation

- [Frontend README](frontend/README.md)
- [Database setup and safety](database/README.md)
- [Booking and participant API reference](docs/phase7-api-documentation.md)
- [Public API documentation](docs/api/README.md)
- [Sprint 1.7 live integration report](frontend/planning/sprint1_7_live_integration_report.md)
- [Admin dashboard implementation report](admin_dashboard_implementation_report.md)
- [Manager dashboard implementation report](manager_dashboard_implementation_report.md)
