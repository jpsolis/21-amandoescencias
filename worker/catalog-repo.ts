/** Lectura y escritura del catálogo en Cloudflare D1. */
import { CATEGORY_IDS, type AromaGroup, type Catalog, type Category, type Product } from '../src/app/data/catalog';
import { clean } from './http';

interface ProductRow {
  id: string;
  name: string;
  description: string;
  category: Category;
  image_url: string | null;
  aroma_required: number;
  in_stock: number;
  active: number;
  sort_order: number;
}

interface VariantRow {
  product_id: string;
  id: string;
  label: string;
  price: number;
  regular_price: number | null;
}

interface AromaRow {
  name: string;
  group_name: string;
}

export async function loadCatalog(db: D1Database, opts: { includeInactive?: boolean } = {}): Promise<Catalog> {
  const where = opts.includeInactive ? '' : 'WHERE active = 1';
  const [products, variants, aromas] = await db.batch([
    db.prepare(`SELECT * FROM products ${where} ORDER BY sort_order, name`),
    db.prepare('SELECT product_id, id, label, price, regular_price FROM product_variants ORDER BY product_id, sort_order'),
    db.prepare('SELECT name, group_name FROM aromas ORDER BY sort_order, name'),
  ]);

  const byProduct = new Map<string, VariantRow[]>();
  for (const v of variants.results as unknown as VariantRow[]) {
    byProduct.set(v.product_id, [...(byProduct.get(v.product_id) ?? []), v]);
  }

  const groups: AromaGroup[] = [];
  for (const a of aromas.results as unknown as AromaRow[]) {
    const g = groups.find((x) => x.label === a.group_name);
    if (g) g.aromas.push(a.name);
    else groups.push({ label: a.group_name, aromas: [a.name] });
  }

  return {
    products: (products.results as unknown as ProductRow[]).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      image: p.image_url,
      aromaRequired: p.aroma_required === 1,
      inStock: p.in_stock === 1,
      active: p.active === 1,
      sortOrder: p.sort_order,
      variants: (byProduct.get(p.id) ?? []).map((v) => ({
        id: v.id,
        label: v.label,
        price: v.price,
        regularPrice: v.regular_price,
      })),
    })),
    aromaGroups: groups,
  };
}

export async function getImageUrl(db: D1Database, productId: string): Promise<string | null | undefined> {
  const row = await db.prepare('SELECT image_url FROM products WHERE id = ?').bind(productId).first<{ image_url: string | null }>();
  return row ? row.image_url : undefined;
}

export async function isImageInUse(db: D1Database, url: string, exceptProductId?: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM products WHERE image_url = ? AND id != ?')
    .bind(url, exceptProductId ?? '')
    .first<{ n: number }>();
  return (row?.n ?? 0) > 0;
}

/** Inserta o reemplaza un producto y todos sus formatos en una sola transacción. */
export async function saveProduct(db: D1Database, p: Product, isNew: boolean): Promise<void> {
  const now = new Date().toISOString();
  const statements = [
    isNew
      ? db
          .prepare(
            `INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(p.id, p.name, p.description, p.category, p.image ?? null, +p.aromaRequired, +p.inStock, +(p.active ?? true), p.sortOrder ?? 0, now, now)
      : db
          .prepare(
            `UPDATE products SET name = ?, description = ?, category = ?, image_url = ?, aroma_required = ?, in_stock = ?,
               active = ?, sort_order = ?, updated_at = ? WHERE id = ?`,
          )
          .bind(p.name, p.description, p.category, p.image ?? null, +p.aromaRequired, +p.inStock, +(p.active ?? true), p.sortOrder ?? 0, now, p.id),
    db.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(p.id),
    ...p.variants.map((v, i) =>
      db
        .prepare('INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(p.id, v.id, v.label, v.price, v.regularPrice ?? null, i),
    ),
  ];
  await db.batch(statements);
}

export async function productExists(db: D1Database, id: string): Promise<boolean> {
  return (await db.prepare('SELECT 1 FROM products WHERE id = ?').bind(id).first()) !== null;
}

export async function deleteProduct(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(id),
    db.prepare('DELETE FROM products WHERE id = ?').bind(id),
  ]);
}

export async function replaceAromas(db: D1Database, groups: AromaGroup[]): Promise<void> {
  let order = 0;
  await db.batch([
    db.prepare('DELETE FROM aromas'),
    ...groups.flatMap((g) =>
      g.aromas.map((a) => db.prepare('INSERT INTO aromas (name, group_name, sort_order) VALUES (?, ?, ?)').bind(a, g.label, (order += 10))),
    ),
  ]);
}

// ---------------------------------------------------------------- validación (intranet)

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_PRICE = 10_000_000;

/** Valida y normaliza un producto enviado desde la intranet. Devuelve el producto o un mensaje de error. */
export function parseProduct(raw: unknown): Product | string {
  const r = (raw ?? {}) as Record<string, unknown>;
  const id = clean(r['id'], 60);
  if (!SLUG.test(id)) return 'El identificador solo puede tener minúsculas, números y guiones.';
  const name = clean(r['name'], 80);
  if (name.length < 2) return 'Ingresa el título del producto.';
  const description = clean(r['description'], 300);
  const category = clean(r['category'], 30) as Category;
  if (!CATEGORY_IDS.includes(category)) return 'Elige una categoría válida.';
  const image = clean(r['image'], 300) || null;
  if (image && !/^(\/img\/|\/media\/|https:\/\/)[^\s"'<>]+$/.test(image)) return 'La URL de la imagen no es válida.';
  const sortOrder = Number(r['sortOrder'] ?? 0);
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100_000) return 'El orden debe ser un número entero.';

  const rawVariants = Array.isArray(r['variants']) ? (r['variants'] as Record<string, unknown>[]) : [];
  if (rawVariants.length === 0) return 'Agrega al menos un formato con su precio.';
  if (rawVariants.length > 10) return 'Máximo 10 formatos por producto.';
  const variants = [];
  const ids = new Set<string>();
  for (const v of rawVariants) {
    const vid = clean(v?.['id'], 30);
    const label = clean(v?.['label'], 40);
    const price = Number(v?.['price']);
    const regular = v?.['regularPrice'] == null || v?.['regularPrice'] === '' ? null : Number(v['regularPrice']);
    if (!SLUG.test(vid) || ids.has(vid)) return `El código del formato "${label || vid}" no es válido o está repetido.`;
    if (!label) return 'Cada formato necesita un nombre (ej: 250 ml).';
    if (!Number.isInteger(price) || price < 1 || price > MAX_PRICE) return `El precio de "${label}" debe ser un entero entre 1 y ${MAX_PRICE}.`;
    if (regular !== null && (!Number.isInteger(regular) || regular <= price || regular > MAX_PRICE)) {
      return `El precio normal de "${label}" debe ser mayor que el precio de venta.`;
    }
    ids.add(vid);
    variants.push({ id: vid, label, price, regularPrice: regular });
  }

  return {
    id,
    name,
    description,
    category,
    image,
    variants,
    aromaRequired: r['aromaRequired'] === true,
    inStock: r['inStock'] === true,
    active: r['active'] !== false,
    sortOrder,
  };
}

export function parseAromaGroups(raw: unknown): AromaGroup[] | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 20) return 'Lista de aromas no válida.';
  const seen = new Set<string>();
  const groups: AromaGroup[] = [];
  for (const g of raw as Record<string, unknown>[]) {
    const label = clean(g?.['label'], 40);
    if (!label) return 'Cada grupo de aromas necesita un nombre.';
    const aromas: string[] = [];
    for (const a of Array.isArray(g?.['aromas']) ? (g['aromas'] as unknown[]) : []) {
      const name = clean(a, 50);
      if (!name) continue;
      if (seen.has(name.toLowerCase())) return `El aroma "${name}" está repetido.`;
      seen.add(name.toLowerCase());
      aromas.push(name);
    }
    if (aromas.length > 0) groups.push({ label, aromas });
  }
  if (seen.size === 0) return 'Debe existir al menos un aroma.';
  if (seen.size > 200) return 'Máximo 200 aromas.';
  return groups;
}
