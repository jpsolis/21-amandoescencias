<?php
/**
 * Vitrina de Packs: una tarjeta con imagen principal, 3 imágenes secundarias (carrusel),
 * título, descripción, precio opcional y botón a la tienda.
 *   GET /api/packs              vitrina visible ({ pack: null } si está oculta o sin imagen principal)
 * Intranet (ver admin.php):
 *   GET /api/admin/packs · PUT /api/admin/packs
 *
 * Tabla: `vitrina_packs`, una sola fila con id = 1.
 */

declare(strict_types=1);

const PACKS_ROW_ID = 1;
const MAX_PACK_PRICE = 10000000;

/** Fila de la vitrina, o null si aún no se ha guardado (o la tabla no existe todavía). */
function packs_row(): ?array
{
    try {
        $st = db()->prepare('SELECT * FROM vitrina_packs WHERE id = ?');
        $st->execute([PACKS_ROW_ID]);
        $row = $st->fetch();
        return $row ?: null;
    } catch (PDOException $e) {
        // Migración aún no aplicada: la página simplemente no muestra la sección.
        error_log('Vitrina de packs no disponible: ' . $e->getMessage());
        return null;
    }
}

/** Forma que usa la intranet (todos los campos, aunque esté oculta). */
function packs_admin_shape(?array $row): array
{
    return [
        'title'       => (string)($row['title'] ?? ''),
        'description' => (string)($row['description'] ?? ''),
        'price'       => isset($row['price']) ? (int)$row['price'] : null,
        'priceNote'   => (string)($row['price_note'] ?? ''),
        'mainImage'   => $row['image_main'] ?? null,
        'images'      => [$row['image_2'] ?? null, $row['image_3'] ?? null, $row['image_4'] ?? null],
        'active'      => (bool)($row['active'] ?? false),
        'updatedAt'   => isset($row['updated_at']) ? iso_date((string)$row['updated_at']) : null,
    ];
}

function packs_public(): Response
{
    $row = packs_row();
    if (!$row || !(int)$row['active'] || empty($row['image_main'])) {
        return json_out(['pack' => null]);
    }
    $secondary = array_values(array_filter(
        [$row['image_2'], $row['image_3'], $row['image_4']],
        static fn($u) => is_string($u) && $u !== ''
    ));
    return json_out(['pack' => [
        'title'       => (string)$row['title'],
        'description' => (string)$row['description'],
        'price'       => $row['price'] !== null ? (int)$row['price'] : null,
        'priceNote'   => (string)$row['price_note'],
        'mainImage'   => (string)$row['image_main'],
        'images'      => $secondary,
    ]]);
}

/** Valida una URL de imagen de la vitrina (vacía = sin imagen). */
function parse_pack_image($value): ?string
{
    $url = clean($value ?? null, 300);
    if ($url === '') {
        return null;
    }
    return preg_match('#^(/img/|/media/|/uploads/|https://)[^\s"\'<>]+$#', $url) ? $url : '';
}

/** Valida los datos enviados por la intranet. Devuelve la fila o un mensaje de error. */
function parse_packs($raw)
{
    if (!is_array($raw)) {
        return 'Datos no válidos.';
    }
    $title = clean($raw['title'] ?? null, 100);
    $description = clean_text($raw['description'] ?? null, 1000);
    $priceNote = clean($raw['priceNote'] ?? null, 100);
    $active = !empty($raw['active']);

    $price = null;
    if (isset($raw['price']) && $raw['price'] !== '' && $raw['price'] !== null) {
        $price = to_int($raw['price']);
        if ($price === null || $price < 0 || $price > MAX_PACK_PRICE) {
            return 'El precio debe ser un número entero entre 0 y 10.000.000.';
        }
    }

    $main = parse_pack_image($raw['mainImage'] ?? null);
    $images = is_array($raw['images'] ?? null) ? array_values($raw['images']) : [];
    if (count($images) > 3) {
        return 'Se permiten 3 imágenes secundarias.';
    }
    $secondary = [];
    for ($i = 0; $i < 3; $i++) {
        $secondary[$i] = parse_pack_image($images[$i] ?? null);
    }
    foreach (array_merge([$main], $secondary) as $url) {
        if ($url === '') {
            return 'La URL de una imagen no es válida.';
        }
    }

    if ($title !== '' && mb_strlen($title) < 3) {
        return 'El título debe tener al menos 3 caracteres.';
    }
    if ($active) {
        if ($title === '') {
            return 'Para mostrar la vitrina, escribe un título.';
        }
        if ($main === null) {
            return 'Para mostrar la vitrina, sube la imagen principal.';
        }
    }

    return [
        'title'       => $title,
        'description' => $description,
        'price'       => $price,
        'price_note'  => $priceNote,
        'image_main'  => $main,
        'image_2'     => $secondary[0],
        'image_3'     => $secondary[1],
        'image_4'     => $secondary[2],
        'active'      => $active ? 1 : 0,
    ];
}

/** Rutas /api/admin/packs. Devuelve null si la ruta no es de la vitrina. */
function admin_packs(string $sub, string $method): ?Response
{
    if ($sub !== '/packs') {
        return null;
    }
    if (!db()->query("SHOW TABLES LIKE 'vitrina_packs'")->fetchColumn()) {
        return json_out(['error' => 'Falta crear la tabla de la vitrina: aplica database/2026-12-15_vitrina_packs.sql en phpMyAdmin.'], 503);
    }
    if ($method === 'GET') {
        return json_out(packs_admin_shape(packs_row()));
    }
    if ($method !== 'PUT') {
        return json_out(['error' => 'Método no permitido.'], 405);
    }

    $p = parse_packs(read_json());
    if (is_string($p)) {
        return json_out(['error' => $p], 400);
    }
    $before = packs_row();

    $st = db()->prepare(
        'INSERT INTO vitrina_packs (id, title, description, price, price_note, image_main, image_2, image_3, image_4, active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), price = VALUES(price),
           price_note = VALUES(price_note), image_main = VALUES(image_main), image_2 = VALUES(image_2),
           image_3 = VALUES(image_3), image_4 = VALUES(image_4), active = VALUES(active), updated_at = VALUES(updated_at)'
    );
    $st->execute([
        PACKS_ROW_ID, $p['title'], $p['description'], $p['price'], $p['price_note'],
        $p['image_main'], $p['image_2'], $p['image_3'], $p['image_4'], $p['active'], now_sql(),
    ]);

    // Borra las imágenes subidas que la vitrina dejó de usar (si nadie más las usa).
    if ($before) {
        $now = [$p['image_main'], $p['image_2'], $p['image_3'], $p['image_4']];
        foreach (['image_main', 'image_2', 'image_3', 'image_4'] as $col) {
            $old = $before[$col] ?? null;
            if (is_string($old) && $old !== '' && !in_array($old, $now, true) && image_owned($old) && !image_in_use($old)) {
                image_delete($old);
            }
        }
    }

    return json_out(packs_admin_shape(packs_row()));
}
