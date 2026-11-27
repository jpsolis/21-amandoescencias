/**
 * Servidor de la tienda Amando Esencias (Cloudflare Worker).
 *
 * - Los archivos estáticos (la landing Angular) los sirve Cloudflare directamente.
 * - Este Worker solo atiende /api/*:
 *     POST /api/checkout                  crea el pedido (D1) y la preferencia de pago (Mercado Pago)
 *     GET  /api/orders/:id[?payment_id=]  estado del pedido (para la página de retorno)
 *     POST /api/webhooks/mercadopago      aviso de Mercado Pago cuando cambia un pago
 *
 * Secretos (no van al repositorio):
 *   MP_ACCESS_TOKEN     Access Token de Mercado Pago (TEST-... para pruebas, APP_USR-... en producción)
 *   MP_WEBHOOK_SECRET   (opcional) clave para validar la firma de los webhooks
 */
import { REGIONS, priceLine, type CartLineInput, type PricedLine } from '../src/app/data/catalog';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MP_ACCESS_TOKEN?: string;
  MP_WEBHOOK_SECRET?: string;
}

const MP_API = 'https://api.mercadopago.com';
const MAX_BODY_BYTES = 20_000;
const MAX_LINES = 30;

type OrderStatus = 'pending' | 'approved' | 'in_process' | 'rejected' | 'cancelled' | 'refunded' | 'amount_mismatch' | 'error';

interface OrderRow {
  id: string;
  created_at: string;
  status: OrderStatus;
  total: number;
  items_json: string;
  delivery_method: string;
  payment_id: string | null;
}

interface MpPayment {
  id: number;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      if (url.pathname === '/api/checkout' && request.method === 'POST') return await checkout(request, env, url);
      if (url.pathname === '/api/webhooks/mercadopago' && request.method === 'POST') return await webhook(request, env, url);
      const match = url.pathname.match(/^\/api\/orders\/([0-9a-f-]{36})$/);
      if (match && request.method === 'GET') return await orderStatus(match[1], env, url);
      return json({ error: 'Ruta no encontrada.' }, 404);
    } catch (err) {
      console.error('API error', err);
      return json({ error: 'Ocurrió un error inesperado. Intenta nuevamente.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

// ---------------------------------------------------------------- checkout

interface CheckoutBody {
  items: CartLineInput[];
  customer: {
    name: string;
    email: string;
    phone: string;
    delivery: 'envio' | 'retiro';
    region?: string;
    comuna?: string;
    address?: string;
    notes?: string;
  };
}

async function checkout(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.MP_ACCESS_TOKEN) return json({ error: 'El pago en línea aún no está configurado.' }, 503);

  const body = await readJson<CheckoutBody>(request);
  if (!body) return json({ error: 'Solicitud no válida.' }, 400);

  // 1. Productos: precios calculados en el servidor desde el catálogo.
  if (!Array.isArray(body.items) || body.items.length === 0) return json({ error: 'Tu carro está vacío.' }, 400);
  if (body.items.length > MAX_LINES) return json({ error: 'Demasiados productos en un solo pedido.' }, 400);
  const lines: PricedLine[] = [];
  for (const raw of body.items) {
    const priced = priceLine({
      productId: String(raw?.productId ?? ''),
      variantId: String(raw?.variantId ?? ''),
      aroma: raw?.aroma == null ? null : String(raw.aroma),
      qty: Number(raw?.qty),
    });
    if (typeof priced === 'string') return json({ error: priced }, 400);
    lines.push(priced);
  }
  const total = lines.reduce((sum, l) => sum + l.subtotal, 0);

  // 2. Datos del cliente.
  const c = body.customer ?? ({} as CheckoutBody['customer']);
  const customer = {
    name: clean(c.name, 80),
    email: clean(c.email, 120).toLowerCase(),
    phone: clean(c.phone, 20),
    delivery: c.delivery === 'retiro' ? 'retiro' : 'envio',
    region: clean(c.region, 60),
    comuna: clean(c.comuna, 60),
    address: clean(c.address, 160),
    notes: clean(c.notes, 500),
  } as const;
  const invalid = validateCustomer(customer);
  if (invalid) return json({ error: invalid }, 400);

  // 3. Guardar el pedido como pendiente.
  const orderId = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO orders (id, created_at, updated_at, status, customer_name, email, phone, delivery_method,
       region, comuna, address, notes, items_json, total)
     VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(orderId, now, now, customer.name, customer.email, customer.phone, customer.delivery,
      customer.region || null, customer.comuna || null, customer.address || null, customer.notes || null,
      JSON.stringify(lines), total)
    .run();

  // 4. Crear la preferencia de pago en Mercado Pago.
  const isHttps = url.protocol === 'https:';
  const back = (estado: string) => `${url.origin}/?pago=${estado}&pedido=${orderId}`;
  const preference = {
    items: lines.map((l) => ({
      id: `${l.productId}:${l.variantId}`,
      title: l.title,
      quantity: l.qty,
      unit_price: l.unitPrice,
      currency_id: 'CLP',
    })),
    payer: { name: customer.name, email: customer.email },
    external_reference: orderId,
    back_urls: { success: back('exito'), failure: back('fallido'), pending: back('pendiente') },
    // Mercado Pago solo acepta retorno automático y webhooks hacia URLs https (no localhost).
    ...(isHttps ? { auto_return: 'approved', notification_url: `${url.origin}/api/webhooks/mercadopago` } : {}),
    statement_descriptor: 'AMANDOESENCIAS',
    metadata: { order_id: orderId },
  };

  const res = await fetch(`${MP_API}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': orderId,
    },
    body: JSON.stringify(preference),
  });

  if (!res.ok) {
    console.error('Mercado Pago preference error', res.status, await res.text());
    await setStatus(env, orderId, 'error');
    return json({ error: 'No pudimos iniciar el pago. Intenta nuevamente en unos minutos.' }, 502);
  }

  const pref = (await res.json()) as { id: string; init_point: string };
  await env.DB.prepare('UPDATE orders SET mp_preference_id = ?, updated_at = ? WHERE id = ?')
    .bind(pref.id, new Date().toISOString(), orderId)
    .run();

  return json({ orderId, checkoutUrl: pref.init_point });
}

function validateCustomer(c: {
  name: string; email: string; phone: string; delivery: string; region: string; comuna: string; address: string;
}): string | null {
  if (c.name.length < 3) return 'Ingresa tu nombre y apellido.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) return 'Ingresa un correo válido.';
  if (c.phone.replace(/\D/g, '').length < 8) return 'Ingresa un teléfono válido.';
  if (c.delivery === 'envio') {
    if (!REGIONS.includes(c.region)) return 'Elige tu región.';
    if (c.comuna.length < 2) return 'Ingresa tu comuna.';
    if (c.address.length < 5) return 'Ingresa tu dirección de despacho.';
  }
  return null;
}

// ---------------------------------------------------------------- estado del pedido

async function orderStatus(id: string, env: Env, url: URL): Promise<Response> {
  let order = await getOrder(env, id);
  if (!order) return json({ error: 'Pedido no encontrado.' }, 404);

  // Al volver de Mercado Pago llega ?payment_id=...; se verifica contra la API (no se confía en la URL).
  const paymentId = url.searchParams.get('payment_id');
  if (paymentId && /^\d{1,20}$/.test(paymentId) && order.status !== 'approved' && env.MP_ACCESS_TOKEN) {
    const payment = await fetchPayment(env, paymentId);
    if (payment && payment.external_reference === id) {
      await applyPayment(env, order, payment);
      order = (await getOrder(env, id))!;
    }
  }

  const items = (JSON.parse(order.items_json) as PricedLine[]).map((l) => ({ title: l.title, qty: l.qty }));
  return json({
    id: order.id,
    status: order.status,
    total: order.total,
    delivery: order.delivery_method,
    items,
    createdAt: order.created_at,
  });
}

// ---------------------------------------------------------------- webhook

async function webhook(request: Request, env: Env, url: URL): Promise<Response> {
  const body = (await readJson<{ type?: string; data?: { id?: string | number } }>(request)) ?? {};
  const type = url.searchParams.get('type') ?? body.type;
  const dataId = String(url.searchParams.get('data.id') ?? body.data?.id ?? '');
  if (type !== 'payment' || !/^\d{1,20}$/.test(dataId)) return new Response(null, { status: 200 });

  if (env.MP_WEBHOOK_SECRET) {
    const ok = await verifySignature(request, env.MP_WEBHOOK_SECRET, dataId);
    if (!ok) return json({ error: 'Firma no válida.' }, 401);
  }
  if (!env.MP_ACCESS_TOKEN) return new Response(null, { status: 200 });

  const payment = await fetchPayment(env, dataId);
  if (payment?.external_reference) {
    const order = await getOrder(env, payment.external_reference);
    if (order) await applyPayment(env, order, payment);
  }
  return new Response(null, { status: 200 });
}

/** Valida x-signature de Mercado Pago: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". */
async function verifySignature(request: Request, secret: string, dataId: string): Promise<boolean> {
  const header = request.headers.get('x-signature') ?? '';
  const requestId = request.headers.get('x-request-id') ?? '';
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
  const ts = parts['ts'];
  const v1 = parts['v1'];
  if (!ts || !v1) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(hex, v1);
}

// ---------------------------------------------------------------- helpers

async function fetchPayment(env: Env, paymentId: string): Promise<MpPayment | null> {
  const res = await fetch(`${MP_API}/v1/payments/${paymentId}`, {
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  });
  if (!res.ok) {
    console.error('Mercado Pago payment lookup error', res.status);
    return null;
  }
  return (await res.json()) as MpPayment;
}

async function applyPayment(env: Env, order: OrderRow, payment: MpPayment): Promise<void> {
  let status: OrderStatus;
  switch (payment.status) {
    case 'approved':
      status = payment.currency_id === 'CLP' && Math.round(payment.transaction_amount) === order.total ? 'approved' : 'amount_mismatch';
      break;
    case 'in_process':
    case 'pending':
    case 'authorized':
      status = 'in_process';
      break;
    case 'rejected':
      status = 'rejected';
      break;
    case 'cancelled':
      status = 'cancelled';
      break;
    case 'refunded':
    case 'charged_back':
      status = 'refunded';
      break;
    default:
      return;
  }
  // Un pedido aprobado no retrocede por avisos atrasados de otros intentos de pago.
  if (order.status === 'approved' && status !== 'refunded') return;
  await env.DB.prepare('UPDATE orders SET status = ?, payment_id = ?, payment_status = ?, updated_at = ? WHERE id = ?')
    .bind(status, String(payment.id), payment.status, new Date().toISOString(), order.id)
    .run();
}

async function getOrder(env: Env, id: string): Promise<OrderRow | null> {
  return env.DB.prepare(
    'SELECT id, created_at, status, total, items_json, delivery_method, payment_id FROM orders WHERE id = ?',
  )
    .bind(id)
    .first<OrderRow>();
}

async function setStatus(env: Env, id: string, status: OrderStatus): Promise<void> {
  await env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').bind(status, new Date().toISOString(), id).run();
}

async function readJson<T>(request: Request): Promise<T | null> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) return null;
  const text = await request.text();
  if (!text || text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
