<?php
/**
 * Pasarela Mercado Pago (Checkout Pro, API de Preferencias). EN PAUSA desde dic. 2026:
 * se activa con  'payment_provider' => 'mercadopago'  en la configuración.
 *   POST /api/webhooks/mercadopago      aviso de Mercado Pago cuando cambia un pago
 */

declare(strict_types=1);

const MP_API = 'https://api.mercadopago.com';

function mp_configured(): bool
{
    return (string)config_value('mp_access_token', '') !== '';
}

/** Crea la preferencia de pago y devuelve la URL de Mercado Pago a la que se envía al comprador. */
function mp_create_payment(string $orderId, array $lines, array $customer): Response
{
    $site = site_url();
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
    if (starts_with($site, 'https://')) {
        $preference['auto_return'] = 'approved';
        $preference['notification_url'] = $site . '/api/webhooks/mercadopago';
    }

    [$status, $response] = http_request('POST', MP_API . '/checkout/preferences', [
        'Authorization: Bearer ' . (string)config_value('mp_access_token'),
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

    return json_out(['orderId' => $orderId, 'provider' => 'mercadopago', 'checkoutUrl' => $pref['init_point']]);
}

/** Al volver de Mercado Pago llega ?payment_id=...; se verifica contra su API (no se confía en la URL). */
function mp_sync_from_return(array $order): void
{
    $paymentId = (string)($_GET['payment_id'] ?? '');
    if ($paymentId === '' || !preg_match('/^\d{1,20}$/', $paymentId) || $order['status'] === 'approved' || !mp_configured()) {
        return;
    }
    $payment = mp_fetch_payment($paymentId);
    if ($payment && ($payment['external_reference'] ?? null) === $order['id']) {
        mp_apply_payment($order, $payment);
    }
}

function mp_webhook(): Response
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
    if ($secret !== '' && !mp_verify_signature($secret, $dataId)) {
        return json_out(['error' => 'Firma no válida.'], 401);
    }
    if (!mp_configured()) {
        return json_out(null, 200);
    }
    $payment = mp_fetch_payment($dataId);
    if ($payment && !empty($payment['external_reference'])) {
        $order = get_order((string)$payment['external_reference']);
        if ($order) {
            mp_apply_payment($order, $payment);
        }
    }
    return json_out(null, 200);
}

/** Firma x-signature de Mercado Pago: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;". */
function mp_verify_signature(string $secret, string $dataId): bool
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

function mp_fetch_payment(string $paymentId): ?array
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

function mp_apply_payment(array $order, array $payment): void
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
