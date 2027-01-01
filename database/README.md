# Database and local environment

The PHP API connects to the local MySQL 8.0.46 server through PHP PDO MySQL (`pdo_mysql`). The browser frontend does not connect to the database.

PDO MySQL is already included in the project's PHP runtime; no additional driver or ORM is needed.

## Configure the application

1. The project-root `.env` is ignored by Git. Set the local connection values there:

   | Variable | Purpose |
   | --- | --- |
   | `DB_HOST` | MySQL host (source default: `127.0.0.1`) |
   | `DB_PORT` | MariaDB port (source default: `3306`) |
   | `DB_NAME` | Application database (source default: `tour_management`) |
   | `DB_USER` | Required MySQL account |
   | `DB_PASSWORD` | Required non-empty password |

2. Keep `.env` local; do not commit it, share it, or copy its values into frontend files, commands, URLs, screenshots, or public documentation.
3. Start the local MySQL service. Check the API health response and confirm `data.database.available` is true.

The application loader reads the project-root `.env` and uses environment variables when already set. It requires a non-empty database username and password. This local setup uses the supplied root account; use a restricted, non-root account outside local development. The health endpoint bounds MySQL network reads to three seconds, so an unavailable or unresponsive database does not leave health checks waiting indefinitely. `.env.example` is a template, not a credential file. Never publish actual usernames/passwords or tokens.

## Existing database safety

Do not run `schema.sql` or `seed.sql` as routine startup steps, and do not rerun them against the team's populated database without review and authorization.

- `schema.sql` uses `CREATE DATABASE/TABLE IF NOT EXISTS`; it is not a schema migration and does not update an existing database to a newer schema.
- `seed.sql` contains inserts and an `ON DUPLICATE KEY UPDATE` clause. Re-running it can update existing seeded rows, so it is not a harmless read-only operation.
- Before any import, confirm the target is a new, disposable database, review the SQL, and arrange a backup and explicit approval. Do not use shared demo/working data for test fixtures.
- Never infer that schema or seed setup is required just because a local connection fails. Ask the database/project administrator to confirm provisioning and follow the approved process.

The database setup scripts and existing records are not modified by the standard XAMPP startup workflow. No demo-account passwords are published here.

## Verification

The health endpoint is:

`http://localhost/webservice_TourMngmt_project/backend/public/api/v1/health`

Check both the HTTP status and JSON database flag; a successful HTTP response alone is not proof that the database connection succeeded. See the [root README](../README.md) for the PowerShell health check and full Apache workflow.

For a read-only CLI check that does not require application tables, run:

```powershell
C:\xampp\php\php.exe tests\database_connection_verification.php
```

Success prints `CONNECTION PASS`, the selected database, and the server version. The script executes only `SELECT 1`, `SELECT DATABASE()`, and `SELECT VERSION()`.

Backend PHP tests may create and clean up records or require a specific database. Inspect each test and its support code first, and run it only against an approved disposable test database. An isolated SQLite test does not establish MariaDB behavior.
