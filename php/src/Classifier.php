<?php
declare(strict_types=1);

// Lớp phân loại và client gọi classifier mặc định/Qwen qua contract JSON.
namespace LiveTube\Backend;

interface Classifier
{
    /**
     * @param array{sensitivity?: string} $options
     * @return array{label: string, score: ?float, reason: ?string}
     */
    public function classify(string $requestId, string $text, array $options = []): array;
}

final class PythonClassifier implements Classifier
{
    public function __construct(
        private readonly string $url,
        private readonly float $timeoutSeconds,
    ) {
        if ($timeoutSeconds < 0.1 || $timeoutSeconds > 10) {
            throw new \InvalidArgumentException('Classifier timeout must be between 0.1 and 10 seconds.');
        }
    }

    public function classify(string $requestId, string $text, array $options = []): array
    {
        $payload = json_encode(
            ['request_id' => $requestId, 'text' => $text],
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE,
        );
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\nAccept: application/json\r\n",
                'content' => $payload,
                'timeout' => $this->timeoutSeconds,
                'ignore_errors' => true,
            ],
        ]);

        set_error_handler(static function (int $severity, string $message): never {
            throw new \RuntimeException($message);
        });
        try {
            $response = file_get_contents($this->url, false, $context);
            $responseHeaders = $http_response_header ?? [];
        } catch (\Throwable $error) {
            throw new \RuntimeException('Classifier request failed or timed out.', 0, $error);
        } finally {
            restore_error_handler();
        }

        $status = 0;
        foreach ($responseHeaders as $header) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $header, $matches) === 1) {
                $status = (int) $matches[1];
            }
        }
        if ($response === false || $status < 200 || $status >= 300) {
            throw new \RuntimeException('Classifier returned an unsuccessful response.');
        }

        return ClassifierResponse::parse($response);
    }
}

final class QwenClassifier implements Classifier
{
    public function __construct(
        private readonly string $url,
        private readonly float $timeoutSeconds,
    ) {
        if ($timeoutSeconds < 0.1 || $timeoutSeconds > 120) {
            throw new \InvalidArgumentException('Qwen classifier timeout must be between 0.1 and 120 seconds.');
        }
    }

    public function classify(string $requestId, string $text, array $options = []): array
    {
        $sensitivity = $options['sensitivity'] ?? 'balanced';
        if (!in_array($sensitivity, ['strict', 'balanced', 'lenient'], true)) {
            throw new \InvalidArgumentException('Qwen sensitivity must be strict, balanced, or lenient.');
        }
        if (Text::length($text) > 2000) {
            throw new \RuntimeException('Qwen accepts comments up to 2000 characters.');
        }

        $payload = json_encode(
            ['model' => 'qwen', 'text' => $text, 'sensitivity' => $sensitivity],
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE,
        );
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\nAccept: application/json\r\n",
                'content' => $payload,
                'timeout' => $this->timeoutSeconds,
                'ignore_errors' => true,
            ],
        ]);

        set_error_handler(static function (int $severity, string $message): never {
            throw new \RuntimeException($message);
        });
        try {
            $response = file_get_contents($this->url, false, $context);
            $responseHeaders = $http_response_header ?? [];
        } catch (\Throwable $error) {
            throw new \RuntimeException('Qwen request failed or timed out.', 0, $error);
        } finally {
            restore_error_handler();
        }

        $status = 0;
        foreach ($responseHeaders as $header) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $header, $matches) === 1) {
                $status = (int) $matches[1];
            }
        }
        if ($response === false || $status < 200 || $status >= 300) {
            throw new \RuntimeException("Qwen returned an unsuccessful response (HTTP {$status}).");
        }

        return QwenClassifierResponse::parse($response);
    }
}

final class ConfigurableClassifier implements Classifier
{
    public function __construct(
        private readonly \PDO $db,
        private readonly Classifier $defaultClassifier,
        private readonly Classifier $qwenClassifier,
    ) {
    }

    public function classify(string $requestId, string $text, array $options = []): array
    {
        $settings = $this->db->query(
            'SELECT classifier_mode, sensitivity FROM moderation_settings WHERE id = 1',
        )->fetch();
        if ($settings === false) {
            throw new \RuntimeException('Moderation classifier settings are not initialized.');
        }

        if ($settings['classifier_mode'] === 'qwen') {
            return $this->qwenClassifier->classify($requestId, $text, [
                'sensitivity' => $settings['sensitivity'],
            ]);
        }
        return $this->defaultClassifier->classify($requestId, $text);
    }
}

final class ClassifierResponse
{
    /**
     * @return array{label: string, score: ?float, reason: ?string}
     */
    public static function parse(string $response): array
    {
        try {
            $data = json_decode($response, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $error) {
            throw new \RuntimeException('Classifier returned invalid JSON.', 0, $error);
        }
        if (!is_array($data)
            || !in_array($data['label'] ?? null, ['spam', 'not_spam'], true)
            || !isset($data['score'])
            || !is_numeric($data['score'])
            || (float) $data['score'] < 0
            || (float) $data['score'] > 1
            || (isset($data['reason']) && !is_string($data['reason']))) {
            throw new \RuntimeException('Classifier response does not match the JSON contract.');
        }

        return [
            'label' => $data['label'],
            'score' => (float) $data['score'],
            'reason' => isset($data['reason']) ? Text::truncate($data['reason'], 1000) : null,
        ];
    }
}

final class QwenClassifierResponse
{
    /**
     * @return array{label: string, score: null, reason: string}
     */
    public static function parse(string $response): array
    {
        try {
            $data = json_decode($response, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $error) {
            throw new \RuntimeException('Qwen returned invalid JSON.', 0, $error);
        }
        $labels = [
            'safe' => 'clean',
            'impolite' => 'offensive',
            'insult' => 'hate',
        ];
        if (!is_array($data)
            || !is_string($data['label'] ?? null)
            || !isset($labels[$data['label']])
            || !isset($data['reason'])
            || !is_string($data['reason'])) {
            throw new \RuntimeException('Qwen response does not match the moderation contract.');
        }

        return [
            'label' => $labels[$data['label']],
            'score' => null,
            'reason' => Text::truncate(trim($data['reason']), 1000),
        ];
    }
}
