<?php
/** Catálogo en MySQL: lectura, validación, guardado y cálculo de precios. */

declare(strict_types=1);

const CATEGORY_IDS = ['hogar', 'auto-viaje', 'refil-esencias', 'packs'];
const MAX_QTY_PER_LINE = 20;
const MAX_PRICE = 10000000;
/** Precios por cantidad de un formato, además del precio base. */
const MAX_PRICE_TIERS = 5;
const MAX_QTY_LIMIT = 100;
const SLUG_RE = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';
const MAX_AROMA_SLOTS = 10;
const MAX_LINE_TITLE = 250;
/** Prefijo de los productos que representan un pack de la sección Packs (ver packs_as_products). */
const SHOWCASE_PRODUCT_PREFIX = 'vitrina-pack-';

/** Catálogo con la misma forma que usa la página: { products: [...], aromaGroups: [...] }. */
function load_catalog(bool $includeInactive = false): array
{
    $pdo = db();
    $where = $includeInactive ? '' : 'WHERE active = 1';
    $products = $pdo->query("SELECT * FROM products $where ORDER BY sort_order, name")->fetchAll();
    $variants = $pdo->query('SELECT * FROM product_variants ORDER BY product_id, sort_order')->fetchAll();
    $aromas = $pdo->query('SELECT name, group_name FROM aromas ORDER BY sort_order, name')->fetchAll();

    $byProduct = [];
    foreach ($variants as $v) {
        $byProduct[$v['product_id']][] = [
            'id'           => (string)$v['id'],
            'label'        => (string)$v['label'],
            'price'        => (int)$v['price'],
            'regularPrice' => $v['regular_price'] === null ? null : (int)$v['regular_price'],
            'priceTiers'   => decode_price_tiers($v['price_tiers'] ?? null),
            'maxQty'       => isset($v['max_qty']) ? (int)$v['max_qty'] : null,
        ];
    }

    $groups = [];
    $index = [];
    foreach ($aromas as $a) {
        $label = (string)$a['group_name'];
        if (!isset($index[$label])) {
            $index[$label] = count($groups);
            $groups[] = ['label' => $label, 'aromas' => []];
        }
        $groups[$index[$label]]['aromas'][] = (string)$a['name'];
    }

    $list = [];
    foreach ($products as $p) {
        $list[] = [
            'id'            => (string)$p['id'],
            'name'          => (string)$p['name'],
            'description'   => (string)$p['description'],
            'category'      => (string)$p['category'],
            'image'         => $p['image_url'] === null ? null : (string)$p['image_url'],
            'aromaRequired' => (int)$p['aroma_required'] === 1,
            'aromaSlots'    => decode_aroma_slots($p['aroma_slots'] ?? null),
            'inStock'       => (int)$p['in_stock'] === 1,
            'active'        => (int)$p['active'] === 1,
            'sortOrder'     => (int)$p['sort_order'],
            'variants'      => $byProduct[$p['id']] ?? [],
        ];
    }
    if (!$includeInactive && function_exists('packs_as_products')) {
        // Packs de la sección Packs que se venden tal cual (con su precio, sin producto enlazado).
        $list = array_merge($list, packs_as_products());
    }

    return ['products' => $list, 'aromaGroups' => $groups];
}

/** Componentes con aroma de un pack (columna JSON aroma_slots); [] si no tiene. */
function decode_aroma_slots($raw): array
{
    if (!is_string($raw) || $raw === '') {
        return [];
    }
    $list = json_decode($raw, true);
    return is_array($list) ? array_values(array_filter($list, 'is_string')) : [];
}

/** Precios por cantidad (columna JSON price_tiers), de menor a mayor cantidad: [['min' => 5, 'price' => 19900]]. */
function decode_price_tiers($raw): array
{
    $list = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    return is_array($list)
        ? array_map(static fn($t) => ['min' => (int)$t['min'], 'price' => (int)$t['price']], array_values($list))
        : [];
}

/** ¿Ya se aplicó la migración database/2026-12-28_novedades_y_precio_por_mayor.sql? */
function has_price_tiers_column(): bool
{
    static $has = null;
    if ($has === null) {
        $has = (bool)db()->query("SHOW COLUMNS FROM product_variants LIKE 'price_tiers'")->fetch();
    }
    return $has;
}

/** Precio de cada unidad al llevar $qty en total de ese formato. */
function unit_price(array $variant, int $qty): int
{
    $price = $variant['price'];
    foreach ($variant['priceTiers'] ?? [] as $tier) {
        if ($qty >= $tier['min']) {
            $price = $tier['price'];
        }
    }
    return $price;
}

/** ¿Ya se aplicó la migración database/2026-12-16_aromas_por_pack.sql? */
function has_aroma_slots_column(): bool
{
    static $has = null;
    if ($has === null) {
        $has = (bool)db()->query("SHOW COLUMNS FROM products LIKE 'aroma_slots'")->fetch();
    }
    return $has;
}

/**
 * Valida una línea del carro contra el catálogo y calcula su precio.
 * $tierQty: unidades del mismo formato en todo el carro (los distintos aromas suman para el precio por cantidad).
 * Devuelve el arreglo de la línea o un string con el error.
 * @return array|string
 */
function price_line(array $line, array $catalog, int $tierQty = 0)
{
    $product = null;
    foreach ($catalog['products'] as $p) {
        if ($p['id'] === $line['productId'] && ($p['active'] ?? true) !== false) {
            $product = $p;
            break;
        }
    }
    if (!$product) {
        return 'Producto no encontrado.';
    }
    if (!$product['inStock']) {
        return $product['name'] . ' está agotado.';
    }
    $variant = null;
    foreach ($product['variants'] as $v) {
        if ($v['id'] === $line['variantId']) {
            $variant = $v;
            break;
        }
    }
    if (!$variant) {
        return 'Formato no válido para ' . $product['name'] . '.';
    }
    $qty = $line['qty'];
    $max = $variant['maxQty'] ?? MAX_QTY_PER_LINE;
    if (!is_int($qty) || $qty < 1 || $qty > $max) {
        return 'Cantidad no válida para ' . $product['name'] . ' (máximo ' . $max . ').';
    }
    // El máximo propio del formato es por compra: cuenta juntos todos sus aromas.
    if (isset($variant['maxQty']) && $tierQty > $max) {
        return 'Puedes comprar hasta ' . $max . ' de ' . $product['name'] . ' por pedido, sumando todos los aromas.';
    }
    $unitPrice = unit_price($variant, max($qty, $tierQty));
    $all = [];
    foreach ($catalog['aromaGroups'] as $g) {
        $all = array_merge($all, $g['aromas']);
    }
    $aroma = null;
    $aromas = null;
    $slots = $product['aromaSlots'] ?? [];
    if (count($slots) > 0) {
        // Pack: un aroma (de la lista común) por cada componente, en el mismo orden.
        $chosen = $line['aromas'] ?? null;
        if (!is_array($chosen) || count($chosen) !== count($slots)) {
            return 'Elige los aromas de ' . $product['name'] . '.';
        }
        $aromas = [];
        foreach (array_values($chosen) as $i => $a) {
            if (!is_string($a) || !in_array($a, $all, true)) {
                return 'Elige un aroma para "' . $slots[$i] . '" (n.º ' . ($i + 1) . ') en ' . $product['name'] . '.';
            }
            $aromas[] = $a;
        }
    } elseif ($product['aromaRequired']) {
        if (!is_string($line['aroma'] ?? null) || !in_array($line['aroma'], $all, true)) {
            return 'Elige un aroma para ' . $product['name'] . '.';
        }
        $aroma = $line['aroma'];
    }
    $detail = $aromas === null ? null : implode(', ', array_map(function (string $slot, string $a): string {
        return $slot . ': ' . $a;
    }, $slots, $aromas));
    $title = implode(' · ', array_values(array_filter([
        $product['name'],
        $variant['label'] !== 'Pack' ? $variant['label'] : null,
        $aroma,
        $detail,
    ])));
    if (mb_strlen($title, 'UTF-8') > MAX_LINE_TITLE) {
        $title = mb_substr($title, 0, MAX_LINE_TITLE - 1, 'UTF-8') . '…';
    }
    return [
        'productId' => $product['id'],
        'variantId' => $variant['id'],
        'aroma'     => $aroma,
        'aromas'    => $aromas === null ? null : array_map(function (string $slot, string $a): array {
            return ['component' => $slot, 'aroma' => $a];
        }, $slots, $aromas),
        'qty'       => $qty,
        'title'     => $title,
        'unitPrice' => $unitPrice,
        'subtotal'  => $unitPrice * $qty,
    ];
}

// ---------------------------------------------------------------- intranet

/** Precios por cantidad: cada uno desde más unidades y más barato que el anterior. @return array|string */
function parse_price_tiers($raw, int $basePrice, string $label)
{
    $tiers = [];
    foreach (is_array($raw) ? $raw : [] as $t) {
        $min = to_int($t['min'] ?? null);
        $price = to_int($t['price'] ?? null);
        if ($min === null || $min < 2 || $min > 1000 || $price === null || $price < 1) {
            return 'Revisa los precios por cantidad de "' . $label . '": cantidad desde 2 y precio mayor que 0.';
        }
        $tiers[] = ['min' => $min, 'price' => $price];
    }
    if (count($tiers) > MAX_PRICE_TIERS) {
        return 'Máximo ' . MAX_PRICE_TIERS . ' precios por cantidad en "' . $label . '".';
    }
    usort($tiers, static fn($a, $b) => $a['min'] <=> $b['min']);
    $previous = ['min' => 1, 'price' => $basePrice];
    foreach ($tiers as $t) {
        if ($t['min'] === $previous['min']) {
            return 'Hay dos precios para la misma cantidad en "' . $label . '".';
        }
        if ($t['price'] >= $previous['price']) {
            return 'En "' . $label . '", el precio desde ' . $t['min'] . ' unidades debe ser menor que el anterior.';
        }
        $previous = $t;
    }
    return $tiers;
}

/** Precios por cantidad y máximo guardados de cada formato: ['1l' => ['priceTiers' => [...], 'maxQty' => 10]]. */
function saved_quantity_prices(string $productId): array
{
    if (!has_price_tiers_column()) {
        return [];
    }
    $st = db()->prepare('SELECT id, price_tiers, max_qty FROM product_variants WHERE product_id = ?');
    $st->execute([$productId]);
    $saved = [];
    foreach ($st->fetchAll() as $v) {
        $saved[$v['id']] = ['priceTiers' => decode_price_tiers($v['price_tiers']), 'maxQty' => $v['max_qty']];
    }
    return $saved;
}

/** @return array|string producto normalizado o mensaje de error */
function parse_product($raw)
{
    $r = is_array($raw) ? $raw : [];
    $id = clean($r['id'] ?? null, 60);
    if (!preg_match(SLUG_RE, $id)) {
        return 'El identificador solo puede tener minúsculas, números y guiones.';
    }
    if (strpos($id, SHOWCASE_PRODUCT_PREFIX) === 0) {
        return 'El identificador no puede empezar con "' . SHOWCASE_PRODUCT_PREFIX . '" (reservado para la sección Packs).';
    }
    $name = clean($r['name'] ?? null, 80);
    if (mb_strlen($name) < 2) {
        return 'Ingresa el título del producto.';
    }
    $description = clean($r['description'] ?? null, 300);
    $category = clean($r['category'] ?? null, 30);
    if (!in_array($category, CATEGORY_IDS, true)) {
        return 'Elige una categoría válida.';
    }
    $image = clean($r['image'] ?? null, 300);
    $image = $image === '' ? null : $image;
    if ($image !== null && !preg_match('#^(/img/|/media/|/uploads/|https://)[^\s"\'<>]+$#', $image)) {
        return 'La URL de la imagen no es válida.';
    }
    $sortOrder = to_int($r['sortOrder'] ?? 0);
    if ($sortOrder === null || abs($sortOrder) > 100000) {
        return 'El orden debe ser un número entero.';
    }

    $rawVariants = isset($r['variants']) && is_array($r['variants']) ? $r['variants'] : [];
    if (count($rawVariants) === 0) {
        return 'Agrega al menos un formato con su precio.';
    }
    if (count($rawVariants) > 10) {
        return 'Máximo 10 formatos por producto.';
    }
    $variants = [];
    $ids = [];
    $saved = saved_quantity_prices($id);
    foreach ($rawVariants as $v) {
        $v = is_array($v) ? $v : [];
        $vid = clean($v['id'] ?? null, 30);
        // Una pantalla abierta desde antes de esta función no envía estos campos: se conserva lo guardado.
        $v += $saved[$vid] ?? [];
        $label = clean($v['label'] ?? null, 40);
        $price = to_int($v['price'] ?? null);
        $regularRaw = $v['regularPrice'] ?? null;
        $regular = ($regularRaw === null || $regularRaw === '') ? null : to_int($regularRaw);
        if (!preg_match(SLUG_RE, $vid) || isset($ids[$vid])) {
            return 'El código del formato "' . ($label !== '' ? $label : $vid) . '" no es válido o está repetido.';
        }
        if ($label === '') {
            return 'Cada formato necesita un nombre (ej: 250 ml).';
        }
        if ($price === null || $price < 1 || $price > MAX_PRICE) {
            return 'El precio de "' . $label . '" debe ser un entero entre 1 y ' . MAX_PRICE . '.';
        }
        if ($regularRaw !== null && $regularRaw !== '' && ($regular === null || $regular <= $price || $regular > MAX_PRICE)) {
            return 'El precio normal de "' . $label . '" debe ser mayor que el precio de venta.';
        }
        $tiers = parse_price_tiers($v['priceTiers'] ?? null, $price, $label);
        if (is_string($tiers)) {
            return $tiers;
        }
        $maxRaw = $v['maxQty'] ?? null;
        $maxQty = ($maxRaw === null || $maxRaw === '') ? null : to_int($maxRaw);
        if ($maxRaw !== null && $maxRaw !== '' && ($maxQty === null || $maxQty < 1 || $maxQty > MAX_QTY_LIMIT)) {
            return 'El máximo por compra de "' . $label . '" debe ser un número entre 1 y ' . MAX_QTY_LIMIT . '.';
        }
        if (($tiers || $maxQty !== null) && !has_price_tiers_column()) {
            return 'Falta preparar la base de datos: aplica database/2026-12-28_novedades_y_precio_por_mayor.sql en phpMyAdmin.';
        }
        $ids[$vid] = true;
        $variants[] = ['id' => $vid, 'label' => $label, 'price' => $price, 'regularPrice' => $regular, 'priceTiers' => $tiers, 'maxQty' => $maxQty];
    }

    $rawSlots = isset($r['aromaSlots']) && is_array($r['aromaSlots']) ? $r['aromaSlots'] : [];
    $slots = [];
    foreach ($rawSlots as $slot) {
        $slot = clean($slot, 40);
        if ($slot !== '') {
            $slots[] = $slot;
        }
    }
    if (count($slots) > MAX_AROMA_SLOTS) {
        return 'Máximo ' . MAX_AROMA_SLOTS . ' componentes con aroma por pack.';
    }
    if (count($slots) > 0 && !has_aroma_slots_column()) {
        return 'Falta preparar la base de datos: aplica database/2026-12-16_aromas_por_pack.sql en phpMyAdmin.';
    }

    return [
        'id'            => $id,
        'name'          => $name,
        'description'   => $description,
        'category'      => $category,
        'image'         => $image,
        'variants'      => $variants,
        // Los packs eligen aromas solo por componente (aroma_slots); nunca un aroma suelto.
        'aromaRequired' => ($r['aromaRequired'] ?? false) === true && count($slots) === 0 && $category !== 'packs',
        'aromaSlots'    => $slots,
        'inStock'       => ($r['inStock'] ?? false) === true,
        'active'        => ($r['active'] ?? true) !== false,
        'sortOrder'     => $sortOrder,
    ];
}

/** @return array|string grupos normalizados o mensaje de error */
function parse_aroma_groups($raw)
{
    if (!is_array($raw) || count($raw) === 0 || count($raw) > 20) {
        return 'Lista de aromas no válida.';
    }
    $seen = [];
    $groups = [];
    foreach ($raw as $g) {
        $g = is_array($g) ? $g : [];
        $label = clean($g['label'] ?? null, 40);
        if ($label === '') {
            return 'Cada grupo de aromas necesita un nombre.';
        }
        $aromas = [];
        foreach (isset($g['aromas']) && is_array($g['aromas']) ? $g['aromas'] : [] as $a) {
            $name = clean($a, 50);
            if ($name === '') {
                continue;
            }
            $key = mb_strtolower($name, 'UTF-8');
            if (isset($seen[$key])) {
                return 'El aroma "' . $name . '" está repetido.';
            }
            $seen[$key] = true;
            $aromas[] = $name;
        }
        if (count($aromas) > 0) {
            $groups[] = ['label' => $label, 'aromas' => $aromas];
        }
    }
    if (count($seen) === 0) {
        return 'Debe existir al menos un aroma.';
    }
    if (count($seen) > 200) {
        return 'Máximo 200 aromas.';
    }
    return $groups;
}

function product_exists(string $id): bool
{
    $st = db()->prepare('SELECT 1 FROM products WHERE id = ?');
    $st->execute([$id]);
    return (bool)$st->fetchColumn();
}

/** URL de la imagen del producto; false si el producto no existe. @return string|null|false */
function product_image_url(string $id)
{
    $st = db()->prepare('SELECT image_url FROM products WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    return $row === false ? false : $row['image_url'];
}

/** ¿La imagen la usa algún producto (distinto de $exceptProductId) algún curso, pack o servicio? */
function image_in_use(string $url, string $exceptProductId = ''): bool
{
    $st = db()->prepare('SELECT COUNT(*) FROM products WHERE image_url = ? AND id <> ?');
    $st->execute([$url, $exceptProductId]);
    if ((int)$st->fetchColumn() > 0) {
        return true;
    }
    $st = db()->prepare('SELECT COUNT(*) FROM cursos WHERE image_url = ?');
    $st->execute([$url]);
    if ((int)$st->fetchColumn() > 0) {
        return true;
    }
    if (services_table_exists()) {
        $st = db()->prepare('SELECT COUNT(*) FROM servicios WHERE image_url = ?');
        $st->execute([$url]);
        if ((int)$st->fetchColumn() > 0) {
            return true;
        }
    }
    if (hero_table_exists()) {
        $st = db()->prepare('SELECT COUNT(*) FROM portada WHERE image_url = ?');
        $st->execute([$url]);
        if ((int)$st->fetchColumn() > 0) {
            return true;
        }
    }
    if (news_table_exists()) {
        $st = db()->prepare('SELECT COUNT(*) FROM novedades WHERE image_url = ?');
        $st->execute([$url]);
        if ((int)$st->fetchColumn() > 0) {
            return true;
        }
    }
    try {
        $st = db()->prepare('SELECT COUNT(*) FROM vitrina_packs WHERE ? IN (image_main, image_2, image_3, image_4)');
        $st->execute([$url]);
        return (int)$st->fetchColumn() > 0;
    } catch (PDOException $e) {
        return false; // tabla de la vitrina aún no creada
    }
}

/** Inserta o reemplaza un producto y sus formatos en una transacción. */
function save_product(array $p, bool $isNew): void
{
    $pdo = db();
    $now = now_sql();
    $pdo->beginTransaction();
    try {
        if ($isNew) {
            $st = $pdo->prepare(
                'INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $st->execute([$p['id'], $p['name'], $p['description'], $p['category'], $p['image'], (int)$p['aromaRequired'], (int)$p['inStock'], (int)$p['active'], $p['sortOrder'], $now, $now]);
        } else {
            $st = $pdo->prepare(
                'UPDATE products SET name = ?, description = ?, category = ?, image_url = ?, aroma_required = ?, in_stock = ?,
                   active = ?, sort_order = ?, updated_at = ? WHERE id = ?'
            );
            $st->execute([$p['name'], $p['description'], $p['category'], $p['image'], (int)$p['aromaRequired'], (int)$p['inStock'], (int)$p['active'], $p['sortOrder'], $now, $p['id']]);
        }
        if (has_aroma_slots_column()) {
            $pdo->prepare('UPDATE products SET aroma_slots = ? WHERE id = ?')->execute([
                $p['aromaSlots'] ? json_encode($p['aromaSlots'], JSON_UNESCAPED_UNICODE) : null,
                $p['id'],
            ]);
        }
        $pdo->prepare('DELETE FROM product_variants WHERE product_id = ?')->execute([$p['id']]);
        $ins = $pdo->prepare('INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
        foreach ($p['variants'] as $i => $v) {
            $ins->execute([$p['id'], $v['id'], $v['label'], $v['price'], $v['regularPrice'], $i]);
        }
        if (has_price_tiers_column()) {
            $upd = $pdo->prepare('UPDATE product_variants SET price_tiers = ?, max_qty = ? WHERE product_id = ? AND id = ?');
            foreach ($p['variants'] as $v) {
                $upd->execute([$v['priceTiers'] ? json_encode($v['priceTiers']) : null, $v['maxQty'], $p['id'], $v['id']]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function delete_product(string $id): void
{
    // Los formatos se borran en cascada (FOREIGN KEY ... ON DELETE CASCADE).
    db()->prepare('DELETE FROM products WHERE id = ?')->execute([$id]);
}

function replace_aromas(array $groups): void
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $pdo->exec('DELETE FROM aromas');
        $ins = $pdo->prepare('INSERT INTO aromas (name, group_name, sort_order) VALUES (?, ?, ?)');
        $order = 0;
        foreach ($groups as $g) {
            foreach ($g['aromas'] as $a) {
                $order += 10;
                $ins->execute([$a, $g['label'], $order]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}
