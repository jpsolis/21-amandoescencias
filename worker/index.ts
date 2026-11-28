/**
 * Servidor de Amando Esencias (Cloudflare Worker).
 *
 * Los archivos estáticos de la landing los sirve Cloudflare directamente. Este Worker atiende:
 *   /api/catalog          catálogo público (productos activos y aromas)        → catalog-repo.ts
 *   /api/checkout, /api/orders/:id, /api/webhooks/mercadopago   compra       → shop.ts
 *   /api/admin/*          intranet: login y administrador de imágenes          → auth.ts, admin.ts
 *   /media/*              imágenes subidas desde la intranet                    → image-store.ts
 *   /intranet*            la intranet se sirve como app sin prerender (index.csr.html)
 *
 * Secretos (no van al repositorio; ver .dev.vars.example):
 *   MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, ADMIN_USER, ADMIN_PASSWORD, SESSION_SECRET
 */
import { handleAdmin } from './admin';
import { getSession, login, logout, requireAdmin } from './auth';
import { loadCatalog } from './catalog-repo';
import { MEDIA_PREFIX, createImageStore } from './image-store';
import { json, type Env } from './http';
import { checkout, orderStatus, webhook } from './shop';

export type { Env };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    try {
      // Intranet: app Angular renderizada en el navegador (sin la landing prerenderizada).
      if (pathname === '/intranet' || pathname.startsWith('/intranet/')) {
        // (Cloudflare sirve index.csr.html en /index.csr: la ruta con .html redirige.)
        const page = await env.ASSETS.fetch(new Request(new URL('/index.csr', url), { method: 'GET' }));
        if (!page.ok) return new Response('No disponible', { status: 502 });
        return new Response(page.body, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
        });
      }

      if (pathname.startsWith(MEDIA_PREFIX) && (method === 'GET' || method === 'HEAD')) {
        return await serveMedia(request, env, pathname.slice(MEDIA_PREFIX.length));
      }

      if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

      if (pathname === '/api/catalog' && method === 'GET') {
        const catalog = await loadCatalog(env.DB);
        catalog.products.forEach((p) => {
          delete p.active;
          delete p.sortOrder;
        });
        // Sin caché: los cambios hechos en la intranet se ven de inmediato en la tienda.
        return json(catalog);
      }

      if (pathname === '/api/checkout' && method === 'POST') return await checkout(request, env, url);
      if (pathname === '/api/webhooks/mercadopago' && method === 'POST') return await webhook(request, env, url);
      const order = pathname.match(/^\/api\/orders\/([0-9a-f-]{36})$/);
      if (order && method === 'GET') return await orderStatus(order[1], env, url);

      if (pathname === '/api/admin/login' && method === 'POST') return await login(request, env, url);
      if (pathname === '/api/admin/logout' && method === 'POST') return logout(url);
      if (pathname === '/api/admin/session' && method === 'GET') {
        const session = await getSession(request, env);
        return session ? json({ user: session.user }) : json({ error: 'Sin sesión.' }, 401);
      }
      if (pathname.startsWith('/api/admin/')) {
        const auth = await requireAdmin(request, env);
        if (auth instanceof Response) return auth;
        return await handleAdmin(request, env, url);
      }

      return json({ error: 'Ruta no encontrada.' }, 404);
    } catch (err) {
      console.error('Worker error', pathname, err);
      return json({ error: 'Ocurrió un error inesperado. Intenta nuevamente.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function serveMedia(request: Request, env: Env, key: string): Promise<Response> {
  if (!/^[a-z0-9/_-]+\.(webp|jpg|png|avif)$/.test(key)) return new Response('Not found', { status: 404 });
  const image = await createImageStore(env).get(key);
  if (!image) return new Response('Not found', { status: 404 });
  if (request.headers.get('If-None-Match') === image.etag) return new Response(null, { status: 304 });
  return new Response(request.method === 'HEAD' ? null : image.body, {
    headers: {
      'Content-Type': image.contentType,
      'Content-Length': String(image.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: image.etag,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
