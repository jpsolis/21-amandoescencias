/**
 * Almacenamiento de imágenes de productos.
 *
 * Hoy usa Cloudflare R2. Las imágenes se publican en la misma página bajo /media/<clave>.
 * Para migrar a otro hosting más adelante basta con escribir otra clase que implemente
 * ImageStore (por ejemplo subiendo por API/FTP y devolviendo una URL https://...) y
 * devolverla en createImageStore(). El resto del sistema solo guarda la URL que retorna put().
 */
import type { Env } from './http';

export interface StoredImage {
  body: ReadableStream;
  contentType: string;
  etag: string;
  size: number;
}

export interface ImageStore {
  /** Guarda la imagen y devuelve la URL pública que se guardará en el producto. */
  put(data: ArrayBuffer, contentType: string): Promise<string>;
  /** Lee una imagen por su clave (solo para almacenes servidos por este Worker). */
  get(key: string): Promise<StoredImage | null>;
  /** Borra la imagen si la URL pertenece a este almacén; ignora otras (ej. /img/ estáticas). */
  delete(url: string): Promise<void>;
  /** Indica si la URL fue generada por este almacén. */
  owns(url: string): boolean;
}

export const MEDIA_PREFIX = '/media/';

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/avif': 'avif',
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

class R2ImageStore implements ImageStore {
  constructor(private readonly bucket: R2Bucket) {}

  async put(data: ArrayBuffer, contentType: string): Promise<string> {
    const key = `products/${crypto.randomUUID()}.${ALLOWED_IMAGE_TYPES[contentType]}`;
    await this.bucket.put(key, data, { httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' } });
    return MEDIA_PREFIX + key;
  }

  async get(key: string): Promise<StoredImage | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      body: obj.body,
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
      etag: obj.httpEtag,
      size: obj.size,
    };
  }

  async delete(url: string): Promise<void> {
    if (this.owns(url)) await this.bucket.delete(url.slice(MEDIA_PREFIX.length));
  }

  owns(url: string): boolean {
    return url.startsWith(MEDIA_PREFIX + 'products/');
  }
}

export function createImageStore(env: Env): ImageStore {
  return new R2ImageStore(env.IMAGES);
}

/** Verifica que los primeros bytes correspondan realmente al tipo declarado. */
export function matchesSignature(data: ArrayBuffer, contentType: string): boolean {
  const b = new Uint8Array(data.slice(0, 16));
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  switch (contentType) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return b[0] === 0x89 && ascii(1, 4) === 'PNG';
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case 'image/avif':
      return ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12));
    default:
      return false;
  }
}
