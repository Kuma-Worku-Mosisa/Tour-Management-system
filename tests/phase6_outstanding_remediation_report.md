# Phase 6 Outstanding Remediation Report

## Reassignment

PASS with limitation: separate-PDO reassignment fixture executed. One worker assigned,
the competing worker overlap-rejected, and target-assigned count was 1.

NOT VERIFIED: HTTP API outcomes for both workers, deadlock/timeout, and reassignment against
a complete live overlap matrix.

## Cancellation Rollback

PASS for direct InnoDB transaction fixture: forced nonexistent-table SQL failure caused
rollback; schedule remained Scheduled and booking remained Confirmed.

NOT VERIFIED: actual ScheduleController cancellation forced-failure path.

## Deadlock/Timeout

NOT VERIFIED at application/API level. Controllers catch PDOException and return generic
409-style structured errors; no explicit bounded retry is implemented. A prior Phase 5
direct database deadlock/timeout fixture is not sufficient for Phase 6 API behavior.

## Lock Scope

Partial: MariaDB 10.4 `REPEATABLE-READ`, guide PRIMARY/index, overlap index,
confirmed-bookings index, place/schedule primary plans captured. Plan/schedule live row
coverage was limited.
