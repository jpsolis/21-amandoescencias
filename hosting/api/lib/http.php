<?php
/** Utilidades HTTP, configuración y respuestas. Compatible con PHP 7.4+. */

declare(strict_types=1);

const MAX_JSON_BYTES = 50000;

/** Respuesta que devuelve cada ruta; index.php la envía. */
final class Response
{
    /** @var int */
    public $status;
    /** @var mixed */
    public $data;
    /** @var array<string,string> */
    public $headers;

    /** @var string|null redirección (303) en vez de JSON */
    public $location = null;

    /** @var string|null ruta de un PDF que se muestra en pantalla, en vez de JSON */
    public $pdf = null;

    public function __construct($data, int $status = 200, array $headers = [])
    {
        $this->data = $data;
        $this->status = $status;
        $this->headers = $headers;
    }

    public function send(): void
    {
        if ($this->location !== null) {
            http_response_code(303);
            header('Location: ' . $this->location);
            header('Cache-Control: no-store');
            return;
        }
        if ($this->pdf !== null) {
            header('Content-Type: application/pdf');
            header('Content-Disposition: inline');
            header('Cache-Control: no-store');
            header('X-Content-Type-Options: nosniff');
            readfile($this->pdf);
            return;
        }
        http_response_code($this->status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        foreach ($this->headers as $name => $value) {
            header($name . ': ' . $value, false);
        }
        echo json_encode($this->data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}

function json_out($data, int $status = 200, array $headers = []): Response
{
    return new Response($data, $status, $headers);
}

/** Redirección 303 (se usa al volver de la pasarela de pago). */
function redirect_to(string $url): Response
{
    $r = new Response(null, 303);
    $r->location = $url;
    return $r;
}

/**
 * Configuración: se busca, en orden,
 *  1. la ruta de la variable de entorno AMANDO_CONFIG,
 *  2. amandoesencias-config.php en las carpetas superiores a la del sitio, hasta 3 niveles
 *     (ej: sitio en /home/usuario/public_html/tienda → se busca en public_html y en
 *     /home/usuario; lo recomendado es /home/usuario, fuera de la parte pública),
 *  3. api/config.php.
 */
function config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }
    $siteRoot = dirname(__DIR__, 2); // carpeta donde están index.html y api/
    $candidates = [getenv('AMANDO_CONFIG') ?: null];
    $dir = $siteRoot;
    for ($level = 0; $level < 3; $level++) {
        $parent = dirname($dir);
        if ($parent === $dir) {
            break;
        }
        $dir = $parent;
        $candidates[] = $dir . '/amandoesencias-config.php';
    }
    $candidates[] = dirname(__DIR__) . '/config.php';
    $candidates = array_filter($candidates);
    foreach ($candidates as $file) {
        if (is_file($file)) {
            $loaded = require $file;
            if (is_array($loaded)) {
                return $config = $loaded;
            }
        }
    }
    return $config = [];
}

/**
 * Registro propio de la tienda: api/registro-pagos.log (protegido por api/.htaccess: los *.log
 * no se pueden abrir desde la web). Se ve en cPanel → Administrador de archivos.
 * Al superar 1 MB se renombra a registro-pagos.log.1 y empieza uno nuevo.
 * También se copia al error_log de PHP. Nunca escribir claves aquí.
 */
function app_log(string $message): void
{
    error_log($message);
    $file = dirname(__DIR__) . '/registro-pagos.log';
    try {
        if (is_file($file) && filesize($file) > 1024 * 1024) {
            @rename($file, $file . '.1');
        }
        $when = (new DateTime('now', new DateTimeZone('America/Santiago')))->format('Y-m-d H:i:s');
        $line = '[' . $when . ' hora Chile] ' . str_replace(["\r", "\n"], ' ', $message) . PHP_EOL;
        @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
    } catch (Throwable $e) {
        // El registro nunca debe interrumpir un pago.
    }
}

function config_value(string $key, $default = '')
{
    $c = config();
    return array_key_exists($key, $c) && $c[$key] !== null ? $c[$key] : $default;
}

/** Lee el cuerpo JSON (máx. $maxBytes). Devuelve el valor decodificado o null si no es válido. */
function read_json(int $maxBytes = MAX_JSON_BYTES)
{
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false || $raw === '' || strlen($raw) > $maxBytes) {
        return null;
    }
    $data = json_decode($raw, true);
    return json_last_error() === JSON_ERROR_NONE ? $data : null;
}

/** Texto de una línea sin caracteres de control, recortado a $max caracteres. */
function clean($value, int $max): string
{
    if (!is_string($value)) {
        return '';
    }
    $value = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $value) ?? '';
    return mb_substr(trim($value), 0, $max, 'UTF-8');
}

/** Entero "estricto" (como Number.isInteger en JS): int, float entero o texto numérico entero. */
function to_int($value): ?int
{
    if (is_int($value)) {
        return $value;
    }
    if (is_float($value) && floor($value) === $value && abs($value) < PHP_INT_MAX) {
        return (int)$value;
    }
    if (is_string($value) && preg_match('/^-?\d{1,15}$/', trim($value))) {
        return (int)trim($value);
    }
    return null;
}

function starts_with(string $haystack, string $needle): bool
{
    return strncmp($haystack, $needle, strlen($needle)) === 0;
}

function hmac_hex(string $secret, string $message): string
{
    return hash_hmac('sha256', $message, $secret);
}

function uuid_v4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

function now_ms(): int
{
    return (int)round(microtime(true) * 1000);
}

function header_value(string $name): string
{
    $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    return (string)($_SERVER[$key] ?? '');
}

/**
 * Parámetros de la URL sin la conversión de PHP de "." a "_"
 * (Mercado Pago envía ?data.id=...).
 */
function raw_query(): array
{
    $out = [];
    foreach (explode('&', (string)($_SERVER['QUERY_STRING'] ?? '')) as $pair) {
        if ($pair === '') {
            continue;
        }
        $parts = explode('=', $pair, 2);
        $out[urldecode($parts[0])] = urldecode($parts[1] ?? '');
    }
    return $out;
}

function site_url(): string
{
    $configured = rtrim((string)config_value('site_url', ''), '/');
    if ($configured !== '') {
        return $configured;
    }
    $https = (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    return ($https ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost');
}

function client_ip(): string
{
    return (string)($_SERVER['REMOTE_ADDR'] ?? 'local');
}

/** Petición HTTP saliente (Mercado Pago) con cURL o, si no existe, con streams. */
function http_request(string $method, string $url, array $headers, ?string $body = null): array
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_CONNECTTIMEOUT => 10,
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $response = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return [$status, $response === false ? '' : (string)$response];
    }
    $context = stream_context_create(['http' => [
        'method'        => $method,
        'header'        => implode("\r\n", $headers),
        'content'       => $body ?? '',
        'timeout'       => 20,
        'ignore_errors' => true,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $status = 0;
    foreach ($http_response_header ?? [] as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
            $status = (int)$m[1];
        }
    }
    return [$status, $response === false ? '' : $response];
}
