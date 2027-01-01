# Phase 6 Locking and EXPLAIN Report

## Executed

- MariaDB 10.4.32
- `@@tx_isolation=REPEATABLE-READ`
- Schedule, guide, plan and booking primary/index plans captured.
- Guide overlap used `idx_schedules_guide_start`.
- Confirmed bookings used `idx_bookings_schedule_status`.
- Guide primary/index plans; place not relevant.

## Lock Order

Schedule create/update/cancel/assign source:

- plan
- guide
- schedule
- relevant bookings

Schedule reassignment source locks plan, guide, schedule. It is compatible with the
documented general order.

## Limitations

- Live plan/schedule/booking lock scope lacked complete usable fixture rows in capture.
- Concurrent reassignment HTTP/API outcomes not fully verified.
- Deadlock/timeout application behavior not verified.
