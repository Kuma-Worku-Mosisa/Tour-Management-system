<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

const P7_API_BASE_DEFAULT = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1';

function p7_api_base(): string
{
    $base = getenv('P7_API_BASE');
    return is_string($base) && $base !== '' ? rtrim($base, '/') : P7_API_BASE_DEFAULT;
}

function p7_request(string $method, string $path, ?string $token = null, ?array $body = null): array
{
    $headers = ['Accept: application/json'];
    $options = [
        CURLOPT_CUSTOMREQUEST => strtoupper($method),
        CURLOPT_HTTPHEADER => &$headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
    ];
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        $options[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    if ($token !== null) {
        $headers[] = 'Authorization: Bearer ' . $token;
    }

    $handle = curl_init(p7_api_base() . $path);
    if ($handle === false) {
        throw new RuntimeException('Unable to initialize the HTTP client.');
    }
    curl_setopt_array($handle, $options);
    $raw = curl_exec($handle);
    $status = (int) curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $error = curl_error($handle);
    curl_close($handle);
    if ($raw === false) {
        throw new RuntimeException('HTTP request failed: ' . $error);
    }
    $json = json_decode((string) $raw, true);
    return [$status, is_array($json) ? $json : [], (string) $raw];
}

function p7_check(bool $condition, string $name): void
{
    global $p7Passes, $p7Failures;
    if ($condition) {
        $p7Passes[] = $name;
        echo "[PASS] {$name}\n";
    } else {
        $p7Failures[] = $name;
        echo "[FAIL] {$name}\n";
    }
}

function p7_require(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function p7_new_account(string $type, array &$fixture): array
{
    $suffix = bin2hex(random_bytes(6));
    $email = 'phase7.' . $type . '.' . $suffix . '@example.test';
    $password = 'Phase7Pass123!';
    if ($type === 'guide') {
        $body = [
            'account_type' => 'guide',
            'full_name' => 'Phase 7 Test Guide ' . $suffix,
            'email' => $email,
            'password' => $password,
            'phone' => '555-0100',
            'license_number' => 'P7-' . strtoupper($suffix),
            'languages' => 'English',
            'experience_years' => 2,
            'specialization' => 'Test',
            'biography' => 'Isolated Phase 7 test guide.',
        ];
    } else {
        $body = [
            'account_type' => 'tourist',
            'full_name' => 'Phase 7 Test Customer ' . $suffix,
            'email' => $email,
            'password' => $password,
            'phone' => '555-0101',
            'country' => 'Testland',
        ];
    }

    [$registerStatus, $registered] = p7_request('POST', '/auth/register', null, $body);
    p7_require(
        $registerStatus === 201 && is_array($registered['data']['user'] ?? null),
        'Test account registration failed: ' . $email
    );
    $userId = (int) $registered['data']['user']['id'];
    $fixture['user_ids'][] = $userId;

    [$loginStatus, $login] = p7_request('POST', '/auth/login', null, [
        'email' => $email,
        'password' => $password,
    ]);
    p7_require(
        $loginStatus === 200 && is_string($login['data']['token'] ?? null),
        'Test account login failed: ' . $email
    );
    $token = $login['data']['token'];
    $fixture['tokens'][] = $token;

    return ['id' => $userId, 'email' => $email, 'token' => $token];
}

function p7_login_demo(string $email, array &$fixture): string
{
    [$status, $response] = p7_request('POST', '/auth/login', null, [
        'email' => $email,
        'password' => 'Demo1234!',
    ]);
    p7_require($status === 200 && is_string($response['data']['token'] ?? null), 'Demo login failed.');
    $token = $response['data']['token'];
    $fixture['tokens'][] = $token;
    return $token;
}

function p7_create_plan(
    string $managerToken,
    array &$fixture,
    string $price = '100.00',
    int $seats = 10,
    string $statusValue = 'Published'
): int
{
    $pdo = Database::connection();
    $placeId = (int) $pdo->query('SELECT id FROM places ORDER BY id LIMIT 1')->fetchColumn();
    p7_require($placeId > 0, 'No place fixture is available for creating a tour plan.');

    [$status, $response] = p7_request('POST', '/tour-plans', $managerToken, [
        'title' => 'Phase7 Test Plan ' . bin2hex(random_bytes(5)),
        'description' => 'Isolated Phase 7 test plan.',
        'duration_days' => 2,
        'price' => $price,
        'currency' => 'USD',
        'max_participants' => $seats,
        'place_ids' => [$placeId],
        'status' => $statusValue,
    ]);
    p7_require(
        $status === 201 && is_numeric($response['data']['tour_plan']['id'] ?? null),
        'Test plan creation failed.'
    );
    $planId = (int) $response['data']['tour_plan']['id'];
    $fixture['plan_ids'][] = $planId;
    return $planId;
}

function p7_create_schedule(
    int $planId,
    string $managerToken,
    DateTimeImmutable $start,
    int $seats
): int {
    [$status, $response] = p7_request(
        'POST',
        '/tour-plans/' . $planId . '/schedules',
        $managerToken,
        [
            'start_datetime' => $start->format('Y-m-d H:i:s'),
            'end_datetime' => $start->modify('+8 hours')->format('Y-m-d H:i:s'),
            'meeting_point' => 'Phase 7 test lobby',
            'total_seats' => $seats,
        ]
    );
    p7_require(
        $status === 201 && is_numeric($response['data']['schedule']['id'] ?? null),
        'Test schedule creation failed: ' . (string) ($response['message'] ?? '')
    );
    $scheduleId = (int) $response['data']['schedule']['id'];
    $GLOBALS['p7Fixture']['schedule_ids'][] = $scheduleId;
    return $scheduleId;
}

function p7_create_booking(
    int $scheduleId,
    int $participantCount,
    array $names,
    string $token,
    bool $includeCustomerId = false
): array {
    $body = [
        'schedule_id' => $scheduleId,
        'participant_count' => $participantCount,
        'participant_names' => $names,
        'contact_phone' => '555-0199',
    ];
    if ($includeCustomerId) {
        $body['customer_id'] = 999999;
    }
    return p7_request('POST', '/bookings', $token, $body);
}

function p7_schedule_seats(int $scheduleId): array
{
    $statement = Database::connection()->prepare(
        "SELECT s.total_seats, s.available_seats, s.status,
                (SELECT COALESCE(SUM(b.participant_count), 0)
                 FROM bookings b
                 WHERE b.schedule_id = s.id AND b.status = 'Confirmed') AS confirmed_participants
         FROM schedules s WHERE s.id = :id"
    );
    $statement->execute(['id' => $scheduleId]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    p7_require($row !== false, 'Test schedule disappeared.');
    foreach (['total_seats', 'available_seats', 'confirmed_participants'] as $field) {
        $row[$field] = (int) $row[$field];
    }
    return $row;
}

function p7_cleanup(array $fixture): array
{
    $failures = [];
    foreach ($fixture['tokens'] ?? [] as $token) {
        try {
            [$status] = p7_request('POST', '/auth/logout', $token, []);
            if ($status !== 200) {
                $failures[] = 'Could not revoke a test token.';
            }
        } catch (Throwable $exception) {
            $failures[] = 'Could not revoke a test token: ' . $exception->getMessage();
        }
    }

    $pdo = Database::connection();
    try {
        $pdo->beginTransaction();
        foreach (array_unique($fixture['schedule_ids'] ?? []) as $scheduleId) {
            $pdo->prepare('DELETE FROM bookings WHERE schedule_id = :id')->execute(['id' => $scheduleId]);
            $pdo->prepare('DELETE FROM schedules WHERE id = :id')->execute(['id' => $scheduleId]);
        }
        foreach (array_unique($fixture['plan_ids'] ?? []) as $planId) {
            $pdo->prepare('DELETE FROM tour_plan_places WHERE tour_plan_id = :id')->execute(['id' => $planId]);
            $pdo->prepare('DELETE FROM tour_plans WHERE id = :id')->execute(['id' => $planId]);
        }
        foreach (array_unique($fixture['user_ids'] ?? []) as $userId) {
            $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $userId]);
            $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $userId]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $userId]);
        }
        $pdo->commit();
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $failures[] = 'Fixture cleanup failed: ' . $exception->getMessage();
    }
    return $failures;
}

function p7_summary(): never
{
    global $p7Passes, $p7Failures;
    echo "\nSummary: " . count($p7Passes) . ' PASS, ' . count($p7Failures) . " FAIL\n";
    exit($p7Failures === [] ? 0 : 1);
}

$p7Passes = [];
$p7Failures = [];
$p7Fixture = ['plan_ids' => [], 'schedule_ids' => [], 'user_ids' => [], 'tokens' => []];
