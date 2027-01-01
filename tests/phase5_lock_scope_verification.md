# Phase 5 Lock-Scope and Execution-Plan Verification

## Environment

- MariaDB 10.4.32
- InnoDB
- PHP PDO
- Relevant tables inspected live.

## Executed Isolation and Plan Capture

Read-only probe executed:

- `SELECT @@tx_isolation` => `REPEATABLE-READ`

No tour plans were present when the probe ran, so the tour-plan and schedule/booking plans
showed no usable current rows and were not sufficient to establish live lock scope.

## Relevant SQL

### Tour-plan deletion

```sql
SELECT * FROM tour_plans WHERE id = ? FOR UPDATE;
SELECT id FROM schedules WHERE tour_plan_id = ? FOR UPDATE;
SELECT b.id
FROM bookings b INNER JOIN schedules s ON s.id = b.schedule_id
WHERE s.id IN (...) AND b.status = 'Confirmed' AND s.start_datetime > NOW()
FOR UPDATE;
DELETE FROM tour_plans WHERE id = ?;
```

The plan primary key is indexed. `schedules.tour_plan_id` is covered by
`idx_schedules_plan_status_start`; `bookings` is covered for `schedule_id/status` by
`idx_bookings_schedule_status`.

### Place deletion

```sql
SELECT DISTINCT tour_plan_id FROM tour_plan_places
WHERE place_id = ? ORDER BY tour_plan_id;
SELECT id FROM tour_plans WHERE id IN (...) ORDER BY id FOR UPDATE;
SELECT * FROM places WHERE id = ? FOR UPDATE;
SELECT tour_plan_id FROM tour_plan_places WHERE place_id = ? FOR UPDATE;
DELETE FROM places WHERE id = ?;
```

`tour_plan_places.place_id` is indexed. Plan and place primary keys are indexed.

### Association replacement

```sql
SELECT id FROM tour_plans WHERE id = ? FOR UPDATE;
SELECT id FROM places WHERE id IN (...) ORDER BY id FOR UPDATE;
DELETE FROM tour_plan_places WHERE tour_plan_id = ?;
INSERT INTO tour_plan_places (tour_plan_id, place_id, visit_order) VALUES (?, ?, ?);
```

## Foreign Keys

- `tour_plan_places.tour_plan_id`: CASCADE delete/update.
- `tour_plan_places.place_id`: RESTRICT and referenced-place update CASCADE.
- `schedules.tour_plan_id`: no ON DELETE action (RESTRICT).
- `bookings.schedule_id`: no ON DELETE action (RESTRICT).

These constraints provide additional protection, especially for schedules/bookings and place
references. They do not replace application lock coordination.

## Execution Plans

Executed `EXPLAIN` output:

- Place primary-key lookup used `PRIMARY`.
- Place-association lookup used `idx_tour_plan_places_place`.
- Schedule-plan lookup used `idx_schedules_plan_status_start`.
- Tour-plan/booking outputs were not usable because no corresponding rows existed.

Full locking scope and live plan/schedule/booking lock behavior remain NOT VERIFIED. The presence of `FOR UPDATE` is not sufficient to prove no extra
rows/pages are locked or that optimizer choices remain unchanged.

Captured plan details:

- `place_pk`: `PRIMARY`, const lookup, rows=1.
- `place_associations`: `idx_tour_plan_places_place`, ref=const, rows=1.
- `schedules_plan`: `idx_schedules_plan_status_start`, ref=const, rows=1.
- Tour-plan and booking plans lacked usable live rows in the capture database state.
