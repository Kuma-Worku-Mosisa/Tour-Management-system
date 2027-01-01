# Phase 2A — Live Registration and Login Integration Report

**Review date:** 2026-12-19  
**Scope:** Tourist/Manager registration and login integration only. This report supplements
the earlier [Phase 2A implementation report](phase2a_implementation_report.md); it does not
authorize or implement Phase 2B.

## Executive result

The user reports that the actual frontend successfully loaded, submitted registration to the
live PHP API/MariaDB, created a test account, and then authenticated that account through the
login form. Those manual results are accepted as user-provided evidence for this report.
They were not replayed or independently witnessed here because doing so would create records
or tokens, which this task forbids.

**Recommendation:** Phase 2A may be formally closed for its registration-and-login UI scope,
provided the reviewer accepts the reported manual run as project evidence. This does not
certify every FR-AUTH behavior, logout/profile support, or broader backend acceptance.

## Evidence classification

| Evidence type | Result | Boundary |
|---|---|---|
| Mock-based automated tests | The existing report records 27 Node tests passing. The test implementations use stubbed Fetch/API responses. They verify request shapes, response handling, validation, feedback and in-memory session behavior, not live server/database effects. | Existing test report evidence; no mutating test was rerun for this review. |
| Mock-based browser tests | Existing Phase 2A report records 13/13 Phase 2A browser checks and 6/6 base browser regressions passing with stubbed responses. It also records Playwright route-stub checks. | Historical reported results, not live API calls and not rerun here. |
| Manual live integration | User reports the actual frontend loaded, registration succeeded against the real backend/database, and login authenticated the registered test account. | User-reported result; no screenshots, trace, request IDs, or test-account details were supplied. No credentials or tokens are included here. |
| Backend source verification | Existing backend and Phase 2A reports document the registration/login routes and implementation; current frontend API metadata points to the local `/api/v1` backend URL. | Source/contract review; source behavior is not equivalent to executing every authentication edge case. |
| Read-only runtime checks | The preceding backend verification recorded PDO access using the configured non-root application account, access to all eleven tables, health HTTP 200 with database available, and CORS preflight HTTP 204 for `http://localhost:8000`. | These checks did not create an account or token. They support availability/configuration but do not verify registration/login writes. |

The earlier implementation report correctly describes its own pre-integration verification
state. Its statements that the API URL was empty and that no live integration was claimed
are superseded for the current review by the configured frontend URL and the manual results
reported above.

## Live results reported

| User-reported check | Result |
|---|---|
| Frontend home page loaded | PASS |
| Registration page opened and submitted to real backend | PASS |
| Registration created a test account in MariaDB | PASS |
| Login page opened and submitted to real backend | PASS |
| Login authenticated the newly registered test account | PASS |

No claim is made here about which account type was registered, the returned token's contents,
or whether other login outcomes were exercised. The test account was not queried, altered,
or deleted as part of this review.

## Implementation and contract assessment

The existing frontend [API base URL](../../index.html) is configured as
`http://localhost/webservice_TourMngmt_project/backend/public/api/v1`, matching the stated
backend path. The frontend auth API sends the canonical Tourist or Manager registration
fields to `POST /auth/register` and email/password to `POST /auth/login`. Existing Node
tests cover those mock request/response contracts.

The backend routes and source were previously inspected against the SRS contracts. The live
success report is consistent with those existing endpoints. No backend code, database
schema, or database change is indicated as necessary for the tested registration/login
integration or the next frontend phase, assuming it continues to consume the existing API
contracts. This is limited to the currently tested scope and is not a blanket assessment for
future profile, logout, dashboard, or booking features.

## Remaining authentication behavior not established by the reported manual run

- Tourist versus Manager registration independently, including Manager professional profile
  persistence.
- Duplicate-email rejection and invalid-field/password responses from the live server.
- Generic failure behavior for wrong credentials and deactivated accounts.
- Five-consecutive-failure / 15-minute lockout and post-lockout recovery.
- Token lifetime at 60 minutes; token hashing at rest was source-reviewed, not queried.
- Successful use of the issued bearer token on a protected endpoint.
- Missing, invalid, expired, and revoked token responses.
- Logout immediately invalidating the current token.
- Profile read/update and password change; these are not part of this Phase 2A frontend scope.

The existing frontend deliberately has no logout or profile UI/API operation and keeps the
session in memory. Those omissions remain within the stated Phase 2A boundary and should not
be described as implemented.

## Test safety and changes

No registration, login, logout, profile, or other state-changing test was executed for this
report. The existing mock tests were inspected and not rerun. No account or token was
queried, changed, or removed. No backend source, frontend source, schema, seed data, or
database records were modified.

## Formal closure recommendation

**Recommend closing Phase 2A for its defined registration and login scope**, with the manual
successes recorded as user-reported live integration evidence and the limits above retained
in the project record. Do not treat this as verification of all FR-AUTH-05–08 edge cases or
of logout/profile features.

**Next frontend phase:** No backend or database modification is currently required merely to
continue frontend work against the existing registration/login contracts. Any future phase
that adds profile updates, logout, protected role features, or other APIs should first review
its own contracts and the unverified behaviors above. No Phase 2B work was started.
