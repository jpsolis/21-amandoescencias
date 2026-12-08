<?php
/**
 * Compra en línea (común a las pasarelas):
 *   GET  /api/payment-info          pasarela activa y si está configurada (para los textos de la página)
 *   POST /api/checkout              valida el carro, guarda el pedido y crea el pago en la pasarela activa
 *   GET  /api/orders/{id}           estado del pedido (página de retorno)
 *
 * Pasarela activa: 'payment_provider' en la configuración → 'transbank' (por defecto) o 'mercadopago'.
 * Cada pasarela vive en su archivo: transbank.php, mercadopago.php.
 */

declare(strict_types=1);

const MAX_CART_LINES = 30;
const REGIONS = [
    'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
    "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
    'Aysén', 'Magallanes',
];
const PAYMENT_PROVIDERS = [
    'transbank'   => 'Webpay',
    'mercadopago' => 'Mercado Pago',
];

function payment_provider(): string
{
    $p = (string)config_value('payment_provider', 'transbank');
    return isset(PAYMENT_PROVIDERS[$p]) ? $p : 'transbank';
}

function payment_configured(): bool
{
    return payment_provider() === 'mercadopago' ? mp_configured() : tbk_configured();
}

function shop_payment_info(): Response
{
    $provider = payment_provider();
    return json_out([
        'provider' => $provider,
        'label'    => PAYMENT_PROVIDERS[$provider],
        'enabled'  => payment_configured(),
        'test'     => $provider === 'transbank' && tbk_environment() === 'integration',
    ]);
}

function shop_checkout(): Response
{
    if (!payment_configured()) {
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
    $total = (int)array_sum(array_column($lines, 'subtotal'));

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

    // 3. Guardar el pedido como pendiente (order_number se asigna solo: AUTO_INCREMENT).
    $provider = payment_provider();
    $orderId = uuid_v4();
    $now = now_sql();
    db()->prepare(
        'INSERT INTO orders (id, created_at, updated_at, status, customer_name, email, phone, delivery_method,
           region, comuna, address, notes, items_json, total, payment_provider)
         VALUES (?, ?, ?, \'pending\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $orderId, $now, $now, $customer['name'], $customer['email'], $customer['phone'], $customer['delivery'],
        $customer['region'] ?: null, $customer['comuna'] ?: null, $customer['address'] ?: null, $customer['notes'] ?: null,
        json_encode($lines, JSON_UNESCAPED_UNICODE), $total, $provider,
    ]);
    $order = get_order($orderId);

    // 4. Crear el pago en la pasarela activa.
    return $provider === 'mercadopago'
        ? mp_create_payment($orderId, $lines, $customer)
        : tbk_create_payment($orderId, (int)$order['order_number'], $total);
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
    if (($order['payment_provider'] ?? '') === 'mercadopago') {
        mp_sync_from_return($order);
        $order = get_order($id) ?? $order;
    }
    $items = array_map(function (array $l): array {
        return ['title' => $l['title'], 'qty' => $l['qty']];
    }, json_decode((string)$order['items_json'], true) ?: []);
    return json_out([
        'id'        => $order['id'],
        'number'    => format_order_number((int)$order['order_number']),
        'status'    => $order['status'],
        'total'     => (int)$order['total'],
        'delivery'  => $order['delivery_method'],
        'items'     => $items,
        'createdAt' => iso_date($order['created_at']),
        // Comprobante Webpay (solo compras aprobadas).
        'payment'   => ($order['payment_provider'] ?? '') === 'transbank' && $order['status'] === 'approved'
            ? tbk_receipt($order) : null,
    ]);
}

/** Número de pedido para mostrar al cliente y al negocio, ej: AE-00000012. */
function format_order_number(int $n): string
{
    return 'AE-' . str_pad((string)$n, 8, '0', STR_PAD_LEFT);
}

function get_order(string $id): ?array
{
    $st = db()->prepare(
        'SELECT id, order_number, created_at, updated_at, status, total, items_json, delivery_method, payment_id,
                payment_provider, tbk_token, card_last4, payment_type_code, installments_number
         FROM orders WHERE id = ?'
    );
    $st->execute([$id]);
    $row = $st->fetch();
    return $row === false ? null : $row;
}

function set_order_status(string $id, string $status): void
{
    db()->prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')->execute([$status, now_sql(), $id]);
}
