<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Database.php';

try {
    $db = \LiveTube\Backend\Database::connect();
    $checks = [
        'Posts with blank titles or bodies' =>
            "SELECT COUNT(*) FROM posts WHERE TRIM(title) = '' OR TRIM(body) = ''",
        'Comments with blank bodies' =>
            "SELECT COUNT(*) FROM comments WHERE TRIM(body) = ''",
        'Comments without a post' =>
            'SELECT COUNT(*) FROM comments c LEFT JOIN posts p ON p.id = c.post_id WHERE p.id IS NULL',
        'Duplicate idempotency keys' =>
            'SELECT COUNT(*) FROM (SELECT idempotency_key FROM comments GROUP BY idempotency_key HAVING COUNT(*) > 1) duplicate_keys',
        'Classifier scores outside [0, 1]' =>
            'SELECT COUNT(*) FROM comments WHERE classifier_score < 0 OR classifier_score > 1',
        'Unknown classifier labels' =>
            "SELECT COUNT(*) FROM comments WHERE classifier_label IS NOT NULL
             AND classifier_label NOT IN ('spam', 'not_spam', 'clean', 'offensive', 'hate')",
        'Evaluations without a comment' =>
            'SELECT COUNT(*) FROM comment_evaluations e LEFT JOIN comments c ON c.id = e.comment_id WHERE c.id IS NULL',
        'Evaluations without source or license' =>
            "SELECT COUNT(*) FROM comment_evaluations WHERE TRIM(source_name) = '' OR TRIM(license) = ''",
        'History rows without a comment or audit details' =>
            "SELECT COUNT(*) FROM moderation_history h
             LEFT JOIN comments c ON c.id = h.comment_id
             WHERE c.id IS NULL OR TRIM(h.moderator_id) = '' OR TRIM(h.reason) = ''",
    ];

    $violations = 0;
    foreach ($checks as $description => $sql) {
        $count = (int) $db->query($sql)->fetchColumn();
        printf("%s: %s (%d)\n", $count === 0 ? 'OK' : 'FAIL', $description, $count);
        $violations += $count;
    }

    if ($violations > 0) {
        fwrite(STDERR, "Integrity check found {$violations} data issue(s).\n");
        exit(1);
    }
    fwrite(STDOUT, "Database integrity checks passed.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Integrity check failed: ' . $error->getMessage() . "\n");
    exit(2);
}
