<?php
declare(strict_types=1);

// Backend demo lưu state trong JSON: seed dữ liệu, API thử nghiệm và nghiệp vụ không CSDL.
namespace LiveTube\Backend;

use Throwable;

final class DemoFileApi
{
    public function __construct(
        private readonly string $path,
        private readonly Classifier $qwenClassifier,
    ) {
        $directory = dirname($this->path);
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new \RuntimeException('Could not create the virtual-data directory.');
        }
        $this->withState(static function (array &$state): void {
        });
    }

    public function handle(string $method, string $path): never
    {
        if ($method === 'GET' && $path === '/api/v1/posts') {
            Http::respond(200, ['data' => $this->listPosts()]);
        }
        if ($method === 'POST' && $path === '/api/v1/posts') {
            $body = Http::jsonBody();
            Http::respond(201, ['data' => $this->createPost(
                Http::stringField($body, 'title'),
                Http::stringField($body, 'body'),
                Http::stringField($body, 'owner_name', false),
                Http::stringField($body, 'owner_id', false),
            )]);
        }
        if (preg_match('#^/api/v1/posts/([1-9][0-9]*)$#', $path, $matches) === 1 && $method === 'DELETE') {
            $ownerId = is_string($_GET['owner_id'] ?? null) ? (string) $_GET['owner_id'] : '';
            Http::respond(200, ['data' => $this->endPost((int) $matches[1], $ownerId)]);
        }
        if (preg_match('#^/api/v1/posts/([1-9][0-9]*)/comments$#', $path, $matches) === 1) {
            $postId = (int) $matches[1];
            if ($method === 'GET') {
                Http::respond(200, ['data' => $this->listPublishedComments($postId)]);
            }
            if ($method === 'POST') {
                $body = Http::jsonBody();
                $result = $this->submitComment(
                    $postId,
                    Http::stringField($body, 'author_name', false),
                    Http::stringField($body, 'body'),
                    $_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? '',
                );
                $comment = $result['comment'];
                Http::respond($result['created'] ? 201 : 200, [
                    'data' => $this->publicSubmission($comment),
                    'classification' => $comment['classifier_error'] === null ? 'completed' : 'pending_retry',
                    'idempotent_replay' => !$result['created'],
                ]);
            }
        }
        if ($path === '/api/v1/moderation/comments' && $method === 'GET') {
            Http::authorizeModerator();
            $filters = [];
            foreach (['post_id', 'status', 'from', 'to', 'limit', 'offset'] as $key) {
                if (isset($_GET[$key]) && $_GET[$key] !== '') {
                    if (!is_string($_GET[$key]) && !is_int($_GET[$key])) {
                        throw new ApiException(422, 'invalid_filter', "{$key} must be a single value.");
                    }
                    $filters[$key] = $_GET[$key];
                }
            }
            Http::respond(200, ['data' => $this->listModerationComments($filters)]);
        }
        if ($path === '/api/v1/moderation/statistics' && $method === 'GET') {
            Http::authorizeModerator();
            Http::respond(200, ['data' => $this->moderationStatistics()]);
        }
        if ($path === '/api/v1/moderation/settings' && $method === 'GET') {
            Http::authorizeModerator();
            Http::respond(200, ['data' => $this->classifierSettings()]);
        }
        if ($path === '/api/v1/moderation/settings' && $method === 'PUT') {
            Http::authorizeModerator();
            $body = Http::jsonBody();
            Http::respond(200, ['data' => $this->saveClassifierSettings(
                Http::stringField($body, 'classifier'),
                Http::stringField($body, 'sensitivity'),
            )]);
        }
        if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/evaluation$#', $path, $matches) === 1
            && $method === 'PUT') {
            $moderatorId = Http::authorizeModerator();
            $body = Http::jsonBody();
            Http::respond(200, ['data' => $this->saveEvaluation(
                (int) $matches[1],
                Http::stringField($body, 'ground_truth_label'),
                Http::stringField($body, 'source_name'),
                Http::stringField($body, 'license'),
                $moderatorId,
            )]);
        }
        if ($path === '/api/v1/moderation/blocked-users' && $method === 'GET') {
            Http::authorizeModerator();
            Http::respond(200, ['data' => $this->listBlockedAuthors()]);
        }
        if ($path === '/api/v1/moderation/blocked-users' && $method === 'POST') {
            $moderatorId = Http::authorizeModerator();
            $body = Http::jsonBody();
            Http::respond(200, ['data' => $this->blockAuthor(
                Http::stringField($body, 'author_name'),
                $moderatorId,
                Http::stringField($body, 'reason', false),
            )]);
        }
        if ($path === '/api/v1/moderation/blocked-users' && $method === 'DELETE') {
            Http::authorizeModerator();
            $author = is_string($_GET['author_name'] ?? null) ? (string) $_GET['author_name'] : '';
            Http::respond(200, ['data' => $this->unblockAuthor($author)]);
        }
        if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/history$#', $path, $matches) === 1
            && $method === 'GET') {
            Http::authorizeModerator();
            Http::respond(200, ['data' => $this->moderationHistory((int) $matches[1])]);
        }
        if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/retry-classification$#', $path, $matches) === 1
            && $method === 'POST') {
            Http::authorizeModerator();
            Http::respond(200, ['data' => $this->retryClassification((int) $matches[1])]);
        }
        if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)$#', $path, $matches) === 1
            && $method === 'PATCH') {
            $moderatorId = Http::authorizeModerator();
            $body = Http::jsonBody();
            Http::respond(200, ['data' => $this->moderate(
                (int) $matches[1],
                Http::stringField($body, 'status'),
                Http::stringField($body, 'reason'),
                $moderatorId,
            )]);
        }
        if ($method === 'POST' && $path === '/api/v1/demo/reset') {
            Http::authorizeModerator();
            $this->reset();
            Http::respond(200, ['data' => ['reset' => true]]);
        }

        Http::respond(404, ['error' => ['code' => 'route_not_found', 'message' => 'API route was not found.']]);
    }

    public function listPosts(): array
    {
        return $this->withState(static function (array &$state): array {
            $posts = $state['posts'];
            usort($posts, static fn(array $left, array $right): int =>
                [$right['created_at'], $right['id']] <=> [$left['created_at'], $left['id']]);
            return $posts;
        }, false);
    }

    public function createPost(string $title, string $body, string $ownerName = '', string $ownerId = ''): array
    {
        $title = trim($title);
        $body = trim($body);
        if ($title === '' || Text::length($title) > 255 || $body === '' || Text::length($body) > 10000) {
            throw new ApiException(422, 'invalid_post', 'Title and body are required and must be within the size limits.');
        }
        return $this->withState(static function (array &$state) use ($title, $body, $ownerName, $ownerId): array {
            $post = [
                'id' => $state['next_post_id']++,
                'title' => $title,
                'body' => $body,
                'owner_name' => $ownerName !== '' ? $ownerName : null,
                'owner_id' => $ownerId !== '' ? $ownerId : null,
                'created_at' => gmdate('Y-m-d H:i:s'),
            ];
            $state['posts'][] = $post;
            return $post;
        });
    }

    public function endPost(int $postId, string $ownerId): array
    {
        return $this->withState(static function (array &$state) use ($postId, $ownerId): array {
            $postIndex = null;
            foreach ($state['posts'] as $index => $post) {
                if ((int) $post['id'] === $postId) {
                    $postIndex = $index;
                    break;
                }
            }
            if ($postIndex === null) {
                throw new ApiException(404, 'post_not_found', 'Livestream không tồn tại.');
            }
            $post = $state['posts'][$postIndex];
            if ((int) $postId === 1) {
                throw new ApiException(409, 'cannot_end_seed_live', 'Livestream mẫu không thể kết thúc qua API này.');
            }
            $storedOwnerId = (string) ($post['owner_id'] ?? '');
            if ($storedOwnerId === '' || strcasecmp($storedOwnerId, trim($ownerId)) !== 0) {
                throw new ApiException(403, 'not_post_owner', 'Chỉ chủ livestream mới có thể kết thúc.');
            }
            array_splice($state['posts'], $postIndex, 1);
            $state['comments'] = array_values(array_filter(
                $state['comments'],
                static fn(array $comment): bool => (int) $comment['post_id'] !== $postId,
            ));
            return ['id' => $postId, 'ended' => true];
        });
    }

    public function listPublishedComments(int $postId): array
    {
        return $this->withState(static function (array &$state) use ($postId): array {
            self::requirePost($state, $postId);
            return array_values(array_map(
                static fn(array $comment): array => [
                    'id' => $comment['id'],
                    'post_id' => $comment['post_id'],
                    'author_name' => $comment['author_name'],
                    'body' => $comment['body'],
                    'status' => $comment['status'],
                    'created_at' => $comment['created_at'],
                ],
                array_filter($state['comments'], static fn(array $comment): bool =>
                    $comment['post_id'] === $postId && $comment['status'] === 'published'),
            ));
        }, false);
    }

    public function submitComment(int $postId, string $author, string $body, string $idempotencyKey): array
    {
        $author = trim($author);
        $body = trim($body);
        if ($body === '' || Text::length($body) > 5000) {
            throw new ApiException(422, 'invalid_comment', 'Comment text is required and must not exceed 5000 characters.');
        }
        if (Text::length($author) > 120) {
            throw new ApiException(422, 'invalid_author', 'Author name must not exceed 120 characters.');
        }
        if (preg_match('/^[A-Za-z0-9._:-]{8,128}$/', $idempotencyKey) !== 1) {
            throw new ApiException(422, 'invalid_idempotency_key', 'Idempotency-Key must be 8-128 safe characters.');
        }

        $result = $this->withState(static function (array &$state) use ($postId, $author, $body, $idempotencyKey): array {
            self::requirePost($state, $postId);
            foreach (($state['blocked_users'] ?? []) as $blocked) {
                if (strcasecmp((string) $blocked['author_name'], $author) === 0) {
                    throw new ApiException(403, 'author_blocked', 'Người gửi này đã bị người kiểm duyệt chặn.');
                }
            }
            foreach ($state['comments'] as $comment) {
                if ($comment['idempotency_key'] !== $idempotencyKey) {
                    continue;
                }
                if ($comment['post_id'] !== $postId || $comment['body'] !== $body) {
                    throw new ApiException(409, 'idempotency_conflict', 'This Idempotency-Key was already used for a different comment.');
                }
                return ['comment' => $comment, 'created' => false];
            }
            $now = gmdate('Y-m-d H:i:s');
            $comment = [
                'id' => $state['next_comment_id']++,
                'post_id' => $postId,
                'author_name' => $author !== '' ? $author : null,
                'body' => $body,
                'idempotency_key' => $idempotencyKey,
                'status' => 'pending',
                'decision_source' => 'classifier',
                'classifier_label' => null,
                'classifier_score' => null,
                'classifier_reason' => null,
                'classifier_error' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
            $state['comments'][] = $comment;
            return ['comment' => $comment, 'created' => true];
        });
        if (!$result['created']) {
            return $result;
        }
        return ['comment' => $this->classifyAndSave($result['comment']), 'created' => true];
    }

    public function listBlockedAuthors(): array
    {
        return $this->withState(static fn(array &$state): array =>
            array_map(static fn(array $blocked): array => [
                'author_name' => $blocked['author_name'],
                'moderator_id' => $blocked['moderator_id'],
                'reason' => $blocked['reason'],
                'created_at' => $blocked['created_at'],
            ], $state['blocked_users'] ?? []), false);
    }

    public function blockAuthor(string $author, string $moderatorId, string $reason = ''): array
    {
        $author = trim($author);
        if ($author === '' || Text::length($author) > 120) {
            throw new ApiException(422, 'invalid_author', 'Author name is required and must not exceed 120 characters.');
        }
        return $this->withState(function (array &$state) use ($author, $moderatorId, $reason): array {
            if (!isset($state['blocked_users']) || !is_array($state['blocked_users'])) {
                $state['blocked_users'] = [];
            }
            foreach ($state['blocked_users'] as &$blocked) {
                if (strcasecmp((string) $blocked['author_name'], $author) === 0) {
                    return $blocked;
                }
            }
            unset($blocked);
            $blocked = [
                'author_name' => $author,
                'moderator_id' => $moderatorId,
                'reason' => $reason !== '' ? $reason : null,
                'created_at' => gmdate('Y-m-d H:i:s'),
            ];
            $state['blocked_users'][] = $blocked;
            foreach ($state['comments'] as &$comment) {
                if (strcasecmp((string) ($comment['author_name'] ?? ''), $author) === 0) {
                    $comment['status'] = 'hidden';
                    $comment['updated_at'] = gmdate('Y-m-d H:i:s');
                }
            }
            unset($comment);
            return $blocked;
        });
    }

    public function unblockAuthor(string $author): array
    {
        $author = trim($author);
        if ($author === '') {
            throw new ApiException(422, 'invalid_author', 'Author name is required.');
        }
        return $this->withState(static function (array &$state) use ($author): array {
            $before = count($state['blocked_users']);
            $state['blocked_users'] = array_values(array_filter(
                $state['blocked_users'] ?? [],
                static fn(array $blocked): bool => strcasecmp((string) $blocked['author_name'], $author) !== 0,
            ));
            return ['author_name' => $author, 'unblocked' => count($state['blocked_users']) !== $before];
        });
    }

    public function retryClassification(int $commentId): array
    {
        $comment = $this->findComment($commentId);
        if ($comment['status'] !== 'pending' || $comment['decision_source'] !== 'classifier') {
            throw new ApiException(409, 'not_pending', 'Only classifier-pending comments can be classified again.');
        }
        return $this->classifyAndSave($comment);
    }

    public function listModerationComments(array $filters): array
    {
        $postId = null;
        if (isset($filters['post_id'])) {
            $postId = filter_var($filters['post_id'], FILTER_VALIDATE_INT);
            if ($postId === false || $postId < 1) {
                throw new ApiException(422, 'invalid_post_id', 'post_id must be a positive integer.');
            }
        }
        if (isset($filters['status']) && !in_array($filters['status'], ['pending', 'published', 'hidden'], true)) {
            throw new ApiException(422, 'invalid_status', 'Status must be pending, published, or hidden.');
        }
        $limit = filter_var($filters['limit'] ?? 50, FILTER_VALIDATE_INT);
        $offset = filter_var($filters['offset'] ?? 0, FILTER_VALIDATE_INT);
        if ($limit === false || $limit < 1 || $limit > 100 || $offset === false || $offset < 0 || $offset > 10000) {
            throw new ApiException(422, 'invalid_pagination', 'Limit must be 1-100 and offset must be 0-10000.');
        }

        return $this->withState(static function (array &$state) use ($filters, $postId, $limit, $offset): array {
            $comments = array_values(array_filter($state['comments'], static function (array $comment) use ($filters, $postId): bool {
                if ($postId !== null && $comment['post_id'] !== $postId) {
                    return false;
                }
                if (isset($filters['status']) && $comment['status'] !== $filters['status']) {
                    return false;
                }
                foreach (['from' => '00:00:00', 'to' => '23:59:59'] as $key => $time) {
                    if (!isset($filters[$key])) {
                        continue;
                    }
                    $date = \DateTimeImmutable::createFromFormat('!Y-m-d', (string) $filters[$key]);
                    if ($date === false || $date->format('Y-m-d') !== $filters[$key]) {
                        throw new ApiException(422, 'invalid_date', "{$key} must use the YYYY-MM-DD format.");
                    }
                    $boundary = $date->format('Y-m-d') . ' ' . $time;
                    if (($key === 'from' && $comment['created_at'] < $boundary)
                        || ($key === 'to' && $comment['created_at'] > $boundary)) {
                        return false;
                    }
                }
                return true;
            }));
            usort($comments, static fn(array $left, array $right): int =>
                [$right['created_at'], $right['id']] <=> [$left['created_at'], $left['id']]);
            $evaluations = [];
            foreach ($state['evaluations'] as $evaluation) {
                $evaluations[$evaluation['comment_id']] = $evaluation;
            }
            return array_map(static function (array $comment) use ($evaluations): array {
                $evaluation = $evaluations[$comment['id']] ?? null;
                return array_merge($comment, [
                    'ground_truth_label' => $evaluation['ground_truth_label'] ?? null,
                    'evaluation_source' => $evaluation['source_name'] ?? null,
                    'evaluation_license' => $evaluation['license'] ?? null,
                ]);
            }, array_slice($comments, $offset, $limit));
        }, false);
    }

    public function moderationStatistics(): array
    {
        return $this->withState(static function (array &$state): array {
            $statusCounts = ['pending' => 0, 'published' => 0, 'hidden' => 0];
            foreach ($state['comments'] as $comment) {
                $statusCounts[$comment['status']]++;
            }

            $counts = [
                'labeled_comments' => 0,
                'evaluated_comments' => 0,
                'excluded_comments' => 0,
                'true_positive' => 0,
                'false_negative' => 0,
                'false_positive' => 0,
                'true_negative' => 0,
            ];
            foreach ($state['evaluations'] as $evaluation) {
                $counts['labeled_comments']++;
                $commentIndex = self::commentIndex($state, $evaluation['comment_id']);
                $prediction = $state['comments'][$commentIndex]['classifier_label'];
                if (!in_array($prediction, ['spam', 'not_spam'], true)) {
                    $counts['excluded_comments']++;
                    continue;
                }
                $counts['evaluated_comments']++;
                if ($evaluation['ground_truth_label'] === 'spam' && $prediction === 'spam') {
                    $counts['true_positive']++;
                } elseif ($evaluation['ground_truth_label'] === 'spam') {
                    $counts['false_negative']++;
                } elseif ($prediction === 'spam') {
                    $counts['false_positive']++;
                } else {
                    $counts['true_negative']++;
                }
            }

            $precisionDenominator = $counts['true_positive'] + $counts['false_positive'];
            $recallDenominator = $counts['true_positive'] + $counts['false_negative'];
            return [
                'comments_by_status' => $statusCounts,
                'classifier_evaluation' => $counts + [
                    'precision' => $precisionDenominator === 0
                        ? null
                        : round($counts['true_positive'] / $precisionDenominator, 4),
                    'recall' => $recallDenominator === 0
                        ? null
                        : round($counts['true_positive'] / $recallDenominator, 4),
                ],
            ];
        }, false);
    }

    public function saveEvaluation(
        int $commentId,
        string $label,
        string $sourceName,
        string $license,
        string $annotatorId,
    ): array {
        if (!in_array($label, ['spam', 'not_spam'], true)) {
            throw new ApiException(422, 'invalid_evaluation_label', 'Ground-truth label must be spam or not_spam.');
        }
        $sourceName = trim($sourceName);
        $license = trim($license);
        if ($sourceName === '' || Text::length($sourceName) > 255) {
            throw new ApiException(422, 'invalid_evaluation_source', 'Evaluation source is required and must not exceed 255 characters.');
        }
        if ($license === '' || Text::length($license) > 128) {
            throw new ApiException(422, 'invalid_evaluation_license', 'Evaluation license is required and must not exceed 128 characters.');
        }
        if ($annotatorId === '' || Text::length($annotatorId) > 128) {
            throw new \RuntimeException('Configured moderator ID must not exceed 128 characters.');
        }

        return $this->withState(static function (array &$state) use (
            $commentId,
            $label,
            $sourceName,
            $license,
            $annotatorId,
        ): array {
            self::commentIndex($state, $commentId);
            $evaluation = [
                'comment_id' => $commentId,
                'ground_truth_label' => $label,
                'source_name' => $sourceName,
                'license' => $license,
                'annotator_id' => $annotatorId,
                'updated_at' => gmdate('Y-m-d H:i:s'),
            ];
            foreach ($state['evaluations'] as $index => $existing) {
                if ($existing['comment_id'] === $commentId) {
                    $evaluation['created_at'] = $existing['created_at'];
                    $state['evaluations'][$index] = $evaluation;
                    return $evaluation;
                }
            }
            $evaluation['created_at'] = $evaluation['updated_at'];
            $state['evaluations'][] = $evaluation;
            return $evaluation;
        });
    }

    public function classifierSettings(): array
    {
        return $this->withState(static fn(array &$state): array => $state['settings'], false);
    }

    public function saveClassifierSettings(string $mode, string $sensitivity): array
    {
        if (!in_array($mode, ['default', 'qwen'], true)) {
            throw new ApiException(422, 'invalid_classifier', 'Classifier mode must be default or qwen.');
        }
        if (!in_array($sensitivity, ['strict', 'balanced', 'lenient'], true)) {
            throw new ApiException(422, 'invalid_sensitivity', 'Sensitivity must be strict, balanced, or lenient.');
        }
        return $this->withState(static function (array &$state) use ($mode, $sensitivity): array {
            $state['settings'] = [
                'classifier_mode' => $mode,
                'sensitivity' => $sensitivity,
            ];
            return $state['settings'];
        });
    }

    public function moderate(int $commentId, string $status, string $reason, string $moderatorId): array
    {
        if (!in_array($status, ['published', 'hidden'], true)) {
            throw new ApiException(422, 'invalid_decision', 'Decision must be published or hidden.');
        }
        $reason = trim($reason);
        if ($reason === '' || Text::length($reason) > 1000) {
            throw new ApiException(422, 'invalid_reason', 'A reason of 1-1000 characters is required.');
        }
        return $this->withState(static function (array &$state) use ($commentId, $status, $reason, $moderatorId): array {
            $index = self::commentIndex($state, $commentId);
            $before = $state['comments'][$index]['status'];
            if ($before !== $status) {
                $state['comments'][$index]['status'] = $status;
                $state['comments'][$index]['decision_source'] = 'moderator';
                $state['comments'][$index]['updated_at'] = gmdate('Y-m-d H:i:s');
                $state['moderation_history'][] = [
                    'id' => $state['next_history_id']++,
                    'comment_id' => $commentId,
                    'previous_status' => $before,
                    'new_status' => $status,
                    'moderator_id' => $moderatorId,
                    'reason' => $reason,
                    'created_at' => gmdate('Y-m-d H:i:s'),
                ];
            }
            return $state['comments'][$index];
        });
    }

    public function moderationHistory(int $commentId): array
    {
        return $this->withState(static function (array &$state) use ($commentId): array {
            self::commentIndex($state, $commentId);
            return array_values(array_filter($state['moderation_history'], static fn(array $entry): bool =>
                $entry['comment_id'] === $commentId));
        }, false);
    }

    public function reset(): void
    {
        $this->withState(static function (array &$state): void {
            $state = self::seedState();
        });
    }

    private function classifyAndSave(array $comment): array
    {
        $settings = $this->classifierSettings();
        try {
            if ($settings['classifier_mode'] === 'qwen') {
                $result = $this->qwenClassifier->classify($comment['idempotency_key'], $comment['body'], [
                    'sensitivity' => $settings['sensitivity'],
                ]);
            } else {
                $result = $this->classifyVirtualComment($comment['body']);
            }
        } catch (Throwable $error) {
            error_log('Virtual comment classification failed: ' . $error->getMessage());
            return $this->saveClassificationError($comment['id']);
        }

        return $this->withState(static function (array &$state) use ($comment, $result): array {
            $index = self::commentIndex($state, $comment['id']);
            if ($state['comments'][$index]['status'] === 'pending'
                && $state['comments'][$index]['decision_source'] === 'classifier') {
                $state['comments'][$index]['classifier_label'] = $result['label'];
                $state['comments'][$index]['classifier_score'] = $result['score'];
                $state['comments'][$index]['classifier_reason'] = $result['reason'];
                $state['comments'][$index]['classifier_error'] = null;
                $state['comments'][$index]['status'] = in_array($result['label'], ['spam', 'offensive', 'hate'], true)
                    ? 'pending'
                    : 'published';
                $state['comments'][$index]['updated_at'] = gmdate('Y-m-d H:i:s');
            }
            return $state['comments'][$index];
        });
    }

    private function classifyVirtualComment(string $body): array
    {
        if (preg_match('/(mua ngay|lừa đảo|cá độ|kiếm tiền nhanh)/iu', $body) === 1) {
            return ['label' => 'spam', 'score' => 0.96, 'reason' => 'Bộ phân loại mô phỏng phát hiện nội dung quảng cáo/spam.'];
        }
        return ['label' => 'not_spam', 'score' => 0.04, 'reason' => 'Bộ phân loại mô phỏng không thấy dấu hiệu spam.'];
    }

    private function saveClassificationError(int $commentId): array
    {
        return $this->withState(static function (array &$state) use ($commentId): array {
            $index = self::commentIndex($state, $commentId);
            if ($state['comments'][$index]['status'] === 'pending') {
                $state['comments'][$index]['classifier_error'] = Text::truncate(
                    'Classifier unavailable or timed out; comment remains pending for review.',
                    255,
                );
                $state['comments'][$index]['updated_at'] = gmdate('Y-m-d H:i:s');
            }
            return $state['comments'][$index];
        });
    }

    private function findComment(int $commentId): array
    {
        return $this->withState(static function (array &$state) use ($commentId): array {
            return $state['comments'][self::commentIndex($state, $commentId)];
        }, false);
    }

    private function publicSubmission(array $comment): array
    {
        return [
            'id' => $comment['id'],
            'post_id' => $comment['post_id'],
            'author_name' => $comment['author_name'],
            'body' => $comment['body'],
            'status' => $comment['status'],
            'classifier_error' => $comment['classifier_error'],
            'created_at' => $comment['created_at'],
            'updated_at' => $comment['updated_at'],
        ];
    }

    private function withState(callable $operation, bool $write = true): mixed
    {
        $handle = fopen($this->path, 'c+');
        if ($handle === false) {
            throw new \RuntimeException('Could not open virtual-data file.');
        }
        try {
            if (!flock($handle, LOCK_EX)) {
                throw new \RuntimeException('Could not lock virtual-data file.');
            }
            rewind($handle);
            $contents = stream_get_contents($handle);
            if ($contents === false) {
                throw new \RuntimeException('Could not read virtual-data file.');
            }
            if ($contents === '') {
                $state = self::seedState();
            } else {
                try {
                    $state = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
                } catch (\JsonException $error) {
                    throw new \RuntimeException('Virtual-data file is invalid JSON; reset it only if you intend to discard its contents.', 0, $error);
                }
                if (!is_array($state) || !isset($state['posts'], $state['comments'], $state['settings'], $state['moderation_history'])) {
                    throw new \RuntimeException('Virtual-data file does not match the demo format.');
                }
                if (!isset($state['blocked_users']) || !is_array($state['blocked_users'])) {
                    $state['blocked_users'] = [];
                }
                if (!isset($state['evaluations']) || !is_array($state['evaluations'])) {
                    $state['evaluations'] = [];
                }
            }

            $result = $operation($state);
            if ($write) {
                $json = json_encode($state, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
                rewind($handle);
                if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
                    throw new \RuntimeException('Could not save virtual-data file.');
                }
            }
            return $result;
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    private static function requirePost(array $state, int $postId): void
    {
        foreach ($state['posts'] as $post) {
            if ($post['id'] === $postId) {
                return;
            }
        }
        throw new ApiException(404, 'post_not_found', 'Post was not found.');
    }

    private static function commentIndex(array $state, int $commentId): int
    {
        foreach ($state['comments'] as $index => $comment) {
            if ($comment['id'] === $commentId) {
                return $index;
            }
        }
        throw new ApiException(404, 'comment_not_found', 'Comment was not found.');
    }

    private static function seedState(): array
    {
        $created = static fn(string $minutesAgo): string => gmdate('Y-m-d H:i:s', time() - ((int) $minutesAgo * 60));
        return [
            'next_post_id' => 2,
            'next_comment_id' => 6,
            'next_history_id' => 2,
            'posts' => [[
                'id' => 1,
                'title' => 'Buổi phát thử nghiệm Qwen',
                'body' => 'Bài mẫu để gửi bình luận, thử phân loại AI và duyệt trong Studio.',
                'owner_name' => 'LiveTube',
                'owner_id' => null,
                'created_at' => $created('60'),
            ]],
            'comments' => [
                [
                    'id' => 1, 'post_id' => 1, 'author_name' => 'Minh Anh',
                    'body' => 'Tài liệu buổi 2 ở link này', 'idempotency_key' => 'seed-comment-0001',
                    'status' => 'published', 'decision_source' => 'classifier',
                    'classifier_label' => 'not_spam', 'classifier_score' => 0.02,
                    'classifier_reason' => 'Bình luận mẫu hợp lệ.', 'classifier_error' => null,
                    'created_at' => $created('40'), 'updated_at' => $created('40'),
                ],
                [
                    'id' => 2, 'post_id' => 1, 'author_name' => 'Quang',
                    'body' => 'Mua ngay ưu đãi cực sốc, kiếm tiền nhanh tại example.com',
                    'idempotency_key' => 'seed-comment-0002', 'status' => 'pending',
                    'decision_source' => 'classifier', 'classifier_label' => 'spam',
                    'classifier_score' => 0.96, 'classifier_reason' => 'Bình luận mẫu bị giữ do quảng cáo.',
                    'classifier_error' => null, 'created_at' => $created('20'), 'updated_at' => $created('20'),
                ],
                [
                    'id' => 3, 'post_id' => 1, 'author_name' => 'Lan',
                    'body' => 'Nội dung mẫu đang chờ moderator duyệt.', 'idempotency_key' => 'seed-comment-0003',
                    'status' => 'pending', 'decision_source' => 'classifier',
                    'classifier_label' => null, 'classifier_score' => null,
                    'classifier_reason' => 'Dữ liệu mẫu chờ duyệt để minh họa hàng đợi.',
                    'classifier_error' => null, 'created_at' => $created('10'), 'updated_at' => $created('10'),
                ],
                [
                    'id' => 4, 'post_id' => 1, 'author_name' => 'Huy',
                    'body' => 'Bình luận mẫu đã được moderator ẩn.', 'idempotency_key' => 'seed-comment-0004',
                    'status' => 'hidden', 'decision_source' => 'moderator',
                    'classifier_label' => 'offensive', 'classifier_score' => null,
                    'classifier_reason' => 'Nội dung cần xem xét.', 'classifier_error' => null,
                    'created_at' => $created('5'), 'updated_at' => $created('2'),
                ],
                [
                    'id' => 5, 'post_id' => 1, 'author_name' => 'Mai',
                    'body' => 'Chương trình hay quá, cảm ơn bạn!', 'idempotency_key' => 'seed-comment-0005',
                    'status' => 'published', 'decision_source' => 'classifier',
                    'classifier_label' => 'not_spam', 'classifier_score' => 0.01,
                    'classifier_reason' => 'Bình luận mẫu hợp lệ.', 'classifier_error' => null,
                    'created_at' => $created('1'), 'updated_at' => $created('1'),
                ],
            ],
            'moderation_history' => [[
                'id' => 1, 'comment_id' => 4, 'previous_status' => 'pending',
                'new_status' => 'hidden', 'moderator_id' => 'demo-moderator',
                'reason' => 'Dữ liệu mẫu: đã ẩn bình luận để minh họa lịch sử.',
                'created_at' => $created('2'),
            ]],
            'evaluations' => [],
            'settings' => ['classifier_mode' => 'default', 'sensitivity' => 'balanced'],
            'blocked_users' => [],
        ];
    }
}
