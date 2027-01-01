# Sprint 1.5 — Customer Discovery Live Integration Report

**Test date:** 2026-12-20  
**Mode:** Controlled local live integration; read-only API requests  
**Overall result:** Partial pass. Customer session validation, Places, CORS, and API health
were verified live. Published tour/schedule details could not be exercised because the
Customer API returned no published tour records. One anonymous API request unexpectedly
returned HTTP 500 and is reported as a defect.

## 1. Test environment and safety

- Frontend: `http://localhost:8000`, rendered in the browser.
- API base: `http://localhost/webservice_TourMngmt_project/backend/public/api/v1`.
- Backend: local XAMPP Apache/PHP, using the project `backend/public` route and rewrite.
- Database: XAMPP MariaDB; the live health endpoint reported it available.
- The operator signed in through the browser using the already-authorized Customer test
  account. No credential or token was entered into chat or copied into the report.
- The `.env` file was present but was not opened or read.
- All API verification requests were GET, apart from the CORS OPTIONS preflight. No
  registration, booking, cancellation, profile update, logout, or database write was
  performed.
- Bearer authorization was used inside the browser for authenticated GET verification.
  The token was not returned by the browser checks, printed, or recorded.
- No screenshot was saved because the authenticated page included the user's display
  identity. Sanitized status/shape summaries and non-personal record IDs are used below.

## 2. Results summary

| Area | Result |
|---|---|
| Customer login | **Partially verified.** User confirmed signing in through the browser and the Customer session was active. The POST login response status was not captured; no second login attempt was made. |
| Current-session validation | **Live PASS.** `GET /users/me` returned HTTP 200 and a success envelope with `data.user`; server role was `Customer`. |
| Places list and filters | **Live PASS.** List and supported filters returned actual records. The browser displayed the results. |
| Place detail | **Live PASS.** IDs 1, 2, and 3 returned HTTP 200. The browser rendered place ID 2's returned detail fields. |
| Published tour list | **Live PASS, empty dataset.** HTTP 200, valid response envelope and pagination, zero items. |
| Tour details, itinerary, schedules | **Blocked by data.** No published tour IDs were returned; no ID was guessed. |
| Empty result and API error feedback | **Live PASS.** Empty tour list rendered correctly. A safe invalid-duration GET returned HTTP 400 and the browser displayed the server validation message. |
| CORS and health | **Live PASS.** Health returned HTTP 200 with database available. Frontend-origin preflight returned HTTP 204 and explicitly allowed `http://localhost:8000`. |
| Customer UI navigation | **Live PASS for the signed-in Customer.** Customer Home, Places, Tours, Bookings/Profile placeholders, and Logout navigation were visible. No Admin/Manager controls were present. |
| Unauthenticated access response | **Defect observed.** A no-token `GET /places` returned HTTP 500 rather than an expected authentication response. The request was not repeated. |

## 3. Endpoint evidence

Routes and roles below were cross-checked against `backend/routes/api.php`,
`backend/controllers/PlaceController.php`, `TourPlanController.php`,
`ScheduleController.php`, `UserController.php`, and the frontend discovery/API modules.
No token or personal fields are included.

| Method and route | Authentication / role | HTTP result and response evidence | Frontend result |
|---|---|---|---|
| `GET /health` | None | **200**; success envelope, API version `v1`, `data.database.available: true`. | Not a discovery page. |
| `OPTIONS /places` | CORS preflight from `http://localhost:8000` | **204**; `Access-Control-Allow-Origin: http://localhost:8000`; allowed methods included GET and allowed headers included Authorization. | Frontend origin can make authorized API requests. |
| `POST /auth/login` | Customer credentials | User confirmed manual sign-in in the browser; the exact HTTP response status was not captured. No repeat request was made. | Active Customer session displayed. Login response is not independently status-verified. |
| `GET /users/me` | Bearer token; authenticated account | **200**, success envelope, `data.user` present; role `Customer`. User object contained the expected public profile fields. | The current session was active. This direct read validated the session; no token was exposed. |
| `GET /places?page=1&limit=100` | Bearer token; backend accepts authenticated roles | **200**, success envelope; `data.items` and `data.pagination`; total 3, IDs **1, 2, 3**. | Places page displayed the returned records. |
| `GET /places?country=Ethiopia&page=1&limit=100` | Bearer token | **200**, total 3; IDs **1, 2, 3**. | Country filter is supported by the live API. |
| `GET /places?city=Bahir%20Dar&page=1&limit=100` | Bearer token | **200**, total 1; ID **2**. | City filter is supported by the live API. |
| `GET /places?category=Nature&page=1&limit=100` | Bearer token | **200**, total 1; ID **2**. | Category filter is supported by the live API. |
| `GET /places?keyword=Churches&page=1&limit=100` | Bearer token | **200**, total 1; ID **1**. | Keyword search is supported by the live API. |
| `GET /places?country=Ethiopia&city=Bahir%20Dar&category=Nature&keyword=Lake&page=1&limit=12` | Bearer token | **200**, one matching record, ID **2**. | Browser Places page displayed one matching result with the filters populated. |
| `GET /places/{id}` for IDs 1, 2, 3 | Bearer token | **200** for each; success envelope with `data.place`. | Place ID 2 detail page rendered returned location, category, and description fields. |
| `GET /tour-plans?page=1&limit=100` | Bearer token; Customer results are Published-only on the backend | **200**, success envelope, pagination total **0**, `data.items: []`. | Published tours page showed its actual empty state. |
| `GET /tour-plans` with keyword, country, city, minimum/maximum price, duration, and departure-date filters | Bearer token | **200**, valid envelope and pagination; zero matching published items. | Browser page showed “No published tours matched these filters.” |
| `GET /tour-plans?duration=0` | Bearer token | **400**, error envelope with one structured error. Sanitized validation message: `Duration is invalid.` | Browser error state showed the server message and Retry control. |
| `GET /places` without Authorization | None | **500**, error envelope. Internal response details were suppressed. This is unexpected for an authenticated route and was not retried. | Request was made as a read-only authorization check; no frontend state changed. |
| `GET /tour-plans/{id}` | Bearer token; Customer can read Published plans only | **Not tested.** The list contained no plan IDs. | Blocked: no actual published plan to open. |
| `GET /tour-plans/{id}/schedules` | Bearer token; authenticated role | **Not tested.** No published plan ID was available. | Blocked: no actual upcoming schedule to display or select. |

## 4. Browser and UI checks

- The signed-in interface showed Customer-appropriate navigation: Home, Places, Tours,
  My Bookings, Profile, and Logout. Bookings and Profile remain Sprint 1 placeholders; no
  requests were made from them.
- The Places list rendered three returned records. Filtered browser navigation for country,
  city, category, and keyword rendered the single matching place (ID 2).
- The Place detail page for ID 2 rendered the API-returned place data.
- The Published tours page correctly rendered the empty result from the live API.
- A URL-driven invalid duration filter produced the API's HTTP 400 and displayed
  `Duration is invalid.` with a Retry control. No write operation was issued.
- Measured document width at 360 px and 1280 px; neither viewport had horizontal overflow.
- Customer-only frontend guards are present in `frontend/js/auth/guards.js`. The live
  browser confirmed Customer navigation, but a separate Manager/Admin account was not
  used to dynamically exercise non-Customer route denial.

## 5. Defect and limitations

1. **Anonymous `GET /places` returned HTTP 500.** The route source calls the authentication
   middleware, so an authentication response is expected. Health and authenticated Customer
   discovery requests succeeded at the time of this test. The exact internal error was not
   exposed, and no retry or backend investigation was attempted. This should be diagnosed
   separately before claiming unauthenticated access is handled correctly.
2. **No published tours were available to this Customer.** The list response had zero
   items. Tour-plan detail, ordered itinerary rendering, upcoming schedules, and schedule
   selection therefore remain live-unverified.
3. **Login status was not captured.** The user performed the sign-in in the browser and the
   subsequently validated Customer session returned HTTP 200 from `/users/me`; no login
   request was repeated to obtain a separate POST status.
4. **Role denial beyond Customer was not live-tested.** Non-Customer route guards and API
   role policies were source-inspected only. No other user's credentials were used.

## 6. Sprint 2 recommendations

- Investigate the anonymous `GET /places` HTTP 500 in a separately authorized backend
  diagnostic session. Preserve the current database and avoid logging credentials or tokens.
- In an approved test environment, provide at least one existing Published tour with an
  upcoming Scheduled session so details, itinerary, guide information, availability, and
  schedule selection can be tested using real returned IDs. Do not create or alter records
  as part of this report.
- If login-status evidence is required, capture status-only network evidence during the
  user's next approved manual sign-in; do not capture request bodies or Authorization
  headers.
- Exercise non-Customer route denial with an approved test identity in a later controlled
  run. Keep backend authorization authoritative.
- Keep booking and cancellation out of this verification; neither was exercised or
  authorized by Sprint 1.5.

## 7. Data and credential confirmation

- No registration, booking, cancellation, profile update, logout, or other write request
  was sent by this verification.
- No schema, seed data, or existing database record was modified.
- No password or `.env` content was read, requested, or included in this report.
- The bearer value remained inside the browser during authenticated GET checks and was not
  returned, logged, or included in the report.
