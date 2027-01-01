# Sprint 1.6 Test Report

## Test environment and safety

Tests were run on the local Windows development environment. Feature/API tests used
controlled stubs. Backend regression tests used test-only isolated fixtures and did not
connect to the configured MariaDB database. No live credentials were entered, no
registration/login was performed, and no booking, cancellation, profile, schema, or database
record was changed.

## Automated results

| Check | Result | Evidence |
|---|---:|---|
| PHP syntax for `backend/middleware/AuthMiddleware.php`, `backend/routes/api.php`, `backend/controllers/UserController.php`, and both Sprint 1.6 PHP tests | PASS | `php -l` reported no syntax errors for all five files. |
| Missing-token route regression | PASS: 4 cases | `/api/v1/places`, `/api/v1/places/8`, `/api/v1/users/me`, and `/api/v1/bookings` returned 401 before database-backed service initialization. |
| Profile atomicity regression | PASS: 3 cases | Invalid combined profile/password input made no partial writes; simulated SQLite write failure rolled back changes; invalid Manager professional fields were rejected before user-profile writes. |
| Frontend Node tests | PASS: 57, FAIL: 0 | Existing frontend suite, including client, auth, validation, discovery, booking, profile, navigation, guards, and session tests. |
| JavaScript syntax checks | PASS | `node --check` completed for all changed frontend modules and the browser harness. |

Commands used:

```powershell
C:\xampp\php\php.exe -l backend\middleware\AuthMiddleware.php
C:\xampp\php\php.exe -l backend\routes\api.php
C:\xampp\php\php.exe -l backend\controllers\UserController.php
C:\xampp\php\php.exe -l tests\sprint1_6_auth_route_test.php
C:\xampp\php\php.exe -l tests\sprint1_6_profile_atomicity_test.php
C:\xampp\php\php.exe tests\sprint1_6_auth_route_test.php
C:\xampp\php\php.exe tests\sprint1_6_profile_atomicity_test.php
node --experimental-default-type=module --test frontend\tests\api-client.test.js frontend\tests\auth-api.test.js frontend\tests\auth-validation.test.js frontend\tests\bookings-api.test.js frontend\tests\discovery-api.test.js frontend\tests\guards.test.js frontend\tests\navigation.test.js frontend\tests\profile-api.test.js frontend\tests\session.test.js
```

The backend tests do not establish MariaDB behavior or authenticated live endpoint
availability. Database-mutating historical Phase 7 tests were not run.

## Browser harness results

The isolated harness was served at
`http://localhost:8000/tests/sprint1_6-browser.html`. It used a synthetic Customer session,
synthetic records, and a stub client; it did not call the PHP API.

- Completed the approved mocked booking flow in four deliberate actions: submit tour
  search, select a tour, select an available schedule, and submit booking details.
- Displayed the mocked returned booking reference and total only after the stub returned
  success. The stub received only `schedule_id`, `participant_count`, `participant_names`,
  and `contact_phone`; the token was not part of any route.
- Rendered mocked booking list and booking detail data.
- Rendered and updated the mocked own-profile fields; email was not editable; the success
  status was announced.
- Rendered a mocked HTTP 409 as an alert, preserved entered participant names, and did not
  display success.
- At 360px and 1440px viewport widths, `scrollWidth` did not exceed `clientWidth`.
- Keyboard focus produced a visible solid outline on a form control.

The booking fixture intentionally contains no itinerary places; this harness result is not
evidence for live itinerary data. A delayed-response double-submit race was not separately
simulated in the browser; pending-submit disabling is implemented in the form handlers.
These results are mocked browser checks, not live integration or full accessibility
certification.

## Live HTTP and source evidence

- A read-only local unauthenticated `GET /api/v1/places` returned **HTTP 401** after the
  lazy route initialization change. This confirms missing-token rejection precedes the
  database guard for that request; it does not confirm authenticated access or database
  health.
- Backend routes, controllers, services, repositories, response envelopes, and role checks
  were source-inspected for the feature contracts. No authenticated list/detail/profile
  request was made.
- No invalid/expired-token runtime test, 403 runtime test, or database-backed booking/profile
  test was performed.

## Security test boundary

Central-client tests cover URL handling and credential redaction; booking/profile request
tests assert supported fields and routes using stubs. The browser harness records only
request method, route, body keys, and whether a token option was present. It does not record
passwords or token values.

The existing session store uses `sessionStorage` for the session record and token. Sprint
1.6 did not change this behavior; this report does not claim that tokens are memory-only.

## Overall disposition

Automated isolated and mocked checks pass. Live integration is **blocked/unverified** for
authenticated operations: prior safe log metadata indicated that the current application
database configuration is rejected by the non-root credential guard, and no authorized
test account was used. Credential and `.env` values were not inspected. No database or
application data was modified.
