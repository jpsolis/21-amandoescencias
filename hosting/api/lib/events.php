<?php
/**
 * Cursos y talleres con cupos pagados en línea.
 *   GET  /api/events                    cursos visibles (próximos y luego realizados), con cupos disponibles
 *   POST /api/events/{id}/checkout      inscribe al alumno y crea el pago (Webpay o Mercado Pago)
 * Intranet (ver admin.php):
 *   GET /api/admin/events · POST /api/admin/events · PUT|DELETE /api/admin/events/{id}
 *   GET /api/admin/events/{id}/enrollments
 *
 * Tabla de cursos: `cursos`. Cada inscripción es un pedido (tabla orders) con delivery_method = 'curso', curso_id y seats.
 * Un cupo se considera ocupado si el pago está aprobado o en revisión, o si hay un pago en curso
 * iniciado hace menos de SEAT_HOLD_MINUTES (así dos personas no compran el último cupo a la vez).
 * La fecha y hora del curso se guardan en hora de Chile, tal como las escribe el negocio.
 */

declare(strict_types=1);

const EVENT_TZ = 'America/Santiago';
const SEAT_HOLD_MINUTES = 20;
const MAX_SEATS_PER_ORDER = 10;
const MIN_EVENT_PRICE = 50;      // monto mínimo que aceptan las pasarelas
const MAX_EVENT_PRICE = 10000000;
const MAX_EVENT_CAPACITY = 1000;

/** Fecha y hora actual en Chile, formato DATETIME. */
function chile_now(): string
{
    return (new DateTime('now', new DateTimeZone(EVENT_TZ)))->format('Y-m-d H:i:s');
}

/** Pedidos pendientes creados después de esta fecha (UTC) aún reservan sus cupos. */
function seat_hold_since(): string
{
    return gmdate('Y-m-d H:i:s', time() - SEAT_HOLD_MINUTES * 60);
}

const SEATS_TAKEN_WHERE = "(o.status IN ('approved','in_process') OR (o.status = 'pending' AND o.created_at >= ?))";

/** Cursos con sus cupos ocupados. Público: solo los visibles; primero los próximos y al final los ya realizados. */
function load_events(bool $admin, ?int $id = null): array
{
    $sql = 'SELECT e.*,
              COALESCE((SELECT SUM(o.seats) FROM orders o WHERE o.curso_id = e.id AND ' . SEATS_TAKEN_WHERE . '), 0) AS taken,
              COALESCE((SELECT SUM(o.seats) FROM orders o WHERE o.curso_id = e.id AND o.status = \'approved\'), 0) AS confirmed
            FROM cursos e';
    $params = [seat_hold_since()];
    $where = [];
    if ($id !== null) {
        $where[] = 'e.id = ?';
        $params[] = $id;
    }
    if (!$admin) {
        $where[] = 'e.active = 1';
    }
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= $admin ? ' ORDER BY e.starts_at DESC, e.id DESC' : ' ORDER BY e.starts_at ASC, e.id ASC';
    $st = db()->prepare($sql);
    $st->execute($params);
    $now = chile_now();
    $events = array_map(function (array $r) use ($admin, $now): array {
        $capacity = (int)$r['capacity'];
        $event = [
            'id'          => (int)$r['id'],
            'title'       => $r['title'],
            'description' => $r['description'],
            'date'        => substr((string)$r['starts_at'], 0, 10),
            'startTime'   => substr((string)$r['starts_at'], 11, 5),
            'endTime'     => $r['end_time'] ? substr((string)$r['end_time'], 0, 5) : null,
            'location'    => $r['location'],
            'price'       => (int)$r['price'],
            'priceNote'   => $r['price_note'],
            'capacity'    => $capacity,
            'seatsLeft'   => max(0, $capacity - (int)$r['taken']),
            'image'       => $r['image_url'],
            'past'        => (string)$r['starts_at'] < $now,
        ];
        if ($admin) {
            $event += [
                'active'         => (bool)$r['active'],
                'seatsTaken'     => (int)$r['taken'],
                'seatsConfirmed' => (int)$r['confirmed'],
            ];
        }
        return $event;
    }, $st->fetchAll());
    if ($admin) {
        return $events;
    }
    // Próximos del más cercano al más lejano; realizados del más reciente al más antiguo.
    $past = array_filter($events, function (array $e): bool {
        return $e['past'];
    });
    $upcoming = array_filter($events, function (array $e): bool {
        return !$e['past'];
    });
    return array_merge($upcoming, array_reverse($past));
}

function events_public(): Response
{
    return json_out(['events' => load_events(false)]);
}

/** Texto de varias líneas: conserva saltos de línea, quita otros caracteres de control. */
function clean_text($value, int $max): string
{
    if (!is_string($value)) {
        return '';
    }
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    $value = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', ' ', $value) ?? '';
    $value = preg_replace("/\n{3,}/", "\n\n", $value) ?? '';
    return mb_substr(trim($value), 0, $max, 'UTF-8');
}

/** Valida los datos del curso enviados por la intranet. Devuelve el curso o un mensaje de error. */
function parse_event($raw)
{
    if (!is_array($raw)) {
        return 'Datos no válidos.';
    }
    $title = clean($raw['title'] ?? null, 100);
    if (mb_strlen($title) < 3) {
        return 'Escribe el título del curso (3 a 100 caracteres).';
    }
    $date = (string)($raw['date'] ?? '');
    $d = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$d || $d->format('Y-m-d') !== $date) {
        return 'Elige la fecha del curso.';
    }
    $start = (string)($raw['startTime'] ?? '');
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $start)) {
        return 'Indica la hora de inicio.';
    }
    $end = (string)($raw['endTime'] ?? '');
    if ($end !== '' && (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $end) || $end <= $start)) {
        return 'La hora de término debe ser posterior a la de inicio.';
    }
    $location = clean($raw['location'] ?? null, 160);
    if (mb_strlen($location) < 3) {
        return 'Indica el lugar del curso.';
    }
    $price = to_int($raw['price'] ?? null);
    if ($price === null || $price < MIN_EVENT_PRICE || $price > MAX_EVENT_PRICE) {
        return 'El valor debe ser un monto en pesos de al menos $' . MIN_EVENT_PRICE . '.';
    }
    $capacity = to_int($raw['capacity'] ?? null);
    if ($capacity === null || $capacity < 1 || $capacity > MAX_EVENT_CAPACITY) {
        return 'Los cupos deben ser un número entre 1 y ' . MAX_EVENT_CAPACITY . '.';
    }
    $image = clean($raw['image'] ?? null, 300);
    $image = $image === '' ? null : $image;
    if ($image !== null && !preg_match('#^(/img/|/media/|/uploads/|https://)[^\s"\'<>]+$#', $image)) {
        return 'La URL de la imagen no es válida.';
    }
    return [
        'title'       => $title,
        'description' => clean_text($raw['description'] ?? null, 2000),
        'starts_at'   => $date . ' ' . $start . ':00',
        'end_time'    => $end === '' ? null : $end . ':00',
        'location'    => $location,
        'price'       => $price,
        'price_note'  => clean($raw['priceNote'] ?? null, 100),
        'capacity'    => $capacity,
        'image_url'   => $image,
        'active'      => !empty($raw['active']) ? 1 : 0,
    ];
}

/** Fila del curso (sin cupos calculados) o null. */
function get_event_row(int $id): ?array
{
    $st = db()->prepare('SELECT * FROM cursos WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row === false ? null : $row;
}

function save_event(array $e, ?int $id): int
{
    $now = now_sql();
    $cols = ['title', 'description', 'starts_at', 'end_time', 'location', 'price', 'price_note', 'capacity', 'image_url', 'active'];
    $values = array_map(function (string $c) use ($e) {
        return $e[$c];
    }, $cols);
    if ($id === null) {
        db()->prepare(
            'INSERT INTO cursos (' . implode(', ', $cols) . ', created_at, updated_at)
             VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ', ?, ?)'
        )->execute(array_merge($values, [$now, $now]));
        return (int)db()->lastInsertId();
    }
    db()->prepare(
        'UPDATE cursos SET ' . implode(' = ?, ', $cols) . ' = ?, updated_at = ? WHERE id = ?'
    )->execute(array_merge($values, [$now, $id]));
    return $id;
}

/** Cupos con pago aprobado o en revisión (no se pueden quitar al editar ni al eliminar). */
function event_paid_seats(int $id): int
{
    $st = db()->prepare("SELECT COALESCE(SUM(seats), 0) FROM orders WHERE curso_id = ? AND status IN ('approved','in_process')");
    $st->execute([$id]);
    return (int)$st->fetchColumn();
}

// ------------------------------------------------------------------ intranet

function admin_events(string $sub, string $method): ?Response
{
    if ($sub === '/events' && $method === 'GET') {
        return json_out(['events' => load_events(true)]);
    }
    if ($sub === '/events' && $method === 'POST') {
        $e = parse_event(read_json());
        if (is_string($e)) {
            return json_out(['error' => $e], 400);
        }
        $id = save_event($e, null);
        return json_out(load_events(true, $id)[0], 201);
    }
    if (preg_match('#^/events/(\d{1,10})/enrollments$#', $sub, $m) && $method === 'GET') {
        if (!get_event_row((int)$m[1])) {
            return json_out(['error' => 'Curso no encontrado.'], 404);
        }
        return json_out(['enrollments' => event_enrollments((int)$m[1])]);
    }
    if (!preg_match('#^/events/(\d{1,10})$#', $sub, $m)) {
        return null;
    }
    $id = (int)$m[1];
    $row = get_event_row($id);
    if (!$row) {
        return json_out(['error' => 'Curso no encontrado.'], 404);
    }
    if ($method === 'PUT') {
        $e = parse_event(read_json());
        if (is_string($e)) {
            return json_out(['error' => $e], 400);
        }
        $paid = event_paid_seats($id);
        if ($e['capacity'] < $paid) {
            return json_out(['error' => "Ya hay $paid cupos pagados: los cupos no pueden ser menos que eso."], 400);
        }
        save_event($e, $id);
        $previous = $row['image_url'];
        if ($previous && $previous !== $e['image_url'] && !image_in_use($previous)) {
            image_delete($previous);
        }
        return json_out(load_events(true, $id)[0]);
    }
    if ($method === 'DELETE') {
        if (event_paid_seats($id) > 0) {
            return json_out(['error' => 'Este curso tiene inscritos con pago. Para que no se vea en la página, desmarca "Visible" en vez de eliminarlo.'], 409);
        }
        db()->prepare('DELETE FROM cursos WHERE id = ?')->execute([$id]);
        if ($row['image_url'] && !image_in_use($row['image_url'])) {
            image_delete($row['image_url']);
        }
        return json_out(['ok' => true]);
    }
    return null;
}

/** Inscripciones del curso: pagadas, en revisión o con un pago en curso (no muestra intentos fallidos). */
function event_enrollments(int $id): array
{
    $st = db()->prepare(
        'SELECT o.order_number, o.created_at, o.status, o.customer_name, o.email, o.phone, o.notes, o.seats, o.total,
                o.payment_provider
         FROM orders o WHERE o.curso_id = ? AND ' . SEATS_TAKEN_WHERE . '
         ORDER BY o.created_at ASC'
    );
    $st->execute([$id, seat_hold_since()]);
    return array_map(function (array $r): array {
        return [
            'number'    => format_order_number((int)$r['order_number']),
            'createdAt' => iso_date($r['created_at']),
            'status'    => $r['status'],
            'name'      => $r['customer_name'],
            'email'     => $r['email'],
            'phone'     => $r['phone'],
            'notes'     => (string)($r['notes'] ?? ''),
            'seats'     => (int)$r['seats'],
            'total'     => (int)$r['total'],
            'provider'  => PAYMENT_PROVIDERS[(string)$r['payment_provider']] ?? '',
        ];
    }, $st->fetchAll());
}

// ------------------------------------------------------------------ inscripción y pago

function event_checkout(int $eventId): Response
{
    $available = payment_providers();
    if (!$available) {
        return json_out(['error' => 'El pago en línea aún no está configurado.'], 503);
    }
    $body = read_json();
    if (!is_array($body)) {
        return json_out(['error' => 'Solicitud no válida.'], 400);
    }
    $provider = (string)($body['provider'] ?? '');
    if ($provider === '') {
        $provider = $available[0];
    } elseif (!in_array($provider, $available, true)) {
        return json_out(['error' => 'Ese medio de pago no está disponible. Elige otro.'], 400);
    }
    $seats = to_int($body['seats'] ?? null);
    if ($seats === null || $seats < 1 || $seats > MAX_SEATS_PER_ORDER) {
        return json_out(['error' => 'Elige entre 1 y ' . MAX_SEATS_PER_ORDER . ' cupos.'], 400);
    }
    $c = is_array($body['customer'] ?? null) ? $body['customer'] : [];
    $customer = [
        'name'     => clean($c['name'] ?? null, 80),
        'email'    => mb_strtolower(clean($c['email'] ?? null, 120), 'UTF-8'),
        'phone'    => clean($c['phone'] ?? null, 20),
        'delivery' => 'curso',
        'notes'    => clean($c['notes'] ?? null, 500),
    ];
    $invalid = validate_customer($customer);
    if ($invalid !== null) {
        return json_out(['error' => $invalid], 400);
    }

    // Revisar cupos y guardar la inscripción en una transacción: el curso queda bloqueado
    // (FOR UPDATE) para que dos compras simultáneas no tomen el mismo cupo.
    $pdo = db();
    $orderId = uuid_v4();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT * FROM cursos WHERE id = ? AND active = 1 FOR UPDATE');
        $st->execute([$eventId]);
        $event = $st->fetch();
        if ($event === false || (string)$event['starts_at'] < chile_now()) {
            $pdo->rollBack();
            return json_out(['error' => 'Este curso ya no está disponible.'], 404);
        }
        $st = $pdo->prepare('SELECT COALESCE(SUM(o.seats), 0) FROM orders o WHERE o.curso_id = ? AND ' . SEATS_TAKEN_WHERE);
        $st->execute([$eventId, seat_hold_since()]);
        $left = (int)$event['capacity'] - (int)$st->fetchColumn();
        if ($left < $seats) {
            $pdo->rollBack();
            return json_out([
                'error'     => $left > 1 ? "Solo quedan $left cupos disponibles."
                    : ($left === 1 ? 'Solo queda 1 cupo disponible.' : 'Este curso ya no tiene cupos disponibles.'),
                'seatsLeft' => max(0, $left),
            ], 409);
        }
        $price = (int)$event['price'];
        $total = $price * $seats;
        // Sin "/": Mercado Pago las quita del título del ítem.
        $when = (new DateTime((string)$event['starts_at']))->format('d-m-Y H:i');
        $line = [
            'productId' => 'curso-' . $eventId,
            'variantId' => 'cupo',
            'title'     => 'Curso: ' . $event['title'] . ' (' . $when . ')',
            'aroma'     => null,
            'qty'       => $seats,
            'unitPrice' => $price,
            'subtotal'  => $total,
        ];
        $now = now_sql();
        $pdo->prepare(
            'INSERT INTO orders (id, created_at, updated_at, status, customer_name, email, phone, delivery_method,
               notes, items_json, total, curso_id, seats, payment_provider)
             VALUES (?, ?, ?, \'pending\', ?, ?, ?, \'curso\', ?, ?, ?, ?, ?, ?)'
        )->execute([
            $orderId, $now, $now, $customer['name'], $customer['email'], $customer['phone'], $customer['notes'] ?: null,
            json_encode([$line], JSON_UNESCAPED_UNICODE), $total, $eventId, $seats, $provider,
        ]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    $order = get_order($orderId);
    if ($provider === 'mercadopago') {
        // La preferencia vence junto con la reserva del cupo.
        $expires = gmdate('Y-m-d\TH:i:s.000+00:00', time() + SEAT_HOLD_MINUTES * 60);
        return mp_create_payment($orderId, [$line], $customer, [
            'expires'            => true,
            'expiration_date_to' => $expires,
        ]);
    }
    return tbk_create_payment($orderId, (int)$order['order_number'], $total);
}
