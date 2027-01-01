<?php

declare(strict_types=1);

$healthUrl = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1/health';
$docsUrl = 'http://127.0.0.1/webservice_TourMngmt_project/backend/public/api/v1/docs';

function phase6Get(string $url): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $json = json_decode((string) $raw, true);
    return [$status, is_array($json) ? $json : []];
}

[$healthStatus, $health] = phase6Get($healthUrl);
[$docsStatus, $docs] = phase6Get($docsUrl);

$passes = 0;
$failures = 0;

if ($healthStatus === 200
    && ($health['status'] ?? '') === 'success'
    && (($health['data']['database']['available'] ?? false) === true)) {
    echo "[PASS] Phase 3 health endpoint and database availability\n";
    $passes++;
} else {
    echo "[FAIL] Phase 3 health endpoint and database availability\n";
    $failures++;
}

if ($docsStatus === 200 && ($docs['status'] ?? '') === 'success') {
    echo "[PASS] Phase 3 docs endpoint\n";
    $passes++;
} else {
    echo "[FAIL] Phase 3 docs endpoint\n";
    $failures++;
}

$root = dirname(__DIR__);
require_once $root . '/backend/config/database.php';
$pdo = Database::connection();
$demo = $pdo->prepare(
    "SELECT email,role,status FROM users
     WHERE email IN ('admin@tourmanagement.local','mekdes.guide@tourmanagement.local','selam.customer@tourmanagement.local')
     ORDER BY email"
);
$demo->execute();
$rows = $demo->fetchAll(PDO::FETCH_ASSOC);
$expected = [
    'admin@tourmanagement.local' => ['Admin', 'Active'],
    'mekdes.guide@tourmanagement.local' => ['Manager', 'Active'],
    'selam.customer@tourmanagement.local' => ['Customer', 'Active'],
];
$demoOk = count($rows) === 3;
foreach ($rows as $row) {
    $demoOk = $demoOk
        && isset($expected[$row['email']])
        && $row['role'] === $expected[$row['email']][0]
        && $row['status'] === $expected[$row['email']][1];
}
if ($demoOk) {
    echo "[PASS] Demonstration account roles/statuses preserved\n";
    $passes++;
} else {
    echo "[FAIL] Demonstration account roles/statuses preserved\n";
    $failures++;
}

$phase4 = $pdo->prepare("SELECT COUNT(*) FROM users WHERE email LIKE 'phase4.%@example.test'");
$phase4->execute();
$phase5Plans = $pdo->prepare("SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'Phase5 Test %'");
$phase5Plans->execute();
$phase6 = $pdo->prepare("SELECT COUNT(*) FROM tour_plans WHERE title LIKE 'Phase6 %' OR title LIKE 'P6 %'");
$phase6->execute();
if ((int) $phase4->fetchColumn() === 0
    && (int) $phase5Plans->fetchColumn() === 0
    && (int) $phase6->fetchColumn() === 0) {
    echo "[PASS] Phase 4/5/6 test namespace cleanup\n";
    $passes++;
} else {
    echo "[FAIL] Phase 4/5/6 test namespace cleanup\n";
    $failures++;
}

echo "\nSummary: {$passes} PASS, {$failures} FAIL\n";
exit($failures === 0 ? 0 : 1);
