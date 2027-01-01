# Sprint 1.7 — Live Integration Report

**Verification date:** 2026-12-20  
**Mode:** Controlled, primarily read-only.  
**Database readiness:** Live PASS; see
[`sprint1_7_database_readiness_report.md`](./sprint1_7_database_readiness_report.md).

## Session and safety status

The local frontend at `http://localhost:8000/` was available, but its current page reported
**No authenticated session**. Sprint 1.5 documents an earlier authorized Customer session;
that session is not available in the current page. No login, registration, token entry, or
credential retrieval was attempted. Accordingly, no authenticated Customer endpoint request
or profile/booking write was made.

## Authenticated read operations

For each protected route below, Sprint 1.7 sent only a GET **without** an Authorization
header. The API returned the standard error envelope (`status`, `message`, `data`, `errors`),
with `status: "error"`, empty `data`, and one structured error. This is a successful
authentication-boundary check, not a successful authenticated feature read.

| Requested operation | Role/authentication required | Sprint 1.7 request and result | Actual data / frontend result | Status |
|---|---|---|---|---|
| `GET /api/v1/users/me` | Bearer token; own authenticated user | No-token GET: HTTP 401, error envelope | No profile data returned. Authenticated read not tested. | **Live PASS** for expected no-token 401; authenticated operation **Not tested** |
| `GET /api/v1/bookings` | Customer bearer token; owner-scoped | No-token GET: HTTP 401, error envelope | No booking data returned. Authenticated list not tested. | **Live PASS** for expected no-token 401; authenticated operation **Not tested** |
| `GET /api/v1/places` | Authenticated role | No-token GET: HTTP 401, error envelope | No place data returned in Sprint 1.7. Authenticated list not tested. | **Live PASS** for expected no-token 401; authenticated operation **Not tested** |
| `GET /api/v1/tour-plans` | Authenticated role; Customer sees Published plans | No-token GET: HTTP 401, error envelope | No tour data returned in Sprint 1.7. Authenticated list not tested. | **Live PASS** for expected no-token 401; authenticated operation **Not tested** |

The read-only public health check returned HTTP 200 with a success envelope and
`data.database.available: true` (**Live PASS**).

### Historical Sprint 1.5 evidence (not a Sprint 1.7 retest)

The earlier [`sprint1_5_live_integration_report.md`](./sprint1_5_live_integration_report.md)
records a valid Customer session, `GET /users/me` HTTP 200 with Customer role, live Places
listing/filter/detail HTTP 200, and a live Published-tour list HTTP 200 with zero items.
Tour detail/schedules were blocked by the empty result. It also records an anonymous Places
HTTP 500 at that time. Sprint 1.6 route initialization was subsequently changed, and
Sprint 1.7 now observes the expected anonymous HTTP 401. Historical results are retained
with their dates and are not represented as a current authenticated retest.

## Profile integration

| Operation | Status | Evidence / limitation |
|---|---|---|
| Authenticated profile retrieval | **Not tested** | No active Customer session in the available page; no profile data was retrieved. |
| Valid profile update | **Not tested** | No isolated test identity and approved restoration method were available. No update was submitted. |
| Invalid profile update | **Not tested live**; **Isolated PASS** | Backend regression fixtures verify validation prevents partial updates; no MariaDB/customer record was changed. |
| Invalid combined password/profile update | **Not tested live**; **Isolated PASS** | Isolated test confirms invalid combined input does not partially write. |
| Password-change validation | **Not tested live**; **Mocked PASS / Source-inspected** | Client validation and backend field validation are covered by isolated tests/source. No real password was entered or changed. |
| Transaction-failure rollback | **Not tested live**; **Isolated PASS** | Simulated with an in-memory SQLite fixture, not the configured MariaDB database. |

## Booking integration

| Operation | Status | Evidence / limitation |
|---|---|---|
| Booking creation and returned reference/total | **Not tested live**; **Mocked PASS** | Sprint 1.6 harness returned a synthetic reference/total after a stub success. No live booking was submitted. |
| Customer booking list and detail | **Not tested live**; **Mocked PASS** | UI/API fixtures render list/detail, but no current authenticated Customer read was made. |
| Ownership restrictions | **Not tested live**; **Source-inspected / Mocked PASS** | Owner-scoped routes and client guards were inspected/tested; no other Customer's record was accessed. |
| Duplicate active booking behavior | **Not tested** | No booking request was sent. |
| Capacity conflict behavior | **Not tested live**; **Mocked PASS** for a generic 409 | The harness presented a synthetic 409; no live capacity condition was exercised. |
| Published tour, upcoming schedule, available seats, and safe cleanup candidate | **Not tested** | No live schedule was selected or identified because no isolated Customer/write-cleanup plan was available. |
| Cancellation or rebooking cancellation | **Not tested** | Explicitly excluded; cancellation remains disabled due to the known unique-key limitation. |

No live booking write was attempted because the required authorized Customer session, isolated
test record, known schedule/capacity, and approved cleanup/restoration plan were not
established. No historical booking was deleted or altered.

## Regression and security status

- Anonymous GETs for `/users/me`, `/bookings`, `/places`, and `/tour-plans` returned the
  expected HTTP 401 (**Live PASS** for the negative-authentication check).
- Phase 2B session code/tests remain present; the session token is persisted in tab-scoped
  `sessionStorage`, not memory-only. See the roadmap correction and test report.
- Shared-client tests cover token URL prevention and credential redaction (**Mocked PASS**).
  Existing authentication tests cover generic invalid-credential feedback (**Mocked PASS**);
  no live login attempt was made because it could change lockout state.
- Source search found no frontend `console` credential logging. The backend error handler
  logs exception messages and source locations, but does not pass request bodies or the
  Authorization header to the logger. No live token-bearing request was made, and actual
  log contents were not inspected, so token absence from all runtime logs is not claimed as
  live verified.
- Customer-versus-other-Customer ownership was not live-tested.
- Existing isolated profile atomicity tests passed; no database write was used.

## Overall disposition

**Database ready: Live PASS.** **Authenticated Customer integration: Blocked / Not tested**
because no authorized Customer session was active or provided. **Live profile and booking
writes: Not tested** because safe isolation and restoration/cleanup were not established.
All secrets and personal data remain undisclosed; no application or database records were
changed.
