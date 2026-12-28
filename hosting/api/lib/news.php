<?php
/**
 * Novedades: promociones y noticias del popup que se abre al entrar a la página.
 *   GET /api/news                       vigentes, en orden ({ news: [...] })
 * Intranet (ver admin.php):
 *   GET    /api/admin/news              todas, con su estado (visible, programada, vencida u oculta)
 *   POST   /api/admin/news              crea una (queda al final)
 *   PUT    /api/admin/news/orden        reordena: { ids: [3, 1, 2] }
 *   PUT    /api/admin/news/{id}         guarda
 *   DELETE /api/admin/news/{id}         elimina (y su foto si nadie más la usa)
 *
 * Tabla: `novedades` (migración 2026-12-28_novedades_y_precio_por_mayor.sql). Sin ella no hay popup.
 * Las fechas son días completos en hora de Chile.
 */

declare(strict_types=1);

/** Novedades visibles o programadas a la vez (las mismas de MAX_ACTIVE_NEWS en src/app/data/news.ts). */
const MAX_ACTIVE_NEWS = 5;
const MAX_NEWS = 100;
const NEWS_KINDS = ['promocion', 'noticia'];
const NEWS_BUTTONS = ['ninguno', 'producto', 'seccion', 'whatsapp'];
/** Secciones de la página a las que puede llevar el botón (NEWS_SECTIONS en src/app/data/news.ts). */
const NEWS_SECTIONS = ['tienda', 'ofertas', 'packs', 'cursos', 'servicios'];

function news_table_exists(): bool
{
    return (bool)db()->query("SHOW TABLES LIKE 'novedades'")->fetchColumn();
}

function news_rows(): array
{
    return db()->query('SELECT * FROM novedades ORDER BY sort_order, id')->fetchAll();
}

function news_row(int $id): ?array
{
    $st = db()->prepare('SELECT * FROM novedades WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

function news_status(array $row): string
{
    $today = substr(chile_now(), 0, 10);
    if (!$row['active']) {
        return 'oculta';
    }
    if ($row['ends_on'] !== null && $row['ends_on'] < $today) {
        return 'vencida';
    }
    return $row['starts_on'] !== null && $row['starts_on'] > $today ? 'programada' : 'visible';
}

function news_shape(array $row): array
{
    return [
        'id'           => (int)$row['id'],
        'kind'         => (string)$row['kind'],
        'title'        => (string)$row['title'],
        'description'  => (string)$row['description'],
        'image'        => $row['image_url'] ?: null,
        'buttonType'   => (string)$row['button_type'],
        'buttonText'   => (string)$row['button_text'],
        'buttonTarget' => (string)$row['button_target'],
    ];
}

function news_admin_shape(array $row): array
{
    return news_shape($row) + [
        'startsOn' => $row['starts_on'],
        'endsOn'   => $row['ends_on'],
        'active'   => (bool)$row['active'],
        'status'   => news_status($row),
    ];
}

function news_public(): Response
{
    if (!news_table_exists()) {
        return json_out(['news' => []]);
    }
    $visible = array_values(array_filter(news_rows(), static fn($r) => news_status($r) === 'visible'));
    $products = db()->query('SELECT id FROM products WHERE active = 1')->fetchAll(PDO::FETCH_COLUMN);
    return json_out(['news' => array_map(static function (array $row) use ($products): array {
        $n = news_shape($row);
        // El producto se ocultó o eliminó después: la novedad sigue, sin botón.
        if ($n['buttonType'] === 'producto' && !in_array($n['buttonTarget'], $products, true)) {
            $n['buttonType'] = 'ninguno';
        }
        // Huella del contenido: si cambia, el popup se vuelve a mostrar a quien ya lo vio hoy.
        return $n + ['version' => substr(md5((string)json_encode($n)), 0, 10)];
    }, array_slice($visible, 0, MAX_ACTIVE_NEWS))]);
}

/** Fecha AAAA-MM-DD; null si viene vacía, false si no es válida. @return string|null|false */
function parse_day($value)
{
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_string($value) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $m)) {
        return false;
    }
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && (int)$m[1] >= 2000 ? $value : false;
}

/** Valida los datos enviados por la intranet. Devuelve la fila o un mensaje de error. @return array|string */
function parse_news($raw)
{
    if (!is_array($raw)) {
        return 'Datos no válidos.';
    }
    $kind = (string)($raw['kind'] ?? '');
    if (!in_array($kind, NEWS_KINDS, true)) {
        return 'Elige si es una promoción o una noticia.';
    }
    $title = clean($raw['title'] ?? null, 100);
    if (mb_strlen($title) < 3) {
        return 'Escribe el título (3 a 100 caracteres).';
    }
    $image = parse_pack_image($raw['image'] ?? null);
    if ($image === '') {
        return 'La URL de la imagen no es válida.';
    }
    $type = (string)($raw['buttonType'] ?? '');
    if (!in_array($type, NEWS_BUTTONS, true)) {
        return 'Elige a dónde lleva el botón.';
    }
    $text = $type === 'ninguno' ? '' : clean($raw['buttonText'] ?? null, 40);
    if ($type !== 'ninguno' && $text === '') {
        return 'Escribe el texto del botón.';
    }
    $target = in_array($type, ['producto', 'seccion'], true) ? clean($raw['buttonTarget'] ?? null, 60) : '';
    if ($type === 'producto' && !product_exists($target)) {
        return 'Elige el producto al que lleva el botón.';
    }
    if ($type === 'seccion' && !in_array($target, NEWS_SECTIONS, true)) {
        return 'Elige la sección a la que lleva el botón.';
    }
    $starts = parse_day($raw['startsOn'] ?? null);
    $ends = parse_day($raw['endsOn'] ?? null);
    if ($starts === false || $ends === false) {
        return 'Revisa las fechas.';
    }
    if ($starts !== null && $ends !== null && $ends < $starts) {
        return 'La fecha "Hasta" no puede ser anterior a "Desde".';
    }
    return [
        'kind'          => $kind,
        'title'         => $title,
        'description'   => clean_text($raw['description'] ?? null, 500),
        'image_url'     => $image,
        'button_type'   => $type,
        'button_text'   => $text,
        'button_target' => $target,
        'starts_on'     => $starts,
        'ends_on'       => $ends,
        'active'        => !empty($raw['active']) ? 1 : 0,
    ];
}

/** ¿Guardar esta fila superaría el máximo de novedades visibles o programadas? */
function news_limit_error(array $n, ?int $id): ?string
{
    $counts = static fn(array $r): bool => in_array(news_status($r), ['visible', 'programada'], true);
    if (!$counts($n)) {
        return null;
    }
    $others = array_filter(news_rows(), static fn($r) => (int)$r['id'] !== $id && $counts($r));
    return count($others) >= MAX_ACTIVE_NEWS
        ? 'Ya hay ' . MAX_ACTIVE_NEWS . ' novedades visibles o programadas. Oculta una, o guarda esta como oculta.'
        : null;
}

/** Rutas /api/admin/news... */
function admin_news(string $sub, string $method): Response
{
    if (!news_table_exists()) {
        return json_out(['error' => 'Falta crear la tabla de novedades: aplica database/2026-12-28_novedades_y_precio_por_mayor.sql en phpMyAdmin.'], 503);
    }
    $list = static fn(): Response => json_out(['news' => array_map('news_admin_shape', news_rows())]);

    if ($sub === '/news' && $method === 'GET') {
        return $list();
    }
    if ($sub === '/news' && $method === 'POST') {
        $n = parse_news(read_json());
        $error = is_string($n) ? $n : news_limit_error($n, null);
        if ($error === null && count(news_rows()) >= MAX_NEWS) {
            $error = 'Máximo ' . MAX_NEWS . ' novedades guardadas. Elimina las que ya no uses.';
        }
        if ($error !== null) {
            return json_out(['error' => $error], 400);
        }
        $now = now_sql();
        $next = (int)db()->query('SELECT COALESCE(MAX(sort_order), 0) + 10 FROM novedades')->fetchColumn();
        db()->prepare(
            'INSERT INTO novedades (' . implode(', ', array_keys($n)) . ', sort_order, created_at, updated_at)
             VALUES (' . str_repeat('?, ', count($n)) . '?, ?, ?)'
        )->execute(array_merge(array_values($n), [$next, $now, $now]));
        return json_out(news_admin_shape(news_row((int)db()->lastInsertId())), 201);
    }

    if ($sub === '/news/orden' && $method === 'PUT') {
        $body = read_json();
        $ids = is_array($body['ids'] ?? null) ? array_map('to_int', array_values($body['ids'])) : [];
        $sorted = $ids;
        sort($sorted);
        $expected = array_map(static fn($r) => (int)$r['id'], news_rows());
        sort($expected);
        if ($sorted !== $expected) {
            return json_out(['error' => 'La lista de novedades cambió. Recarga la página e intenta de nuevo.'], 409);
        }
        $st = db()->prepare('UPDATE novedades SET sort_order = ? WHERE id = ?');
        foreach ($ids as $i => $id) {
            $st->execute([($i + 1) * 10, $id]);
        }
        return $list();
    }

    if (!preg_match('#^/news/(\d{1,9})$#', $sub, $m)) {
        return json_out(['error' => 'Ruta no encontrada.'], 404);
    }
    $id = (int)$m[1];
    $before = news_row($id);
    if (!$before) {
        return json_out(['error' => 'Esa novedad ya no existe. Recarga la página.'], 404);
    }
    if ($method === 'DELETE') {
        db()->prepare('DELETE FROM novedades WHERE id = ?')->execute([$id]);
        packs_cleanup_images([$before['image_url']]);
        return json_out(['ok' => true]);
    }
    if ($method !== 'PUT') {
        return json_out(['error' => 'Método no permitido.'], 405);
    }
    $n = parse_news(read_json());
    $error = is_string($n) ? $n : news_limit_error($n, $id);
    if ($error !== null) {
        return json_out(['error' => $error], 400);
    }
    db()->prepare('UPDATE novedades SET ' . implode(' = ?, ', array_keys($n)) . ' = ?, updated_at = ? WHERE id = ?')
        ->execute(array_merge(array_values($n), [now_sql(), $id]));
    if ($before['image_url'] !== $n['image_url']) {
        packs_cleanup_images([$before['image_url']]);
    }
    return json_out(news_admin_shape(news_row($id)));
}
