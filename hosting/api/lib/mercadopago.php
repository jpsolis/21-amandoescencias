<?php
/**
 * Pasarela Mercado Pago (Checkout Pro, API de Preferencias).
 * Se ofrece si está en 'payment_providers' y tiene 'mp_access_token' en la configuración.
 *   POST /api/webhooks/mercadopago      aviso de Mercado Pago cuando cambia un pago
 */

declare(strict_types=1);

const MP_API = 'https://api.mercadopago.com';

function mp_configured(): bool
{
    return (string)config_value('mp_access_token', '') !== '';
}

/** 'mp_test' => true en la configuración cuando se usan credenciales de usuarios de prueba. */
function mp_is_test(): bool
{
    return (bool)config_value('mp_test', false);
}

/** Medio de pago de Mercado Pago -> código corto guardado en payment_type_code (VARCHAR 4). */
const MP_PAYMENT_TYPES = [
    'credit_card'   => ['MPCR', 'Crédito'],
    'debit_card'    => ['MPDB', 'Débito'],
    'prepaid_card'  => ['MPPP', 'Prepago'],
    'account_money' => ['MPAM', 'Dinero en cuenta Mercado Pago'],
    'ticket'        => ['MPTK', 'Pago en efectivo'],
    'bank_transfer' => ['MPBT', 'Transferencia'],
];

/** Datos del pago de Mercado Pago para el comprobante de una compra aprobada. */
function mp_receipt(array $order): array
{
    $code = (string)($order['payment_type_code'] ?? '');
    $type = 'Mercado Pago';
    foreach (MP_PAYMENT_TYPES as [$c, $label]) {
        if ($c === $code) {
            $type = $label;
        }
    }
    $n = (int)($order['installments_number'] ?? 0);
    return [
        'date'              => iso_date($order['updated_at']),
        'authorizationCode' => (string)($order['payment_id'] ?? ''), // N° de operación de Mercado Pago
        'paymentType'       => $type,
        'installmentType'   => $n > 1 ? 'En cuotas' : 'Sin cuotas',
        'installments'      => $n > 1 ? $n : 0,
        'cardLast4'         => (string)($order['card_last4'] ?? ''),
    ];
}

/**
 * Crea la preferencia de pago y devuelve la URL de Mercado Pago a la que se envía al comprador.
 * $extra se agrega a la preferencia (ej. vencimiento de la reserva de cupos de un curso).
 */
function mp_create_payment(string $orderId, array $lines, array $customer, array $extra = []): Response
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
    ] + $extra;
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
        mp_webhook_log('ignorado (no es un aviso de pago)', $dataId);
        return json_out(null, 200);
    }
    $secret = (string)config_value('mp_webhook_secret', '');
    if ($secret !== '') {
        $problem = mp_signature_problem($secret, $dataId);
        if ($problem !== null) {
            mp_webhook_log('RECHAZADO: ' . $problem . ' | ' . mp_signature_diagnosis($secret, $dataId, $body), $dataId);
            return json_out(['error' => 'Firma no válida.'], 401);
        }
    }
    if (!mp_configured()) {
        mp_webhook_log('ignorado (Mercado Pago no está configurado)', $dataId);
        return json_out(null, 200);
    }
    $payment = mp_fetch_payment($dataId);
    if (!$payment) {
        mp_webhook_log('sin efecto: Mercado Pago no entregó el pago', $dataId);
    } elseif (empty($payment['external_reference'])) {
        mp_webhook_log('sin efecto: el pago no viene de la tienda (sin referencia)', $dataId);
    } else {
        $order = get_order((string)$payment['external_reference']);
        if ($order) {
            mp_apply_payment($order, $payment);
            mp_webhook_log('aplicado: pedido ' . format_order_number((int)$order['order_number'])
                . ' estado de pago ' . (string)($payment['status'] ?? '?'), $dataId);
        } else {
            mp_webhook_log('sin efecto: no existe el pedido de la referencia', $dataId);
        }
    }
    return json_out(null, 200);
}

/**
 * Deja constancia en api/registro-pagos.log (y en el error_log de PHP) de cada aviso de Mercado Pago,
 * para diagnosticar avisos rechazados. Nunca registra la clave secreta.
 */
function mp_webhook_log(string $result, string $dataId): void
{
    $query = substr((string)($_SERVER['QUERY_STRING'] ?? ''), 0, 200);
    app_log('Mercado Pago webhook ' . $result . ' | data.id=' . ($dataId !== '' ? $dataId : '-')
        . ' | query=' . ($query !== '' ? $query : '-')
        . ' | x-request-id=' . (header_value('X-Request-Id') !== '' ? 'sí' : 'NO')
        . ' | x-signature=' . (header_value('X-Signature') !== '' ? 'sí' : 'NO'));
}

/**
 * Firma x-signature de Mercado Pago: HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;".
 * Devuelve null si es válida, o el motivo del rechazo.
 */
function mp_signature_problem(string $secret, string $dataId): ?string
{
    $header = header_value('X-Signature');
    if ($header === '') {
        return 'el aviso llegó sin firma (falta el encabezado x-signature)';
    }
    $parts = [];
    foreach (explode(',', $header) as $p) {
        $kv = explode('=', trim($p), 2);
        if (count($kv) === 2) {
            $parts[trim($kv[0])] = trim($kv[1]);
        }
    }
    if (empty($parts['ts']) || empty($parts['v1'])) {
        return 'la firma no tiene el formato esperado (ts/v1)';
    }
    if (trim($secret) !== $secret) {
        return 'la clave mp_webhook_secret del config tiene espacios o saltos de línea al inicio o al final';
    }
    $manifest = 'id:' . strtolower($dataId) . ';request-id:' . header_value('X-Request-Id') . ';ts:' . $parts['ts'] . ';';
    if (!hash_equals(hmac_hex($secret, $manifest), $parts['v1'])) {
        return 'la firma no coincide (largo de la clave: ' . strlen($secret) . ')';
    }
    return null;
}

/**
 * Diagnóstico de un rechazo de firma (solo para el registro):
 *  - pista de la clave cargada: 4 primeros y 4 últimos caracteres (no basta para reconstruirla),
 *    para compararla a simple vista con la del panel de Mercado Pago;
 *  - si la firma calza con alguna variante del cálculo. Si ninguna calza, el problema es la clave
 *    (no el código de la tienda).
 */
function mp_signature_diagnosis(string $secret, string $dataId, array $body): string
{
    $hint = strlen($secret) >= 12 ? substr($secret, 0, 4) . '…' . substr($secret, -4) : '(clave muy corta)';
    $parts = [];
    foreach (explode(',', header_value('X-Signature')) as $p) {
        $kv = explode('=', trim($p), 2);
        if (count($kv) === 2) {
            $parts[trim($kv[0])] = trim($kv[1]);
        }
    }
    $ts = $parts['ts'] ?? '';
    $v1 = $parts['v1'] ?? '';
    $requestId = header_value('X-Request-Id');
    $bodyId = (string)($body['data']['id'] ?? '');
    $variants = [
        'id del cuerpo del aviso' => 'id:' . strtolower($bodyId) . ';request-id:' . $requestId . ';ts:' . $ts . ';',
        'sin request-id'          => 'id:' . strtolower($dataId) . ';ts:' . $ts . ';',
        'sin id'                  => 'request-id:' . $requestId . ';ts:' . $ts . ';',
        'solo ts'                 => 'ts:' . $ts . ';',
    ];
    $match = 'ninguna';
    if ($ts !== '' && $v1 !== '') {
        foreach ($variants as $name => $manifest) {
            if (hash_equals(hmac_hex($secret, $manifest), $v1)) {
                $match = $name;
                break;
            }
        }
    }
    return 'clave: ' . $hint
        . ' | variantes que calzan: ' . $match
        . ' | ts=' . ($ts !== '' ? $ts : '-')
        . ' | id del cuerpo=' . ($bodyId !== '' ? $bodyId : '-');
}

function mp_fetch_payment(string $paymentId): ?array
{
    [$status, $response] = http_request('GET', MP_API . '/v1/payments/' . $paymentId, [
        'Authorization: Bearer ' . (string)config_value('mp_access_token'),
    ]);
    if ($status !== 200) {
        app_log('Mercado Pago: error ' . $status . ' al consultar el pago ' . $paymentId);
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
    $last4 = (string)($payment['card']['last_four_digits'] ?? '');
    $installments = isset($payment['installments']) ? (int)$payment['installments'] : null;
    db()->prepare(
        'UPDATE orders SET status = ?, payment_id = ?, payment_status = ?, card_last4 = ?, payment_type_code = ?,
           installments_number = ?, updated_at = ? WHERE id = ?'
    )->execute([
        $status,
        substr((string)($payment['id'] ?? ''), 0, 30),
        substr((string)($payment['status'] ?? ''), 0, 30),
        $last4 !== '' ? substr($last4, -4) : null,
        MP_PAYMENT_TYPES[(string)($payment['payment_type_id'] ?? '')][0] ?? null,
        $installments !== null ? min(max($installments, 0), 255) : null,
        // Fecha de aprobación entregada por Mercado Pago (para el comprobante).
        $status === 'approved' ? tbk_sql_date($payment['date_approved'] ?? null) : now_sql(),
        $order['id'],
    ]);
    if ($status === 'approved') {
        notify_order_paid($order['id']);
    }
}
