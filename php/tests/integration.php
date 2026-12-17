<?php
// Kiểm thử tích hợp MySQL và moderation service khi có CSDL test riêng.
declare(strict_types=1);

use LiveTube\Backend\ApiException;
use LiveTube\Backend\Classifier;
use LiveTube\Backend\Database;
use LiveTube\Backend\Http;
use LiveTube\Backend\ModerationService;

require_once __DIR__ . '/../src/Http.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/Text.php';
require_once __DIR__ . '/../src/Classifier.php';
require_once __DIR__ . '/../src/ModerationService.php';

final class FakeClassifier implements Classifier
{
    public array $outcomes = [];
    public array $requests = [];
    public array $options = [];
    public int $calls = 0;

    public function classify(string $requestId, string $text, array $options = []): array
    {
        $this->calls++;
        $this->requests[] = ['request_id' => $requestId, 'text' => $text];
        $this->options[] = $options;
        $outcome = array_shift($this->outcomes);
        if ($outcome instanceof Throwable) {
            throw $outcome;
        }
        return $outcome ?? ['label' => 'not_spam', 'score' => 0.05, 'reason' => null];
    }
}

function check(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function expectApiError(callable $operation, int $status): void
{
    try {
        $operation();
    } catch (ApiException $error) {
        check($error->status === $status, "Expected API status {$status}, got {$error->status}.");
        return;
    }
    throw new RuntimeException("Expected API error status {$status}.");
}

$testDatabase = getenv('TEST_DB_NAME') ?: '';
if (preg_match('/^[A-Za-z0-9_]+_test$/', $testDatabase) !== 1) {
    fwrite(STDERR, "Set TEST_DB_NAME to a dedicated database name ending in _test.\n");
    exit(2);
}
putenv('DB_NAME=' . $testDatabase);
putenv('DB_HOST=' . (getenv('TEST_DB_HOST') ?: '127.0.0.1'));
putenv('DB_PORT=' . (getenv('TEST_DB_PORT') ?: '3306'));
putenv('DB_USER=' . (getenv('TEST_DB_USER') ?: ''));
putenv('DB_PASSWORD=' . (getenv('TEST_DB_PASSWORD') ?: ''));

$db = Database::connect();
$schema = file_get_contents(__DIR__ . '/../database/schema.sql');
if ($schema === false) {
    throw new RuntimeException('Could not read schema file.');
}
foreach (array_filter(array_map('trim', explode(';', $schema))) as $statement) {
    $db->exec($statement);
}

$classifier = new FakeClassifier();
$service = new ModerationService($db, $classifier);
$originalClassifierSettings = $service->classifierSettings();
$postId = null;
try {
    $post = $service->createPost('Integration test ' . bin2hex(random_bytes(5)), 'Test post body');
    $postId = (int) $post['id'];
    check(\LiveTube\Backend\Text::length('bình luận tiếng Việt') === 20, 'UTF-8 length should count characters.');

    expectApiError(
        fn() => $service->submitComment($postId, '', '   ', 'empty-comment-001'),
        422,
    );
    expectApiError(
        fn() => $service->submitComment(PHP_INT_MAX, '', 'body', 'invalid-post-001'),
        404,
    );

    $classifier->outcomes[] = ['label' => 'not_spam', 'score' => 0.03, 'reason' => 'Normal comment'];
    $first = $service->submitComment($postId, 'Viewer', 'Tài liệu buổi 2 ở link này', 'success-request-001');
    check($first['comment']['status'] === 'published', 'A not_spam result should publish the comment.');
    check($first['comment']['classifier_label'] === 'not_spam', 'Classifier label should be persisted separately.');
    $replay = $service->submitComment($postId, 'Viewer', 'Tài liệu buổi 2 ở link này', 'success-request-001');
    check(!$replay['created'] && $replay['comment']['id'] === $first['comment']['id'], 'Idempotent replay should return the original comment.');
    check($classifier->calls === 1, 'Idempotent replay must not call the classifier again.');
    expectApiError(
        fn() => $service->submitComment($postId, 'Viewer', 'different text', 'success-request-001'),
        409,
    );

    $classifier->outcomes[] = new RuntimeException('simulated timeout');
    $failed = $service->submitComment($postId, '', 'Unclassified comment', 'timeout-request-001');
    check($failed['comment']['status'] === 'pending', 'Classifier failure must retain the comment as pending.');
    check($failed['comment']['classifier_error'] !== null, 'Classifier failure must be surfaced in stored state.');

    $classifier->outcomes[] = ['label' => 'not_spam', 'score' => 0.08, 'reason' => null];
    $retried = $service->retryClassification((int) $failed['comment']['id']);
    check($retried['status'] === 'published', 'Retry should classify the existing pending comment.');
    check($retried['id'] === $failed['comment']['id'], 'Retry must not create another comment.');
    check(
        $classifier->requests[1]['request_id'] === 'timeout-request-001'
            && $classifier->requests[2]['request_id'] === 'timeout-request-001',
        'Classifier retry must reuse the original request identifier.',
    );

    $service->moderate((int) $first['comment']['id'], 'hidden', 'Contains private information', 'moderator-test');
    $service->moderate((int) $first['comment']['id'], 'published', 'Reviewed and restored', 'moderator-test');
    $history = $service->moderationHistory((int) $first['comment']['id']);
    check(count($history) === 2, 'Each moderator state change should create a history record.');
    check($history[0]['previous_status'] === 'published' && $history[0]['new_status'] === 'hidden', 'History must store before/after status.');
    check($history[1]['moderator_id'] === 'moderator-test', 'History must store the moderator identity.');

    $qwenSettings = $service->saveClassifierSettings('qwen', 'strict');
    check(
        $qwenSettings['classifier_mode'] === 'qwen' && $qwenSettings['sensitivity'] === 'strict',
        'Moderator classifier settings should persist Qwen and its sensitivity.',
    );
    $defaultClassifier = new FakeClassifier();
    $qwenClassifier = new FakeClassifier();
    $qwenClassifier->outcomes[] = ['label' => 'hate', 'score' => null, 'reason' => 'Qwen review'];
    $configurableClassifier = new \LiveTube\Backend\ConfigurableClassifier($db, $defaultClassifier, $qwenClassifier);
    $selectedResult = $configurableClassifier->classify('qwen-request-001', 'A test comment');
    check($selectedResult['label'] === 'hate' && $qwenClassifier->calls === 1, 'Qwen should be selected from persisted settings.');
    check($qwenClassifier->options[0]['sensitivity'] === 'strict', 'The selected sensitivity should reach the Qwen classifier.');
    check($defaultClassifier->calls === 0, 'The default classifier should not run when Qwen is selected.');
    expectApiError(fn() => $service->saveClassifierSettings('invalid', 'balanced'), 422);
    $classifier->outcomes[] = ['label' => 'clean', 'score' => null, 'reason' => 'No abuse detected'];
    $qwenClean = $service->submitComment($postId, 'Viewer', 'Bình luận bình thường', 'qwen-clean-request-001');
    check($qwenClean['comment']['status'] === 'published', 'Qwen clean results should publish the comment.');
    check($qwenClean['comment']['classifier_score'] === null, 'Qwen results should not fabricate a confidence score.');
    $classifier->outcomes[] = ['label' => 'hate', 'score' => null, 'reason' => 'Qwen review'];
    $qwenHeld = $service->submitComment($postId, 'Viewer', 'Câu cần moderator xem', 'qwen-hold-request-001');
    check($qwenHeld['comment']['status'] === 'pending', 'Offensive AI categories should remain pending for human review.');

    $statisticsBefore = $service->moderationStatistics();
    $evaluationCases = [
        ['spam', 'spam', 'Tấn công spam thật', 'metric-spam-tp-001'],
        ['spam', 'not_spam', 'Không spam nhưng bị gắn nhãn spam', 'metric-spam-fp-001'],
        ['not_spam', 'spam', 'Spam bị bỏ lọt', 'metric-clean-fn-001'],
        ['not_spam', 'not_spam', 'Bình luận hợp lệ', 'metric-clean-tn-001'],
        ['hate', 'not_spam', 'Nhãn Qwen không thuộc bộ nhị phân', 'metric-qwen-excluded-001'],
    ];
    $evaluationComments = [];
    foreach ($evaluationCases as [$predictedLabel, $groundTruthLabel, $body, $requestId]) {
        $classifier->outcomes[] = [
            'label' => $predictedLabel,
            'score' => str_contains($requestId, 'qwen') ? null : 0.9,
            'reason' => null,
        ];
        $result = $service->submitComment($postId, 'Evaluator', $body, $requestId);
        $evaluationComments[] = [$result['comment'], $groundTruthLabel];
    }

    foreach ($evaluationComments as [$comment, $label]) {
        $savedEvaluation = $service->saveEvaluation(
            (int) $comment['id'],
            $label,
            'Integration test fixture',
            'CC0-1.0',
            'moderator-test',
        );
        check($savedEvaluation['source_name'] === 'Integration test fixture', 'Evaluation source should be retained.');
        check($savedEvaluation['license'] === 'CC0-1.0', 'Evaluation license should be retained.');
    }
    $updatedEvaluation = $service->saveEvaluation(
        (int) $evaluationComments[0][0]['id'],
        'spam',
        'Updated integration fixture',
        'CC0-1.0',
        'moderator-test',
    );
    check(
        $updatedEvaluation['source_name'] === 'Updated integration fixture',
        'Updating an evaluation should replace its provenance without creating a duplicate.',
    );
    expectApiError(
        fn() => $service->saveEvaluation((int) $evaluationComments[0][0]['id'], 'unknown', 'fixture', 'CC0-1.0', 'moderator-test'),
        422,
    );
    $statisticsAfter = $service->moderationStatistics();
    $evaluationStats = $statisticsAfter['classifier_evaluation'];
    check(
        $statisticsAfter['comments_by_status']['pending'] - $statisticsBefore['comments_by_status']['pending'] === 3
            && $statisticsAfter['comments_by_status']['published'] - $statisticsBefore['comments_by_status']['published'] === 2,
        'Status statistics should include pending and published comments.',
    );
    check(
        $evaluationStats['labeled_comments'] - $statisticsBefore['classifier_evaluation']['labeled_comments'] === 5
            && $evaluationStats['evaluated_comments'] - $statisticsBefore['classifier_evaluation']['evaluated_comments'] === 4
            && $evaluationStats['excluded_comments'] - $statisticsBefore['classifier_evaluation']['excluded_comments'] === 1,
        'Statistics should include labeled binary results and separately exclude Qwen labels.',
    );
    check(
        $evaluationStats['true_positive'] - $statisticsBefore['classifier_evaluation']['true_positive'] === 1
            && $evaluationStats['false_negative'] - $statisticsBefore['classifier_evaluation']['false_negative'] === 1
            && $evaluationStats['false_positive'] - $statisticsBefore['classifier_evaluation']['false_positive'] === 1
            && $evaluationStats['true_negative'] - $statisticsBefore['classifier_evaluation']['true_negative'] === 1,
        'Statistics should count each confusion-matrix outcome from ground-truth labels.',
    );

    putenv('MODERATOR_API_TOKEN=integration-token');
    putenv('MODERATOR_ID=moderator-test');
    $_SERVER['HTTP_AUTHORIZATION'] = '';
    expectApiError(fn() => Http::authorizeModerator(), 401);
    $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer integration-token';
    check(Http::authorizeModerator() === 'moderator-test', 'Configured moderator token should authorize the reviewer.');

    fwrite(STDOUT, "PHP backend integration checks passed.\n");
} finally {
    $service->saveClassifierSettings($originalClassifierSettings['classifier_mode'], $originalClassifierSettings['sensitivity']);
    if ($postId !== null) {
        $deleteEvaluations = $db->prepare('DELETE e FROM comment_evaluations e JOIN comments c ON c.id = e.comment_id WHERE c.post_id = :post_id');
        $deleteEvaluations->execute(['post_id' => $postId]);
        $deleteHistory = $db->prepare('DELETE FROM moderation_history WHERE comment_id IN (SELECT id FROM comments WHERE post_id = :post_id)');
        $deleteHistory->execute(['post_id' => $postId]);
        $deleteComments = $db->prepare('DELETE FROM comments WHERE post_id = :post_id');
        $deleteComments->execute(['post_id' => $postId]);
        $deletePost = $db->prepare('DELETE FROM posts WHERE id = :id');
        $deletePost->execute(['id' => $postId]);
    }
}
