# Frontend Architecture Plan

**Status:** Phase 1 frontend foundation and Sprint 1 Customer discovery pages are implemented. Discovery uses source-inspected API contracts through the existing API client; runtime integration remains unverified.  
**Authority:** Group 9 Tour Management Revised SRS v1.5, especially Sections 2.5, 3.3, 3.4 and the revision addendum (pp. 12, 18–21, 34–38).

**Source of truth:** The original approved SRS remains authoritative for all requirements not changed by this approved amendment. The approved NFR-USA-01 amendment supersedes only the specific passages identified in the amendment. All other requirements, identifiers, permissions, API contracts, and technical constraints remain unchanged. Instructor approval is confirmed in the user's instruction; the approval date and separate evidence reference were not supplied and require confirmation.

## 1. Constraints and boundaries

- Implement the client as HTML5, CSS and vanilla JavaScript modules. Do not add a frontend framework, bundler requirement, package dependency or build step without explicit instructor approval.
- Keep the client in `frontend/`, separate from the existing PHP API. The browser communicates only with JSON REST endpoints over HTTP/HTTPS; it never accesses MariaDB. The API path is supplied by one deployment-configured base URL, not assumed to be mounted at the web-server root.
- Treat the PHP API and its server-side consumer gateway as the authority for authentication, validation, authorization, booking rules and provider calls. Client checks improve feedback but do not replace server checks.
- Do not change backend source, schema, seed/demo data or historical records during frontend development. Any later backend remediation or configuration change requires its own authorization.
- Keep the Tourist Test Portal as a separate page/application entry point, not just another role view. Both frontends call the Group 9 server only.
- Do not invent provider endpoints, payloads, response fields, credentials, or booking semantics. Provider-specific work is blocked until FR-CON-09 contracts are agreed and documented.

## 2. Proposed directory layout

```text
project-root/
  backend/                         # Existing PHP REST API; out of frontend scope
  database/                        # Existing schema/data; out of frontend scope
  frontend/
    index.html                     # Customer/public-facing application shell
    tourist-portal/
      index.html                   # Separate FR-TST portal
    assets/
      css/
        tokens.css
        base.css
        layout.css
        components.css
        pages.css
      js/
        app.js
        api/
          client.js
          auth-api.js
          users-api.js
          places-api.js
          tours-api.js
          schedules-api.js
          bookings-api.js
          participants-api.js
          external-api.js          # Only after server gateway/contracts exist
        auth/
          session.js
          guards.js
        components/
          navigation.js
          form-feedback.js
          loading-state.js
          empty-state.js
          pagination.js
          confirmation-dialog.js
        customer/
        manager/
        admin/
        tourist-portal/
        pages/
        utils/
    planning/                       # This phase's planning documents only
```

The shared shell, CSS foundation, API client, session store, navigation, and feedback helpers exist under `frontend/`. Sprint 1 adds `js/api/discovery.js`, `js/pages/discovery.js`, and `assets/css/pages.css` for Customer places, published tours, details, and read-only schedule selection. Other proposed feature directories remain unimplemented. Sprint 1 UI tests use mocked responses; they do not establish live API availability.

## 3. Runtime and module responsibilities

### HTML entry points and page composition

- `index.html` hosts the main Group 9 interface. Keep public-facing home content separate from authenticated data panels.
- `tourist-portal/index.html` is a distinct, clearly branded test portal with its own sign-up/login/logout, search, booking actions, history and operation feedback.
- Use semantic landmarks and native forms/controls. Page modules render only the relevant role navigation and actions.

### API client

`api/client.js` is the only low-level network boundary. Planned responsibilities:

1. Read one required deployment configuration value, `API_BASE_URL`, containing the actual API origin and deployment path, including `/api/v1`. No host, root path, or default URL is prescribed here. If it is absent or invalid, report a configuration error rather than silently falling back to the web-server root. Keep this value and all URL joining inside `api/client.js`; feature modules pass route suffixes derived from the route table, and the client joins them without discarding the configured deployment prefix.
2. Send/receive UTF-8 JSON and attach `Authorization: Bearer <token>` only to protected requests.
3. Parse and validate the standard `{ status, message, data, errors }` envelope; retain the HTTP status separately from the body.
4. Handle 200/201 as success; surface structured 400/409 errors; handle a token-matched 401 by clearing the active session and presenting sign-in; handle 403 as an authorization denial; show a not-found state for 404; and show a generic recoverable service error for 500/network failures. Do not convert an error into a success-shaped empty result.
5. Add `page` and `limit` only to endpoints whose actual contract supports them. Do not assume every collection is paginated simply because FR-WS-05 requires it.
6. Avoid logging credentials, passwords, bearer tokens or participant contact details to the browser console.

Feature API modules encode only source-verified method/path/query/body shapes from `backend/routes/api.php`, controllers and services. They do not duplicate arbitrary request/response field guesses in UI components. A confirmed backend contract change must update the mapping and client together.

### Registration and session start

The inspected `POST /auth/register` response contains the created user but no access token. The required client sequence is: submit registration; display the server-confirmed result; direct the user to login; submit login; receive the token from `POST /auth/login`; then establish the in-memory authenticated session. Do not automatically log in after registration unless the backend contract is separately changed and verified.

### Session and authorization UX

- Represent the one authenticated user and one role (`Admin`, `Manager`, `Customer`) from the server response.
- The approved Phase 2B implementation keeps the active token in memory and persists only a minimal versioned record in `sessionStorage` for same-tab refresh. Treat the record as untrusted and revalidate it through the existing `GET /users/me` route before rendering authenticated state. Never place tokens in URLs or use `localStorage`; `sessionStorage` remains readable by same-origin JavaScript and carries the accepted XSS risk.
- Login/register are public API operations; registration is followed by a separate login because it does not return a token. Other route calls follow the backend's observed authentication requirement. On 401, show a clear re-authentication path. On 403, explain that the signed-in role is not permitted and do not render a fake successful state.
- Frontend route guards and hidden controls are usability measures only. Backend authorization remains mandatory.

### Rendering and interaction states

Reusable components provide loading, empty, success, validation, structured API error, network error and confirmation states. Lists preserve their current filters when moving between supported pages. Destructive plan/place/schedule actions require confirmation; booking cancellation also displays the 24-hour rule and server conflict response.

For unavailable APIs during isolated UI development, any fixture must be visibly labelled **Mock data — not connected to the Group 9 backend**. No fixture is presented as current inventory or booking data.

## 4. Data flows

1. User submits a native form; client validates only for immediate feedback.
2. A feature module sends the documented JSON request through the centralized client.
3. The server validates token, role, ownership and business constraints; for external services, it must call the provider via its gateway/adapter.
4. The client interprets HTTP status plus the envelope, renders the returned `data`, and exposes `message`/`errors` without exposing internal exception details.
5. Booking and external booking history are read from their owner-scoped Group 9 endpoints; never infer or construct a success locally.

The external flow is not currently implementable end-to-end: no `/external/*` route/controller/adapter is wired in `backend/routes/api.php`; `backend/config/providers.php` names mock adapters/configuration only. Do not create a browser-to-provider path as a workaround.

## 5. Deployment and integration

- Set `API_BASE_URL` to the actual API base, including any deployment prefix and `/api/v1`. Do not assume the API is reachable at the web-server root or assign a sample host/path in frontend code or documentation.
- Prefer same-origin static hosting with a reverse proxy that maps the configured API path to the PHP API entry point and preserves or correctly rewrites the `/api/v1` route expected by the PHP router. Verify this mapping in the target web-server configuration; the frontend must not guess it.
- If the frontend and API are on different origins, configure and verify the actual frontend origin in backend CORS settings before integration. No origin is selected here.
- Current `backend/config/app.php` defaults CORS to localhost origins. A remote frontend origin is not confirmed as allowed. Do not change it during this planning phase.
- The project API entry point is `backend/public/index.php`; deployment must expose the intended public directory only. Existing audit documentation records prior Apache document-root and configuration findings and subsequent authorized mitigations; verify the current deployment boundary before release.
- Keep frontend assets entirely outside the PHP public tree unless deployment explicitly serves both applications while preserving directory isolation.
- No package installation, frontend initialization, code generation or database access is part of this phase.

## 6. Architecture decisions requiring approval before implementation

1. The actual deployment path and `API_BASE_URL`, and whether frontend/API hosting uses a same-origin reverse proxy or a separately approved CORS origin.
2. The same-tab `sessionStorage` decision is approved for Phase 2B; do not extend it to browser-restart or cross-tab persistence without separate approval.
3. Whether a distinct public browsing experience is expected despite all current place/tour list routes requiring authentication.
4. Provider contracts and assignments (the Hotel provider group remains disputed in the SRS).

