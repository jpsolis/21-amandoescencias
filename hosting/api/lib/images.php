<?php
/**
 * Imágenes de productos guardadas en el hosting, en /uploads/productos/.
 * La base de datos solo guarda la URL (ej: /uploads/productos/<uuid>.webp).
 */

declare(strict_types=1);

const UPLOADS_URL_PREFIX = '/uploads/productos/';
const MAX_IMAGE_BYTES = 5242880; // 5 MB
const ALLOWED_IMAGE_TYPES = [
    'image/webp' => 'webp',
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/avif' => 'avif',
];

function uploads_dir(): string
{
    // api/lib -> raíz del sitio -> uploads/productos
    return dirname(__DIR__, 2) . '/uploads/productos';
}

function image_owned(string $url): bool
{
    return (bool)preg_match('#^/uploads/productos/[0-9a-f-]{36}\.(webp|jpg|png|avif)$#', $url);
}

/** Guarda la imagen y devuelve su URL pública. */
function image_put(string $data, string $contentType): string
{
    $dir = uploads_dir();
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('No se pudo crear la carpeta de imágenes.');
    }
    $name = uuid_v4() . '.' . ALLOWED_IMAGE_TYPES[$contentType];
    if (file_put_contents($dir . '/' . $name, $data, LOCK_EX) === false) {
        throw new RuntimeException('No se pudo guardar la imagen.');
    }
    @chmod($dir . '/' . $name, 0644);
    return UPLOADS_URL_PREFIX . $name;
}

/** Borra la imagen si fue subida desde la intranet (ignora /img/ estáticas y URLs externas). */
function image_delete(string $url): void
{
    if (!image_owned($url)) {
        return;
    }
    $file = uploads_dir() . '/' . basename($url);
    if (is_file($file)) {
        @unlink($file);
    }
}

/** Verifica que los primeros bytes correspondan realmente al tipo declarado. */
function image_signature_ok(string $data, string $contentType): bool
{
    $b = substr($data, 0, 16);
    switch ($contentType) {
        case 'image/jpeg':
            return substr($b, 0, 3) === "\xFF\xD8\xFF";
        case 'image/png':
            return substr($b, 0, 4) === "\x89PNG";
        case 'image/webp':
            return substr($b, 0, 4) === 'RIFF' && substr($b, 8, 4) === 'WEBP';
        case 'image/avif':
            return substr($b, 4, 4) === 'ftyp' && in_array(substr($b, 8, 4), ['avif', 'avis'], true);
        default:
            return false;
    }
}
