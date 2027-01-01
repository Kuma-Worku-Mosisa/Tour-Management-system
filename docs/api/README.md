# Group 9 Tour Management REST API

## 1. Introduction and API overview

Group 9 provides API version **v1** for authorized university project groups and client
applications. The API uses REST-style HTTP methods and JSON encoded as UTF-8. It can be
consumed independently of the Group 9 web frontend.

## 2. Base URL and connection requirements

Use `{BASE_URL}/api/v1`. Group 9 must provide the shared-network or deployed `{BASE_URL}`.
The local development example is:

```text
http://localhost/{LOCAL_API_MOUNT}/api/v1
```

Replace `{LOCAL_API_MOUNT}` with the path configured for local development. This localhost
address works only on the API host; it is not an integration or production address. Use the
agreed reachable host and HTTPS for deployment.

Send `Accept: application/json` on requests and `Content-Type: application/json` when
sending a JSON body. Protected routes require `Authorization: Bearer {ACCESS_TOKEN}`.
The API supports `GET`, `POST`, `PUT`, and `DELETE`; `OPTIONS` is used for CORS preflight.
`GET /health` is an unauthenticated health check. `GET /docs` serves the public HTML
reference.

## Documentation

- **3. Authentication:** [Authentication workflow and roles](authentication.md)
- **4–8. API endpoints:** [User management, places, tour plans, scheduling, guides,
  bookings, and participants](endpoints.md)
- **9. Response format and error handling:** [Responses and errors](errors.md)
- **10. Integration examples:** [cURL, JavaScript Fetch, and PHP cURL](integration-examples.md)
- **11. External consumer gateway:** [Availability](consumer-gateway.md)
- **12. Known integration limitations:** [Consumer constraints](implementation-status.md)
- [Interactive API reference](/api/v1/docs)

## API areas

The implemented provider API covers accounts, places, tour plans, schedules, guide
assignment, bookings, and tour participants. Hotel, restaurant, taxi, and external-tour
gateway operations are not available; see [consumer-gateway.md](consumer-gateway.md).
Endpoint permissions and customer booking ownership rules are described in the endpoint and
authentication references.

