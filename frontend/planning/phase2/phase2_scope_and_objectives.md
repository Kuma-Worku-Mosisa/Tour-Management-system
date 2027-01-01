# Phase 2 Authentication and Authorization Planning

**Status:** Planning only; no Phase 2 application implementation is authorized by this document.  
**Project state:** Phase 1 is formally approved and closed per the current user authorization. Phase 2 planning is authorized; implementation requires a separate explicit approval.
**Planning verdict:** **CONDITIONALLY READY** for implementation review. The source contracts and plan are documented, but live API integration remains gated on a safe isolated runtime, verified deployment/CORS/HTTPS, production error mode, and clarification of `expires_at` timezone and response/storage drift.

Earlier Phase 1 audit/remediation reports and roadmap gates are preserved as historical records. The current user authorization establishes the present Phase 1/Phase 2 status; it does not authorize implementation.

## 1. Purpose

Define a source-grounded implementation plan for tourist/guide registration, login, logout, in-memory session lifecycle, and role-aware navigation. The plan uses the existing Group 9 PHP REST API and the existing centralized API client and session store. It does not create authentication pages or change application code.

## 2. Authority and source precedence

1. `Group_9_Tour_Management_Revised_SRS_v1.5_Fixed_Contents_and_Lists.pdf` is authoritative except for the specific requirement text superseded by the approved amendment.
2. `docs/Group_9_Tour_Management_SRS_Approved_NFR-USA-01_Amendment.pdf` is authoritative for its explicit NFR-USA-01, UC-02, UC-03, UC-07, UC-10, traceability, and acceptance-case clarifications.
3. The eight existing `frontend/planning/` documents and the Phase 1 audit/remediation reports provide the established frontend architecture and risks. They do not override the approved SRS or this task’s current phase authorization.
4. Actual route/controller/service/security source defines observed backend contracts. Source presence is not runtime verification.

## 3. In scope

- Inspect the registration, login, logout, current-user profile, token, password-hashing, middleware, role-check, response-envelope, and relevant schema source.
- Record exact source-observed request/response behavior and classify each requested endpoint.
- Design a frontend sequence that keeps registration separate from login.
- Plan safe in-memory session lifecycle, logout-on-network-failure UX, 401/403 handling, and role-specific navigation.
- Define unexecuted tests with traceability and explicit execution status.
- Identify runtime, deployment, security, and API-contract dependencies before future integration.

## 4. Out of scope for this planning task

- All frontend application changes, authentication pages, registration forms, route guards, API wrappers, and implementation tests in this current planning task.
- Backend, API route, configuration, SRS, or amendment changes.
- Database connections, test fixture creation, migration, seed, or record changes.
- Live API calls or execution of existing database-mutating authentication tests.
- Persistent token storage, cookies, or any alternative session mechanism.
- Phase 2 implementation or approval of backend/Phase 7 readiness.

## 5. Verified source baseline

- Router definitions expose `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/users/me`, and `PUT /api/v1/users/me`.
- Registration accepts tourist and guide/Manager flows and returns the created user with HTTP 201; it does not issue a token.
- Login returns a bearer token, `expires_at`, and user identity/role data. The implementation uses a 60-minute token lifetime.
- Logout authenticates the bearer token and revokes that token server-side.
- All five endpoints are **implemented in source but runtime-unverified in this planning task**.
- The existing session store is memory-only. Refreshing a document creates a new, empty store.
- The shared API client is the sole planned network boundary. No second client or token-storage mechanism is proposed.

## 6. Planning acceptance criteria

The Phase 2 plan is suitable for implementation review only when all ten documents agree on:

- The exact auth/profile API field names, roles, success/error envelopes, and source/runtime distinction.
- Registration result → separate login → in-memory session order.
- Local-session clearing on logout, including when server revocation cannot be confirmed.
- Backend-authoritative authentication and authorization; UI role checks are navigation/UX only.
- Memory-only token handling and its page-refresh consequence.
- Test cases as planned and not executed.
- Runtime/deployment, production error disclosure, and timezone/configuration risks as gates rather than assumed successes.

## 7. Approval boundary

These documents are a planning deliverable. They do not authorize any future code, API, database, or deployment change. Stop for user review after presenting the plan.
