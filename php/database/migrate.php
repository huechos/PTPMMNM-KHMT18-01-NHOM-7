<?php
declare(strict_types=1);

// Cổng chạy migration/schema MySQL dành cho backend LiveTube.
require_once __DIR__ . '/../src/Database.php';

try {
    $configuredDatabase = \LiveTube\Backend\Database::env('DB_NAME');
    if ($configuredDatabase !== '' && strtolower($configuredDatabase) !== 'livetube') {
        throw new RuntimeException(
            'schema.sql creates database livetube; set DB_NAME=livetube or update schema.sql for another database name.',
        );
    }
    $db = \LiveTube\Backend\Database::connectServer();
    $schema = file_get_contents(__DIR__ . '/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('Could not read the schema file.');
    }
    foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
        $db->exec($statement);
    }
    $db->exec('USE `livetube`');
    $columns = $db->query(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = 'livetube' AND TABLE_NAME = 'posts'",
    )->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('owner_name', $columns, true)) {
        $db->exec('ALTER TABLE posts ADD COLUMN owner_name VARCHAR(120) NULL');
    }
    if (!in_array('owner_id', $columns, true)) {
        $db->exec('ALTER TABLE posts ADD COLUMN owner_id VARCHAR(120) NULL');
    }
    fwrite(STDOUT, "Database schema is ready.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration failed: ' . $error->getMessage() . "\n");
    exit(1);
}
