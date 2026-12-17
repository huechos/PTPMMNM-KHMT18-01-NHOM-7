<?php
declare(strict_types=1);

// Tiện ích xử lý chuỗi Unicode, độ dài và rút gọn văn bản cho API.
namespace LiveTube\Backend;

final class Text
{
    public static function length(string $value): int
    {
        $count = preg_match_all('/./us', $value);
        if ($count === false) {
            throw new ApiException(422, 'invalid_text_encoding', 'Text must be valid UTF-8.');
        }
        return $count;
    }

    public static function truncate(string $value, int $length): string
    {
        if (preg_match('/^.{0,' . $length . '}/us', $value, $matches) !== 1) {
            return '';
        }
        return $matches[0];
    }
}
