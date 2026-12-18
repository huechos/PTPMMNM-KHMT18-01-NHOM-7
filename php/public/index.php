<?php
declare(strict_types=1);

// Router HTTP PHP: chọn demo/MySQL, ánh xạ route API và xử lý ngoại lệ.
use LiveTube\Backend\ApiException;
use LiveTube\Backend\Database;
use LiveTube\Backend\Http;
use LiveTube\Backend\ModerationService;
use LiveTube\Backend\ConfigurableClassifier;
use LiveTube\Backend\PythonClassifier;
use LiveTube\Backend\QwenClassifier;

require_once __DIR__ . '/../src/Http.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/Text.php';
require_once __DIR__ . '/../src/Classifier.php';
require_once __DIR__ . '/../src/ModerationService.php';
require_once __DIR__ . '/../src/DemoFileApi.php';

Http::applyCors();

try {
    if (Database::env('LIVETUBE_DEMO_MODE') === '1') {
        $demoApi = new \LiveTube\Backend\DemoFileApi(
            Database::env('DEMO_DATA_PATH', __DIR__ . '/../storage/demo-state.json'),
            new QwenClassifier(
                Database::env('QWEN_CLASSIFIER_URL', 'http://127.0.0.1:3001/api/classify'),
                (float) Database::env('QWEN_CLASSIFIER_TIMEOUT_SECONDS', '90'),
            ),
        );
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $demoApi->handle($method, $path);
    }

    $db = Database::connect();
    $timeout = (float) Database::env('CLASSIFIER_TIMEOUT_SECONDS', '3');
    $service = new ModerationService(
        $db,
        new ConfigurableClassifier(
            $db,
            new PythonClassifier(
                Database::env('CLASSIFIER_URL', 'http://127.0.0.1:8001/classify'),
                $timeout,
            ),
            new QwenClassifier(
                Database::env('QWEN_CLASSIFIER_URL', 'http://127.0.0.1:3001/api/classify'),
                (float) Database::env('QWEN_CLASSIFIER_TIMEOUT_SECONDS', '90'),
            ),
        ),
    );

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

    if ($method === 'GET' && $path === '/api/v1/posts') {
        Http::respond(200, ['data' => $service->listPosts()]);
    }
    if ($method === 'POST' && $path === '/api/v1/posts') {
        $body = Http::jsonBody();
        $post = $service->createPost(
            Http::stringField($body, 'title'),
            Http::stringField($body, 'body'),
            Http::stringField($body, 'owner_name', false),
            Http::stringField($body, 'owner_id', false),
        );
        Http::respond(201, ['data' => $post]);
    }
    if (preg_match('#^/api/v1/posts/([1-9][0-9]*)$#', $path, $matches) === 1 && $method === 'DELETE') {
        $ownerId = is_string($_GET['owner_id'] ?? null) ? (string) $_GET['owner_id'] : '';
        Http::respond(200, ['data' => $service->endPost((int) $matches[1], $ownerId)]);
    }
    if (preg_match('#^/api/v1/posts/([1-9][0-9]*)/comments$#', $path, $matches) === 1) {
        $postId = (int) $matches[1];
        if ($method === 'GET') {
            Http::respond(200, ['data' => $service->listPublishedComments($postId)]);
        }
        if ($method === 'POST') {
            $key = $_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? '';
            $body = Http::jsonBody();
            $result = $service->submitComment(
                $postId,
                Http::stringField($body, 'author_name', false),
                Http::stringField($body, 'body'),
                $key,
            );
            $comment = $result['comment'];
            Http::respond($result['created'] ? 201 : 200, [
                'data' => [
                    'id' => $comment['id'],
                    'post_id' => $comment['post_id'],
                    'author_name' => $comment['author_name'],
                    'body' => $comment['body'],
                    'status' => $comment['status'],
                    'classifier_error' => $comment['classifier_error'],
                    'created_at' => $comment['created_at'],
                    'updated_at' => $comment['updated_at'],
                ],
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
        if (isset($filters['post_id'])) {
            $postId = filter_var($filters['post_id'], FILTER_VALIDATE_INT);
            if ($postId === false || $postId < 1) {
                throw new ApiException(422, 'invalid_post_id', 'post_id must be a positive integer.');
            }
            $filters['post_id'] = $postId;
        }
        Http::respond(200, ['data' => $service->listModerationComments($filters)]);
    }
    if ($path === '/api/v1/moderation/settings' && $method === 'GET') {
        Http::authorizeModerator();
        Http::respond(200, ['data' => $service->classifierSettings()]);
    }
    if ($path === '/api/v1/moderation/settings' && $method === 'PUT') {
        Http::authorizeModerator();
        $body = Http::jsonBody();
        Http::respond(200, [
            'data' => $service->saveClassifierSettings(
                Http::stringField($body, 'classifier'),
                Http::stringField($body, 'sensitivity'),
            ),
        ]);
    }
    if ($path === '/api/v1/moderation/statistics' && $method === 'GET') {
        Http::authorizeModerator();
        Http::respond(200, ['data' => $service->moderationStatistics()]);
    }
    if ($path === '/api/v1/moderation/blocked-users' && $method === 'GET') {
        Http::authorizeModerator();
        Http::respond(200, ['data' => $service->listBlockedAuthors()]);
    }
    if ($path === '/api/v1/moderation/blocked-users' && $method === 'POST') {
        $moderatorId = Http::authorizeModerator();
        $body = Http::jsonBody();
        Http::respond(200, ['data' => $service->blockAuthor(
            Http::stringField($body, 'author_name'),
            $moderatorId,
            Http::stringField($body, 'reason', false),
        )]);
    }
    if ($path === '/api/v1/moderation/blocked-users' && $method === 'DELETE') {
        Http::authorizeModerator();
        $author = is_string($_GET['author_name'] ?? null) ? (string) $_GET['author_name'] : '';
        Http::respond(200, ['data' => $service->unblockAuthor($author)]);
    }
    if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/evaluation$#', $path, $matches) === 1
        && $method === 'PUT') {
        $moderatorId = Http::authorizeModerator();
        $body = Http::jsonBody();
        Http::respond(200, ['data' => $service->saveEvaluation(
            (int) $matches[1],
            Http::stringField($body, 'ground_truth_label'),
            Http::stringField($body, 'source_name'),
            Http::stringField($body, 'license'),
            $moderatorId,
        )]);
    }
    if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/history$#', $path, $matches) === 1
        && $method === 'GET') {
        Http::authorizeModerator();
        Http::respond(200, ['data' => $service->moderationHistory((int) $matches[1])]);
    }
    if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)/retry-classification$#', $path, $matches) === 1
        && $method === 'POST') {
        Http::authorizeModerator();
        Http::respond(200, ['data' => $service->retryClassification((int) $matches[1])]);
    }
    if (preg_match('#^/api/v1/moderation/comments/([1-9][0-9]*)$#', $path, $matches) === 1
        && $method === 'PATCH') {
        $moderatorId = Http::authorizeModerator();
        $body = Http::jsonBody();
        $comment = $service->moderate(
            (int) $matches[1],
            Http::stringField($body, 'status'),
            Http::stringField($body, 'reason'),
            $moderatorId,
        );
        Http::respond(200, ['data' => $comment]);
    }

    Http::respond(404, ['error' => ['code' => 'route_not_found', 'message' => 'API route was not found.']]);
} catch (Throwable $error) {
    Http::handleError($error);
}
