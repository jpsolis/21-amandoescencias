<?php
/**
 * Login de la intranet: un usuario administrador definido en la configuración.
 * Sesión = cookie HttpOnly firmada con HMAC (8 horas). 5 intentos fallidos por IP
 * bloquean el login por 15 minutos.
 */

declare(strict_types=1);

const SESSION_COOKIE = 'ae_admin';
const SESSION_HOURS = 8;
const MAX_LOGIN_FAILURES = 5;
const LOCK_MINUTES = 15;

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
    $pdo = db();
    $ip = client_ip();
    $now = now_ms();
    $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND ts > ?');
    $st->execute([$ip, $now - LOCK_MINUTES * 60000]);
    if ((int)$st->fetchColumn() >= MAX_LOGIN_FAILURES) {
        return json_out(['error' => 'Demasiados intentos fallidos. Espera ' . LOCK_MINUTES . ' minutos e intenta nuevamente.'], 429);
    }

    $secret = (string)config_value('session_secret');
    $username = clean($body['username'] ?? null, 100);
    $password = is_string($body['password'] ?? null) ? substr($body['password'], 0, 200) : '';
    $userOk = hash_equals(hmac_hex($secret, 'u:' . (string)config_value('admin_user')), hmac_hex($secret, 'u:' . $username));
    $hash = (string)config_value('admin_password_hash', '');
    $passOk = $hash !== ''
        ? password_verify($password, $hash)
        : hash_equals(hmac_hex($secret, 'p:' . (string)config_value('admin_password')), hmac_hex($secret, 'p:' . $password));

    if (!$userOk || !$passOk) {
        $pdo->prepare('INSERT INTO login_attempts (ip, ts) VALUES (?, ?)')->execute([$ip, $now]);
        $pdo->prepare('DELETE FROM login_attempts WHERE ts < ?')->execute([$now - 86400000]);
        return json_out(['error' => 'Usuario o contraseña incorrectos.'], 401);
    }

    $pdo->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
    $user = (string)config_value('admin_user');
    $payload = base64url_encode((string)json_encode(['user' => $user, 'exp' => $now + SESSION_HOURS * 3600000]));
    $token = $payload . '.' . hmac_hex($secret, $payload);
    return json_out(['user' => $user], 200, ['Set-Cookie' => session_cookie($token, SESSION_HOURS * 3600)]);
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
    if (!is_array($session) || !isset($session['exp'], $session['user'])) {
        return null;
    }
    return ($session['exp'] > now_ms() && $session['user'] === config_value('admin_user')) ? (string)$session['user'] : null;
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
