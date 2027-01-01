# Phase 7 Independent Security Audit

## Scope

The review considered the Phase 7 PHP changes and their routes, authorization, prepared
queries, error handling, logging, Apache document-root mapping, and test harness. No
credential-guessing, directory traversal, sensitive-file HTTP request, or state-changing
security probe was performed.

The separate security-review agent reported no Phase 7 application vulnerability in the
changes it reviewed. The host configuration review below is additional evidence not covered
by that code-focused conclusion.

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | `C:\xampp\apache\conf\httpd.conf`; project junction; `backend/public/.htaccess`; [phase7_test_support.php](../../tests/phase7_test_support.php) | `httpd.conf:252-278`; `.htaccess:1-3`; `phase7_test_support.php:118-123` | The XAMPP document root is `C:/xampp/htdocs`; it follows the project junction, enables directory indexes and CGI, and grants all clients access. The project root contains `database`, `tests`, `logs`, and `docs`; the only rewrite/access file is under `backend/public`, leaving those sibling paths within the served tree. Test source also contains a hard-coded demo-Admin credential without a CLI-only guard. If the listener is reachable and the demo account remains enabled, this could expose artifacts and enable unauthorized test execution or account access. No sensitive URL or credential was disclosed/probed; external network reachability is not established. | 9/10 |
| 2 | 🟠 HIGH | [database.php](../../backend/config/database.php) | 53-57 | The DB config defaults to user `root` and an empty password. The project `.env` is absent; the audit PHP process had no DB credential overrides and connected as `root@localhost`. This is a dangerous deployment default with excessive database privilege. The Apache process environment was not separately inspected. | 10/10 |
| 3 | ⚪ LOW | [ErrorHandler.php](../../backend/core/ErrorHandler.php) | 64-77 | When `APP_ENV` is unset, the handler defaults to development and includes the exception message in HTTP 500 responses. This may disclose internal error details. The audit found no stack trace or credentials in the response path. | 8/10 |

## Supporting observations

- `httpd.conf` has `DocumentRoot "C:/xampp/htdocs"`, `Options Indexes FollowSymLinks Includes ExecCGI`,
  `AllowOverride All`, and `Require all granted` for that directory.
- `C:\xampp\htdocs\webservice_TourMngmt_project` is a junction to the audited workspace.
- The only `.htaccess` in the workspace is
  [backend/public/.htaccess](../../backend/public/.htaccess), whose rewrite rule applies within
  the public directory and does not deny access to sibling project folders.
- [database.php](../../backend/config/database.php) falls back to `DB_USER=root` and an empty
  `DB_PASSWORD`. In the audit PHP process, those environment variables were unset, no project
  `.env` file existed, and a read-only `CURRENT_USER()` query returned `root@localhost`.
  This confirms the fallback in the current CLI process; the Apache process environment was
  not independently queried.
- [`.env.example`](../../.env.example) documents the required non-root database account and a
  placeholder password; no real secret is committed in that template.
- [public/index.php](../../backend/public/index.php) configures CORS and routes the API, but
  that does not restrict direct requests to other files under the parent document root.
- [Logger.php](../../backend/core/Logger.php) writes `logs/application.log` under the project
  root. The audit did not request that file.
- Tests contain top-level executable code, not a CLI-only guard; for example,
  [phase7_bookings_test.php](../../tests/phase7_bookings_test.php) begins creating fixtures
  immediately. Test support points to the local API and opens the configured DB.

## Positive controls observed

- Phase 7 repository statements use PDO prepared statements.
- Booking creation/cancellation and participant routes are protected by bearer-token
  middleware and role/ownership checks in the inspected source.
- Tokens are not supplied as URL parameters by the Phase 7 routes.
- The Phase 7 API request body is parsed as JSON and validated server-side.

These controls do not mitigate the document-root issue.

## Required security action

At the end of Stage A, before remediation, the project should be served with `backend/public` as the
document root (or equivalent explicit deny rules for every non-public subtree), and test,
schema, log, and documentation paths should remain outside the web root. Confirm Apache is
bound only to intended interfaces and apply the environment-specific firewall policy. Set
`APP_ENV=production` for deployed environments. No changes were made during Stage A.

## Subsequent authorized remediation status

After this Stage A review, the user authorized remediation of the highest-severity findings.
The workspace now has a root `.htaccess` that permits only the `backend/public` subtree; an
inert blocked-path request returned HTTP 403, and Apache's main configuration passed
`httpd.exe -t`. The database configuration now fails closed unless a non-root user and a
non-empty password are configured; PHP syntax and the missing-credentials rejection check
passed. No `.env` secret was created, and no database privilege or record was changed.
The local API is not end-to-end available until a dedicated credential is configured.
