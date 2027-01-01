# Local Development Environment Report

> **Historical setup record:** This report describes the earlier task-managed Python frontend on port 8000 and the state observed during that setup. It is not the current primary run guide. The standard documented workflow now starts Apache and MariaDB from the XAMPP Control Panel and serves the frontend at `http://localhost/webservice_TourMngmt_project/frontend/index.html`; see the [root README](../../README.md). The VS Code task definitions still contain the Python-based legacy workflow.

## 1. Files created or modified

- `.vscode/tasks.json` — adds environment check, separate frontend/backend start tasks, full startup, and stop tasks.
- `scripts/check-dev-environment.ps1` — checks Python, XAMPP Apache/PHP/MariaDB binaries, rewrite/PDO configuration, database configuration presence, and relevant ports without printing secrets.
- `scripts/start-dev.ps1` — starts the Python frontend and/or XAMPP Apache, checks port ownership, configures a narrow local Apache Alias, and records only processes it starts.
- `scripts/stop-dev.ps1` — stops only matching processes recorded by the startup script; Apache is shut down gracefully.
- `README.md` — adds setup, task, URL, database, and troubleshooting instructions.
- `frontend/README.md` — links the managed setup, documents the local API URL, and preserves frontend testing guidance.
- `frontend/index.html` — sets the centralized API client base URL to the expected local API path.
- `frontend/planning/local_development_environment_report.md` — records this setup and its verification limits.

No `launch.json` or package/dependency changes were needed.

## 2. Selected server approaches

- Frontend: Python's dependency-free `http.server`, bound to `127.0.0.1:8000`.
- Backend: existing XAMPP Apache/PHP, retaining `backend/public/.htaccess` and `mod_rewrite`; PHP's built-in server is not used.
- Apache listens on ports 80 and 443. The task supplies a local Apache configuration from the ignored `logs/dev-environment/` directory. It aliases only `backend/public` to the expected URL and denies access to other files under the project root, avoiding exposure through the existing htdocs junction. The installed XAMPP configuration is not edited.
- MariaDB is not started or stopped by VS Code tasks. Start it through XAMPP Control Panel when needed.

## 3. Startup procedure

1. Open the project root in VS Code.
2. Run **Terminal → Run Task → Check Development Environment**.
3. Start MySQL in XAMPP Control Panel if database-backed API requests are needed. Configure the existing approved local DB values in `.env` or the process environment; task scripts do not inspect or display those values.
4. Run **Terminal → Run Task → Start Full Development Environment**.

The frontend and Apache can also be started separately using **Start Frontend** and **Start Backend (XAMPP Apache)**. Port conflicts are reported with process name and PID; the task never terminates an untracked process.

## 4. Stop procedure

Run **Terminal → Run Task → Stop Development Environment**. It stops only Python/Apache processes matching the saved PID and executable/command-line identity created by the startup task. Apache shutdown is graceful. It does not stop MariaDB or services started outside this setup.

## 5. Ports and URLs

- Frontend: `http://localhost:8000`
- Backend API base: `http://localhost/webservice_TourMngmt_project/backend/public/api/v1`
- Backend health: `http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health`
- XAMPP MariaDB: TCP/3306
- XAMPP Apache: TCP/80 and TCP/443

The Apache task's CORS allow-list explicitly includes `http://localhost:8000`, plus the existing `http://localhost` and `http://127.0.0.1` origins. It does not enable wildcard CORS.

## 6. Environment prerequisites

- XAMPP installation found at `C:\xampp`.
- XAMPP PHP 8.2.12 with PDO and `pdo_mysql`.
- XAMPP Apache 2.4.58 with `mod_rewrite`, htdocs `AllowOverride All`, PHP module, and the XAMPP Apache configuration.
- Python 3.13.14 available as `python`.
- XAMPP MariaDB executable 10.4.32.
- A locally approved `.env` or process environment with database configuration for database-backed requests.

The local `.env` file and `DB_USER`/`DB_PASSWORD` environment values were absent during inspection. The initial check found no MariaDB listener; during final verification, XAMPP MariaDB was listening on port 3306. No credential value was read or printed.

## 7. Verification commands and actual results

- `C:\xampp\apache\bin\httpd.exe -v` — Apache 2.4.58.
- `C:\xampp\apache\bin\httpd.exe -t` — `Syntax OK`.
- `httpd.exe -M` — `rewrite_module` and `php_module` loaded.
- Apache config inspection — `DocumentRoot C:/xampp/htdocs`, `AllowOverride All`, `Listen 80`; SSL config listens on 443.
- Backend source inspection — `.htaccess` rewrites non-file requests, `Request::fromGlobals()` removes the rewritten script base, and `Router` prefixes routes with `/api/v1`; the health route exists. This confirms the expected path structure from source, not a successful live health response.
- `C:\xampp\php\php.exe -v` — PHP 8.2.12.
- `C:\xampp\php\php.exe -m` — PDO and `pdo_mysql` enabled; available PDO drivers include `mysql` and `sqlite`.
- `python --version` — Python 3.13.14.
- `C:\xampp\mysql\bin\mysqld.exe --version` — MariaDB 10.4.32.
- Apache syntax probe with the generated Alias/Directory/CORS directives — `Syntax OK`.
- PowerShell parser validation — all three scripts parsed successfully. VS Code task JSON parsed successfully with five tasks.
- `scripts/check-dev-environment.ps1` — all software, PHP driver, Apache syntax/rewrite, and MariaDB executable checks passed. It exited 1 because the backend DB credential configuration is absent; the script did not read or display any values.
- The diagnostic verified XAMPP `mysqld.exe` is listening on TCP/3306 (PID 14100). TCP/80 and TCP/443 are owned by XAMPP `httpd.exe` PID 2900; TCP/8000 is owned by Python PID 4452. The Python process command line does not identify this project. None of these existing processes were started or stopped by this task.
- `Start Full Development Environment` was invoked as a safety check. It refused TCP/80 because PID 2900 already owns it; no project service was started. `Stop Development Environment` with no saved task state exited successfully and stopped nothing. Existing listeners remained.
- A temporary, loopback-only Python check on TCP/8001 served the frontend page and CSS with HTTP 200; it confirmed the configured API metadata. That temporary process was stopped by its verified PID.
- The already-running server on TCP/8000 closed the HTTP connection during a page request, so it was not treated as this project's frontend or as a successful frontend check.
- A read-only request to the existing Apache health URL returned HTTP 500. The existing Apache CORS preflight returned HTTP 204 but no `Access-Control-Allow-Origin` for `http://localhost:8000`. The current Apache process was not launched with the task's local Alias/CORS configuration; its runtime behavior is not evidence that the new configuration works.
- An isolated alternate-port Apache runtime probe was not completed: the copied XAMPP configuration retained its SSL listener on occupied TCP/443. No isolated Apache listener remained, and the temporary test directory was removed.
- Existing frontend Node tests: `node --experimental-default-type=module --test frontend/tests/api-client.test.js frontend/tests/auth-api.test.js frontend/tests/auth-validation.test.js frontend/tests/session.test.js frontend/tests/navigation.test.js` — 27 passed, 0 failed.
- End-to-end startup/stop, task-configured Apache rewrite/CORS, browser rendering, and successful health response remain unverified because existing processes occupy the required ports and the backend DB credentials are absent.

## 8. Unresolved issues

- Existing Apache and Python listeners prevent safely verifying task-managed startup, endpoint rewrite behavior, and stop behavior. The XAMPP Apache currently running outside this setup does not use the project-local Alias/restriction configuration. Stop or reconfigure only the services you intend to manage; the scripts will not stop them.
- XAMPP MariaDB is listening, but DB credentials are not configured. The backend route bootstrap connects to the database, so health/API success is not claimed.
- The task's explicit CORS allow-list and API Alias have passed Apache syntax validation but have not been tested under the task-managed Apache process.
- The project uses MariaDB 10.4.32 locally. This does not establish compatibility with the SRS's MySQL 8 target.

## 9. Application/data change confirmation

- No PHP source, backend route, authentication logic, database schema, database records, migrations, or seed data were changed or executed.
- The only frontend application-file change is the API base URL metadata value.
- No registration/login requests or demo accounts were used.
- No database credentials were read, written, or displayed.
- Phase 2B and later application work were not started.

## 10. Database environment configuration follow-up

### Connection settings found in source

`backend/config/database.php` expects these exact variables:

| Variable | Source default / requirement |
| --- | --- |
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `3306` |
| `DB_NAME` | `tour_management` |
| `DB_USER` | Required; must be non-empty and must not be `root` |
| `DB_PASSWORD` | Required and non-empty |

It builds a PDO MySQL connection with `utf8mb4`. `DB_HOST`, `DB_PORT`, and `DB_NAME` have defaults; account values do not.

### `.env` loading and protection

- `.env.example` is a template, not an actual credential file. Its database username/password entries now use unmistakable replacement placeholders.
- `.gitignore` already contains `.env`; no ignore-rule change was necessary. The `.env` file was absent when checked. Its contents were never opened.
- The backend automatically loads the project-root `.env` from `backend/config/database.php`. The small loader accepts unquoted `NAME=value` lines, skips blank/comment lines, and only sets a process variable when it is not already set. Process environment values therefore take precedence. It is not a full dotenv parser; do not surround values with quotes.
- A TCP/3306 listener was present during this follow-up, but no database login or SQL query was made. The database's existence, account, grants, and successful PDO connection remain unverified. A port listener alone does not establish database connectivity.

### Manual setup steps — not executed

1. Start **MySQL** in the XAMPP Control Panel. Do not import `schema.sql` or `seed.sql`, create a database, or alter existing data for this setup.
2. Open `http://localhost/phpmyadmin` and use an authorized database-administration account only for provisioning. Do not put that administrator/root account in the application's `.env`.
3. In **User accounts → Add user account**, create a new application account for host `127.0.0.1` (matching the backend's TCP host). Generate and privately retain a unique password. Grant no global privileges or `GRANT OPTION`.
4. On the existing `tour_management` database, grant only the application operations needed by the API: `SELECT`, `INSERT`, `UPDATE`, and `DELETE`. Do not grant schema-management privileges. If the database is not present, stop and ask the project/database administrator; do not create it or import files under this task.
5. The equivalent SQL template below is illustrative only. Replace both placeholders before running it through an authorized MariaDB administration session; it was not executed:

   ```sql
   CREATE USER 'your_non_root_app_username'@'127.0.0.1'
     IDENTIFIED BY 'replace_with_a_unique_generated_password';
   GRANT SELECT, INSERT, UPDATE, DELETE
     ON tour_management.*
     TO 'your_non_root_app_username'@'127.0.0.1';
   ```

6. Since no `.env` currently exists, copy `.env.example` to `.env`, then replace both DB placeholders with the account just created. Keep the values unquoted for this loader. Never paste the password into commands, task arguments, URLs, source files, or logs. `.env` is ignored by Git.
7. After configuring the account and starting Apache, make a read-only request to the API health endpoint and confirm its database status reports available. Do not treat HTTP listener status as a successful connection test.

### Verification status and blockers

- Exact database variable names, defaults, and the non-root restriction: source-verified.
- Automatic `.env` loading: implemented and source-verified.
- `.env` ignored by Git: yes.
- Real `.env` present: no.
- Existing database connectability with these settings: not verified; no credentials were supplied or tested, and no DB query was run.
- Database schema/records and credentials: unchanged; no account-creation SQL was executed.
- Remaining blocker: a project-approved non-root account/password must be provisioned, and the existing `tour_management` database must be confirmed by its administrator before an actual health check can succeed.
