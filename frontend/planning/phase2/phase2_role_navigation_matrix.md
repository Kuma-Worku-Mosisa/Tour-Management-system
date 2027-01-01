# Phase 2 Role-Aware Navigation Matrix

**Status:** Navigation design only. Visible links and client guards are not authorization controls.

## 1. Role source and rules

- The only supported authenticated roles are `Admin`, `Manager`, and `Customer`.
- Use `data.user.role` from a validated login response and, if explicitly refreshed, the authenticated `/users/me` response.
- Never infer role from URL/query parameters, a registration form role value, or locally persisted data.
- Backend middleware and role/ownership rules remain authoritative. A direct URL or crafted request must still be rejected server-side.
- Public registration exposes tourist/Customer and guide/Manager flows only. Do not expose Admin self-registration.
- Current backend requires authentication for live places, tour-plan, and schedule read routes; anonymous home content must not imply that these API-backed pages are public.

## 2. Navigation visibility

| Navigation item / capability | Guest / unauthenticated | Customer (Tourist) | Manager (Tour Guide) | Admin | Backend boundary |
|---|---:|---:|---:|---:|---|
| Home and sign-in | Yes | Yes | Yes | Yes | Public shell. |
| Tourist registration | Yes | No (may use account management routes as designed) | No | No | Creates Customer; success does not authenticate. |
| Guide/Manager registration | Yes | No | No | No | Creates Manager with professional fields; no public Admin creation. |
| Places and tour-plan browsing/detail | Sign-in prompt; no live API request | Yes | Yes | Yes | Current list/detail routes require authentication; Customer receives Published plans only. |
| My bookings and booking actions | No | Yes | No | No | Booking API is Customer-only and owner-scoped. |
| Own profile | No | Yes | Yes | Yes | `/users/me`; no role editing. |
| Manager dashboard and own tour plans | No | No | Yes | No Manager-specific menu | Manager creates/updates only plans owned by that Manager. Admin plan management is separate. |
| Assigned schedules | No | No | Yes | No Manager-specific menu | `/guides/me/schedules`; assignment comes from backend response. |
| Participants for owned-plan/assigned schedule | No | No | Yes, only if backend scope allows | Yes, any schedule | Manager owner OR assigned; Admin any. No unrelated Manager access. |
| Guide professional profile | No | Yes | Yes | Yes | `/guides/{id}` requires authentication; show only returned approved professional information. |
| Admin dashboard/user management | No | No | No | Yes | Admin-only endpoints for search/role/status. |
| Places management | No | No | No | Yes | Admin-only. |
| Any-plan / schedule administration and guide assignment | No | No | No | Yes | Admin-only; source restrictions and conflicts remain server-owned. |
| Logout | No | Yes | Yes | Yes | Attempt server revocation, clear local session regardless of network outcome. |

This table describes navigation/affordances, not a change to the API permission model. The exact menu labels and responsive layout remain an implementation detail for later review.

## 3. Route access and feedback

| Condition | Navigation behavior | Request behavior |
|---|---|---|
| No in-memory session | Show guest menu and login/registration entry points; do not show role actions. | Do not send protected requests. Registration/login are public. |
| Valid in-memory session | Show role-specific menu; use the signed-in role only as a rendering hint. | Send token in `Authorization: Bearer` through the existing API client. |
| HTTP 401 | Clear session, replace protected navigation with guest navigation, offer login. | Do not retry automatically. |
| HTTP 403 | Keep session; show access-denied feedback and remove/hide the denied action on subsequent render. | Do not treat frontend visibility as proof of permission. |
| HTTP 404 | Show missing/unavailable state without exposing another Customer's record. | Do not convert to empty success. |
| HTTP 409 | Preserve safe form values and show server conflict feedback. | No blind retry or bypass. |
| Network/5xx | Keep/clear session according to the operation; show recoverable, non-sensitive feedback. | Do not fabricate success or empty records. |

## 4. Session and role changes

The store is memory-only. On a full refresh, the menu returns to the guest state and the user signs in again. If a user role/status changes on the server while a document remains open, stale navigation may remain temporarily; backend 401/403 is authoritative. A future refresh of current-user information may update the view only after contract and behavior are verified.

## 5. Specific prohibitions

- Never offer Manager controls for another Manager's plans or unrelated schedules.
- Never show Admin booking or tourist booking-cancellation controls; the SRS/backend grants no such administrative booking permission.
- Never expose private user fields, passwords, password hashes, bearer tokens, or arbitrary backend response fields in navigation.
- Never send a protected API request before successful login, and never auto-login after registration.
