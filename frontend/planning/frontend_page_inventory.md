# Frontend Page Inventory

**Status:** The shared application shell and Sprint 1 Customer discovery pages are implemented. Their API contracts were checked against backend source, but live endpoint availability and runtime integration remain unverified. Booking/profile workflows and other role-specific pages remain out of scope or planned.

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

Page IDs below are used in `srs_frontend_traceability_matrix.md`. “API readiness” is detailed in `backend_api_mapping.md`; a planned screen does not imply the backend requirement is complete.

## 1. Main Group 9 application (`frontend/index.html`)

### Public and Customer

| Page ID | Page/component | Planned responsibilities | Roles/data boundary |
|---|---|---|---|
| PUB-01 | Home | Entry, service overview, place/tour search entry, sign-in/sign-up; authenticated Customers receive a discovery home. | Public shell; Customer discovery requires a server-validated Customer session because the browse routes are authenticated. No booking shortcut is implemented in Sprint 1. |
| AUTH-01 | Tourist sign-up | Full name, email, password, phone, country; descriptive validation and duplicate/error feedback. | Creates Customer via `POST /auth/register`; no password retained. |
| AUTH-02 | Login | Email/password, generic invalid-credential feedback, lockout explanation without revealing account details. | `POST /auth/login`; token held in session manager. |
| AUTH-03 | Session/logout | Sign out and clear current token/session UI. | `POST /auth/logout`; clear client state even if the request returns 401. |
| PLC-01 | Places browse/search | Implemented paginated list; country, city, category filters; keyword search; image/empty/loading/error/retry states. | Customer-only UI guard; current API requires token. Source contract wired through the shared client; runtime unverified. |
| PLC-02 | Place detail | Implemented place details using the existing authenticated route. | Customer-only UI guard; API 404/error states are rendered; runtime unverified. |
| TPL-01 | Published tours search | Implemented keyword, country, city, minimum/maximum price, duration and departure date range filters. | Customer sees only Published plans; backend role filter plus client fail-closed check. Runtime unverified. |
| TPL-02 | Tour plan detail | Implemented ordered places, itinerary summary, description, returned plan-owner professional information, upcoming schedules, available seats, and plan price/currency; schedule selection is read-only. | Customer only sees Published plans. Assigned schedule guide name is read from the schedule list, separately labelled from the plan owner. Runtime unverified. |
| BKG-01 | Booking form | Schedule, participant count/names, contact phone; clear server-side validation errors. | Customer only. |
| BKG-02 | Booking confirmation | Confirm success only from API response; display reference, participant count, price and schedule. | Customer owns the booking. |
| BKG-03 | My bookings | Own paginated booking history and status. | Customer only. |
| BKG-04 | Booking detail/cancel | Own booking details and cancellation action only when offered; explain at-least-24-hour cutoff and show 409 outcomes. | Customer only; no Admin/Manager booking controls. |
| PROF-01 | Tourist profile | View/edit own profile and change password with current password; email read-only. | Customer's `/users/me`. |

**Registration/session sequence (AUTH-01 → AUTH-02):** submit registration; display the server-confirmed result; direct the user to login; submit login; receive the token from `POST /auth/login`; then establish the authenticated session. Registration does not return a token, so do not automatically log in after sign-up.

### Manager (Tour Guide)

| Page ID | Page/component | Planned responsibilities | Permission boundary |
|---|---|---|---|
| MGR-01 | Manager dashboard | Summary links to own plans, assigned schedules and profile; avoid invented analytics. | Manager only. |
| MGR-02 | Own tour plans | List/filter own plans by status; create/edit/delete actions for own plans only. | Never expose another Manager's plans as manageable. |
| MGR-03 | Tour plan editor | Create/update fields and ordered place selection/reordering. | Manager creates under own identity and edits own plans. |
| MGR-04 | Plan schedules | Create/update/cancel schedules attached to own plan; show default seats and confirmed-seat restrictions. | Own plans only. |
| MGR-05 | Assigned schedules | List schedules assigned to the signed-in Manager. | `GET /guides/me/schedules`; do not provide reassignment. |
| MGR-06 | Schedule participants | Participant booking reference, names, phone, count/status, confirmed total, remaining seats; empty state. | Only a schedule on an owned plan or assigned to this Manager; handle 403. |
| MGR-07 | Professional guide profile | View/edit allowed professional fields and personal profile. | Own `/users/me`; show only the approved professional information in profile displays and do not expose contact credentials. |

### Administrator

| Page ID | Page/component | Planned responsibilities | Permission boundary |
|---|---|---|---|
| ADM-01 | Admin dashboard | Entry links to the explicitly authorized management sections. | Admin only; no booking administration. |
| ADM-02 | User management | Search by name/email text and role; change role; activate/deactivate. | Admin only; preserve historical accounts/data. |
| ADM-03 | Places management | List/detail/create/update/delete; warn when referenced places cannot be deleted. | Admin only. |
| ADM-04 | Tour plan management | View all statuses; create, update and delete any plan subject to backend conflict restrictions. | Admin only. |
| ADM-05 | Schedule management | Create/update/cancel schedules for any plan; show seat restrictions and cancellation consequences. | Admin only. |
| ADM-06 | Guide assignment | Assign/reassign a registered guide; show rejected overlap or inactive/invalid guide errors. | Admin only. |
| ADM-07 | Any-schedule participants | Review participant and capacity details for any schedule. | Admin only; does not grant booking cancellation or external-history access. |

## 2. Separate Tourist Test Portal (`frontend/tourist-portal/index.html`)

| Page ID | Page/component | Planned responsibilities | Readiness |
|---|---|---|---|
| TST-01 | Portal home/search | Clearly separate entry point; service selector and country/city/keyword criteria. | Group 9 place/tour APIs exist in source; external search APIs do not. |
| TST-02 | Tourist sign-up/login/logout | Customer account lifecycle and session feedback. | Uses the same Group 9 auth endpoints; show the registration result, then direct the tourist to login. Only the login response provides a token. Do not automatically log in after registration; do not contact a provider. |
| TST-03 | Places/tours results | Browse places and search Group 9 published tours; show schedule selection. | Backend-backed after endpoint checks. |
| TST-04 | External services results | Hotel, restaurant, taxi, and external Tour results. | Blocked until server gateway routes and agreed provider contracts exist. No fabricated mock provider API. |
| TST-05 | Request/booking forms | Group 9 schedule booking; Hotel reservation, Restaurant reservation, Taxi order and external Tour request only when contracts exist. | Group 9 booking is source-backed; all external operations blocked. |
| TST-06 | Operation outcome | Clear success/failure after every operation; show provider reference only when returned by the Group 9 server. | No local success fallback. |
| TST-07 | Cross-service booking history | Own Group 9 and external booking records. | Group 9 bookings available; `/external/bookings` absent, so cross-service history is blocked. |

## 3. Shared states and responsive behavior

All list/detail/form pages use shared loading, empty, validation, permission-denied, not-found, conflict, network-failure and success states. At widths from 360 px, navigation, filters, participant data and forms must remain usable; dense tables should become stacked records or horizontally manageable content without hiding required values.

## 4. Approved NFR-USA-01 booking journey

The approved amendment requires an authenticated tourist to complete a normal successful Group 9 schedule booking in no more than five user actions, from the authenticated tourist-facing Home page until the booking outcome is displayed. Registration and login are separate account-access activities and are excluded from the measured journey.

A user action is a deliberate user-initiated interaction required to progress through the booking journey. Completing and submitting one form is one action; separate user decisions remain separate. Individual keystrokes, focus changes, automatic page loading, background API requests, and system-generated responses do not count. A separate confirmation or additional deliberate interaction counts as an action. Failure journeys are not subject to the five-action limit, but must provide understandable feedback.

### Reference successful journey

1. Submit a tour search.
2. Select a tour.
3. Select an available schedule.
4. Enter and submit booking details.

The reference path uses four actions, leaving room for one additional necessary action. Do not combine separate user decisions artificially.

### Required acceptance cases

| Case | Journey and expected result | Acceptance |
|---|---|---|
| USA-01A — Authenticated tourist | Start authenticated at the tourist-facing Home page; search, select tour, select schedule, submit booking details; display the successful booking outcome. | Pass only if the result is displayed within five or fewer actions. |
| USA-01B — Existing tourist who must log in | Log in before the measured journey; after authentication start at the tourist-facing Home page and complete the same successful journey. | Login is recorded separately and excluded. Pass only if the booking result is displayed within five or fewer measured actions and protected requests occur after authentication. |
| USA-01C — First-time tourist | Register, display the server-confirmed result, log in separately, then start the measured journey at the authenticated tourist-facing Home page and complete the successful booking. | Registration and login are recorded separately and excluded. Pass only if login is required and the booking result is displayed within five or fewer measured actions. |
| USA-01D — Booking cannot be completed | Attempt a booking that cannot be completed, such as for an unavailable schedule. | The system provides understandable feedback and does not display a false success. This failure journey is not subject to the five-action limit. |

Record action counts from the specified Home checkpoint through the displayed booking outcome. Test at desktop and 360 px widths. NFR-USA-01 remains unverified until the booking UI is implemented and all four acceptance cases are run against the actual interface.

