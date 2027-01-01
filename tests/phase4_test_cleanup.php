<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
$statement = $pdo->prepare(
    "SELECT id, email, role, status FROM users
     WHERE email LIKE :namespace"
);
$statement->execute(['namespace' => 'phase4.%@example.test']);
$affected = $statement->fetchAll(PDO::FETCH_ASSOC);

echo 'PHASE4_CLEANUP_PREVIEW affected=' . count($affected) . PHP_EOL;
foreach ($affected as $row) {
    echo 'id=' . $row['id'] . ' role=' . $row['role'] . ' status=' . $row['status'] . PHP_EOL;
}

if (!in_array('--execute', $argv, true)) {
    echo "PHASE4_TEST_CLEANUP NOT EXECUTED (preview only)\n";
    exit(0);
}

$pdo->beginTransaction();
try {
    foreach ($affected as $row) {
        $id = (int) $row['id'];
        $pdo->prepare('DELETE FROM api_tokens WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM guide_profiles WHERE user_id = :id')->execute(['id' => $id]);
        $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $id]);
    }
    $pdo->commit();
    echo "PHASE4_TEST_CLEANUP PASS affected=" . count($affected) . PHP_EOL;
} catch (Throwable $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "PHASE4_TEST_CLEANUP FAIL\n");
    exit(1);
}
