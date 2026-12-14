<?php
/**
 * DIAGNÓSTICO TEMPORAL DE CONFIGURACIÓN — BORRAR DEL HOSTING APENAS SE USE.
 *
 * Subir a:  public_html/tienda/diagnostico-config.php   (raíz de la tienda, NO dentro de api/)
 * Abrir:    https://tienda.amandoesencias.cl/diagnostico-config.php
 *
 * No muestra claves ni contraseñas: solo qué archivo se usa y si cada campo está completo.
 * Usa exactamente la misma búsqueda de configuración que la API.
 */
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

echo "PHP " . PHP_VERSION . "\n";
$opcache = function_exists('opcache_get_status') ? @opcache_get_status(false) : false;
echo 'OPcache: ' . ($opcache && !empty($opcache['opcache_enabled']) ? 'ACTIVO' : 'no') .
    ' | validate_timestamps=' . ini_get('opcache.validate_timestamps') .
    ' | revalidate_freq=' . ini_get('opcache.revalidate_freq') . " s\n\n";

// Misma búsqueda que api/lib/http.php -> config(). Funciona en la raíz de la tienda o dentro de api/.
$siteRoot = basename(__DIR__) === 'api' ? dirname(__DIR__) : __DIR__;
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
$candidates[] = $siteRoot . '/api/config.php';

$used = null;
echo "Archivos de configuración buscados (en orden):\n";
foreach (array_filter($candidates) as $file) {
    $exists = is_file($file);
    $mark = '';
    if ($exists && $used === null) {
        $used = $file;
        $mark = '   <== SE USA ESTE';
    }
    echo '  ' . ($exists ? '[existe]    ' : '[no existe] ') . $file . $mark . "\n";
}
if ($used === null) {
    echo "\nNo se encontró ningún archivo de configuración.\n";
    exit;
}
if (function_exists('opcache_invalidate')) {
    @opcache_invalidate($used, true); // fuerza a releer la versión actual
}

echo "\nÚltima modificación: " . gmdate('Y-m-d H:i:s', (int)filemtime($used)) . " UTC\n";
$c = require $used;
if (!is_array($c)) {
    echo "ERROR: el archivo no devuelve un arreglo (revisa que empiece con <?php y tenga 'return [ ... ];').\n";
    exit;
}

$len = function ($v) {
    return is_string($v) ? strlen($v) : 0;
};
$user = $c['admin_user'] ?? '';
$hash = $c['admin_password_hash'] ?? '';
$plain = $c['admin_password'] ?? '';
$secret = $c['session_secret'] ?? '';
$hashInfo = is_string($hash) ? password_get_info($hash) : ['algoName' => 'unknown'];

echo "\nCampos de la intranet:\n";
echo '  admin_user            : ' . ($len($user) > 0 ? 'OK (' . $len($user) . ' caracteres)' : 'VACÍO') . "\n";
echo '  admin_password_hash   : ' . ($len($hash) === 0 ? 'VACÍO' :
    ($hashInfo['algoName'] !== 'unknown' ? 'OK (' . $hashInfo['algoName'] . ', ' . $len($hash) . ' caracteres)'
        : 'NO ES UN HASH VÁLIDO (' . $len($hash) . ' caracteres; ¿comillas dobles en vez de simples?)')) . "\n";
echo '  admin_password (texto): ' . ($len($plain) > 0 ? 'definido' : 'no definido') . "\n";
echo '  session_secret        : ' . ($len($secret) >= 32 ? 'OK (' . $len($secret) . ' caracteres)' : 'INSUFICIENTE (' . $len($secret) . ' caracteres; mínimo 32)') . "\n";
$ok = $len($user) > 0 && ($len($hash) > 0 || $len($plain) > 0) && $len($secret) >= 32;
echo "\nIntranet configurada: " . ($ok ? 'SÍ' : 'NO') . "\n";

echo "\nOtros:\n";
echo '  site_url        : ' . ($c['site_url'] ?? '(vacío)') . "\n";
echo '  db.name         : ' . ($c['db']['name'] ?? '(vacío)') . "\n";
echo '  mp_access_token : ' . ($len($c['mp_access_token'] ?? '') > 0 ? 'definido' : 'vacío') . "\n";

// Pagos (sin mostrar claves: solo si están, su largo y su formato).
$token = is_string($c['mp_access_token'] ?? null) ? $c['mp_access_token'] : '';
$providers = $c['payment_providers'] ?? null;
echo "\nPagos:\n";
echo '  payment_providers : ' . (is_array($providers) ? '[' . implode(', ', array_map('strval', $providers)) . ']'
    : 'NO DEFINIDO (se usa payment_provider)') . "\n";
echo '  payment_provider  : ' . (array_key_exists('payment_provider', $c) ? var_export($c['payment_provider'], true) : '(no existe)') . "\n";
echo '  mp_access_token   : ' . ($token === '' ? 'VACÍO' : (preg_match('/^(APP_USR|TEST)-[0-9a-f-]+$/i', $token)
    ? 'OK (' . strlen($token) . ' caracteres, formato válido)'
    : 'FORMATO EXTRAÑO (' . strlen($token) . ' caracteres; ¿espacios o comillas de más?)')) . "\n";
echo '  mp_test           : ' . var_export($c['mp_test'] ?? '(no existe)', true) . "\n";
echo '  mp_webhook_secret : ' . ($len($c['mp_webhook_secret'] ?? '') > 0 ? 'definido' : 'vacío') . "\n";
echo '  tbk_environment   : ' . ($c['tbk_environment'] ?? '(no existe)') . "\n";
$offered = [];
foreach ((is_array($providers) ? $providers : [(string)($c['payment_provider'] ?? 'transbank')]) as $p) {
    if ($p === 'mercadopago' && $token !== '') {
        $offered[] = 'Mercado Pago';
    } elseif ($p === 'transbank') {
        $offered[] = 'Webpay';
    }
}
echo '  => la tienda ofrece: ' . ($offered ? implode(', ', array_unique($offered)) : 'ningún medio de pago') . "\n";
foreach (array_keys($c) as $k) {
    if (preg_match('/^mp_|payment/', (string)$k) && !in_array($k, ['mp_access_token', 'mp_test', 'mp_webhook_secret', 'payment_providers', 'payment_provider'], true)) {
        echo "  AVISO: clave desconocida '$k' (¿error de escritura?)\n";
    }
}
// Conexión saliente a Mercado Pago (sin credenciales: se espera una respuesta 401 = "sin autorización").
echo "\nConexión con Mercado Pago:\n";
echo '  cURL disponible : ' . (function_exists('curl_init') ? 'sí' : 'no (se usará file_get_contents)') . "\n";
echo '  allow_url_fopen : ' . (ini_get('allow_url_fopen') ? 'sí' : 'no') . "\n";
$status = 0;
$error = '';
if (function_exists('curl_init')) {
    $ch = curl_init('https://api.mercadopago.com/v1/payment_methods');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 10]);
    curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $error = curl_error($ch);
    curl_close($ch);
} elseif (ini_get('allow_url_fopen')) {
    @file_get_contents('https://api.mercadopago.com/v1/payment_methods', false,
        stream_context_create(['http' => ['timeout' => 15, 'ignore_errors' => true]]));
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) {
            $status = (int)$m[1];
        }
    }
}
if (in_array($status, [200, 400, 401, 403], true)) {
    echo "  api.mercadopago.com: ALCANZABLE (HTTP $status) -> el hosting puede crear pagos\n";
} else {
    echo "  api.mercadopago.com: NO ALCANZABLE (HTTP $status" . ($error !== '' ? ", $error" : '') . ") -> consultar al hosting\n";
}

echo "\n>>> BORRA ESTE ARCHIVO DEL HOSTING AL TERMINAR <<<\n";
