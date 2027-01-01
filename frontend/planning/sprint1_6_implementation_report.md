# Sprint 1.6 Implementation Report

## Scope and outcome

Sprint 1.6 adds Customer booking creation, own-booking list/detail, and own-profile
management; corrects the anonymous Places request failing before authentication; and makes
combined profile updates atomic. This report separates source inspection, isolated tests,
mocked browser checks, and live HTTP evidence. Authenticated booking/profile integration was
not verified.

## Implemented features

- Added Customer-only booking submission from tour search, tour detail, schedule selection,
  and participant details. Confirmation is displayed only after the API returns success.
- Added paginated own-booking list and owner-scoped detail views, including returned
  reference, status, schedule, participants, contact phone, and total.
- Added own-profile view and update for name, phone, and country, with optional current/new
  password change. Email is read-only.
- Added request-pending feedback, accessible loading/status/error feedback, and server
  conflict handling without success-shaped fallbacks.
- Changed protected route setup so services that need the database are initialized only
  after route dispatch and authentication. Missing tokens can therefore be rejected before
  the database credential guard is reached.
- Changed profile updates to validate all submitted profile, password, and professional
  fields before writes, then apply related changes transactionally.
- Booking cancellation is deliberately not exposed. The existing unique
  `(customer_id, schedule_id, status)` key can prevent a second cancellation after
  cancel/rebook; no schema or product workaround was authorized.

## Changed files and reasons

| Files | Reason |
|---|---|
| `backend/routes/api.php`, `backend/middleware/AuthMiddleware.php` | Defer database-backed service initialization until needed and allow missing-token requests to be rejected first. |
| `backend/controllers/UserController.php` | Validate the complete profile/password/professional update before writes and transact related updates. |
| `frontend/js/api/bookings.js`, `frontend/js/api/profile.js` | Add source-contract API modules using the existing centralized client. |
| `frontend/js/pages/discovery.js`, `frontend/js/pages/bookings.js`, `frontend/js/pages/profile.js` | Add the Customer booking flow, own-booking views, and own-profile view/update. |
| `frontend/js/app.js`, `frontend/js/auth/guards.js`, `frontend/assets/css/pages.css` | Wire routes/navigation, restrict the new pages to Customers in the UI, and style the related interfaces. |
| `frontend/tests/bookings-api.test.js`, `frontend/tests/profile-api.test.js`, `frontend/tests/guards.test.js` | Test request contracts, response validation, and role-based route behavior using isolated stubs. |
| `frontend/tests/sprint1_6-browser.html`, `frontend/tests/sprint1_6-browser.js` | Provide an isolated browser harness with synthetic records and stubbed API responses. |
| `tests/sprint1_6_auth_route_test.php`, `tests/sprint1_6_profile_atomicity_test.php` | Verify missing-token behavior and update atomicity without using the configured database. |
| `frontend/planning/sprint1_6_implementation_plan.md` | Record inspected contracts, scope, limitations, and completion gates before implementation. |
| `frontend/planning/frontend_implementation_roadmap.md`, `frontend/planning/backend_api_mapping.md`, `frontend/planning/role_permission_ui_matrix.md`, `frontend/planning/srs_frontend_traceability_matrix.md` | Keep project status, API mapping, permissions, and requirement traceability aligned. |
| `frontend/planning/sprint1_6_implementation_report.md`, `frontend/planning/sprint1_6_test_report.md`, `frontend/planning/sprint1_6_srs_traceability.md` | Record implementation, verification evidence, and requirement status separately. |

## API contract compliance

The feature modules use the existing `frontend/js/api/client.js`; they do not call `fetch`
directly. The inspected contracts used are:

- `POST /api/v1/bookings` with `schedule_id`, `participant_count`,
  `participant_names`, and `contact_phone`; Customer identity, booking reference, price,
  status, and seat reservation are server-derived.
- `GET /api/v1/bookings?page=&limit=` and `GET /api/v1/bookings/{id}` for the signed-in
  Customer's own records.
- `GET /api/v1/users/me` and `PUT /api/v1/users/me`; profile fields are
  `full_name`, `phone`, and `country`; password change uses `current_password` and `password`.
  Email is not submitted for update.

Request and response shapes were checked against backend routes/controllers/repositories
and tested with controlled stubs. This does not establish that the authenticated live
endpoints work.

## Security and role boundaries

- New UI routes are limited to a Customer session; backend authorization remains the
  authority and frontend guards are not a security boundary.
- Requests pass bearer credentials through the shared client, not URL parameters. Feature
  modules do not log credentials; the central client redacts sensitive error content.
- No real credentials, tokens, or database secrets were used or included in the reports.
- The existing session store persists its session record in tab-scoped `sessionStorage`,
  including the token. This behavior predates Sprint 1.6 and was not changed here. It is
  **not** memory-only storage and should be reviewed against the stricter no-persistent-token
  requirement before claiming that requirement is met.
- Profile-update server errors are surfaced without presenting a successful update. No
  password change or live profile update was performed.

## Verification summary

- PHP syntax checks: passed for the three changed backend files and both isolated PHP tests.
- Isolated PHP tests: 7 passed; see the test report for individual results.
- Frontend Node suite: 57 passed, 0 failed.
- Browser harness: mocked booking journey, booking list/detail, profile update, 409 feedback,
  accessible focus, and responsive-width checks passed. No live API was used by the harness.
- Live HTTP evidence: unauthenticated `GET /api/v1/places` returned HTTP 401 after route
  initialization was deferred. This did not test a database-backed authenticated operation.

Detailed commands and results are in
[`sprint1_6_test_report.md`](./sprint1_6_test_report.md).

## SRS status and limitations

Customer booking creation/list/detail and own-profile view/update are frontend-implemented
and unit/mock tested. Backend request/response and authorization boundaries were source
inspected. Authenticated runtime integration remains unverified: prior safe log metadata
indicated that the current application database configuration is rejected by the non-root
credential guard. No credential or `.env` value was inspected. FR-BKG-07 cancellation is
not available in the UI pending resolution of the existing unique-key conflict. The exact
requirement-by-requirement statuses are in
[`sprint1_6_srs_traceability.md`](./sprint1_6_srs_traceability.md).

No schema, database records, seed data, credentials, or `.env` values were changed. The
profile atomicity test used an isolated in-memory SQLite fixture. No registration, login,
booking, cancellation, or profile update was submitted to the live application.

Sprint 1.6 is the scope completed here. No later sprint was started.
