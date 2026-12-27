<?php
/**
 * Tarjetas de la sección "Productos y servicios" de la página.
 *   GET /api/services                       servicios visibles, en orden ({ services: [...] })
 * Intranet (ver admin.php):
 *   GET    /api/admin/services              todos (también los ocultos)
 *   POST   /api/admin/services              crea un servicio (queda al final)
 *   PUT    /api/admin/services/orden        reordena: { ids: [3, 1, 2] }
 *   PUT    /api/admin/services/{id}         guarda un servicio
 *   DELETE /api/admin/services/{id}         elimina un servicio (y su foto si nadie más la usa)
 *
 * Tabla: `servicios` (migración 2026-12-27_servicios.sql). Mientras no exista, la API pública
 * responde services = null y la página muestra los textos fijos de src/app/data/site.data.ts.
 */

declare(strict_types=1);

const MAX_SERVICES = 50;
/** Íconos que se pueden elegir (los mismos de SERVICE_ICONS en src/app/data/services.ts). */
const SERVICE_ICONS = ['leaf', 'flask', 'shirt', 'package', 'truck', 'users', 'calendar', 'home'];

function services_table_exists(): bool
{
    return (bool)db()->query("SHOW TABLES LIKE 'servicios'")->fetchColumn();
}

function services_rows(): array
{
    return db()->query('SELECT * FROM servicios ORDER BY sort_order, id')->fetchAll();
}

function service_row(int $id): ?array
{
    $st = db()->prepare('SELECT * FROM servicios WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

function service_shape(array $row, bool $admin): array
{
    $service = [
        'id'          => (int)$row['id'],
        'title'       => (string)$row['title'],
        'description' => (string)$row['description'],
        'price'       => (string)$row['price_label'],
        'image'       => $row['image_url'] ?: null,
        'icon'        => (string)$row['icon'],
    ];
    if ($admin) {
        $service['active'] = (bool)$row['active'];
    }
    return $service;
}

function services_admin_list(): array
{
    return array_map(static fn($r) => service_shape($r, true), services_rows());
}

function services_public(): Response
{
    if (!services_table_exists()) {
        return json_out(['services' => null]);
    }
    $visible = array_filter(services_rows(), static fn($r) => (bool)$r['active']);
    return json_out(['services' => array_values(array_map(static fn($r) => service_shape($r, false), $visible))]);
}

/** Valida los datos enviados por la intranet. Devuelve la fila o un mensaje de error. */
function parse_service($raw)
{
    if (!is_array($raw)) {
        return 'Datos no válidos.';
    }
    $title = clean($raw['title'] ?? null, 100);
    if (mb_strlen($title) < 3) {
        return 'Escribe el título del servicio (3 a 100 caracteres).';
    }
    $image = parse_pack_image($raw['image'] ?? null);
    if ($image === '') {
        return 'La URL de la imagen no es válida.';
    }
    $icon = (string)($raw['icon'] ?? '');
    if (!in_array($icon, SERVICE_ICONS, true)) {
        return 'Elige un ícono de la lista.';
    }
    return [
        'title'       => $title,
        'description' => clean($raw['description'] ?? null, 300),
        'price_label' => clean($raw['price'] ?? null, 60),
        'image_url'   => $image,
        'icon'        => $icon,
        'active'      => !empty($raw['active']) ? 1 : 0,
    ];
}

/** Rutas /api/admin/services... */
function admin_services(string $sub, string $method): Response
{
    if (!services_table_exists()) {
        return json_out(['error' => 'Falta crear la tabla de servicios: aplica database/2026-12-27_servicios.sql en phpMyAdmin.'], 503);
    }

    if ($sub === '/services' && $method === 'GET') {
        return json_out(['services' => services_admin_list()]);
    }
    if ($sub === '/services' && $method === 'POST') {
        $s = parse_service(read_json());
        if (is_string($s)) {
            return json_out(['error' => $s], 400);
        }
        if (count(services_rows()) >= MAX_SERVICES) {
            return json_out(['error' => 'Máximo ' . MAX_SERVICES . ' servicios.'], 400);
        }
        $next = (int)db()->query('SELECT COALESCE(MAX(sort_order), 0) + 10 FROM servicios')->fetchColumn();
        $now = now_sql();
        db()->prepare(
            'INSERT INTO servicios (title, description, price_label, image_url, icon, active, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute(array_merge(array_values($s), [$next, $now, $now]));
        return json_out(service_shape(service_row((int)db()->lastInsertId()), true), 201);
    }

    if ($sub === '/services/orden' && $method === 'PUT') {
        $body = read_json();
        $ids = is_array($body['ids'] ?? null) ? array_map('to_int', array_values($body['ids'])) : [];
        $sorted = $ids;
        sort($sorted);
        $expected = array_map(static fn($r) => (int)$r['id'], services_rows());
        sort($expected);
        if ($sorted !== $expected) {
            return json_out(['error' => 'La lista de servicios cambió. Recarga la página e intenta de nuevo.'], 409);
        }
        $st = db()->prepare('UPDATE servicios SET sort_order = ? WHERE id = ?');
        foreach ($ids as $i => $id) {
            $st->execute([($i + 1) * 10, $id]);
        }
        return json_out(['services' => services_admin_list()]);
    }

    if (!preg_match('#^/services/(\d{1,9})$#', $sub, $m)) {
        return json_out(['error' => 'Ruta no encontrada.'], 404);
    }
    $id = (int)$m[1];
    $before = service_row($id);
    if (!$before) {
        return json_out(['error' => 'Ese servicio ya no existe. Recarga la página.'], 404);
    }
    if ($method === 'DELETE') {
        db()->prepare('DELETE FROM servicios WHERE id = ?')->execute([$id]);
        packs_cleanup_images([$before['image_url']]);
        return json_out(['ok' => true]);
    }
    if ($method !== 'PUT') {
        return json_out(['error' => 'Método no permitido.'], 405);
    }
    $s = parse_service(read_json());
    if (is_string($s)) {
        return json_out(['error' => $s], 400);
    }
    db()->prepare(
        'UPDATE servicios SET title = ?, description = ?, price_label = ?, image_url = ?, icon = ?, active = ?, updated_at = ? WHERE id = ?'
    )->execute(array_merge(array_values($s), [now_sql(), $id]));
    if ($before['image_url'] !== $s['image_url']) {
        packs_cleanup_images([$before['image_url']]);
    }
    return json_out(service_shape(service_row($id), true));
}
