<?php
declare(strict_types=1);

// Cổng chạy migration/schema MySQL dành cho backend LiveTube.
require_once __DIR__ . '/../src/Database.php';

try {
    $db = \LiveTube\Backend\Database::connect();
    $schema = file_get_contents(__DIR__ . '/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('Could not read the schema file.');
    }
    foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
        $db->exec($statement);
    }
    fwrite(STDOUT, "Database schema is ready.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Migration failed: ' . $error->getMessage() . "\n");
    exit(1);
}
