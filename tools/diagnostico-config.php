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
echo "\n>>> BORRA ESTE ARCHIVO DEL HOSTING AL TERMINAR <<<\n";
