/**
 * API de la intranet (requiere sesión de administrador):
 *   GET    /api/admin/catalog              productos (incluye inactivos) y aromas
 *   POST   /api/admin/products             crea producto
 *   PUT    /api/admin/products/:id         actualiza producto
 *   DELETE /api/admin/products/:id         elimina producto (y su imagen subida)
 *   PUT    /api/admin/aromas               reemplaza la lista de aromas
 *   POST   /api/admin/images               sube una imagen (cuerpo binario, Content-Type image/*)
 *   DELETE /api/admin/images?url=/media/…  borra una imagen subida que no se usó
 */
import {
  deleteProduct,
  getImageUrl,
  isImageInUse,
  loadCatalog,
  parseAromaGroups,
  parseProduct,
  productExists,
  replaceAromas,
  saveProduct,
} from './catalog-repo';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, createImageStore, matchesSignature } from './image-store';
import { json, readJson, type Env } from './http';

export async function handleAdmin(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/api\/admin/, '');
  const method = request.method;
  const store = createImageStore(env);

  if (path === '/catalog' && method === 'GET') {
    return json(await loadCatalog(env.DB, { includeInactive: true }));
  }

  if (path === '/products' && method === 'POST') {
    const parsed = parseProduct(await readJson(request));
    if (typeof parsed === 'string') return json({ error: parsed }, 400);
    if (await productExists(env.DB, parsed.id)) return json({ error: 'Ya existe un producto con ese identificador.' }, 409);
    await saveProduct(env.DB, parsed, true);
    return json(parsed, 201);
  }

  const productMatch = path.match(/^\/products\/([a-z0-9-]{1,60})$/);
  if (productMatch && method === 'PUT') {
    const id = productMatch[1];
    const parsed = parseProduct(await readJson(request));
    if (typeof parsed === 'string') return json({ error: parsed }, 400);
    if (parsed.id !== id) return json({ error: 'No se puede cambiar el identificador de un producto.' }, 400);
    const previousImage = await getImageUrl(env.DB, id);
    if (previousImage === undefined) return json({ error: 'Producto no encontrado.' }, 404);
    await saveProduct(env.DB, parsed, false);
    // Si se reemplazó una imagen subida y ya nadie la usa, se borra del almacenamiento.
    if (previousImage && previousImage !== parsed.image && !(await isImageInUse(env.DB, previousImage))) {
      await store.delete(previousImage);
    }
    return json(parsed);
  }

  if (productMatch && method === 'DELETE') {
    const id = productMatch[1];
    const image = await getImageUrl(env.DB, id);
    if (image === undefined) return json({ error: 'Producto no encontrado.' }, 404);
    await deleteProduct(env.DB, id);
    if (image && !(await isImageInUse(env.DB, image))) await store.delete(image);
    return json({ ok: true });
  }

  if (path === '/aromas' && method === 'PUT') {
    const groups = parseAromaGroups(await readJson(request));
    if (typeof groups === 'string') return json({ error: groups }, 400);
    await replaceAromas(env.DB, groups);
    return json({ aromaGroups: groups });
  }

  if (path === '/images' && method === 'POST') {
    const contentType = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_TYPES[contentType]) return json({ error: 'Formato no permitido. Usa JPG, PNG, WebP o AVIF.' }, 415);
    const length = Number(request.headers.get('Content-Length') ?? 0);
    if (length > MAX_IMAGE_BYTES) return json({ error: 'La imagen supera los 5 MB.' }, 413);
    const data = await request.arrayBuffer();
    if (data.byteLength === 0 || data.byteLength > MAX_IMAGE_BYTES) return json({ error: 'La imagen está vacía o supera los 5 MB.' }, 413);
    if (!matchesSignature(data, contentType)) return json({ error: 'El archivo no es una imagen válida.' }, 415);
    const imageUrl = await store.put(data, contentType);
    return json({ url: imageUrl }, 201);
  }

  if (path === '/images' && method === 'DELETE') {
    const imageUrl = url.searchParams.get('url') ?? '';
    if (!store.owns(imageUrl)) return json({ error: 'Imagen no válida.' }, 400);
    if (await isImageInUse(env.DB, imageUrl)) return json({ error: 'La imagen está en uso por un producto.' }, 409);
    await store.delete(imageUrl);
    return json({ ok: true });
  }

  return json({ error: 'Ruta no encontrada.' }, 404);
}
