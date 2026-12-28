<?php
/**
 * Compra en línea (común a las pasarelas):
 *   GET  /api/payment-info          pasarelas disponibles (para elegir en el formulario de compra)
 *   POST /api/checkout              valida el carro, guarda el pedido y crea el pago en la pasarela elegida
 *   GET  /api/orders/{id}           estado del pedido (página de retorno)
 *
 * Pasarelas ofrecidas: 'payment_providers' en la configuración, ej. ['transbank', 'mercadopago'] (la primera
 * es la preseleccionada). Solo se ofrecen las que tienen credenciales. Si no existe, se usa la antigua
 * 'payment_provider' (una sola). Cada pasarela vive en su archivo: transbank.php, mercadopago.php.
 */

declare(strict_types=1);

const MAX_CART_LINES = 30;
const REGIONS = [
    'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
    "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
    'Aysén', 'Magallanes',
];
/** Despacho propio: recargo fijo por pedido según la comuna (CLP). El navegador lo recibe por /api/payment-info. */
const LOCAL_DELIVERY_FEES = ['Rancagua' => 3000, 'Machalí' => 2000];
const LOCAL_DELIVERY_REGION = "Libertador General Bernardo O'Higgins";
const PAYMENT_PROVIDERS = [
    'transbank'   => 'Webpay',
    'mercadopago' => 'Mercado Pago',
];

/** Pasarelas ofrecidas al comprador (configuradas y con credenciales), en el orden de la configuración. */
function payment_providers(): array
{
    $list = config_value('payment_providers', null);
    if (!is_array($list)) {
        $list = [(string)config_value('payment_provider', 'transbank')];
    }
    $out = [];
    foreach ($list as $p) {
        $p = (string)$p;
        if (isset(PAYMENT_PROVIDERS[$p]) && !in_array($p, $out, true) && provider_configured($p)) {
            $out[] = $p;
        }
    }
    return $out;
}

function provider_configured(string $p): bool
{
    return $p === 'mercadopago' ? mp_configured() : tbk_configured();
}

function provider_is_test(string $p): bool
{
    return $p === 'transbank' ? tbk_environment() === 'integration' : mp_is_test();
}

function shop_payment_info(): Response
{
    $providers = array_map(function (string $p): array {
        return ['id' => $p, 'label' => PAYMENT_PROVIDERS[$p], 'test' => provider_is_test($p)];
    }, payment_providers());
    $first = $providers[0] ?? null;
    return json_out([
        'providers' => $providers,
        // Comunas con despacho propio y su recargo; vacío si falta la migración (la opción no se muestra).
        'localDelivery' => has_local_delivery() ? local_delivery_options() : [],
        // Campos de la versión anterior (una sola pasarela).
        'provider'  => $first['id'] ?? null,
        'label'     => $first['label'] ?? '',
        'enabled'   => $first !== null,
        'test'      => $first['test'] ?? false,
    ]);
}

function shop_checkout(): Response
{
    $available = payment_providers();
    if (!$available) {
        return json_out(['error' => 'El pago en línea aún no está configurado.'], 503);
    }
    $body = read_json();
    if (!is_array($body)) {
        return json_out(['error' => 'Solicitud no válida.'], 400);
    }
    // 0. Pasarela elegida por el comprador (si no indica, la primera disponible).
    $provider = (string)($body['provider'] ?? '');
    if ($provider === '') {
        $provider = $available[0];
    } elseif (!in_array($provider, $available, true)) {
        return json_out(['error' => 'Ese medio de pago no está disponible. Elige otro.'], 400);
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
    $format = static fn($raw): string => is_array($raw) ? (string)($raw['productId'] ?? '') . '|' . (string)($raw['variantId'] ?? '') : '';
    // Unidades por formato en todo el carro: los distintos aromas suman para el precio por cantidad y el máximo.
    $units = [];
    foreach ($items as $raw) {
        $units[$format($raw)] = ($units[$format($raw)] ?? 0) + max(0, (int)to_int(is_array($raw) ? $raw['qty'] ?? null : null));
    }
    $lines = [];
    foreach ($items as $raw) {
        $tierQty = $units[$format($raw)];
        $raw = is_array($raw) ? $raw : [];
        $priced = price_line([
            'productId' => (string)($raw['productId'] ?? ''),
            'variantId' => (string)($raw['variantId'] ?? ''),
            'aroma'     => isset($raw['aroma']) ? (string)$raw['aroma'] : null,
            'aromas'    => isset($raw['aromas']) && is_array($raw['aromas']) ? array_slice($raw['aromas'], 0, MAX_AROMA_SLOTS) : null,
            'qty'       => to_int($raw['qty'] ?? null),
        ], $catalog, $tierQty);
        if (is_string($priced)) {
            return json_out(['error' => $priced], 400);
        }
        $lines[] = $priced;
    }

    // 2. Datos del cliente.
    $c = is_array($body['customer'] ?? null) ? $body['customer'] : [];
    $customer = [
        'name'     => clean($c['name'] ?? null, 80),
        'email'    => mb_strtolower(clean($c['email'] ?? null, 120), 'UTF-8'),
        'phone'    => clean($c['phone'] ?? null, 20),
        'rut'      => clean($c['rut'] ?? null, 20),
        'delivery' => in_array($c['delivery'] ?? '', ['retiro', 'local'], true) ? $c['delivery'] : 'envio',
        'region'   => clean($c['region'] ?? null, 60),
        'comuna'   => clean($c['comuna'] ?? null, 60),
        'address'  => clean($c['address'] ?? null, 160),
        'notes'    => clean($c['notes'] ?? null, 500),
    ];
    $invalid = validate_customer($customer);
    if ($invalid !== null) {
        return json_out(['error' => $invalid], 400);
    }
    // Total a cobrar: productos + recargo del despacho propio (siempre calculado aquí, según la comuna).
    $deliveryFee = 0;
    if ($customer['delivery'] === 'local') {
        $deliveryFee = LOCAL_DELIVERY_FEES[$customer['comuna']];
        $customer['region'] = LOCAL_DELIVERY_REGION;
    }
    $total = (int)array_sum(array_column($lines, 'subtotal')) + $deliveryFee;
    // El RUT solo se pide (y se guarda) para envío a domicilio.
    $rut = $customer['delivery'] === 'envio' ? normalize_rut($customer['rut']) : null;
    $notes = $customer['notes'];
    $hasRut = has_rut_column();
    if ($rut !== null && !$hasRut) {
        // Falta la migración 2026-12-18_rut_pedidos.sql: se conserva en los comentarios del pedido.
        $notes = mb_substr(trim('RUT: ' . $rut . '. ' . $notes), 0, 500, 'UTF-8');
    }

    // 3. Guardar el pedido como pendiente (order_number se asigna solo: AUTO_INCREMENT).
    $orderId = uuid_v4();
    $now = now_sql();
    db()->prepare(
        'INSERT INTO orders (id, created_at, updated_at, status, customer_name, email, phone, delivery_method,
           region, comuna, address, notes, items_json, total, payment_provider)
         VALUES (?, ?, ?, \'pending\', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $orderId, $now, $now, $customer['name'], $customer['email'], $customer['phone'], $customer['delivery'],
        $customer['region'] ?: null, $customer['comuna'] ?: null, $customer['address'] ?: null, $notes ?: null,
        json_encode($lines, JSON_UNESCAPED_UNICODE), $total, $provider,
    ]);
    if ($rut !== null && $hasRut) {
        db()->prepare('UPDATE orders SET rut = ? WHERE id = ?')->execute([$rut, $orderId]);
    }
    if ($deliveryFee > 0) {
        db()->prepare('UPDATE orders SET delivery_fee = ? WHERE id = ?')->execute([$deliveryFee, $orderId]);
    }
    $order = get_order($orderId);

    // 4. Crear el pago en la pasarela elegida.
    if ($provider === 'mercadopago') {
        // Mercado Pago cobra la suma de las líneas: el recargo va como una línea más.
        $mpLines = $deliveryFee === 0 ? $lines : array_merge($lines, [[
            'productId' => 'despacho',
            'variantId' => 'local',
            'title'     => 'Despacho a ' . $customer['comuna'],
            'qty'       => 1,
            'unitPrice' => $deliveryFee,
        ]]);
        return mp_create_payment($orderId, $mpLines, $customer);
    }
    return tbk_create_payment($orderId, (int)$order['order_number'], $total);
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
        if (normalize_rut($c['rut']) === null) {
            return 'Ingresa un RUT válido, ej: 12.345.678-5.';
        }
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
    if ($c['delivery'] === 'local') {
        if (!has_local_delivery()) {
            return 'El despacho en Rancagua y Machalí no está disponible. Elige otra forma de entrega.';
        }
        if (!isset(LOCAL_DELIVERY_FEES[$c['comuna']])) {
            return 'Elige la comuna de despacho: Rancagua o Machalí.';
        }
        if (mb_strlen($c['address']) < 5) {
            return 'Ingresa tu dirección de despacho.';
        }
    }
    return null;
}

/** @return array<int, array{comuna:string, fee:int}> */
function local_delivery_options(): array
{
    $out = [];
    foreach (LOCAL_DELIVERY_FEES as $comuna => $fee) {
        $out[] = ['comuna' => $comuna, 'fee' => $fee];
    }
    return $out;
}

/** ¿Ya se aplicó la migración 2026-12-24_despacho_local.sql? */
function has_local_delivery(): bool
{
    static $has = null;
    if ($has === null) {
        $has = (bool)db()->query("SHOW COLUMNS FROM orders LIKE 'delivery_fee'")->fetch();
    }
    return $has;
}

/** RUT como "12345678-5" (sin puntos); null si el formato o el dígito verificador no son válidos. */
function normalize_rut(string $value): ?string
{
    $raw = strtoupper((string)preg_replace('/[.\s\-–]/u', '', $value));
    if (!preg_match('/^0*([1-9]\d{6,7})([\dK])$/D', $raw, $m)) {
        return null;
    }
    $sum = 0;
    $factor = 2;
    foreach (array_reverse(str_split($m[1])) as $digit) {
        $sum += (int)$digit * $factor;
        $factor = $factor === 7 ? 2 : $factor + 1;
    }
    $r = 11 - ($sum % 11);
    $expected = $r === 11 ? '0' : ($r === 10 ? 'K' : (string)$r);
    return $expected === $m[2] ? $m[1] . '-' . $m[2] : null;
}

/** ¿Ya se aplicó la migración 2026-12-18_rut_pedidos.sql? */
function has_rut_column(): bool
{
    return (bool)db()->query("SHOW COLUMNS FROM orders LIKE 'rut'")->fetch();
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
        'comuna'    => $order['delivery_method'] === 'local' ? (string)$order['comuna'] : '',
        'deliveryFee' => (int)($order['delivery_fee'] ?? 0),
        'items'     => $items,
        'createdAt' => iso_date($order['created_at']),
        // Comprobante del pago (solo compras aprobadas).
        'payment'   => $order['status'] === 'approved' ? payment_receipt($order) : null,
    ]);
}

function payment_receipt(array $order): ?array
{
    switch ($order['payment_provider'] ?? '') {
        case 'transbank':
            return ['provider' => 'transbank'] + tbk_receipt($order);
        case 'mercadopago':
            return ['provider' => 'mercadopago'] + mp_receipt($order);
        default:
            return null;
    }
}

/** Número de pedido para mostrar al cliente y al negocio, ej: AE-00000012. */
function format_order_number(int $n): string
{
    return 'AE-' . str_pad((string)$n, 8, '0', STR_PAD_LEFT);
}

function get_order(string $id): ?array
{
    $st = db()->prepare(
        'SELECT id, order_number, created_at, updated_at, status, total, items_json, delivery_method, comuna, payment_id,
                payment_provider, tbk_token, card_last4, payment_type_code, installments_number'
        . (has_local_delivery() ? ', delivery_fee' : '') . '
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
