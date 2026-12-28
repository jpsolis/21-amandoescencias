<?php
/**
 * API de la tienda Amando Esencias (hosting PHP + MySQL).
 * Mismas rutas que usaba la versión en Cloudflare, para que la página no cambie:
 *   GET  /api/catalog
 *   GET  /api/events · POST /api/events/{id}/checkout (cursos con cupos)
 *   GET  /api/packs (packs visibles de la sección Packs)
 *   GET  /api/services (tarjetas de Productos y servicios)
 *   GET  /api/hero (foto principal de la portada)
 *   GET  /api/news (popup de promociones y noticias)
 *   GET  /api/payment-info · POST /api/checkout · GET /api/orders/{id}
 *   GET|POST /api/webpay/retorno (Transbank) · POST /api/webhooks/mercadopago (Mercado Pago, en pausa)
 *   POST /api/admin/login · POST /api/admin/logout · GET /api/admin/session · /api/admin/*
 */

declare(strict_types=1);

require __DIR__ . '/lib/http.php';
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/catalog.php';
require __DIR__ . '/lib/images.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/shop.php';
require __DIR__ . '/lib/transbank.php';
require __DIR__ . '/lib/mercadopago.php';
require __DIR__ . '/lib/events.php';
require __DIR__ . '/lib/packs.php';
require __DIR__ . '/lib/services.php';
require __DIR__ . '/lib/hero.php';
require __DIR__ . '/lib/news.php';
require __DIR__ . '/lib/orders.php';

ini_set('display_errors', '0');
mb_internal_encoding('UTF-8');

function route(string $path, string $method): Response
{
    if (config() === []) {
        return json_out(['error' => 'El servidor aún no está configurado.'], 503);
    }

    if ($path === '/api/catalog' && $method === 'GET') {
        $catalog = load_catalog(false);
        foreach ($catalog['products'] as &$p) {
            unset($p['active'], $p['sortOrder']);
        }
        unset($p);
        // Sin caché: los cambios de la intranet se ven de inmediato en la tienda.
        return json_out($catalog);
    }

    if ($path === '/api/packs' && $method === 'GET') {
        return packs_public();
    }
    if ($path === '/api/services' && $method === 'GET') {
        return services_public();
    }
    if ($path === '/api/hero' && $method === 'GET') {
        return hero_public();
    }
    if ($path === '/api/news' && $method === 'GET') {
        return news_public();
    }
    if ($path === '/api/events' && $method === 'GET') {
        return events_public();
    }
    if ($method === 'POST' && preg_match('#^/api/events/(\d{1,10})/checkout$#', $path, $m)) {
        return event_checkout((int)$m[1]);
    }

    if ($path === '/api/payment-info' && $method === 'GET') {
        return shop_payment_info();
    }
    if ($path === '/api/checkout' && $method === 'POST') {
        return shop_checkout();
    }
    if ($path === '/api/webpay/retorno' && ($method === 'GET' || $method === 'POST')) {
        return tbk_return();
    }
    if ($path === '/api/webhooks/mercadopago' && $method === 'POST') {
        return mp_webhook();
    }
    if ($method === 'GET' && preg_match('#^/api/orders/([0-9a-f-]{36})$#', $path, $m)) {
        return shop_order_status($m[1]);
    }

    if ($path === '/api/admin/login' && $method === 'POST') {
        return admin_login();
    }
    if ($path === '/api/admin/logout' && $method === 'POST') {
        return admin_logout();
    }
    if ($path === '/api/admin/session' && $method === 'GET') {
        $user = admin_session();
        return $user !== null ? json_out(['user' => $user]) : json_out(['error' => 'Sin sesión.'], 401);
    }
    if (starts_with($path, '/api/admin/')) {
        $denied = require_admin();
        return $denied ?? handle_admin($path, $method);
    }

    return json_out(['error' => 'Ruta no encontrada.'], 404);
}

$path = rawurldecode((string)parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH));
$method = (string)($_SERVER['REQUEST_METHOD'] ?? 'GET');

try {
    $response = route($path, $method);
} catch (Throwable $e) {
    error_log('Amando API error ' . $path . ': ' . $e->getMessage());
    $response = json_out(['error' => 'Ocurrió un error inesperado. Intenta nuevamente.'], 500);
}
$response->send();
