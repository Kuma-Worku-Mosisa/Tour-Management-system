# 9. Response format and error handling

## JSON envelope

API JSON responses use this envelope:

```json
{
  "status": "success",
  "message": "Places retrieved.",
  "data": {},
  "errors": []
}
```

`status` is `success` or `error`; `message` is a string; `data` is a JSON value; `errors`
is an array of objects that typically contain string `field` and `message` properties.
Successful endpoints return `status: "success"`; errors return `status: "error"`. The
`/docs` resource is HTML rather than an API JSON response.

## Examples

Error messages vary by endpoint and validation failure. Use the HTTP status and `status`
field to determine the outcome, not exact message text.

### Successful GET

```json
{
  "status": "success",
  "message": "Places retrieved.",
  "data": {
    "items": [],
    "pagination": {"page": 1, "limit": 20, "total": 0}
  },
  "errors": []
}
```

### Successful POST (201)

```json
{
  "status": "success",
  "message": "Tour plan created.",
  "data": {"tour_plan": {"id": 8, "title": "Example itinerary"}},
  "errors": []
}
```

The precise entity properties depend on the endpoint; see the endpoint reference.

### Successful PUT (200)

```json
{
  "status": "success",
  "message": "Profile updated.",
  "data": {"user": {"id": 12, "role": "Customer", "status": "Active"}},
  "errors": []
}
```

### Successful DELETE (200)

```json
{
  "status": "success",
  "message": "Place deleted.",
  "data": [],
  "errors": []
}
```

### Validation error (400)

```json
{
  "status": "error",
  "message": "Page and limit are invalid.",
  "data": [],
  "errors": [{"field": "body", "message": "Page and limit are invalid."}]
}
```

Validation errors may identify a specific field, such as `limit`.

### Unauthorized (401)

```json
{
  "status": "error",
  "message": "Missing, invalid, expired, or revoked token.",
  "data": [],
  "errors": [{"field": "body", "message": "Missing, invalid, expired, or revoked token."}]
}
```

### Forbidden (403)

```json
{
  "status": "error",
  "message": "Forbidden.",
  "data": [],
  "errors": [{"field": "authorization", "message": "The authenticated user lacks permission."}]
}
```

### Not found (404)

```json
{
  "status": "error",
  "message": "Place not found.",
  "data": [],
  "errors": [{"field": "body", "message": "Place not found."}]
}
```

Customer access to another Customer's booking and Customer access to a non-Published plan
are intentionally represented as 404.

### Business conflict (409)

```json
{
  "status": "error",
  "message": "Insufficient schedule capacity.",
  "data": [],
  "errors": [{"field": "body", "message": "Insufficient schedule capacity."}]
}
```

### Internal server error (500)

```json
{
  "status": "error",
  "message": "An internal server error occurred.",
  "data": [],
  "errors": []
}
```

In non-production mode, the server may append exception detail to the 500 message. Do not
enable development mode or expose internal exception text on a public deployment.

## HTTP status codes

| Code | Meaning in this API |
| --- | --- |
| `200` | Successful read, update, delete, logout, or cancellation. |
| `201` | Resource created. |
| `400` | Invalid JSON, ID, query, request field, or validation input. |
| `401` | Missing, invalid, expired, or revoked token; or invalid login. |
| `403` | Authenticated role or resource ownership is insufficient. |
| `404` | Route/resource not found, or an inaccessible resource intentionally hidden as not found. |
| `405` | Known route called with an unsupported method; an `Allow` header may be present. |
| `409` | Business state, capacity, overlap, duplicate, or persistence conflict. |
| `500` | Unexpected server error. |

Not every endpoint returns every status. See [Endpoint reference](endpoints.md) for
operation-specific behavior. For shared deployment, configure generic server-error
responses; do not expose diagnostic details to API consumers.

## Pagination

`GET /places`, `GET /tour-plans`, `GET /bookings`, and
`GET /schedules/{id}/participants` accept positive integer `page` and `limit`, default to
1 and 20, and cap `limit` at 100. Paginated responses contain `pagination: {page, limit,
total}`. Invalid values return `400`. Other collection endpoints are not paginated; see
[Known integration limitations](implementation-status.md).

