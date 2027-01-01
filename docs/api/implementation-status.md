# 12. Known integration limitations

Confirm these constraints with Group 9 before planning an external integration. Cleaning the
documentation does not certify deployment readiness or production readiness.

1. **External gateway unavailable:** Hotel, restaurant, taxi, and external-tour gateway
   operations are not implemented. See [External consumer gateway](consumer-gateway.md).
2. **Some collections are not paginated:** `GET /users`,
   `GET /tour-plans/{id}/schedules`, and `GET /guides/me/schedules` return collections
   without pagination. Places, tour plans, bookings, and schedule participants support
   pagination.
3. **Booking cancellation conflict:** After a customer cancels and rebooks the same
   schedule, cancellation of the new booking can fail with `409`. Do not assume that
   cancel–rebook–cancel is supported.
4. **Deployment URL and CORS:** Group 9 must confirm the shared deployment base URL and
   the allowed browser origins. The localhost URL in this documentation is for local
   development only; it is not a shared deployment address.
5. **Combined profile/password update risk:** Updating profile fields and changing a
   password in one request can result in a partial update. Send profile changes and
   password changes as separate requests.
6. **Deployment timezone:** Schedule date/time interpretation depends on the deployed
   timezone. Agree on the timezone before creating schedules across groups.
7. **Plan departure date filters:** Use `YYYY-MM-DD` for `departure_from` and
   `departure_to`. Invalid date strings may not be rejected consistently.

For endpoint permissions, validation, and response details, see the
[endpoint reference](endpoints.md).
