<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/backend/config/database.php';

$pdo = Database::connection();
echo 'users=' . $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() . PHP_EOL;
$statement = $pdo->prepare('SELECT COUNT(*) FROM users WHERE email LIKE :prefix');
$statement->execute(['prefix' => 'phase4.%']);
echo 'phase4=' . $statement->fetchColumn() . PHP_EOL;
