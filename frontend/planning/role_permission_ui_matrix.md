# Role and Permission UI Matrix

**Authority:** SRS revision addendum, pp. 34–35, is authoritative. UI visibility is not authorization; backend enforcement remains required for every protected service.

**Sprint 1.6 scope note:** The Customer interface now includes source-verified booking creation, own booking list/detail, and own profile view/update. Admin and Manager capabilities remain outside this sprint. Customer-only client guards are UI boundaries; backend authorization remains authoritative.

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

| Capability | Admin | Manager (Tour Guide) | Customer (Tourist) | UI behavior and API implications |
|---|---|---|---|---|
| Register self | Not specified; project-provisioned | Yes | Yes | Public registration offers guide/Manager or tourist/Customer flows only. Never offer Admin self-registration. |
| View/update own profile | Yes | Yes | Yes | SRS permits all roles to manage their own profile; this sprint implements the Customer UI only. Show only the signed-in user's `/users/me`; email is read-only. Password change requires current password. |
| List/search users; change role/status | Yes | No | No | Show Admin User Management only; hide controls otherwise and display API 403 if authorization changes or is denied. |
| Browse/search/view places | Yes | Yes | Yes | Any authenticated role. Do not suggest anonymous API-backed browsing until route auth changes are separately approved. |
| Create/update/delete places | Yes | No | No | Admin-only controls; referenced-place deletion may return 409. |
| Create tour plans | Yes | Yes, owned by self | No | A Manager's create request is owned by authenticated Manager; Admin may create/manage plans. |
| View tour plans | All plans and statuses | Own plans | Published plans only | Role-specific filters/results; do not leak Draft plan details to Customer. |
| Update/delete tour plans | Any plan, subject to deletion restriction | Own plans only, subject to restriction | No | Enforce ownership in UI state and still handle 403/404/409. |
| Create schedules | Any plan | Own plans only | No | Admin may add to any plan; Manager only to owned plan. |
| Update/cancel schedules | Any schedule | Schedules on own plans only | No | Do not provide unrelated Manager actions. Surface confirmed-booking cancellation consequences and 409. |
| Assign/reassign guide | Yes | No | No | Admin only. Assignment requires registered active Manager and no overlapping schedule. |
| List assigned schedules | Not specified as an Admin feature | Own assignments | No | Manager view only; do not imply this is all schedules owned by the Manager. |
| View approved professional guide profile information | Yes | Yes | Yes | `/guides/{id}` requires authentication; show only the approved professional fields returned to authenticated users, without contact credentials. No anonymous profile access is implied. |
| Book Group 9 schedule | No Admin booking privilege | No Manager booking privilege | Yes | Booking UI exists only for Customer; Admin/Manager do not “act as” a tourist. |
| View/cancel own Group 9 booking | No Admin booking UI | No Manager booking UI | View own list/detail; cancellation per SRS but currently unavailable | Booking endpoints require Customer role. Cancellation controls and requests remain disabled because the existing unique key does not safely support repeated cancel/rebook history. No staff booking lookup/cancel UI. |
| View participants | Any schedule | Own-plan schedules or assigned schedules | No | Manager sees only when `owner_id == user` or `guide_id == user`; handle 403. |
| View/cancel another tourist's booking | Not granted | No | No | No such controls/endpoints in the UI. |
| View external booking history | No global Admin access | No | Own records only, if gateway is implemented | Customer-only owner-scoped portal view; currently blocked because backend routes are absent. |
| View API logs | Not specified | No | No | No user-facing UI. |

## Navigation by role

- **Public shell:** Home, sign-in, tourist sign-up, Manager registration.
- **Customer:** Home, Places, Tours, My Bookings, Profile, Logout.
- **Manager:** Dashboard, My Tour Plans, Assigned Schedules, Participants (only for authorized schedules), Guide Profile, Places, Logout.
- **Admin:** Dashboard, User Management, Places Management, Tour Plans, Schedules/Guide Assignment, Participants, Profile, Logout.
- **Tourist Test Portal:** independent entry point; Customer authentication and customer-owned services only.

Do not make any navigation decision based on an untrusted client-supplied role. Derive role from the authenticated server response and treat it as a rendering hint only.

## Error behavior

- 401: clear session and request sign-in; no retry loop.
- 403: keep the current page safe, explain that the signed-in account lacks permission, and omit unauthorized actions on subsequent renders.
- 404: show not-found/removed state without exposing another Customer's booking.
- 409: show the server's business conflict and preserve the user's entered values when safe.

