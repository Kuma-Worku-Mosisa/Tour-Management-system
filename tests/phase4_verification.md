# Phase 4 Authentication and Role-Based Authorization Verification

## Environment

- PHP 8.2.12 through XAMPP
- XAMPP Apache
- MariaDB 10.4.32
- PDO native prepared statements
- Existing `users`, `guide_profiles`, and `api_tokens` table shapes used

The approved SRS DOCX and PDF contain the same approved content and differ only in file
format. The available approved SRS PDF is used as the authoritative reference.

## Implementation Summary

- Guide and tourist public registration
- Role escalation prevention
- Password hashing and policy validation
- Login, generic credential failure, account lockout, and successful-attempt reset
- 60-minute token issuance and SHA-256 token-hash storage
- Bearer authentication middleware
- Immediate logout revocation
- Server-side role guard
- Personal profile view/update
- Password change with current-password verification
- Admin user listing/search and role/status management
- Guide professional-profile update

## Executable Verification

Primary test: `tests/phase4_authentication_test.php`

Original suite final result: 25 PASS, 0 FAIL.

Remediation suite final result: 40 PASS, 0 FAIL.

Controlled lockout closure suite: 6 PASS, 0 FAIL.

The lockout closure suite uses a controlled database timestamp rather than waiting 15
minutes in real time. It verifies login after the lockout timestamp has expired and that
successful login resets failed-login state.

Covered:

1. Successful guide and tourist registration
2. Manager login/profile access and professional-profile update
3. Invalid email
4. Duplicate email
5. Weak password
6. Public Admin registration prevention
7. Successful login and invalid-login handling
8. Missing and invalid tokens
9. Profile access/update
10. Customer access to Admin-only user listing (403)
11. Admin login/listing
12. Five failed attempts/account lock
13. Logout and revoked-token reuse
14. Expiration
15. Admin deactivation
16. Deactivated-account login rejection
17. Password hashing
18. Login after a controlled expired lockout
19. Successful login resets failed-login counter

PHP syntax: PASS for all relevant backend and Phase 4 test PHP files.

## Database Verification

Transient isolated Phase 4 test users and tokens were inserted and cleaned up through the test
suite. Cleanup verification:

- users = 3
- phase4.* test users = 0

No schema was changed. No seed was re-imported. Existing demonstration accounts and other
records were not deleted or modified. The test suite may modify isolated test records/tokens
and then removes them.

## Outstanding Limitations
- The approved DOCX and PDF are same-content formats; the DOCX file was not present in this
  workspace, and the available PDF copy was used as the authoritative reference.
- Tests use the provided XAMPP Apache URL and existing database.
- Full HTTP/Apache automation is represented by the executable PHP cURL suite.
- No place, tour, schedule, booking, external gateway, or frontend functionality was added.

## Final Database State

- MariaDB: 10.4.32-MariaDB
- `tour_management` connection: PASS
- Total users: 3
- Phase 4 test namespace records: 0
- Demonstration accounts:
  - `admin@tourmanagement.local | Admin | Active`
q  - `selam.customer@tourmanagement.local | Customer | Active`

No schema or seed was re-imported. No demonstration accounts or historical records were
deleted or modified.
