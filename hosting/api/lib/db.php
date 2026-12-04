<?php
/** Conexión a MySQL/MariaDB (PDO). */

declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $c = config_value('db', []);
    if (!is_array($c) || empty($c['name']) || empty($c['user'])) {
        throw new RuntimeException('Base de datos no configurada.');
    }
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $c['host'] ?? 'localhost',
        (int)($c['port'] ?? 3306),
        $c['name']
    );
    $pdo = new PDO($dsn, (string)$c['user'], (string)($c['password'] ?? ''), [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    // Todas las fechas se guardan en UTC.
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
}

/** Fecha/hora actual UTC en formato DATETIME. */
function now_sql(): string
{
    return gmdate('Y-m-d H:i:s');
}

/** DATETIME UTC -> ISO 8601 (como lo devolvía la versión Cloudflare). */
function iso_date(?string $datetime): ?string
{
    return $datetime ? str_replace(' ', 'T', $datetime) . 'Z' : null;
}
