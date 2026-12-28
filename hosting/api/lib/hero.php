<?php
/**
 * Portada de la página: foto principal y texto del cartelito.
 *   GET /api/hero          { hero: { image, title, text } } · hero = null: la página usa la original
 * Intranet (ver admin.php):
 *   GET /api/admin/hero    lo mismo
 *   PUT /api/admin/hero    guarda (image = null vuelve a la foto original)
 *
 * Tabla: `portada` (migración 2026-12-28_portada.sql), con una sola fila (id = 1).
 */

declare(strict_types=1);

function hero_table_exists(): bool
{
    return (bool)db()->query("SHOW TABLES LIKE 'portada'")->fetchColumn();
}

function hero_get(): ?array
{
    $row = db()->query('SELECT * FROM portada WHERE id = 1')->fetch();
    return $row ? [
        'image' => $row['image_url'] ?: null,
        'title' => (string)$row['badge_title'],
        'text'  => (string)$row['badge_text'],
    ] : null;
}

function hero_public(): Response
{
    return json_out(['hero' => hero_table_exists() ? hero_get() : null]);
}

/** Ruta /api/admin/hero */
function admin_hero(string $method): Response
{
    if (!hero_table_exists()) {
        return json_out(['error' => 'Falta crear la tabla de la portada: aplica database/2026-12-28_portada.sql en phpMyAdmin.'], 503);
    }
    if ($method === 'GET') {
        return hero_public();
    }
    if ($method !== 'PUT') {
        return json_out(['error' => 'Método no permitido.'], 405);
    }
    $raw = read_json();
    if (!is_array($raw)) {
        return json_out(['error' => 'Datos no válidos.'], 400);
    }
    $image = parse_pack_image($raw['image'] ?? null);
    if ($image === '') {
        return json_out(['error' => 'La URL de la imagen no es válida.'], 400);
    }
    $before = hero_get();
    db()->prepare(
        'REPLACE INTO portada (id, image_url, badge_title, badge_text, updated_at) VALUES (1, ?, ?, ?, ?)'
    )->execute([$image, clean($raw['title'] ?? null, 40), clean($raw['text'] ?? null, 60), now_sql()]);
    if ($before && $before['image'] !== $image) {
        packs_cleanup_images([$before['image']]);
    }
    return hero_public();
}
