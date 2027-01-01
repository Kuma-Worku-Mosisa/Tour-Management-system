# Endpoint reference

All paths are relative to `{BASE_URL}/api/v1`. JSON request bodies use
`Content-Type: application/json`; responses use the envelope in [Response format and errors](errors.md).
Protected routes require a bearer token. See [Authentication](authentication.md) for token
workflow and role definitions. Unknown body fields are rejected where the request schema is
restricted.

## 4. User management

Registration, login, and logout are documented in [Authentication](authentication.md).

| Method and path | Access | Request and response |
| --- | --- | --- |
| `GET /users/me` | Any authenticated role | No parameters. `200 data.user`; Manager profile also includes `guide_profile` with `license_number`, `languages`, `experience_years`, `specialization`, and `biography`. |
| `PUT /users/me` | Any authenticated role | Partial JSON profile update. `200 data.user`. Email cannot be changed. |
| `GET /users` | Admin | Optional `search` (substring match on name/email) and `role` (`Admin`, `Manager`, or `Customer`). `200 data.users`. Not paginated. |
| `PUT /users/{id}` | Admin | Positive integer ID; body must include `role` (`Admin`, `Manager`, `Customer`) and/or `status` (`Active`, `Deactivated`). `200 data.user`. |

`PUT /users/me` accepts `full_name` (string, 1–150 characters), `phone` (string,
1–50), and `country` (string, 1–100). A password change requires `current_password` and
`password` or `new_password`; the new password must be 8–255 characters and contain an
ASCII letter and digit. Managers can also update `license_number` (string, 1–100),
`languages` (string, 1–255), `experience_years` (integer, 0–100), `specialization`
(string, 1–255), and `biography` (string, 1–5000). These professional fields are ignored
for non-Managers. Unsupported fields are rejected. A profile and password update should be
sent separately; see [Known integration limitations](implementation-status.md).

For `PUT /users/{id}`, a non-integer ID returns `400`; an integer ID without a matching
user returns `404`.

## 5. Places

| Method and path | Access | Request and response |
| --- | --- | --- |
| `GET /places` | Any authenticated role | Optional `page` (default 1), `limit` (default 20, max 100), `country`, `city`, `category`, and `keyword` or `search`. `200 data.items[]` and `data.pagination`. |
| `GET /places/{id}` | Any authenticated role | Positive integer ID. `200 data.place`. |
| `POST /places` | Admin | Required `name`, `country`, `city`, `category`; optional `short_description`, `description`, `image_url`. `201 data.place`. |
| `PUT /places/{id}` | Admin | Partial update using the same fields. `200 data.place`. |
| `DELETE /places/{id}` | Admin | Positive integer ID. `200 data: []`; `409` if a tour plan uses the place. |
| `POST /places/images` | Admin | One `image` file using `multipart/form-data`. JPG/JPEG, PNG, WEBP, or GIF; 1 byte–5 MiB. `201 data.image_url`. |

Place fields are strings: `name` (max 150), `country`, `city`, and `category` (max 100
each), `short_description` (max 500), `description` (string or null), and `image_url`
(max 1000). Create requires non-empty `name`, `country`, `city`, and `category`.
`short_description` and `image_url`, when provided, must be strings; null is not accepted.
Search checks name and description. Results are ordered by ascending ID; no sort parameter
is available. Image upload returns a project-relative URL that can be used as `image_url`.
Do not set `Content-Type: application/json` for a multipart upload.

## 6. Tour plans

| Method and path | Access | Request and response |
| --- | --- | --- |
| `POST /tour-plans` | Admin or Manager | Create a plan. Owner is the authenticated user. `201 data.tour_plan`. |
| `GET /tour-plans` | Any authenticated role | Optional filters below. `200 data.items[]` and `data.pagination`. Customers see Published plans only; Managers see their own plans; Admins see all. |
| `GET /tour-plans/{id}` | Any authenticated role | Positive integer ID. `200 data.tour_plan`, including ordered places, schedules, owner profile, and available-seat total. Customer visibility is Published-only; Managers see their own plans; Admins see all. |
| `PUT /tour-plans/{id}` | Admin or owning Manager | Partial update using create fields; may replace ordered places. `200 data.tour_plan`. |
| `DELETE /tour-plans/{id}` | Admin or owning Manager | Positive integer ID. `200 data: []`; `409` when future confirmed bookings or related records prevent deletion. |

Create requires `title` (string, 1–200), `duration_days` (positive integer), `price`
(non-negative number, at most two decimal places), `currency` (three-character string),
`max_participants` (positive integer), `status` (`Draft` or `Published`), and a non-empty
`places` or `place_ids` list. `description` and `itinerary_summary` are optional strings
up to 10,000 characters or null. `inclusions` is an array or null. The owner cannot be set
by the client.

`places` is an ordered list of positive integer IDs or objects containing `id` and optional
`visit_order`. `place_ids` is an ordered list of positive IDs. Send only one of these
properties. IDs and explicit visit orders must be unique; explicit visit orders start at 1
and are consecutive. Every place must exist. An update may replace the places list with an
empty list.

List filters: `keyword` or `search` (title, description, itinerary summary), `country`,
`city`, `min_price`, `max_price` (non-negative numbers), `duration` (positive integer),
`departure_from`, `departure_to` (`YYYY-MM-DD`), and `status` (`Draft` or `Published`).
Customer status filters do not expand their Published-only visibility. Results are ordered
by ascending plan ID; no sort parameter is available.

## 7. Scheduling and guide management

| Method and path | Access | Request and response |
| --- | --- | --- |
| `POST /tour-plans/{id}/schedules` | Admin or owning Manager | Create schedule using the fields below. `201 data.schedule`. |
| `GET /tour-plans/{id}/schedules` | Any authenticated role | No query parameters. `200 data.schedules[]`; includes future Scheduled entries ordered by start time. Not paginated. |
| `PUT /schedules/{id}` | Admin or owning Manager | Partial schedule update using the fields below. `200 data.schedule`. |
| `DELETE /schedules/{id}` | Admin or owning Manager | Cancels the schedule and its confirmed bookings. `200 data.schedule`. |
| `PUT /schedules/{id}/guide` | Admin | JSON `{"guide_id": 42}`; positive ID of an active Manager. `200 data.schedule`; `409` on guide time conflict. |
| `GET /guides/me/schedules` | Manager | No query parameters. `200 data.schedules[]`, ordered by start time. Not paginated. |
| `GET /guides/{id}` | Any authenticated role | Positive integer Manager ID. `200 data.guide` with `name`, `languages`, `experience`, `specialization`, and `biography`. |

Schedule creation requires `start_datetime`, `end_datetime`, and `meeting_point`. Use date
and time strings such as `2030-05-10 09:00:00`; the end must be after the start.
`meeting_point` is a string, 1–255 characters. Optional `total_seats` is a positive
integer, defaulting to the plan's `max_participants`. Optional `guide_id` is a positive
integer for an active Manager. If omitted, the plan owner is assigned only if that owner is
an active Manager. New schedules have status `Scheduled` and initially available seats
equal to total seats.

Schedule updates accept `meeting_point`, positive integer `total_seats`, or both
`start_datetime` and `end_datetime` together. At least one allowed field is required.
Seats cannot be reduced below the number of confirmed participants (`409`). Scheduled
times for the same guide cannot overlap (`409`). Deletion changes the schedule to
`Cancelled`, sets available seats to zero, and cancels its confirmed bookings.

Guide assignment is Admin-only. The guide profile route requires a token despite returning
only profile fields. Inactive or non-Manager profiles return `404`. A Manager can read
participants for a plan they own or a schedule to which they are assigned; see the
participant endpoint below.

## 8. Bookings and participants

| Method and path | Access | Request and response |
| --- | --- | --- |
| `POST /bookings` | Customer | JSON body below. `201 data.booking`; customer identity and price are determined by the API. |
| `GET /bookings` | Customer | `page` (default 1), `limit` (default 20, max 100). `200 data.items[]` and `data.pagination`; own bookings only. |
| `GET /bookings/{id}` | Customer | Positive integer ID; own booking only. `200 data.booking`. Another customer's booking returns `404`. |
| `PUT /bookings/{id}/cancel` | Customer | Own Confirmed booking; empty JSON object accepted. `200 data.booking` on success. |
| `GET /schedules/{id}/participants` | Admin or authorized Manager | `page` (default 1), `limit` (default 20, max 100), both positive integers. `200` includes schedule summary, `participants[]`, and pagination. |

Booking creation requires all four fields:

```json
{
  "schedule_id": 42,
  "participant_count": 2,
  "participant_names": ["{PARTICIPANT_1}", "{PARTICIPANT_2}"],
  "contact_phone": "{CONTACT_PHONE}"
}
```

`schedule_id` and `participant_count` are positive integers. `participant_names` is a
non-empty JSON list of non-empty strings; its length must equal `participant_count`.
`contact_phone` is a non-empty string of at most 50 characters. Do not send `customer_id`,
price, currency, status, reference, or names outside `participant_names`.

The plan must be Published and the schedule must be future and Scheduled. Capacity is
enforced using confirmed participant counts. A Customer cannot have a second active
booking for the same schedule. The API calculates the total from plan price and participant
count, creates a booking reference, and sets the booking status to `Confirmed`.

Cancellation is available to the booking owner only, for a Confirmed booking and Scheduled
departure at least 24 hours away; exactly 24 hours is allowed. Capacity, eligibility,
duplicate, state, or time-window conflicts return `409`. Cancellation has a known
cancel–rebook–cancel conflict described in [Known integration limitations](implementation-status.md).

Booking responses include `id`, `booking_reference`, `schedule_id`, `participant_count`,
`participant_names`, `contact_phone`, `total_price`, `currency`, `status`, `created_at`,
`updated_at`, `start_datetime`, `end_datetime`, `meeting_point`, `schedule_status`, and
`tour_plan_title`. Create/detail responses also include `customer_id`; list results omit
it. IDs and counts are integers; price values are decimal strings.

Participant access is Admin-only or for a Manager who owns the plan or is assigned to the
schedule. Customers are forbidden. Invalid pagination or ID returns `400`; an absent
schedule returns `404`; an unauthorized role or unrelated Manager receives `403`.
The response contains:

- `schedule`: `id`, `status`, `total_seats`, `total_confirmed_participants`, and
  `remaining_seats`.
- `participants[]`: `booking_reference`, `participant_names`, `contact_phone`,
  `participant_count`, and `status`. Confirmed and Cancelled booking history is included.
- `pagination`: `page`, `limit`, and total history-row count.

`total_confirmed_participants` counts participants on Confirmed bookings only.
`remaining_seats` is capacity minus that count for a Scheduled schedule; for a Cancelled
schedule it is zero.

## Service and documentation

| Method and path | Access | Response |
| --- | --- | --- |
| `GET /health` | Public | `200` JSON envelope; `data` includes `php_version`, `api_version` (`v1`), and database availability fields. |
| `GET /docs` | Public | `200` HTML documentation page (`text/html; charset=utf-8`). |

An unknown path returns `404`. A known path called with an unsupported method returns `405`
and an `Allow` header. The API supports `GET`, `POST`, `PUT`, and `DELETE`; `PATCH` is not
available.
