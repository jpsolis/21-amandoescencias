<?php
/**
 * Pedidos de la tienda en la intranet y aviso por correo de cada compra pagada.
 *   GET /api/admin/orders?tab=por-despachar|despachados|otros&q=texto&offset=0
 *   PUT /api/admin/orders/{id}/despacho   {"dispatched": true|false}
 * Las inscripciones a cursos no aparecen aquí (se ven en Mantenedor de Cursos → Inscritos),
 * pero también generan el correo.
 */

declare(strict_types=1);

const ORDERS_PAGE_SIZE = 50;
/** Destino del aviso si la configuración no trae 'order_notify_email' ('' = no enviar). */
const DEFAULT_NOTIFY_EMAIL = 'contacto@amandoesencias.cl';

/** ¿Ya se aplicó la migración 2026-12-19_despacho_pedidos.sql? */
function has_dispatch_columns(): bool
{
    static $has = null;
    if ($has === null) {
        $has = count(db()->query("SHOW COLUMNS FROM orders WHERE Field IN ('dispatched_at', 'notified_at')")->fetchAll()) === 2;
    }
    return $has;
}

// ------------------------------------------------------------------ intranet

function admin_orders(string $sub, string $method): ?Response
{
    if ($sub === '/orders' && $method === 'GET') {
        return orders_list();
    }
    if ($method === 'PUT' && preg_match('#^/orders/([0-9a-f-]{36})/despacho$#D', $sub, $m)) {
        $body = read_json();
        if (!is_array($body) || !is_bool($body['dispatched'] ?? null)) {
            return json_out(['error' => 'Solicitud no válida.'], 400);
        }
        return order_set_dispatched($m[1], $body['dispatched']);
    }
    return null;
}

/** Condición SQL de cada pestaña. Sin la migración, todo lo pagado aparece por despachar. */
function orders_tab_where(string $tab): string
{
    $has = has_dispatch_columns();
    switch ($tab) {
        case 'despachados':
            return $has ? "status = 'approved' AND dispatched_at IS NOT NULL" : '1 = 0';
        case 'otros':
            return "status <> 'approved'";
        default:
            return "status = 'approved'" . ($has ? ' AND dispatched_at IS NULL' : '');
    }
}

function orders_list(): Response
{
    $tab = (string)($_GET['tab'] ?? 'por-despachar');
    if (!in_array($tab, ['por-despachar', 'despachados', 'otros'], true)) {
        return json_out(['error' => 'Solicitud no válida.'], 400);
    }
    $offset = max(0, min(100000, to_int($_GET['offset'] ?? 0) ?? 0));
    $where = "delivery_method <> 'curso'";
    $params = [];
    $q = clean($_GET['q'] ?? '', 80);
    if ($q !== '') {
        $like = '%' . addcslashes($q, '\\%_') . '%';
        $or = [];
        foreach (['customer_name', 'email', 'phone', 'payment_id'] as $field) {
            $or[] = "$field LIKE ?";
            $params[] = $like;
        }
        if (has_rut_column()) {
            $or[] = 'rut LIKE ?';
            $params[] = '%' . addcslashes(str_replace('.', '', $q), '\\%_') . '%';
        }
        // "AE-00000014", "ae14" o "14".
        if (preg_match('/^(?:AE-?)?0*(\d{1,9})$/iD', $q, $m)) {
            $or[] = 'order_number = ?';
            $params[] = (int)$m[1];
        }
        $where .= ' AND (' . implode(' OR ', $or) . ')';
    }

    $counts = [];
    foreach (['por-despachar', 'despachados', 'otros'] as $t) {
        $st = db()->prepare("SELECT COUNT(*) FROM orders WHERE $where AND " . orders_tab_where($t));
        $st->execute($params);
        $counts[$t] = (int)$st->fetchColumn();
    }
    $st = db()->prepare(
        "SELECT * FROM orders WHERE $where AND " . orders_tab_where($tab)
        . ' ORDER BY order_number DESC LIMIT ' . ORDERS_PAGE_SIZE . ' OFFSET ' . $offset
    );
    $st->execute($params);
    return json_out([
        'orders'      => array_map('order_for_admin', $st->fetchAll()),
        'counts'      => $counts,
        'canDispatch' => has_dispatch_columns(),
    ]);
}

function order_for_admin(array $o): array
{
    return [
        'id'           => $o['id'],
        'number'       => format_order_number((int)$o['order_number']),
        'status'       => $o['status'],
        'createdAt'    => iso_date($o['created_at']),
        'paidAt'       => $o['status'] === 'approved' ? iso_date($o['updated_at']) : null,
        'dispatchedAt' => iso_date($o['dispatched_at'] ?? null),
        'name'         => $o['customer_name'],
        'rut'          => (string)($o['rut'] ?? ''),
        'email'        => $o['email'],
        'phone'        => $o['phone'],
        'delivery'     => $o['delivery_method'],
        'deliveryFee'  => (int)($o['delivery_fee'] ?? 0),
        'address'      => (string)($o['address'] ?? ''),
        'comuna'       => (string)($o['comuna'] ?? ''),
        'region'       => (string)($o['region'] ?? ''),
        'notes'        => (string)($o['notes'] ?? ''),
        'items'        => order_items($o),
        'total'        => (int)$o['total'],
        'provider'     => PAYMENT_PROVIDERS[(string)($o['payment_provider'] ?? '')] ?? '',
        'paymentId'    => (string)($o['payment_id'] ?? ''),
    ];
}

/** Líneas del pedido; en los packs con aromas a elección, los aromas van aparte del título. */
function order_items(array $o): array
{
    $lines = json_decode((string)$o['items_json'], true);
    return array_map(function (array $l): array {
        $title = (string)($l['title'] ?? '');
        $aromas = is_array($l['aromas'] ?? null) ? $l['aromas'] : [];
        if ($aromas) {
            $cut = mb_strpos($title, ' · ' . ($aromas[0]['component'] ?? '') . ': ', 0, 'UTF-8');
            if ($cut !== false) {
                $title = mb_substr($title, 0, $cut, 'UTF-8');
            }
        }
        return [
            'title'    => $title,
            'qty'      => (int)($l['qty'] ?? 1),
            'subtotal' => (int)($l['subtotal'] ?? 0),
            'aromas'   => array_map(function (array $a): string {
                return ($a['component'] ?? '') . ': ' . ($a['aroma'] ?? '');
            }, $aromas),
        ];
    }, is_array($lines) ? $lines : []);
}

/** Marca o desmarca el despacho (o la entrega, si es retiro). Solo pedidos pagados de la tienda. */
function order_set_dispatched(string $id, bool $dispatched): Response
{
    if (!has_dispatch_columns()) {
        return json_out(['error' => 'Falta actualizar la base de datos para marcar despachos. Avisa a soporte.'], 409);
    }
    // updated_at guarda la fecha del pago (comprobante): se conserva.
    db()->prepare(
        "UPDATE orders SET dispatched_at = ?, updated_at = updated_at
         WHERE id = ? AND status = 'approved' AND delivery_method <> 'curso'"
    )->execute([$dispatched ? now_sql() : null, $id]);

    $st = db()->prepare("SELECT * FROM orders WHERE id = ? AND delivery_method <> 'curso'");
    $st->execute([$id]);
    $order = $st->fetch();
    if ($order === false) {
        return json_out(['error' => 'Pedido no encontrado.'], 404);
    }
    if ($order['status'] !== 'approved') {
        return json_out(['error' => 'Este pedido no está pagado: no se puede marcar como despachado.'], 409);
    }
    return json_out(order_for_admin($order));
}

// ------------------------------------------------------------------ correo de compra pagada

/**
 * Programa el aviso al negocio. Se envía al terminar la petición, después de responder al comprador
 * (o a Mercado Pago), para que el correo nunca demore ni interrumpa un pago.
 */
function notify_order_paid(string $orderId): void
{
    register_shutdown_function(function () use ($orderId): void {
        try {
            if (function_exists('fastcgi_finish_request')) {
                fastcgi_finish_request();
            } elseif (function_exists('litespeed_finish_request')) {
                litespeed_finish_request();
            }
            send_order_email($orderId);
        } catch (Throwable $e) {
            app_log('Correo de compra: error inesperado en el pedido ' . $orderId . ': ' . $e->getMessage());
        }
    });
}

function send_order_email(string $orderId): void
{
    $to = trim((string)config_value('order_notify_email', DEFAULT_NOTIFY_EMAIL));
    if ($to === '' || getenv('AMANDO_NO_MAIL')) {
        return;
    }
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        app_log('Correo de compra: "order_notify_email" no es un correo válido.');
        return;
    }
    // Reserva del envío: el retorno del comprador y el aviso de la pasarela pueden llegar a la vez.
    $claims = has_dispatch_columns();
    if ($claims) {
        $st = db()->prepare(
            "UPDATE orders SET notified_at = ?, updated_at = updated_at
             WHERE id = ? AND status = 'approved' AND notified_at IS NULL"
        );
        $st->execute([now_sql(), $orderId]);
        if ($st->rowCount() !== 1) {
            return;
        }
    }
    $st = db()->prepare('SELECT * FROM orders WHERE id = ?');
    $st->execute([$orderId]);
    $order = $st->fetch();
    if ($order === false) {
        return;
    }
    [$subject, $body] = order_email($order);
    $headers = [
        'From: ' . mb_encode_mimeheader('Tienda Amando Esencias', 'UTF-8', 'B') . ' <' . $to . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    // Al presionar "Responder" se le escribe al comprador.
    if (filter_var($order['email'], FILTER_VALIDATE_EMAIL)) {
        $headers[] = 'Reply-To: ' . $order['email'];
    }
    $ok = @mail(
        $to,
        mb_encode_mimeheader($subject, 'UTF-8', 'B'),
        chunk_split(base64_encode($body)),
        implode("\r\n", $headers),
        '-f' . $to
    );
    app_log('Correo de compra ' . ($ok ? 'enviado' : 'NO ENVIADO (el servidor lo rechazó)')
        . ': pedido ' . format_order_number((int)$order['order_number']));
    if (!$ok && $claims) {
        db()->prepare('UPDATE orders SET notified_at = NULL, updated_at = updated_at WHERE id = ?')->execute([$orderId]);
    }
}

/** @return array{0:string,1:string} asunto y texto del aviso */
function order_email(array $order): array
{
    $o = order_for_admin($order);
    $course = $o['delivery'] === 'curso';
    $money = function (int $n): string {
        return '$' . number_format($n, 0, ',', '.');
    };
    $kind = [
        'envio'  => 'envío a domicilio',
        'local'  => 'despacho en ' . $o['comuna'],
        'retiro' => 'retiro en Machalí',
        'curso'  => 'inscripción a curso',
    ][$o['delivery']] ?? '';
    $test = provider_is_test((string)$order['payment_provider']) ? '[PRUEBA] ' : '';
    $paidAt = (new DateTimeImmutable((string)$order['updated_at'], new DateTimeZone('UTC')))
        ->setTimezone(new DateTimeZone('America/Santiago'))->format('d-m-Y H:i');

    $lines = [
        $course ? 'Nueva inscripción pagada.' : 'Nueva compra pagada.',
        '',
        'Pedido: ' . $o['number'],
        'Pagado: ' . $paidAt . ' (' . $o['provider'] . ')',
        'Tipo: ' . $kind,
        '',
        'DETALLE',
    ];
    foreach ($o['items'] as $item) {
        $lines[] = '- ' . $item['qty'] . ' x ' . $item['title'] . ': ' . $money($item['subtotal']);
        foreach ($item['aromas'] as $aroma) {
            $lines[] = '    ' . $aroma;
        }
    }
    if ($o['deliveryFee'] > 0) {
        $lines[] = '- Despacho a ' . $o['comuna'] . ': ' . $money($o['deliveryFee']);
    }
    $lines[] = 'Total: ' . $money($o['total']) . ($o['delivery'] === 'envio' ? ' (envío por pagar)' : '');
    array_push($lines, '', 'CLIENTE', $o['name']);
    if ($o['rut'] !== '') {
        $lines[] = 'RUT: ' . $o['rut'];
    }
    array_push($lines, 'Teléfono: ' . $o['phone'], 'Correo: ' . $o['email']);
    if (in_array($o['delivery'], ['envio', 'local'], true)) {
        array_push($lines, '', 'DIRECCIÓN DE ENVÍO', $o['address'], $o['comuna'] . ', ' . $o['region']);
    }
    if ($o['notes'] !== '') {
        array_push($lines, '', 'COMENTARIO', $o['notes']);
    }
    array_push($lines, '', 'Ver en la intranet:', site_url() . '/intranet/' . ($course ? 'cursos' : 'pedidos'));
    $subject = $test . ($course ? 'Nueva inscripción ' : 'Nueva compra ') . $o['number']
        . ' - ' . $money($o['total']) . ' - ' . $kind;
    return [$subject, implode("\r\n", $lines) . "\r\n"];
}
