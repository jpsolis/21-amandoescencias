<?php
/**
 * Compra en línea con Mercado Pago:
 *   POST /api/checkout                  crea el pedido y la preferencia de pago
 *   GET  /api/orders/{id}[?payment_id=] estado del pedido (página de retorno)
 *   POST /api/webhooks/mercadopago      aviso de Mercado Pago cuando cambia un pago
 */

declare(strict_types=1);

const MP_API = 'https://api.mercadopago.com';
const MAX_CART_LINES = 30;
const REGIONS = [
    'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
    "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
    'Aysén', 'Magallanes',
];

function shop_checkout(): Response
{
    $token = (string)config_value('mp_access_token', '');
    if ($token === '') {
        return json_out(['error' => 'El pago en línea aún no está configurado.'], 503);
    }
    $body = read_json();
    if (!is_array($body)) {
        return json_out(['error' => 'Solicitud no válida.'], 400);
    }

    // 1. Productos: precios calculados en el servidor desde la base de datos.
    $items = $body['items'] ?? null;
    if (!is_array($items) || count($items) === 0) {
        return json_out(['error' => 'Tu carro está vacío.'], 400);
    }
    if (count($items) > MAX_CART_LINES) {
        return json_out(['error' => 'Demasiados productos en un solo pedido.'], 400);
    }
    $catalog = load_catalog(false);
    $lines = [];
    foreach ($items as $raw) {
        $raw = is_array($raw) ? $raw : [];
        $priced = price_line([
            'productId' => (string)($raw['productId'] ?? ''),
            'variantId' => (string)($raw['variantId'] ?? ''),
            'aroma'     => isset($raw['aroma']) ? (string)$raw['aroma'] : null,
            'qty'       => to_int($raw['qty'] ?? null),
        ], $catalog);
        if (is_string($priced)) {
            return json_out(['error' => $priced], 400);
        }
        $lines[] = $priced;
    }
    $total = array_sum(array_column($lines, 'subtotal'));

    // 2. Datos del cliente.
    $c = is_array($body['customer'] ?? null) ? $body['customer'] : [];
    $customer = [
        'name'     => clean($c['name'] ?? null, 80),
        'email'    => mb_strtolower(clean($c['email'] ?? null, 120), 'UTF-8'),
        'phone'    => clean($c['phone'] ?? null, 20),
        'delivery' => ($c['delivery'] ?? '') === 'retiro' ? 'retiro' : 'envio',
        'region'   => clean($c['region'] ?? null, 60),
        'comuna'   => clean($c['comuna'] ?? null, 60),
        'address'  => clean($c['address'] ?? null, 160),
        'notes'    => clean($c['notes'] ?? null, 500),
    ];
    $invalid = validate_customer($customer);
    if ($invalid !== null) {
        return json_out(['error' => $invalid], 400);
    }

    // 3. Guardar el pedido como pendiente.
    $orderId = uuid_v4();
    $now = now_sql();
    db()->prepare(
        'INSERT INTO orders (id, created_at, updated_at, status, customer_name, email, phone, delivery_method,
           region, comuna, address, notes, items_json, total)
         VALUES (?, ?, ?, \'pending\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $orderId, $now, $now, $customer['name'], $customer['email'], $customer['phone'], $customer['delivery'],
        $customer['region'] ?: null, $customer['comuna'] ?: null, $customer['address'] ?: null, $customer['notes'] ?: null,
        json_encode($lines, JSON_UNESCAPED_UNICODE), $total,
    ]);

    // 4. Crear la preferencia de pago en Mercado Pago.
    $site = site_url();
    $isHttps = starts_with($site, 'https://');
    $back = function (string $estado) use ($site, $orderId): string {
        return $site . '/?pago=' . $estado . '&pedido=' . $orderId;
    };
    $preference = [
        'items' => array_map(function (array $l): array {
            return [
                'id'          => $l['productId'] . ':' . $l['variantId'],
                'title'       => $l['title'],
                'quantity'    => $l['qty'],
                'unit_price'  => $l['unitPrice'],
                'currency_id' => 'CLP',
            ];
        }, $lines),
        'payer'                => ['name' => $customer['name'], 'email' => $customer['email']],
        'external_reference'   => $orderId,
        'back_urls'            => ['success' => $back('exito'), 'failure' => $back('fallido'), 'pending' => $back('pendiente')],
        'statement_descriptor' => 'AMANDOESENCIAS',
        'metadata'             => ['order_id' => $orderId],
    ];
    // Mercado Pago solo acepta retorno automático y webhooks hacia URLs https.
    if ($isHttps) {
        $preference['auto_return'] = 'approved';
        $preference['notification_url'] = $site . '/api/webhooks/mercadopago';
    }

    [$status, $response] = http_request('POST', MP_API . '/checkout/preferences', [
        'Authorization: Bearer ' . $token,
        'Content-Type: application/json',
        'X-Idempotency-Key: ' . $orderId,
    ], (string)json_encode($preference, JSON_UNESCAPED_UNICODE));

    $pref = json_decode($response, true);
    if ($status < 200 || $status >= 300 || !is_array($pref) || empty($pref['init_point'])) {
        error_log('Mercado Pago preference error ' . $status . ' ' . substr($response, 0, 500));
        set_order_status($orderId, 'error');
        return json_out(['error' => 'No pudimos iniciar el pago. Intenta nuevamente en unos minutos.'], 502);
    }
    db()->prepare('UPDATE orders SET mp_preference_id = ?, updated_at = ? WHERE id = ?')
        ->execute([(string)$pref['id'], now_sql(), $orderId]);

    return json_out(['orderId' => $orderId, 'checkoutUrl' => $pref['init_point']]);
}

function validate_customer(array $c): ?string
{
    if (mb_strlen($c['name']) < 3) {
        return 'Ingresa tu nombre y apellido.';
    }
    if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u', $c['email'])) {
        return 'Ingresa un correo válido.';
    }
    if (strlen((string)preg_replace('/\D/', '', $c['phone'])) < 8) {
        return 'Ingresa un teléfono válido.';
    }
    if ($c['delivery'] === 'envio') {
        if (!in_array($c['region'], REGIONS, true)) {
            return 'Elige tu región.';
        }
        if (mb_strlen($c['comuna']) < 2) {
            return 'Ingresa tu comuna.';
        }
        if (mb_strlen($c['address']) < 5) {
            return 'Ingresa tu dirección de despacho.';
        }
    }
    return null;
}

function shop_order_status(string $id): Response
{
    $order = get_order($id);
    if (!$order) {
        return json_out(['error' => 'Pedido no encontrado.'], 404);
    }
    // Al volver de Mercado Pago llega ?payment_id=...; se verifica contra su API (no se confía en la URL).
    $paymentId = (string)($_GET['payment_id'] ?? '');
    if ($paymentId !== '' && preg_match('/^\d{1,20}$/', $paymentId) && $order['status'] !== 'approved'
        && (string)config_value('mp_access_token', '') !== '') {
        $payment = fetch_payment($paymentId);
        if ($payment && ($payment['external_reference'] ?? null) === $id) {
            apply_payment($order, $payment);
            $order = get_order($id);
        }
    }
    $items = array_map(function (array $l): array {
        return ['title' => $l['title'], 'qty' => $l['qty']];
    }, json_decode((string)$order['items_json'], true) ?: []);
    return json_out([
        'id'        => $order['id'],
        'status'    => $order['status'],
        'total'     => (int)$order['total'],
        'delivery'  => $order['delivery_method'],
        'items'     => $items,
        'createdAt' => iso_date($order['created_at']),
    ]);
}

function shop_webhook(): Response
{
    $body = read_json();
    $body = is_array($body) ? $body : [];
    $query = raw_query();
    $type = $query['type'] ?? ($body['type'] ?? '');
    $dataId = (string)($query['data.id'] ?? ($body['data']['id'] ?? ''));
    if ($type !== 'payment' || !preg_match('/^\d{1,20}$/', $dataId)) {
        return json_out(null, 200);
    }
    $secret = (string)config_value('mp_webhook_secret', '');
    if ($secret !== '' && !verify_mp_signature($secret, $dataId)) {
        return json_out(['error' => 'Firma no válida.'], 401);
    }
    if ((string)config_value('mp_access_token', '') === '') {
        return json_out(null, 200);
    }
    $payment = fetch_payment($dataId);
    if ($payment && !empty($payment['external_reference'])) {
        $order = get_order((string)$payment['external_reference']);
        if ($order) {
            apply_payment($order, $payment);
        }
    }
    return json_out(null, 200);
}

/** Firma x-signature de Mercado Pago: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". */
function verify_mp_signature(string $secret, string $dataId): bool
{
    $parts = [];
    foreach (explode(',', header_value('X-Signature')) as $p) {
        $kv = explode('=', trim($p), 2);
        if (count($kv) === 2) {
            $parts[$kv[0]] = $kv[1];
        }
    }
    if (empty($parts['ts']) || empty($parts['v1'])) {
        return false;
    }
    $manifest = 'id:' . strtolower($dataId) . ';request-id:' . header_value('X-Request-Id') . ';ts:' . $parts['ts'] . ';';
    return hash_equals(hmac_hex($secret, $manifest), $parts['v1']);
}

function fetch_payment(string $paymentId): ?array
{
    [$status, $response] = http_request('GET', MP_API . '/v1/payments/' . $paymentId, [
        'Authorization: Bearer ' . (string)config_value('mp_access_token'),
    ]);
    if ($status !== 200) {
        error_log('Mercado Pago payment lookup error ' . $status);
        return null;
    }
    $data = json_decode($response, true);
    return is_array($data) ? $data : null;
}

function apply_payment(array $order, array $payment): void
{
    switch ($payment['status'] ?? '') {
        case 'approved':
            $amountOk = ($payment['currency_id'] ?? '') === 'CLP'
                && (int)round((float)($payment['transaction_amount'] ?? 0)) === (int)$order['total'];
            $status = $amountOk ? 'approved' : 'amount_mismatch';
            break;
        case 'in_process':
        case 'pending':
        case 'authorized':
            $status = 'in_process';
            break;
        case 'rejected':
            $status = 'rejected';
            break;
        case 'cancelled':
            $status = 'cancelled';
            break;
        case 'refunded':
        case 'charged_back':
            $status = 'refunded';
            break;
        default:
            return;
    }
    // Un pedido aprobado no retrocede por avisos atrasados de otros intentos de pago.
    if ($order['status'] === 'approved' && $status !== 'refunded') {
        return;
    }
    db()->prepare('UPDATE orders SET status = ?, payment_id = ?, payment_status = ?, updated_at = ? WHERE id = ?')
        ->execute([$status, (string)($payment['id'] ?? ''), (string)($payment['status'] ?? ''), now_sql(), $order['id']]);
}

function get_order(string $id): ?array
{
    $st = db()->prepare('SELECT id, created_at, status, total, items_json, delivery_method, payment_id FROM orders WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row === false ? null : $row;
}

function set_order_status(string $id, string $status): void
{
    db()->prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')->execute([$status, now_sql(), $id]);
}
