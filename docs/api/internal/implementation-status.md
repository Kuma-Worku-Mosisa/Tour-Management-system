# Internal implementation status and SRS traceability

Internal project-team reference. Do not publish this file as part of the external API documentation.

This reference describes the route table and source currently present in the repository.
Source inspection is not a claim that the service has been deployed or each route has been
verified against a live server. Historical reports are identified as such; no test results
were rerun merely by preparing this documentation.

## Status legend

- **Implemented — source inspected:** registered route and relevant source exist.
- **Pending — not implemented:** no route/adapter found.
- **Source / historical tests:** prior test report exists but was not rerun for this task.
- **Live read-only historical:** prior report records a live read-only request; not repeated
  for this task.
- **Gap:** implementation does not meet the broad requirement or has a known limitation.

## SRS traceability

| SRS requirement | Endpoint(s) | Documentation | Implementation | Verification evidence/status |
| --- | --- | --- | --- | --- |
| FR-WS-01, FR-WS-03 | All provider routes | [endpoints.md](../endpoints.md), [errors.md](../errors.md) | Implemented; JSON envelope emitted by Response. | Source inspected; not every endpoint exercised live. |
| FR-WS-06 | `GET /docs` | This API reference and public page | Previously a status-only response; updated to serve the public page. | New route behavior requires Apache verification; documentation is not a runtime test. |
| FR-WS-05 | `GET /places`, `GET /tour-plans`, `GET /bookings`, `GET /schedules/{id}/participants` | [endpoints.md](../endpoints.md) | Implemented pagination, page/limit default 1/20, max limit 100. | Existing reports record tests, not rerun for this documentation change. |
| FR-WS-05 | `GET /users`, `GET /tour-plans/{id}/schedules`, `GET /guides/me/schedules` | [endpoints.md](../endpoints.md) | No server pagination. | Compliance gap: broad SRS list-pagination requirement not met by these collection routes. |
| FR-WS-07 | All API requests | This file | Per-request logging is not implemented. Exception logging exists, but does not log every request with method/path/user/status. | Explicit SRS compliance gap recorded by Phase 7 audit. |
| FR-AUTH-01–04 | `POST /auth/register` | [authentication.md](../authentication.md) | Tourist and Manager registration; no Admin self-registration; no token returned. | Historical Phase 4 test report; not rerun here. |
| FR-AUTH-05–06 | `POST /auth/login` | [authentication.md](../authentication.md) | 60-minute token; 5 attempts/15-minute lockout; generic 401. | Historical Phase 4 test report; not rerun here. |
| FR-AUTH-07–08 | `POST /auth/logout`, all protected routes | [authentication.md](../authentication.md) | Token revocation and 401 for invalid/revoked/inactive token. | Historical Phase 4 test report; not rerun here. |
| FR-USR-01–02 | All role-restricted routes | [authentication.md](../authentication.md) | Admin, Manager, Customer roles and RBAC. | Source inspection; role tests reported historically. |
| FR-USR-03–04 | `GET/PUT /users/me` | [endpoints.md](../endpoints.md) | Own profile, optional password and Manager professional-profile updates. | Prior isolated tests/source review; live mutation not verified. A combined password/profile invalid-input partial-update risk is noted below. |
| FR-USR-05 | `GET /users` | [endpoints.md](../endpoints.md) | Admin search by name/email and role filter. | Historical Phase 4 tests; no pagination (FR-WS-05 gap). |
| FR-USR-06 | `PUT /users/{id}` | [endpoints.md](../endpoints.md) | Admin may change role/status. | Historical Phase 4 tests; not rerun here. |
| FR-PLC-01 | `GET /places` | [endpoints.md](../endpoints.md) | Authenticated, paginated list. | Prior Phase 5 tests; a dated live read was recorded in frontend planning, not repeated. |
| FR-PLC-02–03 | `GET /places` | [endpoints.md](../endpoints.md) | Country/city/category and keyword/search filters. | Prior Phase 5 tests; historical live filters not repeated. |
| FR-PLC-04 | `GET /places/{id}` | [endpoints.md](../endpoints.md) | Authenticated place detail. | Prior Phase 5 tests and historical live reads; not repeated. |
| FR-PLC-05 | `POST/PUT/DELETE /places`, `POST /places/images` | [endpoints.md](../endpoints.md) | Admin place management; referenced place deletion returns conflict; image upload route additionally exists. | Prior Phase 5 tests; not rerun. |
| FR-TPL-01–02 | `POST /tour-plans` | [endpoints.md](../endpoints.md) | Admin/Manager create, ordered places and validation. | Prior Phase 5 tests; not rerun. |
| FR-TPL-03–04 | `PUT/DELETE /tour-plans/{id}` | [endpoints.md](../endpoints.md) | Admin or owning Manager; future confirmed booking deletion protection. | Prior reports have verification limitations; Phase 5 locking risks remain. |
| FR-TPL-05, FR-TPL-07–08 | `GET /tour-plans` | [endpoints.md](../endpoints.md) | Manager own; Customer Published only; Admin all; filters and pagination. | Source inspected; some role/filter behavior was historically not fully verified. |
| FR-TPL-06 | `GET /tour-plans/{id}` | [endpoints.md](../endpoints.md) | Plan detail with ordered places, owner guide lookup, schedules, seat sum. | Historical test/source evidence; not freshly exercised. |
| FR-SCH-01–05 | `POST/GET /tour-plans/{id}/schedules`, `PUT/DELETE /schedules/{id}` | [endpoints.md](../endpoints.md) | Scheduling, update, cancellation, overlap prevention, future schedules. | Phase 6 tests are historical; global locking/deadlock freedom not established. List route lacks pagination. |
| FR-GDE-01–03 | Schedule creation and `PUT /schedules/{id}/guide` | [endpoints.md](../endpoints.md) | Default/assigned Active Manager and overlap validation; Admin assignment only. | Phase 6 tests are historical; concurrent reassignment not verified. |
| FR-GDE-04 | `GET /guides/me/schedules` | [endpoints.md](../endpoints.md) | Manager's assigned schedules; no pagination. | Historical tests/source inspection; no pagination gap. |
| FR-GDE-05 | `GET /guides/{id}` | [endpoints.md](../endpoints.md) | Authenticated endpoint returns allowlisted public professional fields. | Historical tests/source inspection; not anonymous access. |
| FR-BKG-01–05, FR-BKG-08 | `POST /bookings` | [endpoints.md](../endpoints.md) | Customer-only; derives owner from token; calculates total and reserves seats transactionally. | Phase 7 test reports exist but were not rerun; no fresh external consumer run. |
| FR-BKG-06 | `GET /bookings`, `GET /bookings/{id}` | [endpoints.md](../endpoints.md) | Customer-scoped; list paginated; foreign detail hidden as 404. | Historical Phase 7 tests; not rerun. |
| FR-BKG-04–07 | `PUT /bookings/{id}/cancel` | [endpoints.md](../endpoints.md) | Cancellation at least 24h before departure; known unique-key edge can block a second cancellation after rebooking. | Historical Phase 7 tests report second cancellation 409 with rollback; unresolved compatibility issue. |
| FR-PAR-01–04 | `GET /schedules/{id}/participants` | [endpoints.md](../endpoints.md) | Admin any schedule; Manager owns plan or assigned; Customer 403; paginated history. | Historical Phase 7 tests; no fresh live validation. Aggregated result uses separate reads. |
| FR-CON (SRS Section 3.4) | All nine `/external/*` operations listed in [consumer-gateway.md](../consumer-gateway.md) | [consumer-gateway.md](../consumer-gateway.md) | Pending; no routes, adapters, or agreed external contracts. | Not implemented; provider fields/auth/failure mapping deliberately unspecified. |

## Registered routes beyond the SRS feature groups

| Method/path | Access | Status / traceability |
| --- | --- | --- |
| `GET /health` | Public | Implemented health check; FR-WS-01. Historical local health checks are recorded in project reports. |
| `GET /docs` | Public | Now serves documentation HTML; FR-WS-06. Verify the route through Apache before publishing externally. |
| `POST /places/images` | Admin | Implemented upload utility; documented with FR-PLC-05 / FR-WS-01. |

There are 32 registered method/path routes in the current route file, including these three.
The nine gateway paths are requirements, not registered routes.

## Known deviations and release conditions

1. **Gateway absent:** all hotel/restaurant/taxi/other-tour consumer operations are pending.
   Provider groups, payloads, auth, error maps and references must be agreed before
   implementation.
2. **Pagination gap:** `GET /users`, plan schedule list, and Manager assigned-schedule list
   return whole collections. The general SRS pagination requirement FR-WS-05 therefore is
   only partially met.
3. **Booking cancellation edge:** the current unique database key allows one Cancelled
   booking tuple per Customer/schedule. A Customer can cancel once and rebook, but trying
   to cancel the later booking conflicts with the earlier Cancelled tuple and returns 409
   with rollback. Do not claim a fully reliable repeated cancellation lifecycle.
4. **Schedule cancellation interaction:** schedule cancellation converts Confirmed bookings
   to Cancelled. The same unique-key limitation can prevent it from cancelling bookings
   after a prior cancellation/rebooking sequence. This remains an unresolved cross-phase
   correctness concern; no schema or business-logic change is included here.
5. **Logging:** exception logging exists, but source/audit evidence says per-request
   logging required by FR-WS-07 is absent.
6. **Profile update atomicity:** backend verification noted a combined password/profile
   update can change the password before a later profile-field validation error. Avoid
   combining a password change with other profile changes unless the deployment has
   verified the relevant behavior.
7. **Participant snapshot:** schedule summary totals and participant rows are assembled by
   separate reads, so a concurrent booking change can produce a mixed snapshot.
8. **Concurrency/timezone:** historical reports do not establish global deadlock freedom;
   date interpretation depends on consistent PHP/database timezone configuration.
9. **Deployment:** local development URL and prior local Apache checks do not prove a
   shared network or production deployment, HTTPS, or CORS for another group's origin.
10. **SRS/implementation envelope:** source implements the required `status`, `message`,
    `data`, `errors` shape. Route docs is now HTML rather than JSON, so it is a UI resource,
    not a JSON API endpoint.

The independent Phase 7 assessment recommended rejection pending remediation/review.
Publishing this reference resolves the documentation page gap only; it does not establish
formal project approval or close the other requirements above.

