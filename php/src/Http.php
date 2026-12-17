<?php
declare(strict_types=1);

// HTTP utility: đọc JSON, CORS, xác thực moderator, tham số request và phản hồi lỗi.
namespace LiveTube\Backend;

use Throwable;

final class ApiException extends \RuntimeException
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
    ) {
        parent::__construct($message);
    }
}

final class Http
{
    public static function stringField(array $body, string $key, bool $required = true): string
    {
        if (!array_key_exists($key, $body)) {
            if ($required) {
                throw new ApiException(422, 'invalid_field', "{$key} is required and must be a string.");
            }
            return '';
        }
        if (!is_string($body[$key])) {
            throw new ApiException(422, 'invalid_field', "{$key} must be a string.");
        }
        return $body[$key];
    }

    public static function jsonBody(): array
    {
        $raw = file_get_contents('php://input');
        try {
            $body = json_decode($raw === false ? '' : $raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new ApiException(400, 'invalid_json', 'Request body must be valid JSON.');
        }
        if (!is_array($body) || array_is_list($body)) {
            throw new ApiException(400, 'invalid_json', 'Request body must be a JSON object.');
        }
        return $body;
    }

    public static function respond(int $status, array $data): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    public static function authorizeModerator(): string
    {
        $token = Database::env('MODERATOR_API_TOKEN');
        $moderatorId = Database::env('MODERATOR_ID');
        if ($token === '' || $moderatorId === '') {
            throw new ApiException(503, 'moderator_auth_not_configured', 'Moderator authentication is not configured.');
        }
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (preg_match('/^Bearer\s+(.+)$/i', $header, $matches) !== 1
            || !hash_equals($token, $matches[1])) {
            throw new ApiException(401, 'unauthorized', 'A valid moderator Bearer token is required.');
        }
        return $moderatorId;
    }

    public static function applyCors(): void
    {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $allowed = array_filter(array_map('trim', explode(',', Database::env('CORS_ALLOWED_ORIGINS'))));
        if ($origin !== '' && in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Headers: Authorization, Content-Type, Idempotency-Key');
            header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, OPTIONS');
        }
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    public static function handleError(Throwable $error): never
    {
        if ($error instanceof ApiException) {
            self::respond($error->status, [
                'error' => ['code' => $error->errorCode, 'message' => $error->getMessage()],
            ]);
        }
        error_log((string) $error);
        self::respond(500, [
            'error' => ['code' => 'internal_error', 'message' => 'The request could not be completed.'],
        ]);
    }
}
