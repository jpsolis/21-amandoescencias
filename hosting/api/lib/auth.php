<?php
/**
 * Login de la intranet: un usuario administrador definido en la configuración.
 * Su contraseña es la de la configuración hasta que la cambia desde la intranet
 * (PUT /api/admin/password); desde entonces vale solo la guardada en admin_credenciales.
 * Sesión = cookie HttpOnly firmada con HMAC (8 horas). 5 intentos fallidos por IP
 * bloquean el login por 15 minutos.
 */

declare(strict_types=1);

const SESSION_COOKIE = 'ae_admin';
const SESSION_HOURS = 8;
const MAX_LOGIN_FAILURES = 5;
const LOCK_MINUTES = 15;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignora lo que pase de ahí

function has_credentials_table(): bool
{
    return (bool)db()->query("SHOW TABLES LIKE 'admin_credenciales'")->fetchColumn();
}

/** Hash de la contraseña elegida en la intranet; null si aún vale la de la configuración. */
function stored_password_hash(): ?string
{
    if (!has_credentials_table()) {
        return null;
    }
    $st = db()->prepare('SELECT password_hash FROM admin_credenciales WHERE username = ?');
    $st->execute([(string)config_value('admin_user')]);
    $hash = $st->fetchColumn();
    return is_string($hash) && $hash !== '' ? $hash : null;
}

function admin_password_ok(string $password): bool
{
    $hash = stored_password_hash() ?? (string)config_value('admin_password_hash', '');
    if ($hash !== '') {
        return password_verify($password, $hash);
    }
    $secret = (string)config_value('session_secret');
    return hash_equals(hmac_hex($secret, 'p:' . (string)config_value('admin_password')), hmac_hex($secret, 'p:' . $password));
}

/** Huella de la contraseña vigente: va en la sesión, así un cambio cierra las sesiones anteriores. */
function password_fingerprint(): string
{
    $current = stored_password_hash()
        ?? ((string)config_value('admin_password_hash', '') ?: (string)config_value('admin_password', ''));
    return substr(hmac_hex((string)config_value('session_secret'), 'v:' . $current), 0, 32);
}

/** Demasiados intentos fallidos desde esta IP: Response de error, o null si puede seguir. */
function login_locked(): ?Response
{
    $st = db()->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND ts > ?');
    $st->execute([client_ip(), now_ms() - LOCK_MINUTES * 60000]);
    return (int)$st->fetchColumn() >= MAX_LOGIN_FAILURES
        ? json_out(['error' => 'Demasiados intentos fallidos. Espera ' . LOCK_MINUTES . ' minutos e intenta nuevamente.'], 429)
        : null;
}

function record_login_failure(): void
{
    $now = now_ms();
    db()->prepare('INSERT INTO login_attempts (ip, ts) VALUES (?, ?)')->execute([client_ip(), $now]);
    db()->prepare('DELETE FROM login_attempts WHERE ts < ?')->execute([$now - 86400000]);
}

/** Cookie de una sesión nueva para el administrador. */
function new_session_cookie(): string
{
    $payload = base64url_encode((string)json_encode([
        'user' => (string)config_value('admin_user'),
        'exp'  => now_ms() + SESSION_HOURS * 3600000,
        'v'    => password_fingerprint(),
    ]));
    return session_cookie($payload . '.' . hmac_hex((string)config_value('session_secret'), $payload), SESSION_HOURS * 3600);
}

function admin_configured(): bool
{
    $hasPassword = (string)config_value('admin_password_hash', '') !== '' || (string)config_value('admin_password', '') !== '';
    return (string)config_value('admin_user', '') !== '' && $hasPassword && strlen((string)config_value('session_secret', '')) >= 32;
}

function admin_login(): Response
{
    if (!admin_configured()) {
        return json_out(['error' => 'La intranet aún no está configurada.'], 503);
    }
    $body = read_json();
    if (!is_array($body)) {
        return json_out(['error' => 'Solicitud no válida.'], 400);
    }
    $locked = login_locked();
    if ($locked !== null) {
        return $locked;
    }

    $secret = (string)config_value('session_secret');
    $user = (string)config_value('admin_user');
    $username = clean($body['username'] ?? null, 100);
    $password = is_string($body['password'] ?? null) ? substr($body['password'], 0, 200) : '';
    $userOk = hash_equals(hmac_hex($secret, 'u:' . $user), hmac_hex($secret, 'u:' . $username));
    $passOk = admin_password_ok($password);
    if (!$userOk || !$passOk) {
        record_login_failure();
        return json_out(['error' => 'Usuario o contraseña incorrectos.'], 401);
    }

    db()->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([client_ip()]);
    return json_out(['user' => $user], 200, ['Set-Cookie' => new_session_cookie()]);
}

/** PUT /api/admin/password { current, password }: cambia la contraseña y cierra las demás sesiones. */
function admin_change_password(): Response
{
    if (!has_credentials_table()) {
        return json_out(['error' => 'Falta actualizar la base de datos para cambiar la contraseña. Avisa a soporte.'], 503);
    }
    $body = read_json();
    $current = is_array($body) && is_string($body['current'] ?? null) ? substr($body['current'], 0, 200) : '';
    $password = is_array($body) && is_string($body['password'] ?? null) ? $body['password'] : '';
    $locked = login_locked();
    if ($locked !== null) {
        return $locked;
    }
    if (!admin_password_ok($current)) {
        record_login_failure();
        return json_out(['error' => 'La contraseña actual no es correcta.'], 400);
    }
    if (mb_strlen($password) < MIN_PASSWORD_LENGTH) {
        return json_out(['error' => 'La contraseña nueva debe tener al menos ' . MIN_PASSWORD_LENGTH . ' caracteres.'], 400);
    }
    if (strlen($password) > MAX_PASSWORD_BYTES || strpos($password, "\0") !== false) {
        return json_out(['error' => 'La contraseña nueva es demasiado larga (máximo ' . MAX_PASSWORD_BYTES . ' caracteres).'], 400);
    }
    if (hash_equals($current, $password)) {
        return json_out(['error' => 'La contraseña nueva debe ser distinta de la actual.'], 400);
    }
    $user = (string)config_value('admin_user');
    if (mb_stripos($password, $user) !== false) {
        return json_out(['error' => 'La contraseña nueva no puede contener tu usuario.'], 400);
    }
    db()->prepare(
        'INSERT INTO admin_credenciales (username, password_hash, updated_at) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), updated_at = VALUES(updated_at)'
    )->execute([$user, password_hash($password, PASSWORD_BCRYPT), now_sql()]);
    db()->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([client_ip()]);
    // Quien la cambió sigue conectado; las demás sesiones dejan de ser válidas.
    return json_out(['ok' => true], 200, ['Set-Cookie' => new_session_cookie()]);
}

function admin_logout(): Response
{
    return json_out(['ok' => true], 200, ['Set-Cookie' => session_cookie('', 0)]);
}

/** Usuario con sesión válida, o null. */
function admin_session(): ?string
{
    if (!admin_configured()) {
        return null;
    }
    $raw = (string)($_COOKIE[SESSION_COOKIE] ?? '');
    $parts = explode('.', $raw);
    if (count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') {
        return null;
    }
    if (!hash_equals(hmac_hex((string)config_value('session_secret'), $parts[0]), $parts[1])) {
        return null;
    }
    $session = json_decode(base64url_decode($parts[0]), true);
    if (!is_array($session) || !isset($session['exp'], $session['user'], $session['v'])) {
        return null;
    }
    $valid = $session['exp'] > now_ms()
        && $session['user'] === config_value('admin_user')
        && hash_equals(password_fingerprint(), (string)$session['v']);
    return $valid ? (string)$session['user'] : null;
}

/**
 * Exige sesión. Para cambios (no GET) exige además la cabecera X-Amando-Admin: 1,
 * que un formulario de otro sitio no puede enviar (defensa contra CSRF).
 * Devuelve null si está autorizado o la Response de error.
 */
function require_admin(): ?Response
{
    if (!admin_configured()) {
        return json_out(['error' => 'La intranet aún no está configurada.'], 503);
    }
    if (admin_session() === null) {
        return json_out(['error' => 'Tu sesión expiró. Vuelve a ingresar.'], 401);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'GET' && header_value('X-Amando-Admin') !== '1') {
        return json_out(['error' => 'Solicitud no permitida.'], 403);
    }
    return null;
}

function session_cookie(string $value, int $maxAge): string
{
    $secure = starts_with(site_url(), 'https://') ? '; Secure' : '';
    return SESSION_COOKIE . '=' . $value . '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' . $maxAge . $secure;
}

function base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string
{
    return (string)base64_decode(strtr($data, '-_', '+/'));
}
