<?php
// Kiểm thử toàn bộ luồng demo file-backed, gồm live/comment/chặn người gửi.
declare(strict_types=1);

use LiveTube\Backend\ApiException;
use LiveTube\Backend\Classifier;
use LiveTube\Backend\DemoFileApi;
use LiveTube\Backend\QwenClassifierResponse;

require_once __DIR__ . '/../src/Http.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/Text.php';
require_once __DIR__ . '/../src/Classifier.php';
require_once __DIR__ . '/../src/DemoFileApi.php';

final class DemoTestClassifier implements Classifier
{
    public array $options = [];

    public function classify(string $requestId, string $text, array $options = []): array
    {
        $this->options[] = $options;
        return QwenClassifierResponse::parse(
            '{"label":"insult","reason":"Mô hình giả lập đánh dấu để moderator xem.","evidence":[]}',
        );
    }
}

function assertDemo(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

$directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'livetube-demo-test-' . bin2hex(random_bytes(6));
if (!mkdir($directory, 0700, true)) {
    throw new RuntimeException('Could not create temporary demo test directory.');
}
$path = $directory . DIRECTORY_SEPARATOR . 'state.json';
$classifier = new DemoTestClassifier();
try {
    $api = new DemoFileApi($path, $classifier);
    assertDemo(count($api->listPosts()) === 1, 'Demo store should seed a sample post.');
    assertDemo(count($api->listModerationComments(['post_id' => '1'])) === 5, 'Demo store should seed virtual comments.');
    assertDemo(count($api->listPublishedComments(1)) === 2, 'Public route should return published samples only.');

    try {
        $api->submitComment(1, 'Tester', '   ', 'demo-empty-comment');
        throw new RuntimeException('Empty virtual comment should be rejected.');
    } catch (ApiException $error) {
        assertDemo($error->status === 422, 'Empty virtual comment should return 422.');
    }

    $spam = $api->submitComment(1, 'Tester', 'Mua ngay ưu đãi, kiếm tiền nhanh', 'demo-spam-request-1');
    assertDemo($spam['comment']['status'] === 'pending', 'Virtual spam should be held for review.');
    $replay = $api->submitComment(1, 'Tester', 'Mua ngay ưu đãi, kiếm tiền nhanh', 'demo-spam-request-1');
    assertDemo(!$replay['created'] && $replay['comment']['id'] === $spam['comment']['id'], 'Virtual replay should not duplicate comments.');

    $settings = $api->saveClassifierSettings('qwen', 'strict');
    assertDemo($settings['classifier_mode'] === 'qwen', 'Qwen setting should persist in virtual data.');
    $qwen = $api->submitComment(1, 'Tester', 'Nội dung gửi qua classifier giả lập', 'demo-qwen-request-1');
    assertDemo($qwen['comment']['status'] === 'pending', 'Qwen unsafe results should remain pending.');
    assertDemo($qwen['comment']['classifier_label'] === 'hate', 'Qwen label should be persisted.');
    assertDemo($classifier->options[0]['sensitivity'] === 'strict', 'Qwen sensitivity should be forwarded.');

    $evaluation = $api->saveEvaluation(
        (int) $spam['comment']['id'],
        'not_spam',
        'Demo test fixture',
        'CC0-1.0',
        'demo-moderator',
    );
    assertDemo($evaluation['annotator_id'] === 'demo-moderator', 'Evaluation should retain the moderator identity.');
    $evaluation = $api->saveEvaluation(
        (int) $spam['comment']['id'],
        'spam',
        'Updated demo fixture',
        'CC BY 4.0',
        'demo-moderator',
    );
    assertDemo($evaluation['ground_truth_label'] === 'spam', 'Evaluation should be replaceable by comment.');
    $evaluatedComment = $api->listModerationComments(['post_id' => '1']);
    $evaluatedComment = array_values(array_filter($evaluatedComment, static fn(array $comment): bool =>
        $comment['id'] === $spam['comment']['id']))[0];
    assertDemo(
        $evaluatedComment['ground_truth_label'] === 'spam'
            && $evaluatedComment['evaluation_license'] === 'CC BY 4.0',
        'Moderation queue should expose saved evaluation provenance.',
    );
    $statistics = $api->moderationStatistics();
    assertDemo(
        $statistics['comments_by_status'] === ['pending' => 4, 'published' => 2, 'hidden' => 1],
        'Statistics should report all virtual comments by current status.',
    );
    assertDemo(
        $statistics['classifier_evaluation']['true_positive'] === 1
            && $statistics['classifier_evaluation']['excluded_comments'] === 0,
        'Statistics should compare virtual classifier output with ground truth.',
    );
    try {
        $api->saveEvaluation((int) $spam['comment']['id'], 'unknown', 'Fixture', 'CC0-1.0', 'demo-moderator');
        throw new RuntimeException('Invalid evaluation labels should be rejected.');
    } catch (ApiException $error) {
        assertDemo($error->status === 422, 'Invalid evaluation labels should return 422.');
    }

    $moderated = $api->moderate((int) $spam['comment']['id'], 'published', 'Đã rà soát nội dung.', 'demo-moderator');
    assertDemo($moderated['status'] === 'published', 'Moderator decision should update virtual state.');
    $history = $api->moderationHistory((int) $spam['comment']['id']);
    assertDemo(count($history) === 1 && $history[0]['previous_status'] === 'pending', 'Virtual history should record before/after status.');

    $blocked = $api->blockAuthor('blocked-user@example.test', 'demo-moderator', 'Repeated harassment');
    assertDemo($blocked['author_name'] === 'blocked-user@example.test', 'Block author should persist.');
    assertDemo(count($api->listBlockedAuthors()) === 1, 'Blocked authors should be listed.');
    try {
        $api->submitComment(1, 'blocked-user@example.test', 'I should be blocked', 'demo-blocked-request-1');
        throw new RuntimeException('Blocked author should not be able to submit.');
    } catch (ApiException $error) {
        assertDemo($error->status === 403 && $error->errorCode === 'author_blocked', 'Blocked author should return 403.');
    }
    $unblocked = $api->unblockAuthor('blocked-user@example.test');
    assertDemo($unblocked['unblocked'], 'Unblock author should remove the block.');

    $sharedLive = $api->createPost('Shared live', 'Shared live body', 'Test Streamer', 'streamer@example.test');
    $ended = $api->endPost((int) $sharedLive['id'], 'streamer@example.test');
    assertDemo($ended['ended'], 'Post owner should be able to end a shared live.');
    assertDemo(!array_filter($api->listPosts(), static fn(array $post): bool =>
        (int) $post['id'] === (int) $sharedLive['id']), 'Ended live should disappear from post listing.');

    $api->reset();
    assertDemo(count($api->listModerationComments(['post_id' => '1'])) === 5, 'Reset should restore the virtual sample data.');
    assertDemo($api->moderationStatistics()['classifier_evaluation']['labeled_comments'] === 0, 'Reset should clear virtual evaluation labels.');
    fwrite(STDOUT, "PHP file-backed demo checks passed.\n");
} finally {
    if (is_file($path) && !unlink($path)) {
        throw new RuntimeException('Could not remove temporary demo test file.');
    }
    if (is_dir($directory) && !rmdir($directory)) {
        throw new RuntimeException('Could not remove temporary demo test directory.');
    }
}
