<?php
declare(strict_types=1);

// Kết nối CSDL, đọc biến môi trường và tiện ích PDO dùng chung.
namespace LiveTube\Backend;

use PDO;

final class Database
{
    public static function connect(): PDO
    {
        $host = self::env('DB_HOST', '127.0.0.1');
        $port = self::env('DB_PORT', '3306');
        $name = self::env('DB_NAME');
        $user = self::env('DB_USER');
        $password = self::env('DB_PASSWORD', '');
        if ($name === '' || $user === '') {
            throw new \RuntimeException('DB_NAME and DB_USER must be configured.');
        }

        $connection = new PDO(
            "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",
            $user,
            $password,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ],
        );
        $connection->exec("SET time_zone = '+00:00'");
        return $connection;
    }

    public static function env(string $name, string $default = ''): string
    {
        $value = getenv($name);
        return $value === false ? $default : $value;
    }
}
