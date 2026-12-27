<?php
/**
 * Sección Packs de la página: una lista de packs, cada uno con imagen principal, hasta 3
 * imágenes secundarias (carrusel), título, descripción y precio opcional. Cada pack puede enlazarse a un
 * producto de la tienda (product_id): la página lo vende con el precio, stock y aromas de ese producto.
 * Sin producto enlazado y con precio, el pack se vende tal cual (caja con productos predeterminados):
 * se publica en el catálogo como un producto "vitrina-pack-{id}" que no aparece en la Tienda.
 *   GET /api/packs                       packs visibles, en orden ({ packs: [...] })
 * Intranet (ver admin.php):
 *   GET    /api/admin/packs              todos los packs (también los ocultos)
 *   POST   /api/admin/packs              crea un pack (queda al final)
 *   PUT    /api/admin/packs/orden        reordena: { ids: [3, 1, 2] }
 *   PUT    /api/admin/packs/{id}         guarda un pack
 *   DELETE /api/admin/packs/{id}         elimina un pack (y sus fotos si nadie más las usa)
 *
 * Tabla: `vitrina_packs`. Sin la migración 2026-12-17_varios_packs.sql (columnas sort_order y product_id)
 * solo existe el pack id = 1: se puede ver y editar, pero no crear, eliminar ni reordenar.
 */

declare(strict_types=1);

const MAX_PACK_PRICE = 10000000;
const MAX_PACKS = 50;
const PACK_IMAGE_COLUMNS = ['image_main', 'image_2', 'image_3', 'image_4'];

/** ¿Ya se aplicó la migración de varios packs? */
function packs_has_list(): bool
{
    static $has = null;
    if ($has === null) {
        try {
            $has = (bool)db()->query("SHOW COLUMNS FROM vitrina_packs LIKE 'product_id'")->fetch();
        } catch (PDOException $e) {
            $has = false;
        }
    }
    return $has;
}

/** Todos los packs en orden; [] si la tabla aún no existe. */
function packs_rows(): array
{
    try {
        $order = packs_has_list() ? 'sort_order, id' : 'id';
        return db()->query("SELECT * FROM vitrina_packs ORDER BY $order")->fetchAll();
    } catch (PDOException $e) {
        // Migración aún no aplicada: la página simplemente no muestra la sección.
        error_log('Packs no disponibles: ' . $e->getMessage());
        return [];
    }
}

function pack_row(int $id): ?array
{
    $st = db()->prepare('SELECT * FROM vitrina_packs WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row ?: null;
}

/** Forma que usa la intranet (todos los campos, aunque esté oculto). */
function packs_admin_shape(array $row): array
{
    return [
        'id'          => (int)$row['id'],
        'title'       => (string)($row['title'] ?? ''),
        'description' => (string)($row['description'] ?? ''),
        'price'       => isset($row['price']) ? (int)$row['price'] : null,
        'priceNote'   => (string)($row['price_note'] ?? ''),
        'mainImage'   => $row['image_main'] ?? null,
        'images'      => [$row['image_2'] ?? null, $row['image_3'] ?? null, $row['image_4'] ?? null],
        'productId'   => isset($row['product_id']) && $row['product_id'] !== '' ? (string)$row['product_id'] : null,
        'active'      => (bool)($row['active'] ?? false),
        'sortOrder'   => (int)($row['sort_order'] ?? 0),
        'updatedAt'   => isset($row['updated_at']) ? iso_date((string)$row['updated_at']) : null,
    ];
}

function packs_public(): Response
{
    $list = [];
    foreach (packs_rows() as $row) {
        if (!(int)$row['active'] || empty($row['image_main']) || (string)$row['title'] === '') {
            continue;
        }
        $list[] = [
            'id'          => (int)$row['id'],
            'title'       => (string)$row['title'],
            'description' => (string)$row['description'],
            'price'       => $row['price'] !== null ? (int)$row['price'] : null,
            'priceNote'   => (string)$row['price_note'],
            // Producto de la tienda que se agrega al carro; null = solo enlace a la tienda.
            'productId'   => isset($row['product_id']) && $row['product_id'] !== '' ? (string)$row['product_id'] : null,
            'mainImage'   => (string)$row['image_main'],
            // Sin vacíos: si solo hay imagen principal, la página no muestra carrusel.
            'images'      => array_values(array_filter(
                [$row['image_2'], $row['image_3'], $row['image_4']],
                static fn($u) => is_string($u) && $u !== ''
            )),
        ];
    }
    return json_out(['packs' => $list]);
}

/**
 * Packs visibles que se venden tal cual: con precio y sin producto enlazado. Tienen la forma de un
 * producto del catálogo (un formato "Pack", sin aromas a elección) para que el carro y el pago los
 * validen y cobren igual que a cualquier producto. showcase = true: la Tienda no los lista.
 */
function packs_as_products(): array
{
    $list = [];
    foreach (packs_rows() as $row) {
        if (!(int)$row['active'] || empty($row['image_main']) || (string)$row['title'] === ''
            || $row['price'] === null || !empty($row['product_id'])) {
            continue;
        }
        $list[] = [
            'id'            => SHOWCASE_PRODUCT_PREFIX . (int)$row['id'],
            'name'          => mb_substr((string)$row['title'], 0, 80, 'UTF-8'),
            'description'   => mb_substr((string)$row['description'], 0, 300, 'UTF-8'),
            'category'      => 'packs',
            'image'         => (string)$row['image_main'],
            'aromaRequired' => false,
            'aromaSlots'    => [],
            'inStock'       => true,
            'active'        => true,
            'sortOrder'     => 100000 + (int)($row['sort_order'] ?? 0),
            'variants'      => [['id' => 'pack', 'label' => 'Pack', 'price' => (int)$row['price'], 'regularPrice' => null]],
            'showcase'      => true,
        ];
    }
    return $list;
}

/** Valida una URL de imagen del pack (vacía = sin imagen). */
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
    $productId = clean($raw['productId'] ?? null, 60);
    if ($productId !== '') {
        if (!packs_has_list()) {
            return 'Para enlazar un producto falta preparar la base de datos: aplica database/2026-12-17_varios_packs.sql en phpMyAdmin.';
        }
        $st = db()->prepare('SELECT 1 FROM products WHERE id = ?');
        $st->execute([$productId]);
        if (!$st->fetchColumn()) {
            return 'El producto enlazado ya no existe. Elige otro.';
        }
    }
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
            return 'Para mostrar el pack, escribe un título.';
        }
        if ($main === null) {
            return 'Para mostrar el pack, sube la imagen principal.';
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
        'product_id'  => $productId !== '' ? $productId : null,
    ];
}

/** Borra del hosting las imágenes subidas que ya no usa nadie (packs, productos, cursos ni servicios). */
function packs_cleanup_images(array $urls): void
{
    foreach (array_unique($urls) as $url) {
        if (is_string($url) && $url !== '' && image_owned($url) && !image_in_use($url)) {
            image_delete($url);
        }
    }
}

function packs_migration_missing(): Response
{
    return json_out(['error' => 'Para crear, eliminar u ordenar packs falta preparar la base de datos: aplica database/2026-12-17_varios_packs.sql en phpMyAdmin.'], 503);
}

/** Rutas /api/admin/packs... Devuelve null si la ruta no es de packs. */
function admin_packs(string $sub, string $method): ?Response
{
    if ($sub !== '/packs' && strpos($sub, '/packs/') !== 0) {
        return null;
    }
    if (!db()->query("SHOW TABLES LIKE 'vitrina_packs'")->fetchColumn()) {
        return json_out(['error' => 'Falta crear la tabla de packs: aplica database/2026-12-15_vitrina_packs.sql en phpMyAdmin.'], 503);
    }

    // Lista y creación
    if ($sub === '/packs') {
        if ($method === 'GET') {
            return json_out(['packs' => array_map('packs_admin_shape', packs_rows()), 'canManage' => packs_has_list()]);
        }
        if ($method !== 'POST') {
            return json_out(['error' => 'Método no permitido.'], 405);
        }
        if (!packs_has_list()) {
            return packs_migration_missing();
        }
        if (count(packs_rows()) >= MAX_PACKS) {
            return json_out(['error' => 'Máximo ' . MAX_PACKS . ' packs.'], 400);
        }
        $p = parse_packs(read_json());
        if (is_string($p)) {
            return json_out(['error' => $p], 400);
        }
        $next = (int)db()->query('SELECT COALESCE(MAX(sort_order), 0) + 10 FROM vitrina_packs')->fetchColumn();
        db()->prepare(
            'INSERT INTO vitrina_packs (title, description, price, price_note, image_main, image_2, image_3, image_4, active, product_id, sort_order, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $p['title'], $p['description'], $p['price'], $p['price_note'],
            $p['image_main'], $p['image_2'], $p['image_3'], $p['image_4'], $p['active'], $p['product_id'], $next, now_sql(),
        ]);
        return json_out(packs_admin_shape(pack_row((int)db()->lastInsertId())), 201);
    }

    // Orden
    if ($sub === '/packs/orden') {
        if ($method !== 'PUT') {
            return json_out(['error' => 'Método no permitido.'], 405);
        }
        if (!packs_has_list()) {
            return packs_migration_missing();
        }
        $body = read_json();
        $ids = is_array($body['ids'] ?? null) ? array_map('to_int', $body['ids']) : [];
        $existing = array_map(static fn($r) => (int)$r['id'], packs_rows());
        $sorted = $ids;
        sort($sorted);
        $expected = $existing;
        sort($expected);
        if ($sorted !== $expected) {
            return json_out(['error' => 'La lista de packs cambió. Recarga la página e intenta de nuevo.'], 409);
        }
        $st = db()->prepare('UPDATE vitrina_packs SET sort_order = ? WHERE id = ?');
        foreach ($ids as $i => $id) {
            $st->execute([($i + 1) * 10, $id]);
        }
        return json_out(['packs' => array_map('packs_admin_shape', packs_rows())]);
    }

    // Un pack
    if (!preg_match('#^/packs/(\d{1,9})$#', $sub, $m)) {
        return json_out(['error' => 'Ruta no encontrada.'], 404);
    }
    $id = (int)$m[1];
    $before = pack_row($id);
    if (!$before) {
        return json_out(['error' => 'Ese pack ya no existe. Recarga la página.'], 404);
    }
    $oldImages = array_map(static fn($c) => $before[$c] ?? null, PACK_IMAGE_COLUMNS);

    if ($method === 'DELETE') {
        if (!packs_has_list()) {
            return packs_migration_missing();
        }
        db()->prepare('DELETE FROM vitrina_packs WHERE id = ?')->execute([$id]);
        packs_cleanup_images($oldImages);
        return json_out(['ok' => true]);
    }
    if ($method !== 'PUT') {
        return json_out(['error' => 'Método no permitido.'], 405);
    }

    $p = parse_packs(read_json());
    if (is_string($p)) {
        return json_out(['error' => $p], 400);
    }
    $sql = 'UPDATE vitrina_packs SET title = ?, description = ?, price = ?, price_note = ?, image_main = ?, image_2 = ?,
              image_3 = ?, image_4 = ?, active = ?, updated_at = ?';
    $args = [
        $p['title'], $p['description'], $p['price'], $p['price_note'],
        $p['image_main'], $p['image_2'], $p['image_3'], $p['image_4'], $p['active'], now_sql(),
    ];
    if (packs_has_list()) {
        $sql .= ', product_id = ?';
        $args[] = $p['product_id'];
    }
    $args[] = $id;
    db()->prepare($sql . ' WHERE id = ?')->execute($args);
    // Borra las imágenes subidas que el pack dejó de usar (si nadie más las usa).
    $now = [$p['image_main'], $p['image_2'], $p['image_3'], $p['image_4']];
    packs_cleanup_images(array_filter($oldImages, static fn($u) => !in_array($u, $now, true)));

    return json_out(packs_admin_shape(pack_row($id)));
}
