# 3. Authentication

All protected endpoints require a bearer token. Only registration, login, health, and the
documentation page are public. In particular, `GET /places`, `GET /tour-plans`, and
`GET /guides/{id}` require authentication.

## Register a tourist or guide

`POST /api/v1/auth/register` is public. Registration does not log the new user in and does
not return an access token. Admin self-registration is not supported.

Use the `account_type` property with the value `tourist` or `guide`.

Tourist body:

```json
{
  "account_type": "tourist",
  "full_name": "{FULL_NAME}",
  "email": "{EMAIL}",
  "password": "{PASSWORD}",
  "phone": "{PHONE}",
  "country": "{COUNTRY}"
}
```

Required fields: `full_name` (string, 1–150 trimmed characters), `email` (valid email,
3–255 characters), `password` (string, 8–255 characters and at least one ASCII letter and
digit), `phone` (string, 1–50 characters), and `country` (string, 1–100 characters).

Guide/Manager body:

```json
{
  "account_type": "guide",
  "full_name": "{FULL_NAME}",
  "email": "{EMAIL}",
  "password": "{PASSWORD}",
  "phone": "{PHONE}",
  "license_number": "{LICENSE_NUMBER}",
  "languages": "{LANGUAGES}",
  "experience_years": 0,
  "specialization": "{SPECIALIZATION}",
  "biography": "{BIOGRAPHY}"
}
```

Required fields: `full_name`, `email`, `password`, `phone`, `license_number` (string,
1–100 characters), `languages` (string, 1–255), `experience_years` (integer 0–100),
`specialization` (string, 1–255), and `biography` (string, 1–5000). Country is not a
Manager registration field. Unexpected fields are rejected with 400.

Success is HTTP 201 with `data.user` containing `id`, `full_name`, `email`, `phone`,
`country`, `role`, and `status`. Duplicate email or guide
license returns 409. Invalid account type, fields, email, or password returns 400.

## Log in

`POST /api/v1/auth/login` is public:

```json
{"email":"{EMAIL}","password":"{PASSWORD}"}
```

Success is HTTP 200. `data` contains `token`, `expires_at`, and `user`; the user object
contains `id`, `full_name`, `email`, `phone`, `country`, `role`, and `status`. Tokens expire
60 minutes after issuance.

Invalid credentials, a deactivated account, or a currently locked account return the same
HTTP 401 message. Five failed password attempts trigger a 15-minute lockout; a successful
login or elapsed lockout resets the failed-attempt counter. Avoid repeatedly retrying
credentials.

## Send an authenticated request

Send this header on protected requests:

```http
Authorization: Bearer {ACCESS_TOKEN}
```

Keep the token in an appropriately protected server-side secret/session store. Never put it
in a URL, query string, browser-visible shared code, public repository, or logs. Missing,
malformed, invalid, expired, revoked, or inactive-user tokens return 401.
Complete requests that check both HTTP and JSON status are in
[Integration examples](integration-examples.md).

## Log out

`POST /api/v1/auth/logout` requires a valid bearer token. Success returns HTTP 200 with
`data: []` and revokes that token. Reuse of the revoked token returns 401. Logout invalidates
the presented token; it does not imply that other tokens issued to the same user are revoked.

## Roles

The role strings returned by the API are `Admin`, `Manager`, and `Customer`. These
correspond to administrators, tour guides, and tourists.

| Access class | Meaning |
| --- | --- |
| Public | No token is required. |
| Any authenticated role | Active Admin, Manager, or Customer with a valid token. |
| Admin | Admin only. |
| Manager | Manager only. |
| Customer | Customer only. |
| Plan owner / assigned Manager | Manager may write a plan or its schedules only if they own that plan. A Manager may read participants if they own the plan or are assigned to the schedule. |

Admins can write any tour plan and its schedules. Admin guide assignment is exclusive to
Admins. Customers can read Published plans only, and their booking list/detail is restricted
to their own account. A booking's `customer_id` is always derived from the Customer token;
clients cannot book on behalf of a different account by supplying an identity field.


