# Sprint 1.6 Implementation Plan

## Scope and evidence

This plan is based on the approved SRS, the approved NFR-USA-01 amendment, the Phase 2B
session/security reports, the Phase 7 implementation and verification reports, and direct
inspection of the current PHP routes, controllers, services, repositories, frontend client,
session store, and discovery pages.

The approved NFR-USA-01 amendment defines the successful booking journey as four actions:
submit tour search, select a tour, select an available schedule, then enter and submit booking
details. The outcome is displayed by the system and does not add an action.

## Verified contracts and constraints

| Operation | Source-verified contract |
|---|---|
| Create booking | `POST /api/v1/bookings`, Customer bearer token; JSON fields are `schedule_id`, `participant_count`, `participant_names`, and `contact_phone`; success is HTTP 201 with `data.booking`. Customer identity, price, reference, status, and seat changes are server-derived. |
| List bookings | `GET /api/v1/bookings?page=&limit=`, Customer bearer token; response has `data.items` and `data.pagination`; repository scopes results to the authenticated Customer. |
| Booking detail | `GET /api/v1/bookings/{id}`, Customer bearer token; response has `data.booking`; repository scopes the result to the authenticated Customer. |
| Read own profile | `GET /api/v1/users/me`, any authenticated user; response has `data.user`. |
| Update own profile | `PUT /api/v1/users/me`, any authenticated user; accepted Customer profile fields are `full_name`, `phone`, and `country`; password change uses `current_password` plus `password` (the backend also accepts the existing `new_password` alias). Email is not editable. |
| Booking cancellation | `PUT /api/v1/bookings/{id}/cancel` exists, but cancellation/rebooking is not safe for repeated history under `UNIQUE(customer_id, schedule_id, status)`. Do not expose or call it in Sprint 1.6. No schema/index workaround or historical-record change is authorized. |

## Requirements-to-files plan

| Requirement / behavior | Planned files |
|---|---|
| Diagnose anonymous Places 500 and preserve correct 401 handling | `backend/routes/api.php`, `backend/middleware/AuthMiddleware.php`, focused backend regression test, and this report. The matching log entry identifies the database credential guard. Defer route service construction until dispatch and authentication; do not weaken the non-root guard or read/change credentials or `.env` values. Authenticated requests still require valid non-root database configuration. |
| FR-BKG-01–05, FR-BKG-08; create a Customer booking through the existing API client | `frontend/js/api/bookings.js`, `frontend/js/pages/discovery.js`, `frontend/js/app.js`, `frontend/tests/bookings-api.test.js`, and focused booking UI tests if the existing test environment supports them without adding dependencies. |
| FR-BKG-06; Customer booking list and owner-scoped detail | `frontend/js/api/bookings.js`, `frontend/js/pages/bookings.js`, `frontend/js/app.js`, `frontend/js/auth/guards.js`, and `frontend/tests/bookings-api.test.js`. |
| FR-USR-03–04; own profile view/update and current-password password change | `frontend/js/api/profile.js`, `frontend/js/pages/profile.js`, `frontend/js/app.js`, `backend/controllers/UserController.php`, `frontend/tests/profile-api.test.js`, and isolated backend profile tests. |
| Prevent invalid combined profile updates from partially changing data | `backend/controllers/UserController.php` and an isolated backend regression test. Validate all requested fields and the current password before writes; use a transaction for the resulting profile/password writes. |
| Booking usability and safe outcome feedback | `frontend/js/pages/discovery.js`, `frontend/js/pages/bookings.js`, `frontend/assets/css/components.css`, focused tests, and `frontend/planning/sprint1_6_srs_traceability.md`. No separate confirmation action/page. |
| Keep cancellation blocked under the existing unique key | Do not add a cancellation request to the frontend API module or booking pages. Explain the limitation in the implementation/test/traceability reports and relevant planning matrices. |
| Keep project records aligned | `frontend/planning/frontend_implementation_roadmap.md`, `frontend/planning/backend_api_mapping.md`, `frontend/planning/role_permission_ui_matrix.md`, and `frontend/planning/srs_frontend_traceability_matrix.md`. |
| Report implementation, tests, and traceability separately | `frontend/planning/sprint1_6_implementation_report.md`, `frontend/planning/sprint1_6_test_report.md`, and `frontend/planning/sprint1_6_srs_traceability.md`. |

## Explicit exclusions and safety

- Customer-only booking creation, list, and detail; own-profile view/update only.
- Booking cancellation remains unavailable. The observed unique key allows only one Cancelled
  row per Customer/schedule, so a later valid rebooking cannot safely be cancelled again.
- No migration, schema/index change, seed operation, historical booking edit, or database
  record mutation.
- No live registration, login, booking, cancellation, or profile update.
- No database credentials, tokens, passwords, or personal account data in source, tests, or
  reports.
- All API-module tests use controlled stub responses; backend profile atomicity tests must use
  an isolated in-memory or equivalent fixture and must not connect to the configured database.
- Runtime integration will be reported only if performed against the approved isolated local
  environment. The observed Places 500 is currently attributed to backend database
  configuration rejected by its non-root credential guard; its credential values will not be
  inspected or changed.

## Completion gates

1. Implement only after this plan is recorded.
2. Verify endpoint request/response fields against the inspected PHP source.
3. Run focused frontend tests, backend isolated tests, PHP syntax checks, and existing
   non-mutating regression tests.
4. Report mocked/unit, browser, source-inspected, live-integration, and blocked evidence
   separately; do not imply that mocked tests establish live integration.
5. Stop after Sprint 1.6 deliverables. Do not start a later sprint or alter the database.
