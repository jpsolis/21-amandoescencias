/**
 * Autenticación de la intranet: un usuario administrador con credenciales en secretos de Cloudflare.
 *
 *   ADMIN_USER       nombre de usuario
 *   ADMIN_PASSWORD   contraseña (mínimo 12 caracteres)
 *   SESSION_SECRET   clave aleatoria para firmar la cookie de sesión (mínimo 32 caracteres)
 *
 * La sesión es una cookie HttpOnly firmada con HMAC que dura 8 horas.
 * Tras 5 intentos fallidos desde una misma IP, se bloquea el login por 15 minutos.
 */
import { clean, hmacHex, json, readJson, timingSafeEqual, type Env } from './http';

const COOKIE = 'ae_admin';
const SESSION_HOURS = 8;
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
/** Cabecera obligatoria en peticiones que modifican datos (defensa extra contra CSRF). */
export const ADMIN_HEADER = 'X-Amando-Admin';

export interface Session {
  user: string;
  exp: number;
}

function configured(env: Env): env is Env & { ADMIN_USER: string; ADMIN_PASSWORD: string; SESSION_SECRET: string } {
  return !!env.ADMIN_USER && !!env.ADMIN_PASSWORD && !!env.SESSION_SECRET && env.SESSION_SECRET.length >= 32;
}

export async function login(request: Request, env: Env, url: URL): Promise<Response> {
  if (!configured(env)) return json({ error: 'La intranet aún no está configurada.' }, 503);
  const body = await readJson<{ username?: string; password?: string }>(request);
  if (!body) return json({ error: 'Solicitud no válida.' }, 400);

  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const now = Date.now();
  const since = now - LOCK_MINUTES * 60_000;
  const failures = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ts > ?')
    .bind(ip, since)
    .first<{ n: number }>();
  if ((failures?.n ?? 0) >= MAX_FAILURES) {
    return json({ error: `Demasiados intentos fallidos. Espera ${LOCK_MINUTES} minutos e intenta nuevamente.` }, 429);
  }

  // Comparación en tiempo constante (sobre HMAC para igualar largos).
  const username = clean(body.username, 100);
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const [u1, u2, p1, p2] = await Promise.all([
    hmacHex(env.SESSION_SECRET, 'u:' + username),
    hmacHex(env.SESSION_SECRET, 'u:' + env.ADMIN_USER),
    hmacHex(env.SESSION_SECRET, 'p:' + password),
    hmacHex(env.SESSION_SECRET, 'p:' + env.ADMIN_PASSWORD),
  ]);
  const ok = timingSafeEqual(u1, u2) && timingSafeEqual(p1, p2);

  if (!ok) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_attempts (ip, ts) VALUES (?, ?)').bind(ip, now),
      env.DB.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(now - 24 * 3600_000),
    ]);
    return json({ error: 'Usuario o contraseña incorrectos.' }, 401);
  }

  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  const session: Session = { user: env.ADMIN_USER, exp: now + SESSION_HOURS * 3600_000 };
  const payload = btoa(JSON.stringify(session)).replace(/=+$/, '');
  const token = `${payload}.${await hmacHex(env.SESSION_SECRET, payload)}`;
  return json({ user: session.user }, 200, { 'Set-Cookie': cookie(token, SESSION_HOURS * 3600, url) });
}

export function logout(url: URL): Response {
  return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0, url) });
}

/** Devuelve la sesión válida o null. */
export async function getSession(request: Request, env: Env): Promise<Session | null> {
  if (!configured(env)) return null;
  const raw = (request.headers.get('Cookie') ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + '='))
    ?.slice(COOKIE.length + 1);
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return null;
  if (!timingSafeEqual(await hmacHex(env.SESSION_SECRET, payload), sig)) return null;
  try {
    const session = JSON.parse(atob(payload)) as Session;
    return session.exp > Date.now() && session.user === env.ADMIN_USER ? session : null;
  } catch {
    return null;
  }
}

/**
 * Exige sesión de administrador. Para métodos que modifican datos exige además la cabecera
 * X-Amando-Admin (un formulario de otro sitio no puede enviarla).
 */
export async function requireAdmin(request: Request, env: Env): Promise<Session | Response> {
  if (!configured(env)) return json({ error: 'La intranet aún no está configurada.' }, 503);
  const session = await getSession(request, env);
  if (!session) return json({ error: 'Tu sesión expiró. Vuelve a ingresar.' }, 401);
  if (request.method !== 'GET' && request.headers.get(ADMIN_HEADER) !== '1') {
    return json({ error: 'Solicitud no permitida.' }, 403);
  }
  return session;
}

function cookie(value: string, maxAge: number, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
