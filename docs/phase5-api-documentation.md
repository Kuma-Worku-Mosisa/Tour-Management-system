# Phase 5 API Documentation

## Places

### GET /api/v1/places

- Authentication: required
- Roles: any authenticated role
- Query: `page`, `limit`, `country`, `city`, `category`, `keyword` or `search`
- Success: 200 with place items and pagination

### GET /api/v1/places/{id}

- Authentication: required
- Roles: any authenticated role
- Success: 200
- Errors: 400 invalid id, 404 not found

### POST /api/v1/places/images

- Authentication: required
- Role: Admin
- Content type: `multipart/form-data`; form field `image`
- Limits: JPEG, PNG, WEBP, or GIF; maximum 5 MB
- Success: 201 with an `image_url` path. Send that path as the `image_url` string in the existing JSON place create/update requests.
- Errors: 400 invalid or unsupported image, 403 forbidden

### POST /api/v1/places

- Authentication: required
- Role: Admin
- Body: `name`, `country`, `city`, `category`; optional `short_description`, `description`, `image_url`
- Success: 201
- Errors: 400 validation, 403 forbidden

### PUT /api/v1/places/{id}

- Authentication: required
- Role: Admin
- Body: any supported place fields
- Success: 200
- Errors: 400, 403, 404

### DELETE /api/v1/places/{id}

- Authentication: required
- Role: Admin
- Success: 200
- Errors: 403, 404, 409 place referenced or cannot be deleted

## Tour Plans

### POST /api/v1/tour-plans

- Authentication: required
- Roles: Admin, Manager
- Body: `title`, `duration_days`, `price`, `currency`, `max_participants`, `status`,
  and `places` or `place_ids`; optional description, itinerary, inclusions
- Success: 201
- Errors: 400, 403, 404 invalid place

### GET /api/v1/tour-plans

- Authentication: required
- Customer: published plans only
- Manager: own plans
- Admin: all plans
- Query: `page`, `limit`, `status`, `keyword`, `country`, `city`, `min_price`,
  `max_price`, `duration`, `departure_from`, `departure_to`
- Success: 200

### GET /api/v1/tour-plans/{id}

- Authentication: required
- Customer: published plans only
- Manager: own plans
- Admin: any plan
- Success: 200 with places, guide, and schedule records

### PUT /api/v1/tour-plans/{id}

- Authentication: required
- Roles: owner Manager or Admin
- Body: supported tour-plan fields and optional `places`/`place_ids`
- Success: 200
- Errors: 403, 404, 409

### DELETE /api/v1/tour-plans/{id}

- Authentication: required
- Roles: owner Manager or Admin
- Success: 200
- Errors: 403, 404, 409 future confirmed bookings or related records

### Tour-plan deletion concurrency

Deletion uses an InnoDB transaction. The tour-plan row is locked with `SELECT ... FOR UPDATE`,
its schedules are locked, and relevant confirmed future bookings are checked under row locks
before deletion. Existing schedules and MariaDB foreign keys also prevent deletion in ways that
could orphan booking history. Future booking/schedule creation must preserve database foreign-key
coordination and is required to follow the same transaction/lock contract; booking APIs are not
implemented in Phase 5.
