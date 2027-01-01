# Phase 1 Frontend Foundation Audit

**Audit type:** Read-only technical audit  
**Scope:** Phase 1 frontend foundation and its stated requirements baseline  
**Verdict:** **CONDITIONAL PASS**

The foundation meets the core architecture and API-client design checks, and its documented unit tests pass. Browser checks also confirm the current shell has no horizontal overflow at the tested widths, has a visible keyboard focus indicator, and makes no API requests during initialization. Two component defects and several unverified areas remain; this is not a production-readiness or full frontend requirements approval.

## 1. Files inspected

### Phase 1 foundation

- `frontend/index.html`
- `frontend/README.md`
- `frontend/assets/css/tokens.css`
- `frontend/assets/css/base.css`
- `frontend/assets/css/layout.css`
- `frontend/assets/css/components.css`
- `frontend/js/app.js`
- `frontend/js/api/client.js`
- `frontend/js/auth/session.js`
- `frontend/js/components/feedback.js`
- `frontend/js/components/navigation.js`
- `frontend/tests/api-client.test.js`
- `frontend/tests/session.test.js`

### Requirements baseline and planning

- `Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf`
- `docs/Group_9_Tour_Management_SRS_Approved_NFR-USA-01_Amendment.pdf`
- All eight existing `frontend/planning/` documents: architecture, page inventory, design system, backend API mapping, role/permission UI matrix, SRS traceability matrix, implementation roadmap, and integration risks.

The audit also searched the frontend JavaScript for direct network APIs, browser storage, cookies, logging, HTML injection, and database/provider references. The only production-code `fetch` reference is the injectable default in the central API client; no direct database/provider access, browser storage, cookies, console logging, or `innerHTML` use was found.

## 2. Architecture compliance

**Compliant for the Phase 1 scope.**

- The application is a separate static frontend using HTML, CSS, ES modules, and vanilla JavaScript. No framework, package manifest, dependency installation, or build step is present.
- API configuration is centralized in the `api-base-url` metadata element in `frontend/index.html`; it is empty until a deployment value is explicitly configured.
- The frontend is served as its own directory. No browser-to-database connection exists.
- Phase 1 startup checks configuration and renders status only. It does not initialize an API request.
- The shell explicitly states that live listings and booking data are not displayed.

Relevant locations: `frontend/index.html:7,16-58`, `frontend/js/app.js:1-48`, `frontend/README.md:1-21`.

## 3. API client findings

**Design checks pass; live integration remains unverified and is not part of this foundation.**

- `frontend/js/api/client.js:23-52` requires an absolute HTTP/HTTPS URL, rejects credentials, query strings, and fragments, and requires a path ending in `/api/v1`.
- Base URL normalization retains any deployment prefix before `/api/v1`; route construction keeps requests under that configured API path (`frontend/js/api/client.js:102-130`).
- Bearer authorization is added to the request header, not the URL (`frontend/js/api/client.js:195-203`). Sensitive query-key names are rejected (`frontend/js/api/client.js:2,64-99`).
- The client parses the standard response envelope and returns structured API errors for invalid responses, non-success HTTP statuses, and network failures (`frontend/js/api/client.js:133-161,207-260`). It handles the required statuses 200, 201, 400, 401, 403, 404, 409, and 500; it also explicitly maps 405.
- The app supplies an unauthorized callback that clears the in-memory session (`frontend/js/app.js:7-9`).
- No feature module currently makes API requests or bypasses the central client. The only production `fetch` reference is the central client's injectable `globalThis.fetch` default (`frontend/js/api/client.js:164-166`).
- Browser network inspection on initialization showed requests only for the local HTML, CSS, and JavaScript assets; no API request was made.
- The configured base URL is currently blank and the backend was not contacted. Therefore, deployment routing, CORS, actual backend responses, endpoint contracts, and role enforcement were not independently verified in this audit.
- Server-provided `message` and `errors` fields are propagated into API errors (`frontend/js/api/client.js:247-260`). The client does not add the bearer token to its own error messages or logs, but secrecy of values echoed by a real backend response cannot be established without backend/runtime verification.

## 4. Session security findings

**In-memory session handling passes the static foundation checks; full authentication/logout behavior is not implemented.**

- Session state is held in a closure, validated, and returned as snapshots; the retained user object is limited to ID, full name, and role (`frontend/js/auth/session.js:1-55`).
- `clearSession()` removes in-memory state and notifies subscribers (`frontend/js/auth/session.js:58-66`); its behavior is covered by the session tests.
- No localStorage, sessionStorage, cookie, logging, or URL token-storage use was found in the frontend JavaScript.
- The API client places a supplied token in the `Authorization: Bearer` header. The API tests verify this and reject query keys named as token fields (`frontend/js/api/client.js:64-99,195-203`; `frontend/tests/api-client.test.js`).
- A login/logout user flow does not exist in Phase 1. The audit therefore confirms the session-store clear operation, not a complete logout UI or authenticated browser lifecycle.

## 5. Accessibility and responsive findings

### Verified

- The shell uses a skip link, header, main landmark, footer, a labeled primary navigation landmark, and live status regions (`frontend/index.html:16-58`).
- A browser check at 360px and 1440px found no horizontal overflow. At 360px, document width was 345px (within the 360px viewport); at 1440px, document width was 1440px.
- Keyboard Tab moved focus to “Skip to main content”; its computed `:focus-visible` outline was solid. The global focus rule is in `frontend/assets/css/base.css:42`.
- Responsive rules are present in `frontend/assets/css/components.css:112` and `frontend/assets/css/layout.css:77`.
- Reduced-motion preferences are respected (`frontend/assets/css/base.css:95-103`).

### Defects

1. **Medium — internal-link validation can accept a cross-origin backslash URL.**  
   `isSafeInternalHref()` rejects `//` and explicit URI schemes but does not normalize or resolve the URL against the current origin (`frontend/js/components/navigation.js:1-5`). A browser check passed `/\attacker.example/path` through `renderNavigation()` and resolved it to `http://attacker.example/path`. The current app supplies only a static `./index.html` navigation item (`frontend/js/app.js:15-19`), so no current user-controlled navigation path was found; the validator is unsafe if later given dynamic/untrusted items.

2. **Low — feedback can leave a region marked busy after loading ends.**  
   `renderLoading()` sets `aria-busy="true"` (`frontend/js/components/feedback.js:22-36`), but `renderFeedback()` replaces the loading content without resetting it (`frontend/js/components/feedback.js:3-20`). A browser check reproduced a loading-to-error transition where `aria-busy` remained `"true"`; the empty-state helper does reset it (`frontend/js/components/feedback.js:39-52`). Assistive technology may consequently receive an inaccurate busy state.

### Not yet applicable or not fully verified

- Phase 1 contains no registration, login, booking, or other forms; field labeling, validation announcements, and keyboard operation of those future workflows could not be assessed.
- This was a browser spot check, not a full WCAG audit. Screen-reader behavior, contrast across all states, zoom/reflow, and a broader browser/device matrix were not verified.
- The current navigation contains only a single Home item; mobile navigation behavior with realistic multi-item menus was not evaluated.

## 6. Tests

The exact command documented in `frontend/README.md:28` was run:

```powershell
node --experimental-default-type=module --test frontend/tests/api-client.test.js frontend/tests/session.test.js
```

**Actual result:** 10 tests passed, 0 failed, 0 skipped.

Coverage includes API base URL validation and prefix joining; bearer/JSON requests; selected invalid routes and sensitive query keys; HTTP error mapping; the 401 callback; malformed envelopes; network failures; session validation and snapshots; and session subscriber/clear behavior.

Missing test cases/evidence include:

- DOM tests for navigation URL safety (including backslash normalization), feedback transitions, and empty/loading state attributes.
- Automated responsive and keyboard-focus checks; current responsive results are manual browser observations.
- A successful HTTP 200 response test (the current successful-response test uses 201), and token-redaction coverage when a server-provided error message contains sensitive text. The required error statuses are covered by the current mapping test, but no single end-to-end status-matrix test exists.
- Browser-level verification of storage/cookie absence and full logout/authentication behavior. Static search and unit tests are not equivalent to testing implemented login/logout flows.
- Live integration and deployment tests against the verified API base URL, CORS setup, actual backend contracts, and authorization responses.

## 7. Defects and risks

| ID | Severity | Finding |
|---|---|---|
| F-01 | Medium | Navigation's internal-link validator accepts a backslash-based URL that the browser resolves to a different origin; currently latent because navigation items are static. |
| F-02 | Low | Feedback replacing a loading state leaves `aria-busy="true"` set. |
| R-01 | Medium | No live API configuration or runtime connection was tested; deployment, CORS, endpoint behavior, and server-side authorization remain unverified. |
| R-02 | Low | API error text may include backend-provided message/error values; no runtime evidence establishes that a backend will not echo secrets. |
| R-03 | Low | DOM/accessibility regression tests and full browser/accessibility verification are absent. |
| R-04 | Informational | Authentication, logout UI, feature pages, and booking journeys are intentionally not implemented in Phase 1 and must not be reported as completed. |

## 8. Missing verification evidence

- No live backend request was made; API integration was not tested.
- No deployment-specific API URL, reverse proxy, or CORS configuration was verified.
- No login/logout interface exists to audit end-to-end.
- No form-based pages or booking journey exist; the approved NFR-USA-01 acceptance scenarios are not implemented or passed.
- No formal accessibility audit or assistive-technology test was run.
- No Git worktree evidence was available because the workspace is not a Git repository.

## 9. Overall verdict

**CONDITIONAL PASS.** The Phase 1 foundation satisfies the scoped architecture and API-client checks, passes all 10 documented tests, and passes the limited browser checks for 360px/desktop overflow, initial keyboard focus, and absence of startup API calls. Resolve F-01 and F-02 and add focused DOM coverage before relying on these shared components for feature work. Backend connectivity, deployment, full accessibility, authentication, and booking requirements remain unverified or out of scope; this verdict does not authorize or approve Phase 2.

## 10. Change confirmation

This audit made **no source-file, test-file, existing planning-document, backend, configuration, or database changes**. The requested audit report is the only file created for this audit.
