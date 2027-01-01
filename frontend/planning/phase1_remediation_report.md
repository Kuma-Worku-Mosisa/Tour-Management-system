# Phase 1 Remediation Report

**Scope:** Remediation of audit findings F-01 and F-02, plus the requested focused regression tests  
**Result:** Both findings are addressed. The report does not constitute formal Phase 1 approval.

## Changed files

| File | Reason |
|---|---|
| `frontend/js/components/navigation.js` | Resolve candidate links with the browser URL parser and allow only credential-free HTTP(S) URLs whose origin matches the current page; reject protocol-relative and backslash-containing input. |
| `frontend/js/components/feedback.js` | Set `aria-busy="false"` whenever feedback replaces content, including success, error, warning, and info states. |
| `frontend/js/api/client.js` | Redact request bearer tokens and recognizable credentials in server error messages and structured error details while preserving non-sensitive server feedback. |
| `frontend/tests/api-client.test.js` | Add successful HTTP 200 coverage and credential-redaction coverage for bearer/basic credentials, passwords, tokens, URL user-info, and structured credential fields. |
| `frontend/tests/navigation.test.js` | Add Node regression tests for safe same-origin URLs and rejected cross-origin, protocol-relative, backslash, and unsafe-scheme inputs. |
| `frontend/tests/browser-regression.html` | Add a dependency-free browser test page for actual DOM and startup/layout checks. |
| `frontend/tests/browser-regression.js` | Add browser DOM tests for navigation and feedback, plus iframe-based checks for startup API requests and responsive overflow. |
| `frontend/README.md` | Document the expanded Node test command and browser regression page. |
| `frontend/planning/phase1_remediation_report.md` | Record remediation and verification results as requested. |

No other existing planning document was changed.

## F-01 — Navigation URL validation

**Before:** The validator relied on checking for explicit schemes and a `//` prefix. It accepted `/\attacker.example/path`; browser URL parsing resolved that value to `http://attacker.example/path`, outside the current origin.

**After:** `isSafeInternalHref()` resolves the candidate against the current page URL with `URL`, requires HTTP or HTTPS, rejects backslashes and protocol-relative URLs, rejects embedded credentials, and compares parsed origins. This avoids relying only on string-prefix checks while retaining normal relative, fragment, and same-origin HTTP(S) navigation.

**Regression coverage:** Node tests cover relative paths, parent-relative paths, fragments, and same-origin absolute HTTP(S) links as accepted cases. Cross-origin, protocol-relative, backslash-based, `javascript:`, `data:`, and `mailto:` examples are rejected. Browser DOM checks additionally verify a normal navigation link renders and unsafe examples cause `renderNavigation()` to reject them.

## F-02 — Feedback busy state

**Before:** `renderLoading()` set `aria-busy="true"`, but `renderFeedback()` replaced its content without clearing that attribute. A loading-to-success or loading-to-error transition could leave the region incorrectly marked busy.

**After:** `renderFeedback()` resets `aria-busy` to `"false"` before replacing content. The existing empty-state reset remains in place. Loading still sets it to `"true"`.

**Regression coverage:** Browser DOM checks verify loading sets busy, success clears it, error clears it while retaining `role="alert"`, and empty state clears it. The transitions use actual browser DOM elements.

## Additional focused tests

- Successful HTTP 200 response handling.
- Credential filtering in client-visible errors: preserves the meaningful “Booking rejected” message while redacting the request bearer token, Basic credentials, password/token assignments, URL user-info, and structured fields such as `refresh_token`.
- Browser startup request monitoring: loads the application in an iframe and checks resource entries for `/api/v1` requests.
- Responsive overflow checks at 360px and 1440px.

## Verification results

### Node tests

Command:

```powershell
node --experimental-default-type=module --test frontend/tests/api-client.test.js frontend/tests/session.test.js frontend/tests/navigation.test.js
```

**Result: 16 passed, 0 failed.**

### Browser regression checks

Opened `frontend/tests/browser-regression.html` from the local static server.

**Result: 6/6 passed:**

1. Same-origin navigation renders safely.
2. Cross-origin, protocol-relative, backslash, and unsafe-scheme navigation is rejected.
3. Success feedback clears a preceding loading state.
4. Error feedback clears a preceding loading state.
5. Empty state clears a preceding loading state.
6. Startup makes no API requests and the application shell has no overflow at 360px or 1440px.

Independent browser recheck measured:

- 360px viewport: document and body widths were 345px; no horizontal overflow.
- 1440px viewport: document and body widths were 1440px; no horizontal overflow.
- Initial keyboard Tab focus landed on “Skip to main content” with a solid visible focus outline.
- No request URL containing `/api/v1` was observed during startup.

The browser checks used a local static server only. No backend endpoint was contacted.

## Remaining risks and limits

- No live backend integration, deployment configuration, CORS behavior, or server error contract was tested.
- Credential redaction covers the request token and common credential representations/field names. It cannot reliably identify every possible secret embedded in arbitrary, opaque server prose; backend responses must still avoid returning secrets.
- The browser checks are focused regression tests, not a full WCAG or cross-browser audit.
- Authentication, logout UI, feature pages, and booking journeys remain outside Phase 1 remediation.

## Scope confirmation

- No backend source, routes, configuration, API contracts, database schema, database records, or seed data were changed.
- No dependencies or frameworks were added.
- The SRS, its amendment, and the eight existing planning documents were not modified.
- Phase 2 was not started.
- This remediation report does not declare Phase 1 formally approved; review and approval remain with the user.
