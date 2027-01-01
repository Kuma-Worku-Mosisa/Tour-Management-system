# Sprint 1.6 SRS Traceability

## Evidence status

- **Frontend implemented:** feature exists in the Customer interface.
- **Unit/mock tested:** isolated frontend tests passed using stub responses.
- **Browser mocked:** rendered and interacted with the isolated harness; not connected to
  live API data.
- **Backend source verified:** route, validation, role, request, and response behavior were
  inspected in PHP source.
- **Live runtime verified:** an actual local HTTP request was performed.
- **Blocked/unverified:** requires a database-backed authenticated environment or an
  unresolved backend/product change.

Passing one evidence level does not imply the levels below it have passed.

## Functional requirements

| Requirement | Sprint 1.6 implementation | Verification and remaining boundary |
|---|---|---|
| FR-BKG-01 | Customer participant count, participant names, contact phone, schedule selection, and booking submission. | Frontend implemented; API module and browser harness mocked-tested. Request fields and Customer route were backend-source verified. No live booking was submitted. |
| FR-BKG-02 | Uses a returned available `Scheduled` schedule; displayed availability is a client hint. | Schedule selection is browser-mock tested. Published-plan, future-schedule, and capacity enforcement are backend-owned/source-inspected; live enforcement unverified. |
| FR-BKG-03 | Shows returned booking reference and total after API success. | Mocked API and browser checks pass. Reference and price calculation are backend-owned; no live result verified. |
| FR-BKG-04 | Shows returned Confirmed/Cancelled status in own booking records; UI does not change booking status. | Mocked booking list/detail rendered. Live status handling is unverified. |
| FR-BKG-05 | Displays booking conflicts without false success. | Mocked 409 alert and value preservation pass. Duplicate protection and actual 409 behavior are backend-owned and not runtime-tested. |
| FR-BKG-06 | Customer can view own paginated booking list and own booking detail. | Frontend implemented; API and browser mocks pass; owner-scoped routes/repository behavior source-inspected. Live owner isolation is unverified. |
| FR-BKG-07 | Booking cancellation is not exposed or called. | **Blocked/not implemented in this sprint.** The current unique key can conflict on a later cancellation after cancel/rebook. No schema/index workaround or data modification was made. The 24-hour cancellation cutoff is therefore not presented as a verified UI behavior. |
| FR-BKG-08 | Uses the existing API client and Customer bearer option; does not send Customer identity fields. | Mocked API tests confirm supported body fields; harness confirms token is not in route. Central client is responsible for Authorization header construction. No live authenticated request. |
| FR-USR-03 | Customer can view their own profile through `/users/me`. | Frontend and response parsing implemented; API and browser mocks pass; route source-inspected. Authenticated live read is unverified. |
| FR-USR-04 | Customer can update name, phone, and country and optionally change password using current and new password. Email remains read-only. | Frontend/API tests and mocked browser update pass. Backend validates all fields before writes and applies related updates transactionally; isolated SQLite atomicity tests pass. Live update is unverified. Admin and Manager profile interfaces remain out of scope. |

## Relevant security and usability requirements

| Requirement area | Implementation/evidence | Status |
|---|---|---|
| Role boundaries | New booking and profile routes are guarded for Customer navigation; booking APIs use Customer routes. | UI behavior is unit tested. Backend authorization remains authoritative and was source-inspected, not authenticated-runtime tested. |
| Structured errors and safe feedback | Shared API client maps HTTP errors, rejects malformed envelopes, and redacts credential-bearing error content. Pages present loading, empty, retry, success, and error states. | Central-client tests pass; 409 browser feedback is mocked-tested. Actual server error behavior remains unverified. |
| Credential transport | Feature modules pass the bearer token through the shared client, not URLs; tests validate route construction and credential redaction. | Unit/mock tested. No live authenticated request. |
| Password/token handling | No credentials were logged or placed in reports. Profile password controls use password input types and clear password fields after submit. | Source inspected and mocked/test suite coverage applies. The existing session store persists the session record and token in tab-scoped `sessionStorage`; therefore the stronger no-persistent-token requirement is **not met by this existing implementation** and was not changed in Sprint 1.6. |
| Input validation | Client validation improves feedback; PHP validation remains authoritative. Combined profile changes are validated before writes. | Mocked frontend tests and isolated backend atomicity tests pass. MariaDB behavior remains unverified. |
| NFR-USA-01 approved journey | Search → select tour → select schedule → submit details in four deliberate actions. | Passed in the stubbed browser harness. Actual tour data, API latency, and available-schedule acceptance remain unverified. |
| Responsive/accessibility behavior | At 360px and 1440px, no horizontal overflow in the harness; visible keyboard focus and status/alert announcements observed. | Mocked browser checks pass. This is not a full WCAG, screen-reader, or cross-browser audit. |

## Backend source and runtime boundary

Source inspection verified the request fields, response envelope use, role routing, and
owner-scoped booking operations. Isolated route tests verified missing-token HTTP 401 for
Places list/detail, own profile, and bookings list before database-backed services are
initialized. A read-only local no-token `GET /api/v1/places` also returned HTTP 401.

No authenticated live booking, profile, invalid-token, expired-token, or database
availability check was performed. Prior safe log metadata indicated that the current
application database configuration is rejected by its non-root credential guard; no
credential or `.env` value was inspected. Accordingly, none of those behaviors is marked
live verified. No database schema, record, seed data, credential, or `.env` content was
changed.
