/** Preparación de imágenes en el navegador antes de subirlas. */

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024; // archivo original
const MAX_SIDE = 1200; // px, lado más largo
const QUALITY = 0.85;

/**
 * Reduce la imagen a máximo 1200 px y la convierte a WebP (o JPEG si el navegador no
 * soporta WebP). Así las fotos de celular de varios MB quedan en ~100–300 KB.
 */
export async function prepareImage(file: File): Promise<Blob> {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new Error('Formato no permitido. Usa JPG, PNG, WebP o AVIF.');
  if (file.size > MAX_SOURCE_BYTES) throw new Error('La imagen supera los 20 MB.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('No se pudo leer la imagen. Prueba con otro archivo.');
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite procesar imágenes.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));
  const webp = await toBlob('image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await toBlob('image/jpeg');
  if (!jpeg) throw new Error('No se pudo procesar la imagen.');
  return jpeg;
}

/** "250 ml" -> "250-ml"; "Pack Trío" -> "pack-trio". */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Devuelve un slug que no esté en `taken` agregando -2, -3, ... */
export function uniqueSlug(base: string, taken: Iterable<string>, fallback = 'item'): string {
  const used = new Set(taken);
  const root = slugify(base) || fallback;
  let candidate = root;
  for (let i = 2; used.has(candidate); i++) candidate = `${root}-${i}`;
  return candidate;
}
