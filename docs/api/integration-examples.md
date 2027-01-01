# 10. Integration examples

Replace `{BASE_URL}` with the shared address supplied by Group 9, including any required
deployment path but not `/api/v1`. For example, a format is
`https://{API_HOST}/{OPTIONAL_PATH}`. For local development, the format is
`http://localhost/{LOCAL_API_MOUNT}`; replace the mount placeholder with the path configured
on the API host. Localhost cannot be used from another machine as the API host. Use HTTPS
for deployed integrations.

Examples use placeholders for all credentials, tokens, IDs, participant details, and host
names. Supply real values through environment variables or a protected secret store. Check
both the HTTP status and the JSON `status` field; an HTTP request being sent does not mean
the operation succeeded.

## cURL (Bash and jq)

This helper rejects non-2xx HTTP responses and JSON responses whose `status` is not
`success`. It prints the API message for common authorization and conflict errors.

```bash
set -euo pipefail
BASE_URL="${GROUP9_BASE_URL:?Set GROUP9_BASE_URL to the supplied API base URL}"
API_BASE="${BASE_URL%/}/api/v1"
TOURIST_EMAIL="${TOURIST_EMAIL:?Set TOURIST_EMAIL}"
TOURIST_PASSWORD="${TOURIST_PASSWORD:?Set TOURIST_PASSWORD}"

request_json() {
  local raw http_status body message
  raw=$(curl --silent --show-error --write-out $'\n%{http_code}' "$@") || return $?
  http_status=${raw##*$'\n'}
  body=${raw%$'\n'*}

  if [[ ! "$http_status" =~ ^2 ]]; then
    message=$(printf '%s' "$body" | jq -r '.message // "No API error message"')
    printf 'HTTP %s: %s\n' "$http_status" "$message" >&2
    return 1
  fi
  if ! printf '%s' "$body" | jq -e '.status == "success"' >/dev/null; then
    printf 'HTTP %s returned a non-success API response.\n' "$http_status" >&2
    return 1
  fi
  printf '%s\n' "$body"
}

login_payload=$(jq -n --arg email "$TOURIST_EMAIL" --arg password "$TOURIST_PASSWORD" \
  '{email: $email, password: $password}')
login=$(request_json -X POST \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d "$login_payload" \
  "$API_BASE/auth/login")
ACCESS_TOKEN=$(printf '%s' "$login" | jq -er '.data.token')

places=$(request_json \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Accept: application/json" \
  -G --data-urlencode "keyword=${KEYWORD:?Set KEYWORD}" \
  --data-urlencode "page=1" \
  --data-urlencode "limit=20" \
  "$API_BASE/places")
```

Create a booking using the same Customer token. Set the schedule and count placeholders to
positive integer values and provide exactly that many participant names.

```bash
SCHEDULE_ID="${SCHEDULE_ID:?Set SCHEDULE_ID to a positive integer}"
PARTICIPANT_COUNT=2
PARTICIPANT_1="${PARTICIPANT_1:?Set PARTICIPANT_1}"
PARTICIPANT_2="${PARTICIPANT_2:?Set PARTICIPANT_2}"
CONTACT_PHONE="${CONTACT_PHONE:?Set CONTACT_PHONE}"

booking_payload=$(jq -n \
  --argjson schedule_id "$SCHEDULE_ID" \
  --argjson participant_count "$PARTICIPANT_COUNT" \
  --arg participant_1 "$PARTICIPANT_1" \
  --arg participant_2 "$PARTICIPANT_2" \
  --arg contact_phone "$CONTACT_PHONE" \
  '{schedule_id: $schedule_id, participant_count: $participant_count,
    participant_names: [$participant_1, $participant_2], contact_phone: $contact_phone}')
booking=$(request_json -X POST \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d "$booking_payload" \
  "$API_BASE/bookings")
```

## JavaScript Fetch

This example is intended for a trusted server-side JavaScript consumer. Do not embed
credentials or a shared bearer token in public browser code.

```js
const baseUrl = process.env.GROUP9_BASE_URL;
if (!baseUrl) throw new Error("Set GROUP9_BASE_URL to the supplied API base URL.");
const apiBase = `${baseUrl.replace(/\/+$/, "")}/api/v1`;

async function requestJson(path, { method = "GET", token, body } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok || result.status !== "success") {
    throw new Error(
      `API request failed (HTTP ${response.status}, ${result.status ?? "no status"}): ` +
      `${result.message ?? "No API message"}`
    );
  }
  return result.data;
}

const login = await requestJson("/auth/login", {
  method: "POST",
  body: {
    email: process.env.TOURIST_EMAIL,
    password: process.env.TOURIST_PASSWORD
  }
});
const accessToken = login.token;

const keyword = process.env.KEYWORD;
if (!keyword) throw new Error("Set KEYWORD to a search term.");
const placesQuery = new URLSearchParams({ keyword, page: "1", limit: "20" });
const places = await requestJson(`/places?${placesQuery}`, {
  token: accessToken
});

const scheduleId = Number(process.env.SCHEDULE_ID);
if (!Number.isInteger(scheduleId) || scheduleId < 1) {
  throw new Error("Set SCHEDULE_ID to a positive integer.");
}
const participantNames = [
  process.env.PARTICIPANT_1,
  process.env.PARTICIPANT_2
];
if (participantNames.some(name => !name)) {
  throw new Error("Set PARTICIPANT_1 and PARTICIPANT_2.");
}
const contactPhone = process.env.CONTACT_PHONE;
if (!contactPhone) throw new Error("Set CONTACT_PHONE.");

const booking = await requestJson("/bookings", {
  method: "POST",
  token: accessToken,
  body: {
    schedule_id: scheduleId,
    participant_count: 2,
    participant_names: participantNames,
    contact_phone: contactPhone
  }
});
```

The booking token must belong to the Customer making the booking. The API derives the
customer identity and price; do not send `customer_id` or a client-calculated total.

## PHP cURL

The helper checks the HTTP status and JSON response `status` for every request.

```php
<?php
$baseUrl = rtrim((string) getenv('GROUP9_BASE_URL'), '/');
if ($baseUrl === '') {
    throw new RuntimeException('Set GROUP9_BASE_URL to the supplied API base URL.');
}
$apiBase = $baseUrl . '/api/v1';

function apiRequest(string $url, string $method = 'GET', ?string $token = null, ?array $body = null): array
{
    $headers = ['Accept: application/json'];
    if ($token !== null) {
        $headers[] = 'Authorization: Bearer ' . $token;
    }
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
    }

    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($body !== null) {
        curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($body, JSON_THROW_ON_ERROR));
    }

    $responseBody = curl_exec($curl);
    if ($responseBody === false) {
        $error = curl_error($curl);
        curl_close($curl);
        throw new RuntimeException('API transport error: ' . $error);
    }
    $httpStatus = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);

    $result = json_decode($responseBody, true, 512, JSON_THROW_ON_ERROR);
    if ($httpStatus < 200 || $httpStatus >= 300 || ($result['status'] ?? null) !== 'success') {
        $message = $result['message'] ?? 'No API message';
        throw new RuntimeException(
            'API request failed (HTTP ' . $httpStatus . ', ' .
            ($result['status'] ?? 'no status') . '): ' . $message
        );
    }
    return $result['data'];
}

$login = apiRequest($apiBase . '/auth/login', 'POST', null, [
    'email' => getenv('TOURIST_EMAIL'),
    'password' => getenv('TOURIST_PASSWORD'),
]);
$accessToken = $login['token'];
$keyword = rawurlencode((string) getenv('KEYWORD'));
$scheduleId = filter_var(getenv('SCHEDULE_ID'), FILTER_VALIDATE_INT, [
    'options' => ['min_range' => 1],
]);
if ($scheduleId === false) {
    throw new RuntimeException('Set SCHEDULE_ID to a positive integer.');
}
$participant1 = getenv('PARTICIPANT_1');
$participant2 = getenv('PARTICIPANT_2');
$contactPhone = getenv('CONTACT_PHONE');
if (!$participant1 || !$participant2 || !$contactPhone) {
    throw new RuntimeException('Set PARTICIPANT_1, PARTICIPANT_2, and CONTACT_PHONE.');
}
$places = apiRequest($apiBase . '/places?keyword=' . $keyword . '&page=1&limit=20', 'GET', $accessToken);
$booking = apiRequest($apiBase . '/bookings', 'POST', $accessToken, [
    'schedule_id' => $scheduleId,
    'participant_count' => 2,
    'participant_names' => [$participant1, $participant2],
    'contact_phone' => $contactPhone,
]);
```

Keep the token in a protected server-side session or secret store; never place it in a URL,
public source code, or logs.
