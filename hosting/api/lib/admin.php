<?php
/**
 * API de la intranet (requiere sesión):
 *   GET    /api/admin/catalog              productos (incluye ocultos) y aromas
 *   POST   /api/admin/products             crea producto
 *   PUT    /api/admin/products/{id}        actualiza producto
 *   DELETE /api/admin/products/{id}        elimina producto (y su imagen subida)
 *   PUT    /api/admin/aromas               reemplaza la lista de aromas
 *   POST   /api/admin/images               sube imagen (cuerpo binario, Content-Type image/*)
 *   DELETE /api/admin/images?url=/uploads/productos/...   borra una imagen no usada
 *   /api/admin/events...                    cursos e inscritos (ver events.php)
 *   GET /api/admin/orders · PUT /api/admin/orders/{id}/despacho   pedidos (ver orders.php)
 *   PUT    /api/admin/password             cambia la contraseña de la intranet (ver auth.php)
 *   GET    /api/admin/manual               PDF del manual de usuario
 *   GET|POST /api/admin/packs · PUT /api/admin/packs/orden · PUT|DELETE /api/admin/packs/{id}   packs (ver packs.php)
 *   GET|POST /api/admin/services · PUT /api/admin/services/orden · PUT|DELETE /api/admin/services/{id}   servicios (ver services.php)
 *   GET|PUT /api/admin/hero                portada de la página (ver hero.php)
 *   GET|POST /api/admin/news · PUT /api/admin/news/orden · PUT|DELETE /api/admin/news/{id}   novedades (ver news.php)
 */

declare(strict_types=1);

/**
 * Manual de usuario. scripts/build-hosting.mjs lo copia a api/lib/manual.pdf, carpeta que no se puede
 * abrir desde la web: solo se entrega con sesión. En desarrollo se usa el original de docs/.
 */
function admin_manual(): Response
{
    foreach ([__DIR__ . '/manual.pdf', dirname(__DIR__, 3) . '/docs/Manual de usuario - Amando Esencias.pdf'] as $file) {
        if (is_file($file)) {
            $r = new Response(null);
            $r->pdf = $file;
            return $r;
        }
    }
    return json_out(['error' => 'El manual no está disponible. Avisa a soporte.'], 404);
}

function handle_admin(string $path, string $method): Response
{
    $sub = substr($path, strlen('/api/admin'));

    if (starts_with($sub, '/events')) {
        $res = admin_events($sub, $method);
        if ($res !== null) {
            return $res;
        }
    }

    if (starts_with($sub, '/orders')) {
        return admin_orders($sub, $method) ?? json_out(['error' => 'Ruta no encontrada.'], 404);
    }

    if ($sub === '/packs' || strpos($sub, '/packs/') === 0) {
        return admin_packs($sub, $method) ?? json_out(['error' => 'Ruta no encontrada.'], 404);
    }

    if ($sub === '/services' || starts_with($sub, '/services/')) {
        return admin_services($sub, $method);
    }

    if ($sub === '/news' || starts_with($sub, '/news/')) {
        return admin_news($sub, $method);
    }

    if ($sub === '/hero') {
        return admin_hero($method);
    }

    if ($sub === '/password' && $method === 'PUT') {
        return admin_change_password();
    }

    if ($sub === '/manual' && $method === 'GET') {
        return admin_manual();
    }

    if ($sub === '/catalog' && $method === 'GET') {
        return json_out(load_catalog(true));
    }

    if ($sub === '/products' && $method === 'POST') {
        $p = parse_product(read_json());
        if (is_string($p)) {
            return json_out(['error' => $p], 400);
        }
        if (product_exists($p['id'])) {
            return json_out(['error' => 'Ya existe un producto con ese identificador.'], 409);
        }
        save_product($p, true);
        return json_out($p, 201);
    }

    if (preg_match('#^/products/([a-z0-9-]{1,60})$#', $sub, $m)) {
        $id = $m[1];
        if ($method === 'PUT') {
            $p = parse_product(read_json());
            if (is_string($p)) {
                return json_out(['error' => $p], 400);
            }
            if ($p['id'] !== $id) {
                return json_out(['error' => 'No se puede cambiar el identificador de un producto.'], 400);
            }
            $previous = product_image_url($id);
            if ($previous === false) {
                return json_out(['error' => 'Producto no encontrado.'], 404);
            }
            save_product($p, false);
            // Si se reemplazó una imagen subida y ya nadie la usa, se borra del hosting.
            if ($previous && $previous !== $p['image'] && !image_in_use($previous)) {
                image_delete($previous);
            }
            return json_out($p);
        }
        if ($method === 'DELETE') {
            $image = product_image_url($id);
            if ($image === false) {
                return json_out(['error' => 'Producto no encontrado.'], 404);
            }
            delete_product($id);
            if ($image && !image_in_use($image)) {
                image_delete($image);
            }
            return json_out(['ok' => true]);
        }
    }

    if ($sub === '/aromas' && $method === 'PUT') {
        $groups = parse_aroma_groups(read_json());
        if (is_string($groups)) {
            return json_out(['error' => $groups], 400);
        }
        replace_aromas($groups);
        return json_out(['aromaGroups' => $groups]);
    }

    if ($sub === '/images' && $method === 'POST') {
        $contentType = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        if (!isset(ALLOWED_IMAGE_TYPES[$contentType])) {
            return json_out(['error' => 'Formato no permitido. Usa JPG, PNG, WebP o AVIF.'], 415);
        }
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_IMAGE_BYTES) {
            return json_out(['error' => 'La imagen supera los 5 MB.'], 413);
        }
        $data = file_get_contents('php://input', false, null, 0, MAX_IMAGE_BYTES + 1);
        if ($data === false || $data === '' || strlen($data) > MAX_IMAGE_BYTES) {
            return json_out(['error' => 'La imagen está vacía o supera los 5 MB.'], 413);
        }
        if (!image_signature_ok($data, $contentType)) {
            return json_out(['error' => 'El archivo no es una imagen válida.'], 415);
        }
        return json_out(['url' => image_put($data, $contentType)], 201);
    }

    if ($sub === '/images' && $method === 'DELETE') {
        $url = (string)($_GET['url'] ?? '');
        if (!image_owned($url)) {
            return json_out(['error' => 'Imagen no válida.'], 400);
        }
        if (image_in_use($url)) {
            return json_out(['error' => 'La imagen está en uso por un producto, un curso, un servicio, la portada, una novedad o la vitrina de Packs.'], 409);
        }
        image_delete($url);
        return json_out(['ok' => true]);
    }

    return json_out(['error' => 'Ruta no encontrada.'], 404);
}
