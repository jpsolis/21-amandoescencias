<?php
/**
 * SOLO PARA DESARROLLO LOCAL (no se sube al hosting).
 * Emula las reglas del .htaccess con el servidor integrado de PHP:
 *   php -S 127.0.0.1:8088 -t deploy-hosting deploy-hosting/dev-router.php
 */
$path = rawurldecode((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

if (strpos($path, '/api/') === 0) {
    require __DIR__ . '/api/index.php';
    return true;
}
if (preg_match('#^/intranet(/.*)?$#', $path)) {
    header('Content-Type: text/html; charset=utf-8');
    header('X-Robots-Tag: noindex');
    readfile(__DIR__ . '/index.csr.html');
    return true;
}
if (preg_match('#(^|/)\.|\.(sql|md|log|php)$#', $path)) {
    http_response_code(403);
    return true;
}
if ($path !== '/' && is_file(__DIR__ . $path)) {
    return false; // archivo estático
}
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/index.html');
return true;
