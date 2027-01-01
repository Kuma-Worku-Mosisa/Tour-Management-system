# Database Connection Verification

## Read-only PDO check

Run from the project root:

```powershell
C:\xampp\php\php.exe tests\database_connection_verification.php
```

The script uses `Database::connection()` and executes only `SELECT 1`,
`SELECT DATABASE()`, and `SELECT VERSION()`. It does not require application
tables or modify database contents.

| Check | Result |
|---|---|
| PDO MySQL connection using project `.env` | PASS |
| Selected database | `tour_management` |
| MySQL server version | `8.0.46` |
| PHP syntax checks for connection module and verification script | PASS |

The script reports whether the username/password are configured, but never
prints their values. `.env` is listed in the project `.gitignore`; keep the
credentials local and use a restricted account outside local development.
