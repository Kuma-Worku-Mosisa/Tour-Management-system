# Phase 6 Concurrency Verification

## Concurrent Schedule Creation

Phase 6 concurrency fixture: overlap worker overlap-rejected; one worker committed.
Fixture final schedule count=1.

## Concurrent Guide Reassignment

Separate-PDO reassignment fixture executed:

- Worker A: overlap-rejected
- Worker B: assigned
- Final target-assigned count: 1

HTTP API outcomes: NOT VERIFIED.

## Adjacent/Cancelled

Sequential schedule tests verify adjacency permitted and overlap rejected.
Cancelled schedules do not block overlap check via status='Scheduled' filter; direct
concurrent cancelled-schedule reassignment evidence is NOT VERIFIED.
