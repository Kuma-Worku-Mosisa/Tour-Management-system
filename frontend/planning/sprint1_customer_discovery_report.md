# Sprint 1 — Customer Tourism Discovery Report

**Status:** Implemented and mock-tested; submitted for review.  
**Live integration:** Not verified. Backend routes and response shapes were inspected in
source, but no live API, authentication, or database request was made.

## 1. Implemented pages and behavior

- **Customer Home:** Uses the currently server-validated Customer identity, offers place and
  published-tour search entry points, and provides navigation to Places, Tours, My Bookings,
  Profile, and Logout.
- **Places:** Authenticated search/list with supported keyword, country, city, and category
  filters; server pagination; loading, empty, error, retry, and returned-image fallback
  states.
- **Place details:** Displays the returned place fields and handles request failures without
  fabricated data.
- **Published tours:** Customer search supports keyword, country, city, minimum/maximum
  price, duration, and departure date range. Customer requests do not send a `status`
  parameter; the backend role filter is authoritative and the frontend also fails closed
  if a non-Published plan is returned.
- **Tour details:** Displays returned itinerary places in order, itinerary/description,
  duration, status, plan price/currency, and professional information returned for the
  plan owner. Upcoming schedules display returned meeting point, start time, availability,
  and assigned guide name.
- **Schedule selection:** Customers can select an available schedule for review. The page
  explicitly says booking submission is not included; it sends no booking request.
- **My Bookings and Profile:** Navigation targets are informational placeholders reserved
  for later work. No booking or profile operation is implemented.
- Customer-only frontend guards protect discovery routes; backend authentication and role
  enforcement remain authoritative. Admin/Manager permissions were not changed.

## 2. Endpoint contract verification

Contracts below were checked against `backend/routes/api.php`, the corresponding
controllers/repositories, and the existing API mapping. These are **source-inspected
contracts**, not fresh runtime verification. All requests use the existing centralized
client, configured `API_BASE_URL`, JSON envelope handling, and bearer header; the bearer
token is never put in an API URL.

| UI operation | Method and route | Authentication / role | Supported request data | Source-observed response |
|---|---|---|---|---|
| Place search/list | `GET /places` | Bearer token; any authenticated role. Sprint UI exposes this to Customer. | `page`, `limit`, `country`, `city`, `category`, `keyword` | `data.items`, `data.pagination` |
| Place details | `GET /places/{id}` | Bearer token; any authenticated role. Sprint UI exposes this to Customer. | Positive place ID in path | `data.place` |
| Published tour search | `GET /tour-plans` | Bearer token; Customer results are Published-only on the server. | `page`, `limit`, `keyword`, `country`, `city`, `min_price`, `max_price`, `duration`, `departure_from`, `departure_to`. No Customer `status` filter is sent. | `data.items`, `data.pagination` |
| Tour details | `GET /tour-plans/{id}` | Bearer token; Customer can retrieve Published plans only. | Positive plan ID in path | `data.tour_plan`, including ordered places and plan-owner guide/profile fields when returned |
| Upcoming schedules | `GET /tour-plans/{id}/schedules` | Bearer token; authenticated role. Sprint UI exposes this to Customer. | Positive plan ID in path; no pagination parameters are supported. | `data.schedules`; source repository returns upcoming Scheduled rows with assigned `guide_name`; available seats are computed by the controller. |

The plan owner and assigned schedule guide are displayed separately: owner information comes
from the tour-plan detail response, while the schedule's assigned name comes from the
schedule-list response. The price is labelled **Tour plan price**; no per-person price
semantics are assumed.

**Operational status remains unverified.** The local API base URL was already configured in
`index.html`; it was not changed. The configured origin/path, Apache routing, CORS, HTTPS,
database availability, and live endpoint behavior were not tested. No external provider
route or browser-to-provider call was introduced.

## 3. Changed and created files

### Created

| File | Reason |
|---|---|
| [discovery.js](../js/api/discovery.js) | Adds source-contract wrappers and response validation for place, tour, and schedule read endpoints using the existing API client. |
| [discovery.js](../js/pages/discovery.js) | Renders Customer Home, search/list/detail views, loading/empty/error/retry states, schedule selection, and out-of-sprint navigation notices. |
| [pages.css](../assets/css/pages.css) | Adds responsive discovery, search, itinerary, detail, and schedule-selection styles. |
| [discovery-api.test.js](../tests/discovery-api.test.js) | Tests request method/path/query/token construction, Published-only enforcement, response validation, and unsupported/malformed data. |
| [sprint1-browser.html](../tests/sprint1-browser.html) | Provides a browser fixture with a synthetic Customer session and mocked API base. |
| [sprint1-browser.js](../tests/sprint1-browser.js) | Mocks all API responses for browser checks and records request method/path/query without retaining the synthetic bearer value. |
| [sprint1_customer_discovery_report.md](./sprint1_customer_discovery_report.md) | Records implementation, evidence, traceability, and limitations. |

### Modified

| File | Reason |
|---|---|
| [index.html](../index.html) | Loads the discovery page stylesheet. |
| [app.js](../js/app.js) | Wires Customer navigation, guarded discovery routes, search filters, details, and 401 return-to-Home behavior into the existing application shell. |
| [guards.js](../js/auth/guards.js) | Adds route parsing and Customer-only UI guards for discovery and the two informational placeholders. |
| [guards.test.js](../tests/guards.test.js) | Covers guest, Customer, and non-Customer route behavior. |
| [README.md](../README.md) | Documents Sprint 1 scope, runtime-verification limits, and the new mock tests/fixture. |
| [frontend_page_inventory.md](./frontend_page_inventory.md) | Updates page implementation and runtime-readiness status. |
| [frontend_architecture.md](./frontend_architecture.md) | Updates current discovery/session architecture and source-vs-runtime status. |
| [frontend_design_system.md](./frontend_design_system.md) | Updates design implementation status. |
| [backend_api_mapping.md](./backend_api_mapping.md) | Records that limited discovery UI is wired to inspected source contracts but remains runtime-unverified. |
| [role_permission_ui_matrix.md](./role_permission_ui_matrix.md) | Clarifies that this sprint's Customer-only UI scope does not change Admin/Manager backend permissions. |
| [srs_frontend_traceability_matrix.md](./srs_frontend_traceability_matrix.md) | Updates the affected discovery requirement status and verification boundaries. |

No backend PHP, database schema/data, seed, demo-account, API configuration, or dependency
manifest was modified. No package was installed and no framework was introduced.

## 4. Reused components and API behavior

- Reused the existing `createApiClient`, `createSessionStore`, auth/session restoration,
  navigation renderer, feedback helpers, CSS tokens, and page shell.
- The new API module does not create another HTTP client. It validates list/detail fields
  and pagination; rejects malformed records and unavailable schedule states; and refuses to
  return non-Published tours to Customer views.
- Rendering uses DOM nodes and `textContent`, not API-derived HTML. Returned image URLs are
  used only when their scheme is HTTP(S), they contain no embedded credentials, and their
  query has no recognized sensitive key; image requests use `no-referrer`.
- Places and tour-plan lists send `page`/`limit` only where supported. The schedule endpoint
  does not support pagination, so no pagination query is added there.

## 5. Tests and results

### Automated Node tests

Executed from `frontend/`:

```powershell
node --experimental-default-type=module --test tests\api-client.test.js tests\auth-api.test.js tests\auth-validation.test.js tests\session.test.js tests\navigation.test.js tests\guards.test.js tests\discovery-api.test.js
```

**Result:** 49 passed, 0 failed, 0 skipped. The suite uses stubbed Fetch responses; it
includes existing API/auth/session coverage and new discovery API/route tests. It does not
call the live backend or database.

### JavaScript syntax checks

Executed from `frontend/`:

```powershell
node --experimental-default-type=module --check js\app.js
node --experimental-default-type=module --check js\auth\guards.js
node --experimental-default-type=module --check js\api\discovery.js
node --experimental-default-type=module --check js\pages\discovery.js
node --experimental-default-type=module --check tests\guards.test.js
node --experimental-default-type=module --check tests\discovery-api.test.js
node --experimental-default-type=module --check tests\sprint1-browser.js
```

**Result:** All seven checks passed.

### Mocked browser checks

Opened `tests/sprint1-browser.html` through a temporary local static server. The fixture
replaces Fetch before importing the application; browser requests were limited to mocked
GET routes and included no booking/write request.

- Customer session restoration revalidated a protected deep link through mocked
  `GET /users/me`.
- Place search, pagination, place detail, tour search/detail, distinct plan-owner versus
  assigned-guide labels, schedule selection, and out-of-sprint navigation passed.
- Empty results, a mocked HTTP 500 error, and explicit retry/recovery passed.
- No horizontal overflow was measured at **360 px**, **768 px**, or **1440 px**.

These are mocked browser results, not live API integration. They do not prove production
accessibility conformance or actual backend availability.

## 6. Responsive and accessibility results

The mocked browser viewport check found no document/body horizontal overflow at mobile
360 px, tablet 768 px, or desktop 1440 px. Search controls have associated labels; keyboard
focus styling comes from the existing foundation; loading/empty/success/error messages use
the existing live-region feedback helpers; schedule selection uses a labelled fieldset and
radio controls.

No screen-reader certification, color-contrast audit, or physical-device test was performed.

## 7. Requirement traceability

| Requirement / page | Implementation | Verification |
|---|---|---|
| PUB-01 Customer Home; Customer role identity | `js/app.js`, `js/pages/discovery.js` | Mocked browser Customer restore/Home/navigation check; route guard tests. |
| FR-PLC-01 / PLC-01 list and pagination | `js/api/discovery.js`, `js/pages/discovery.js` | Discovery API query/response tests; mocked browser search and next/previous page checks. |
| FR-PLC-02 country/city/category filters | Places filter form and API query allowlist | API query test verifies supported filters; browser search uses mocked response. |
| FR-PLC-03 keyword search | Home entry and Places search | API test and mocked browser search. |
| FR-PLC-04 / PLC-02 place details | `GET /places/{id}` | API route/shape test and mocked browser detail check. Live 404 behavior remains unverified. |
| FR-TPL-07 / TPL-01 Customer published-tour filters | Tour filter form; `GET /tour-plans`; client rejects non-Published data | API query and Draft-rejection tests; mocked browser tour search. Backend role filtering remains authoritative. |
| FR-TPL-06 / TPL-02 tour details and itinerary | Tour detail API + ordered places + plan-owner fields | API response test and mocked browser detail check. |
| FR-SCH-05 schedule/availability display | `GET /tour-plans/{id}/schedules`; read-only radio selection | API schedule-shape/status test and mocked browser selection check. Endpoint has no pagination. |
| FR-USR-01/02 role-aware access | Customer-only route guards; server-validated session; API remains authorization authority | Route tests for guest, Customer, and Manager; mocked browser Customer flow. Admin/Manager feature pages are out of scope. |
| FR-WS-02/03 methods, statuses, common envelope | Existing API client reused | Existing API-client tests plus discovery API request-contract tests. |
| FR-WS-05 pagination | Supported Places and tour-plan list pagination only | Request and browser pagination checks. Schedule list has no server pagination; this known API gap is not worked around. |
| EIR-UI-03 / responsive/accessibility | Responsive CSS and semantic controls/states | Mocked viewport checks and accessibility-structure inspection; full WCAG verification remains outstanding. |
| NFR-USA-01 five-action booking journey | No booking flow in this sprint | **Not implemented / not verified**, as booking submission and outcome are explicitly excluded. |

The updated [SRS traceability matrix](./srs_frontend_traceability_matrix.md) records the
same implementation and evidence boundaries. No traceability claim is made for requirements
outside Sprint 1.

## 8. Blockers, defects, and remaining verification

1. **Live endpoints are not verified.** The routes and contracts exist in inspected source,
   but runtime availability, authentication, CORS, HTTPS, deployment path, and actual data
   behavior need a separately approved live integration check.
2. **Customer authentication is required.** Anonymous place/tour browsing is not supported
   by the inspected routes. This UI does not bypass authentication.
3. **Schedule endpoint pagination is absent.** The UI displays only the source-returned
   upcoming schedules and does not claim to resolve the broader FR-WS-05 backend gap.
4. **My Bookings and Profile remain placeholders.** Their navigation entries do not call
   APIs or perform operations.
5. **No booking action exists.** Schedule selection does not submit a booking; NFR-USA-01
   acceptance remains for a later authorized phase.
6. **Accessibility verification is partial.** Responsive overflow and semantic/live-region
   checks were performed, but WCAG contrast and assistive-technology testing remain open.

## 9. Recommendation for Sprint 2

Before expanding to booking or profile work, first verify the discovery endpoints in an
approved isolated/live environment with a dedicated Customer account and confirm deployed
API path, CORS, and HTTPS behavior. Then authorize the next feature scope separately.
Booking work must implement and measure the approved NFR-USA-01 journey; it is not part of
this Sprint 1 delivery.
