# Backend Database Connection Verification

## Result

**Database connection verification failed.** The root `.env` file exists and all five
required variables were loaded by the existing database configuration, but PDO authentication
was rejected. The health endpoint returned HTTP 500. No database account, record, schema,
seed data, or application business logic was changed.

## Environment and connection checks

| Check | Result |
|---|---|
| Root `.env` exists and is a file | PASS — contents were not displayed or included in output |
| `DB_HOST` loaded and non-empty | PASS |
| `DB_PORT` loaded and non-empty | PASS |
| `DB_NAME` loaded and non-empty | PASS; matches `tour_management` |
| `DB_USER` loaded and non-empty | PASS; configured as a non-root application account |
| `DB_PASSWORD` loaded and non-empty | PASS — value was never printed or logged by the verification command |
| PDO connection using `backend/config/database.php` | **FAIL** |
| Database access | **FAIL / not established** |
| Required table access | **NOT TESTED** — no authenticated connection was available |

PDO returned SQLSTATE `HY000`, MariaDB driver code `1045` (authentication/access denied).
Exception text was suppressed to avoid disclosing configuration details. The configured
credentials were not changed or retried with another account. The database did not accept
the credentials provided by the current `.env` and configuration load.

The eleven required existing tables were not queried because table checks require an
authenticated PDO connection:
`users`, `guide_profiles`, `api_tokens`, `places`, `tour_plans`, `tour_plan_places`,
`schedules`, `bookings`, `partner_services`, `external_bookings`, and `api_logs`.
No schema or data changes were attempted.

## HTTP health check

The existing Apache listener on TCP port 80 was used. No service or process was started,
stopped, or terminated. The current XAMPP configuration passed `httpd.exe -t` with
`Syntax OK`.

Request:

```text
GET http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health
```

**Actual HTTP status: 500.** The local PHP CLI check independently returned the same PDO
authentication failure. Thus the backend is not currently verified healthy; the health
route did not establish database availability.

## Safe verification actions

- Confirmed `.env` presence without reading or printing its contents.
- Cleared the PHP process's inherited copies of the five DB variables, then required the
  existing `backend/config/database.php` so the root `.env` loader supplied the values.
- Printed only whether each variable was loaded, expected non-secret database/user matches,
  and the PDO SQLSTATE/driver code. No password or exception message was displayed.
- Attempted read-only connection identity and table-access checks. These could not run after
  PDO authentication failed.
- Made one HTTP GET to the requested health endpoint using the already-running Apache
  listener.

## Next step

Have the database owner verify the configured application account's password and grants for
`tour_management`, then update the ignored root `.env` through the approved secure method.
Do not use the root database account. After credentials are corrected, repeat the PDO
connection, read-only table access checks, and health request. No further action was taken.
