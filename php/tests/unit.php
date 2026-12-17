<?php
// Kiểm thử contract classifier/PHP không phụ thuộc CSDL.
declare(strict_types=1);

use LiveTube\Backend\ApiException;
use LiveTube\Backend\ClassifierResponse;
use LiveTube\Backend\Http;
use LiveTube\Backend\QwenClassifier;
use LiveTube\Backend\QwenClassifierResponse;
use LiveTube\Backend\Text;

require_once __DIR__ . '/../src/Http.php';
require_once __DIR__ . '/../src/Database.php';
require_once __DIR__ . '/../src/Text.php';
require_once __DIR__ . '/../src/Classifier.php';

function assertUnit(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function expectContractError(string $json): void
{
    try {
        ClassifierResponse::parse($json);
    } catch (RuntimeException) {
        return;
    }
    throw new RuntimeException('Invalid classifier response should be rejected.');
}

assertUnit(Text::length('bình luận tiếng Việt') === 20, 'UTF-8 length should count characters.');
assertUnit(Text::truncate('bình luận', 4) === 'bình', 'UTF-8 truncation should preserve complete characters.');
$valid = ClassifierResponse::parse('{"label":"spam","score":0.97,"reason":"Quảng cáo"}');
assertUnit($valid['label'] === 'spam' && $valid['score'] === 0.97, 'Valid classifier response should be normalized.');
$qwenClean = QwenClassifierResponse::parse('{"label":"safe","reason":"Bình luận trung tính.","evidence":[]}');
$qwenOffensive = QwenClassifierResponse::parse('{"label":"impolite","reason":"Có nội dung xúc phạm."}');
$qwenHate = QwenClassifierResponse::parse('{"label":"insult","reason":"Có nội dung thù ghét."}');
assertUnit($qwenClean['label'] === 'clean' && $qwenClean['score'] === null, 'Qwen safe results should map to clean without inventing confidence.');
assertUnit($qwenOffensive['label'] === 'offensive', 'Qwen impolite results should map to offensive.');
assertUnit($qwenHate['label'] === 'hate', 'Qwen insult results should map to hate.');
$qwenClient = new QwenClassifier('http://127.0.0.1:3000/api/classify', 1);
try {
    $qwenClient->classify('unit-request-001', str_repeat('a', 2001));
    throw new RuntimeException('Oversized Qwen input should be rejected.');
} catch (RuntimeException $error) {
    assertUnit(str_contains($error->getMessage(), '2000 characters'), 'Qwen input should respect its API character limit.');
}
expectContractError('not json');
expectContractError('{"label":"publish","score":0.5}');
expectContractError('{"label":"spam","score":1.5}');
try {
    QwenClassifierResponse::parse('{"label":"unknown","reason":"invalid"}');
    throw new RuntimeException('Invalid Qwen label should be rejected.');
} catch (RuntimeException $error) {
    assertUnit(str_contains($error->getMessage(), 'Qwen response'), 'Invalid Qwen labels should fail the Qwen contract.');
}

putenv('MODERATOR_API_TOKEN=unit-test-token');
putenv('MODERATOR_ID=unit-moderator');
$_SERVER['HTTP_AUTHORIZATION'] = '';
try {
    Http::authorizeModerator();
    throw new RuntimeException('Missing token should be rejected.');
} catch (ApiException $error) {
    assertUnit($error->status === 401, 'Missing token should return unauthorized.');
}
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer unit-test-token';
assertUnit(Http::authorizeModerator() === 'unit-moderator', 'Valid token should identify moderator.');

fwrite(STDOUT, "PHP backend unit checks passed.\n");
