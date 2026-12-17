<?php
/**
 * Pasarela Transbank Webpay Plus (API REST v1.2).
 *
 * Flujo:
 *   1. POST /api/checkout crea el pedido y la transacción en Webpay (buy_order corto + session_id = id del pedido)
 *      y devuelve { redirect: { url, token } }; la página envía un formulario POST con token_ws a esa URL.
 *   2. El comprador paga (o anula) en Webpay y vuelve a  /api/webpay/retorno  (GET o POST):
 *        - token_ws                            → pago terminado: se CONFIRMA (commit) y se guarda el resultado
 *        - TBK_TOKEN (+ TBK_ORDEN_COMPRA, ...)  → anulado por el comprador o error en el formulario
 *        - TBK_ORDEN_COMPRA + TBK_ID_SESION     → tiempo agotado (sin token)
 *   3. Se redirige a  /?pago=exito|fallido&pedido=<id>  y la página muestra el resultado.
 *
 * Configuración (amandoesencias-config.php):
 *   'tbk_environment'    => 'integration' | 'production'
 *   'tbk_commerce_code'  => código de comercio (12 dígitos)
 *   'tbk_api_key_secret' => llave secreta (solo en el archivo de configuración, nunca en el código)
 * En 'integration', si los dos últimos están vacíos se usan las credenciales públicas de prueba de Transbank.
 */

declare(strict_types=1);

const TBK_HOSTS = [
    'integration' => 'https://webpay3gint.transbank.cl',
    'production'  => 'https://webpay3g.transbank.cl',
];
const TBK_PATH = '/rswebpaytransaction/api/webpay/v1.2/transactions';
// Credenciales PÚBLICAS del ambiente de integración (publicadas por Transbank Developers para pruebas).
const TBK_INTEGRATION_COMMERCE_CODE = '597055555532';
const TBK_INTEGRATION_API_KEY = '579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C';

function tbk_environment(): string
{
    $env = (string)config_value('tbk_environment', 'integration');
    return $env === 'production' ? 'production' : 'integration';
}

/** [código de comercio, llave secreta] o null si no está configurado. */
function tbk_credentials(): ?array
{
    $code = trim((string)config_value('tbk_commerce_code', ''));
    $secret = trim((string)config_value('tbk_api_key_secret', ''));
    if ($code !== '' && $secret !== '') {
        return [$code, $secret];
    }
    return tbk_environment() === 'integration' ? [TBK_INTEGRATION_COMMERCE_CODE, TBK_INTEGRATION_API_KEY] : null;
}

function tbk_configured(): bool
{
    return tbk_credentials() !== null;
}

/** Llama a la API de Webpay. Devuelve [código HTTP, respuesta decodificada|null]. */
function tbk_request(string $method, string $path, ?array $body = null): array
{
    [$code, $secret] = tbk_credentials();
    [$status, $response] = http_request($method, TBK_HOSTS[tbk_environment()] . TBK_PATH . $path, [
        'Tbk-Api-Key-Id: ' . $code,
        'Tbk-Api-Key-Secret: ' . $secret,
        'Content-Type: application/json',
    ], $body === null ? null : (string)json_encode($body));
    $data = json_decode($response, true);
    return [$status, is_array($data) ? $data : null];
}

/** Orden de compra para Webpay (máx. 26 caracteres): AE + número de pedido con 8 dígitos. */
function tbk_buy_order(int $orderNumber): string
{
    return 'AE' . str_pad((string)$orderNumber, 8, '0', STR_PAD_LEFT);
}

function tbk_create_payment(string $orderId, int $orderNumber, int $total): Response
{
    [$status, $tx] = tbk_request('POST', '', [
        'buy_order'  => tbk_buy_order($orderNumber),
        'session_id' => $orderId,
        'amount'     => $total,
        'return_url' => site_url() . '/api/webpay/retorno',
    ]);
    if ($status !== 200 || !is_array($tx) || empty($tx['token']) || empty($tx['url'])) {
        error_log('Webpay create error ' . $status . ' ' . substr((string)json_encode($tx), 0, 500));
        set_order_status($orderId, 'error');
        return json_out(['error' => 'No pudimos iniciar el pago. Intenta nuevamente en unos minutos.'], 502);
    }
    db()->prepare('UPDATE orders SET tbk_token = ?, updated_at = ? WHERE id = ?')
        ->execute([(string)$tx['token'], now_sql(), $orderId]);

    return json_out([
        'orderId'  => $orderId,
        'provider' => 'transbank',
        // La página envía un formulario POST con token_ws a esta URL (así lo exige Webpay).
        'redirect' => ['url' => (string)$tx['url'], 'token' => (string)$tx['token']],
    ]);
}

/** Retorno desde Webpay (GET en producción; algunos casos llegan por POST en integración). */
function tbk_return(): Response
{
    $param = function (string $name): string {
        $v = $_POST[$name] ?? $_GET[$name] ?? '';
        return is_string($v) ? trim($v) : '';
    };
    $tokenWs = $param('token_ws');
    $tbkToken = $param('TBK_TOKEN');
    $sessionId = $param('TBK_ID_SESION');
    $isToken = function (string $t): bool {
        return (bool)preg_match('/^[A-Za-z0-9]{20,100}$/', $t);
    };

    // 1. Pago terminado (aprobado o rechazado por el banco): confirmar con Transbank.
    if ($tokenWs !== '' && $tbkToken === '' && $isToken($tokenWs)) {
        $order = get_order_by_tbk_token($tokenWs);
        if (!$order) {
            return redirect_to(site_url() . '/?pago=fallido');
        }
        if ($order['status'] !== 'approved') {
            [$status, $result] = tbk_request('PUT', '/' . $tokenWs);
            if ($status !== 200 || !is_array($result)) {
                // Ya confirmada, expirada u otro error: se consulta el estado real.
                [$status, $result] = tbk_request('GET', '/' . $tokenWs);
            }
            if ($status === 200 && is_array($result)) {
                tbk_apply_result($order, $result);
            } else {
                error_log('Webpay commit/status error ' . $status . ' pedido ' . $order['id']);
                set_order_status_if_pending($order['id'], 'error');
            }
            $order = get_order($order['id']) ?? $order;
        }
        return tbk_redirect_result($order);
    }

    // 2. Anulado por el comprador o error en el formulario de pago (llega TBK_TOKEN).
    if ($tbkToken !== '') {
        $order = ($isToken($tbkToken) ? get_order_by_tbk_token($tbkToken) : null)
            ?? (preg_match('/^[0-9a-f-]{36}$/', $sessionId) ? get_order($sessionId) : null);
        if ($order) {
            set_order_status_if_pending($order['id'], 'cancelled');
            return redirect_to(site_url() . '/?pago=fallido&pedido=' . $order['id']);
        }
        return redirect_to(site_url() . '/?pago=fallido');
    }

    // 3. Tiempo agotado en el formulario de Webpay (sin token).
    if ($sessionId !== '' && preg_match('/^[0-9a-f-]{36}$/', $sessionId)) {
        $order = get_order($sessionId);
        if ($order && tbk_buy_order((int)$order['order_number']) === $param('TBK_ORDEN_COMPRA')) {
            set_order_status_if_pending($order['id'], 'cancelled');
            return redirect_to(site_url() . '/?pago=fallido&pedido=' . $order['id']);
        }
    }

    return redirect_to(site_url() . '/');
}

/** Guarda el resultado de la confirmación. Aprobado solo si AUTHORIZED, response_code 0 y el monto coincide. */
function tbk_apply_result(array $order, array $r): void
{
    // La respuesta debe corresponder a este pedido.
    if (($r['session_id'] ?? '') !== $order['id'] || ($r['buy_order'] ?? '') !== tbk_buy_order((int)$order['order_number'])) {
        error_log('Webpay: la respuesta no corresponde al pedido ' . $order['id']);
        return;
    }
    $authorized = ($r['status'] ?? '') === 'AUTHORIZED' && (int)($r['response_code'] ?? -1) === 0;
    if ($authorized) {
        $status = (int)round((float)($r['amount'] ?? 0)) === (int)$order['total'] ? 'approved' : 'amount_mismatch';
    } elseif (in_array($r['status'] ?? '', ['REVERSED', 'NULLIFIED'], true)) {
        $status = 'refunded';
    } else {
        $status = 'rejected';
    }
    // Un pedido aprobado no retrocede por una consulta posterior.
    if ($order['status'] === 'approved' && $status !== 'refunded') {
        return;
    }
    $installments = isset($r['installments_number']) ? (int)$r['installments_number'] : null;
    db()->prepare(
        'UPDATE orders SET status = ?, payment_id = ?, payment_status = ?, card_last4 = ?, payment_type_code = ?,
           installments_number = ?, updated_at = ? WHERE id = ?'
    )->execute([
        $status,
        isset($r['authorization_code']) ? substr((string)$r['authorization_code'], 0, 30) : null,
        substr((string)($r['status'] ?? ''), 0, 30),
        isset($r['card_detail']['card_number']) ? substr((string)$r['card_detail']['card_number'], -4) : null,
        isset($r['payment_type_code']) ? substr((string)$r['payment_type_code'], 0, 4) : null,
        $installments,
        tbk_sql_date($r['transaction_date'] ?? null), // fecha de la transacción (comprobante)
        $order['id'],
    ]);
    if ($status === 'approved') {
        notify_order_paid($order['id']);
    }
}

/** Fecha ISO de Transbank (ej. 2026-12-08T20:30:12.345Z) -> DATETIME UTC; si no viene, la hora actual. */
function tbk_sql_date($value): string
{
    if (is_string($value) && $value !== '') {
        try {
            $d = new DateTimeImmutable($value);
            return $d->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
        } catch (Exception $e) {
            // formato inesperado: se usa la hora actual
        }
    }
    return now_sql();
}

/** Datos del pago que Transbank exige mostrar en el comprobante de una compra aprobada. */
function tbk_receipt(array $order): array
{
    $code = (string)($order['payment_type_code'] ?? '');
    $n = (int)($order['installments_number'] ?? 0);
    $types = [
        'VD' => ['Débito', 'Venta débito'],
        'VP' => ['Prepago', 'Venta prepago'],
        'VN' => ['Crédito', 'Sin cuotas'],
        'VC' => ['Crédito', 'Cuotas normales'],
        'SI' => ['Crédito', '3 cuotas sin interés'],
        'S2' => ['Crédito', '2 cuotas sin interés'],
        'NC' => ['Crédito', $n . ' cuotas sin interés'],
    ];
    [$type, $installmentType] = $types[$code] ?? ['Crédito', $code];
    return [
        'date'              => iso_date($order['updated_at']),
        'authorizationCode' => (string)($order['payment_id'] ?? ''),
        'paymentType'       => $type,
        'installmentType'   => $installmentType,
        'installments'      => $n,
        'cardLast4'         => (string)($order['card_last4'] ?? ''),
    ];
}

function tbk_redirect_result(array $order): Response
{
    $estado = $order['status'] === 'approved' ? 'exito' : 'fallido';
    return redirect_to(site_url() . '/?pago=' . $estado . '&pedido=' . $order['id']);
}

function get_order_by_tbk_token(string $token): ?array
{
    $st = db()->prepare('SELECT id FROM orders WHERE tbk_token = ?');
    $st->execute([$token]);
    $id = $st->fetchColumn();
    return $id === false ? null : get_order((string)$id);
}

/** Cambia el estado solo si el pedido sigue pendiente (no pisa un pago ya resuelto). */
function set_order_status_if_pending(string $id, string $status): void
{
    db()->prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = 'pending'")
        ->execute([$status, now_sql(), $id]);
}
