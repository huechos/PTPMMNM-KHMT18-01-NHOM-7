<?php
declare(strict_types=1);

// Nghiệp vụ moderation chính: bài, bình luận, phân loại, quyết định, lịch sử và danh sách chặn.
namespace LiveTube\Backend;

use PDO;
use PDOException;
use Throwable;

final class ModerationService
{
    public function __construct(
        private readonly PDO $db,
        private readonly Classifier $classifier,
    ) {
    }

    public function listPosts(): array
    {
        return $this->db->query(
            'SELECT id, title, body, owner_name, owner_id, created_at FROM posts ORDER BY created_at DESC, id DESC',
        )->fetchAll();
    }

    public function createPost(string $title, string $body, string $ownerName = '', string $ownerId = ''): array
    {
        $title = trim($title);
        $body = trim($body);
        if ($title === '' || Text::length($title) > 255 || $body === '' || Text::length($body) > 10000) {
            throw new ApiException(422, 'invalid_post', 'Title and body are required and must be within the size limits.');
        }

        $statement = $this->db->prepare(
            'INSERT INTO posts (title, body, owner_name, owner_id)
             VALUES (:title, :body, NULLIF(:owner_name, \'\'), NULLIF(:owner_id, \'\'))',
        );
        $statement->execute([
            'title' => $title,
            'body' => $body,
            'owner_name' => trim($ownerName),
            'owner_id' => trim($ownerId),
        ]);
        return $this->postById((int) $this->db->lastInsertId());
    }

    public function endPost(int $postId, string $ownerId): array
    {
        if ($postId === 1) {
            throw new ApiException(409, 'cannot_end_seed_live', 'Livestream mẫu không thể kết thúc qua API này.');
        }
        $this->requirePost($postId);
        $post = $this->postById($postId);
        $storedOwnerId = (string) ($post['owner_id'] ?? '');
        if ($storedOwnerId === '' || strcasecmp($storedOwnerId, trim($ownerId)) !== 0) {
            throw new ApiException(403, 'not_post_owner', 'Chỉ chủ livestream mới có thể kết thúc.');
        }

        $this->db->beginTransaction();
        try {
            $commentIds = $this->db->prepare('SELECT id FROM comments WHERE post_id = :post_id');
            $commentIds->execute(['post_id' => $postId]);
            $ids = array_map('intval', array_column($commentIds->fetchAll(), 'id'));
            if ($ids !== []) {
                $placeholders = implode(',', array_fill(0, count($ids), '?'));
                $this->db->prepare("DELETE FROM comment_evaluations WHERE comment_id IN ({$placeholders})")->execute($ids);
                $this->db->prepare("DELETE FROM moderation_history WHERE comment_id IN ({$placeholders})")->execute($ids);
                $this->db->prepare("DELETE FROM comments WHERE id IN ({$placeholders})")->execute($ids);
            }
            $deletePost = $this->db->prepare('DELETE FROM posts WHERE id = :post_id');
            $deletePost->execute(['post_id' => $postId]);
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
        return ['id' => $postId, 'ended' => true];
    }

    public function listPublishedComments(int $postId): array
    {
        $this->requirePost($postId);
        $statement = $this->db->prepare(
            "SELECT id, post_id, author_name, body, status, created_at
             FROM comments WHERE post_id = :post_id AND status = 'published'
             ORDER BY created_at, id",
        );
        $statement->execute(['post_id' => $postId]);
        return $statement->fetchAll();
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
        $this->validateIdempotencyKey($idempotencyKey);
        $this->requirePost($postId);
        $blocked = $this->db->prepare('SELECT 1 FROM blocked_comment_authors WHERE LOWER(author_name) = LOWER(:author)');
        $blocked->execute(['author' => $author]);
        if ($blocked->fetchColumn() !== false) {
            throw new ApiException(403, 'author_blocked', 'Người gửi này đã bị người kiểm duyệt chặn.');
        }

        $existing = $this->commentByKey($idempotencyKey);
        if ($existing !== null) {
            if ((int) $existing['post_id'] !== $postId || $existing['body'] !== $body) {
                throw new ApiException(409, 'idempotency_conflict', 'This Idempotency-Key was already used for a different comment.');
            }
            return ['comment' => $existing, 'created' => false];
        }

        try {
            $statement = $this->db->prepare(
                "INSERT INTO comments
                    (post_id, author_name, body, idempotency_key, status, decision_source)
                 VALUES (:post_id, :author_name, :body, :idempotency_key, 'pending', 'classifier')",
            );
            $statement->execute([
                'post_id' => $postId,
                'author_name' => $author !== '' ? $author : null,
                'body' => $body,
                'idempotency_key' => $idempotencyKey,
            ]);
            $commentId = (int) $this->db->lastInsertId();
        } catch (PDOException $error) {
            $existing = $this->commentByKey($idempotencyKey);
            if ($existing === null) {
                throw $error;
            }
            if ((int) $existing['post_id'] !== $postId || $existing['body'] !== $body) {
                throw new ApiException(409, 'idempotency_conflict', 'This Idempotency-Key was already used for a different comment.');
            }
            return ['comment' => $existing, 'created' => false];
        }

        $comment = $this->commentById($commentId);
        try {
            $classification = $this->classifier->classify($idempotencyKey, $body);
        } catch (Throwable $error) {
            error_log('Comment classification failed: ' . $error->getMessage());
            $this->saveClassifierError($commentId, $error->getMessage());
            return ['comment' => $this->commentById($commentId), 'created' => true];
        }

        $status = $this->statusForClassification($classification);
        $statement = $this->db->prepare(
            'UPDATE comments SET classifier_label = :label, classifier_score = :score,
                classifier_reason = :reason, classifier_error = NULL, status = :status,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = :id AND status = \'pending\' AND decision_source = \'classifier\'',
        );
        $statement->execute([
            'label' => $classification['label'],
            'score' => $classification['score'],
            'reason' => $classification['reason'],
            'status' => $status,
            'id' => $commentId,
        ]);
        return ['comment' => $this->commentById($commentId), 'created' => true];
    }

    public function listBlockedAuthors(): array
    {
        $statement = $this->db->query(
            'SELECT author_name, moderator_id, reason, created_at
             FROM blocked_comment_authors ORDER BY created_at DESC, author_name ASC',
        );
        return $statement->fetchAll();
    }

    public function blockAuthor(string $author, string $moderatorId, string $reason = ''): array
    {
        $author = trim($author);
        $reason = trim($reason);
        if ($author === '' || Text::length($author) > 120) {
            throw new ApiException(422, 'invalid_author', 'Author name is required and must not exceed 120 characters.');
        }
        $statement = $this->db->prepare(
            'INSERT INTO blocked_comment_authors (author_name, moderator_id, reason)
             VALUES (:author, :moderator, NULLIF(:reason, \'\'))
             ON DUPLICATE KEY UPDATE moderator_id = VALUES(moderator_id), reason = VALUES(reason)',
        );
        $statement->execute([
            'author' => $author,
            'moderator' => $moderatorId,
            'reason' => $reason,
        ]);
        $hide = $this->db->prepare(
            "UPDATE comments SET status = 'hidden', updated_at = CURRENT_TIMESTAMP
             WHERE LOWER(author_name) = LOWER(:author)",
        );
        $hide->execute(['author' => $author]);

        $find = $this->db->prepare(
            'SELECT author_name, moderator_id, reason, created_at
             FROM blocked_comment_authors WHERE LOWER(author_name) = LOWER(:author)',
        );
        $find->execute(['author' => $author]);
        $blocked = $find->fetch();
        if ($blocked === false) {
            throw new \RuntimeException('Could not save blocked comment author.');
        }
        return $blocked;
    }

    public function unblockAuthor(string $author): array
    {
        $author = trim($author);
        if ($author === '') {
            throw new ApiException(422, 'invalid_author', 'Author name is required.');
        }
        $statement = $this->db->prepare(
            'DELETE FROM blocked_comment_authors WHERE LOWER(author_name) = LOWER(:author)',
        );
        $statement->execute(['author' => $author]);
        return ['author_name' => $author, 'unblocked' => $statement->rowCount() > 0];
    }

    public function retryClassification(int $commentId): array
    {
        $comment = $this->commentById($commentId);
        if ($comment['status'] !== 'pending') {
            throw new ApiException(409, 'not_pending', 'Only pending comments can be classified again.');
        }

        try {
            $classification = $this->classifier->classify($comment['idempotency_key'], $comment['body']);
        } catch (Throwable $error) {
            error_log('Comment classification retry failed: ' . $error->getMessage());
            $this->saveClassifierError($commentId, $error->getMessage());
            return $this->commentById($commentId);
        }

        $status = $this->statusForClassification($classification);
        $statement = $this->db->prepare(
            'UPDATE comments SET classifier_label = :label, classifier_score = :score,
                classifier_reason = :reason, classifier_error = NULL, status = :status,
                updated_at = CURRENT_TIMESTAMP WHERE id = :id AND status = \'pending\'',
        );
        $statement->execute([
            'label' => $classification['label'],
            'score' => $classification['score'],
            'reason' => $classification['reason'],
            'status' => $status,
            'id' => $commentId,
        ]);
        return $this->commentById($commentId);
    }

    public function classifierSettings(): array
    {
        $statement = $this->db->query(
            'SELECT classifier_mode, sensitivity FROM moderation_settings WHERE id = 1',
        );
        $settings = $statement->fetch();
        if ($settings === false) {
            throw new \RuntimeException('Moderation classifier settings are not initialized.');
        }
        return $settings;
    }

    public function saveClassifierSettings(string $mode, string $sensitivity): array
    {
        if (!in_array($mode, ['default', 'qwen'], true)) {
            throw new ApiException(422, 'invalid_classifier', 'Classifier mode must be default or qwen.');
        }
        if (!in_array($sensitivity, ['strict', 'balanced', 'lenient'], true)) {
            throw new ApiException(422, 'invalid_sensitivity', 'Sensitivity must be strict, balanced, or lenient.');
        }
        $statement = $this->db->prepare(
            'UPDATE moderation_settings SET classifier_mode = :mode, sensitivity = :sensitivity WHERE id = 1',
        );
        $statement->execute(['mode' => $mode, 'sensitivity' => $sensitivity]);
        if ($statement->rowCount() === 0) {
            $saved = $this->classifierSettings();
            if ($saved['classifier_mode'] !== $mode || $saved['sensitivity'] !== $sensitivity) {
                throw new \RuntimeException('Could not save classifier settings.');
            }
        }
        return $this->classifierSettings();
    }

    public function listModerationComments(array $filters): array
    {
        $where = [];
        $parameters = [];
        if (isset($filters['post_id'])) {
            $where[] = 'c.post_id = :post_id';
            $parameters['post_id'] = $filters['post_id'];
        }
        if (isset($filters['status'])) {
            if (!in_array($filters['status'], ['pending', 'published', 'hidden'], true)) {
                throw new ApiException(422, 'invalid_status', 'Status must be pending, published, or hidden.');
            }
            $where[] = 'c.status = :status';
            $parameters['status'] = $filters['status'];
        }
        foreach (['from' => 'c.created_at >= :from_date', 'to' => 'c.created_at <= :to_date'] as $key => $clause) {
            if (isset($filters[$key])) {
                $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $filters[$key]);
                if ($date === false || $date->format('Y-m-d') !== $filters[$key]) {
                    throw new ApiException(422, 'invalid_date', "{$key} must use the YYYY-MM-DD format.");
                }
                $where[] = $clause;
                $parameters[$key === 'from' ? 'from_date' : 'to_date'] =
                    $key === 'from' ? $date->format('Y-m-d 00:00:00') : $date->format('Y-m-d 23:59:59');
            }
        }

        $limit = filter_var($filters['limit'] ?? 50, FILTER_VALIDATE_INT);
        $offset = filter_var($filters['offset'] ?? 0, FILTER_VALIDATE_INT);
        if ($limit === false || $limit < 1 || $limit > 100 || $offset === false || $offset < 0 || $offset > 10000) {
            throw new ApiException(422, 'invalid_pagination', 'Limit must be 1-100 and offset must be 0-10000.');
        }

        $sql = 'SELECT c.id, c.post_id, p.title AS post_title, c.author_name, c.body,
                       c.status, c.decision_source, c.classifier_label, c.classifier_score,
                       c.classifier_reason, c.classifier_error, e.ground_truth_label,
                       e.source_name AS evaluation_source, e.license AS evaluation_license,
                       c.created_at, c.updated_at
                FROM comments c
                JOIN posts p ON p.id = c.post_id
                LEFT JOIN comment_evaluations e ON e.comment_id = c.id';
        if ($where !== []) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY c.created_at DESC, c.id DESC LIMIT ' . $limit . ' OFFSET ' . $offset;
        $statement = $this->db->prepare($sql);
        $statement->execute($parameters);
        return $statement->fetchAll();
    }

    public function moderationStatistics(): array
    {
        $statusCounts = $this->db->query(
            "SELECT
                COALESCE(SUM(status = 'pending'), 0) AS pending,
                COALESCE(SUM(status = 'published'), 0) AS published,
                COALESCE(SUM(status = 'hidden'), 0) AS hidden
             FROM comments",
        )->fetch();

        $evaluation = $this->db->query(
            "SELECT
                COUNT(*) AS labeled_comments,
                COALESCE(SUM(c.classifier_label IN ('spam', 'not_spam')), 0) AS evaluated_comments,
                COALESCE(SUM(c.classifier_label NOT IN ('spam', 'not_spam') OR c.classifier_label IS NULL), 0) AS excluded_comments,
                COALESCE(SUM(e.ground_truth_label = 'spam' AND c.classifier_label = 'spam'), 0) AS true_positive,
                COALESCE(SUM(e.ground_truth_label = 'spam' AND c.classifier_label = 'not_spam'), 0) AS false_negative,
                COALESCE(SUM(e.ground_truth_label = 'not_spam' AND c.classifier_label = 'spam'), 0) AS false_positive,
                COALESCE(SUM(e.ground_truth_label = 'not_spam' AND c.classifier_label = 'not_spam'), 0) AS true_negative
             FROM comment_evaluations e
             JOIN comments c ON c.id = e.comment_id",
        )->fetch();

        $truePositive = (int) $evaluation['true_positive'];
        $falseNegative = (int) $evaluation['false_negative'];
        $falsePositive = (int) $evaluation['false_positive'];
        $trueNegative = (int) $evaluation['true_negative'];
        $evaluatedComments = (int) $evaluation['evaluated_comments'];

        return [
            'comments_by_status' => [
                'pending' => (int) $statusCounts['pending'],
                'published' => (int) $statusCounts['published'],
                'hidden' => (int) $statusCounts['hidden'],
            ],
            'classifier_evaluation' => [
                'labeled_comments' => (int) $evaluation['labeled_comments'],
                'evaluated_comments' => $evaluatedComments,
                'excluded_comments' => (int) $evaluation['excluded_comments'],
                'true_positive' => $truePositive,
                'false_negative' => $falseNegative,
                'false_positive' => $falsePositive,
                'true_negative' => $trueNegative,
                'precision' => $truePositive + $falsePositive === 0
                    ? null
                    : round($truePositive / ($truePositive + $falsePositive), 4),
                'recall' => $truePositive + $falseNegative === 0
                    ? null
                    : round($truePositive / ($truePositive + $falseNegative), 4),
            ],
        ];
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
        $this->commentById($commentId);

        $statement = $this->db->prepare(
            'INSERT INTO comment_evaluations
                (comment_id, ground_truth_label, source_name, license, annotator_id)
             VALUES (:comment_id, :label, :source_name, :license, :annotator_id)
             ON DUPLICATE KEY UPDATE ground_truth_label = VALUES(ground_truth_label),
                source_name = VALUES(source_name), license = VALUES(license),
                annotator_id = VALUES(annotator_id), updated_at = CURRENT_TIMESTAMP',
        );
        $statement->execute([
            'comment_id' => $commentId,
            'label' => $label,
            'source_name' => $sourceName,
            'license' => $license,
            'annotator_id' => $annotatorId,
        ]);

        $saved = $this->db->prepare(
            'SELECT comment_id, ground_truth_label, source_name, license, annotator_id, created_at, updated_at
             FROM comment_evaluations WHERE comment_id = :comment_id',
        );
        $saved->execute(['comment_id' => $commentId]);
        $evaluation = $saved->fetch();
        if ($evaluation === false) {
            throw new \RuntimeException('Could not save comment evaluation.');
        }
        return $evaluation;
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

        $this->db->beginTransaction();
        try {
            $statement = $this->db->prepare('SELECT status FROM comments WHERE id = :id FOR UPDATE');
            $statement->execute(['id' => $commentId]);
            $comment = $statement->fetch();
            if ($comment === false) {
                throw new ApiException(404, 'comment_not_found', 'Comment was not found.');
            }
            $before = $comment['status'];
            if ($before !== $status) {
                $update = $this->db->prepare(
                    'UPDATE comments SET status = :status, decision_source = \'moderator\',
                        updated_at = CURRENT_TIMESTAMP WHERE id = :id',
                );
                $update->execute(['status' => $status, 'id' => $commentId]);
                $history = $this->db->prepare(
                    'INSERT INTO moderation_history
                        (comment_id, previous_status, new_status, moderator_id, reason)
                     VALUES (:comment_id, :previous_status, :new_status, :moderator_id, :reason)',
                );
                $history->execute([
                    'comment_id' => $commentId,
                    'previous_status' => $before,
                    'new_status' => $status,
                    'moderator_id' => $moderatorId,
                    'reason' => $reason,
                ]);
            }
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }

        return $this->commentById($commentId);
    }

    public function moderationHistory(int $commentId): array
    {
        $this->commentById($commentId);
        $statement = $this->db->prepare(
            'SELECT id, comment_id, previous_status, new_status, moderator_id, reason, created_at
             FROM moderation_history WHERE comment_id = :comment_id ORDER BY created_at, id',
        );
        $statement->execute(['comment_id' => $commentId]);
        return $statement->fetchAll();
    }

    private function statusForClassification(array $classification): string
    {
        return in_array($classification['label'], ['spam', 'offensive', 'hate'], true)
            ? 'pending'
            : 'published';
    }

    private function saveClassifierError(int $commentId, string $message): void
    {
        $statement = $this->db->prepare(
            'UPDATE comments SET classifier_error = :error,
                updated_at = CURRENT_TIMESTAMP WHERE id = :id AND status = \'pending\'',
        );
        $statement->execute([
            'error' => Text::truncate($message !== '' ? $message : 'Classifier unavailable; comment remains pending for review.', 255),
            'id' => $commentId,
        ]);
    }

    private function postById(int $id): array
    {
        $statement = $this->db->prepare(
            'SELECT id, title, body, owner_name, owner_id, created_at FROM posts WHERE id = :id',
        );
        $statement->execute(['id' => $id]);
        $post = $statement->fetch();
        if ($post === false) {
            throw new ApiException(404, 'post_not_found', 'Post was not found.');
        }
        return $post;
    }

    private function requirePost(int $id): void
    {
        $statement = $this->db->prepare('SELECT id FROM posts WHERE id = :id');
        $statement->execute(['id' => $id]);
        if ($statement->fetchColumn() === false) {
            throw new ApiException(404, 'post_not_found', 'Post was not found.');
        }
    }

    private function commentById(int $id): array
    {
        $statement = $this->db->prepare(
            'SELECT id, post_id, author_name, body, idempotency_key, status, decision_source,
                    classifier_label, classifier_score, classifier_reason, classifier_error,
                    created_at, updated_at
             FROM comments WHERE id = :id',
        );
        $statement->execute(['id' => $id]);
        $comment = $statement->fetch();
        if ($comment === false) {
            throw new ApiException(404, 'comment_not_found', 'Comment was not found.');
        }
        return $comment;
    }

    private function commentByKey(string $key): ?array
    {
        $statement = $this->db->prepare(
            'SELECT id, post_id, author_name, body, idempotency_key, status, decision_source,
                    classifier_label, classifier_score, classifier_reason, classifier_error,
                    created_at, updated_at
             FROM comments WHERE idempotency_key = :key',
        );
        $statement->execute(['key' => $key]);
        $comment = $statement->fetch();
        return $comment === false ? null : $comment;
    }

    private function validateIdempotencyKey(string $key): void
    {
        if (preg_match('/^[A-Za-z0-9._:-]{8,128}$/', $key) !== 1) {
            throw new ApiException(422, 'invalid_idempotency_key', 'Idempotency-Key must be 8-128 safe characters.');
        }
    }
}
