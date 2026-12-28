/**
 * Tipos y reglas del catálogo, compartidos por la página (Angular) y el servidor (worker/).
 *
 * Los datos ya no están aquí: los productos, formatos y aromas se guardan en Cloudflare D1
 * y se editan desde la intranet (Administrador de imágenes). La tienda los obtiene en
 * GET /api/catalog y el servidor los usa para recalcular precios en cada compra.
 * No importar nada de Angular en este archivo.
 */

export type Category = 'hogar' | 'auto-viaje' | 'refil-esencias' | 'packs';

export interface Variant {
  id: string;
  label: string;
  price: number; // CLP
  regularPrice?: number | null; // precio normal si está en oferta
  /** Precio de cada unidad al llevar `min` o más, de menor a mayor cantidad. */
  priceTiers?: PriceTier[];
  /** Máximo por compra, sumando todos los aromas; sin definir, MAX_QTY_PER_LINE en cada línea. */
  maxQty?: number | null;
}

export interface PriceTier {
  min: number;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  description: string;
  image?: string | null;
  variants: Variant[];
  /** Si el cliente debe elegir aroma al agregar al carro. */
  aromaRequired: boolean;
  /**
   * Packs: componentes que llevan aroma (ej: ["Home spray 250 ml", "Vela aromática"]).
   * Si hay alguno, el cliente elige un aroma por componente y se ignora aromaRequired.
   */
  aromaSlots?: string[];
  /**
   * Pack de la sección Packs que se vende tal cual (id "vitrina-pack-{n}"): está en el catálogo para
   * el carro y el pago, pero la Tienda y las Ofertas no lo listan.
   */
  showcase?: boolean;
  inStock: boolean;
  /** Solo en la intranet: los inactivos no se muestran en la tienda. */
  active?: boolean;
  sortOrder?: number;
}

export interface AromaGroup {
  label: string;
  aromas: string[];
}

export interface Catalog {
  products: Product[];
  aromaGroups: AromaGroup[];
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'hogar', label: 'Para el hogar' },
  { id: 'auto-viaje', label: 'Auto y viaje' },
  { id: 'refil-esencias', label: 'Refill y esencias' },
  { id: 'packs', label: 'Packs' },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const MAX_QTY_PER_LINE = 20;
export const MAX_AROMA_SLOTS = 10;
export const MAX_PRICE_TIERS = 5;

/** Unidades que aún caben en una línea si las demás líneas del mismo formato ya suman `others`. */
export function roomFor(variant: Variant, others: number): number {
  return variant.maxQty == null ? MAX_QTY_PER_LINE : Math.max(0, variant.maxQty - others);
}

/** Precio de cada unidad al llevar `qty` en total de ese formato (igual que unit_price en catalog.php). */
export function unitPrice(variant: Variant, qty: number): number {
  return (variant.priceTiers ?? []).reduce((price, t) => (qty >= t.min ? t.price : price), variant.price);
}

/** Componentes con aroma del producto ([] si no es un pack con aromas a elección). */
export function aromaSlots(product: Pick<Product, 'aromaSlots'>): string[] {
  return product.aromaSlots ?? [];
}

/** Línea de carro tal como la envía el navegador (sin precios: el servidor los calcula). */
export interface CartLineInput {
  productId: string;
  variantId: string;
  aroma?: string | null;
  /** Packs: un aroma por componente, en el mismo orden que aromaSlots. */
  aromas?: string[] | null;
  qty: number;
}

export interface PricedLine {
  productId: string;
  variantId: string;
  aroma: string | null;
  aromas: { component: string; aroma: string }[] | null;
  qty: number;
  title: string;
  unitPrice: number;
  subtotal: number;
}

/**
 * Valida una línea contra el catálogo y devuelve su precio, o un mensaje de error.
 * tierQty: unidades del mismo formato en todo el carro (los distintos aromas suman).
 */
export function priceLine(line: CartLineInput, catalog: Catalog, tierQty = 0): PricedLine | string {
  const product = catalog.products.find((p) => p.id === line.productId && p.active !== false);
  if (!product) return 'Producto no encontrado.';
  if (!product.inStock) return `${product.name} está agotado.`;
  const variant = product.variants.find((v) => v.id === line.variantId);
  if (!variant) return `Formato no válido para ${product.name}.`;
  if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > (variant.maxQty ?? MAX_QTY_PER_LINE)) {
    return `Cantidad no válida para ${product.name}.`;
  }
  if (variant.maxQty != null && tierQty > variant.maxQty) {
    return `Puedes comprar hasta ${variant.maxQty} de ${product.name} por pedido, sumando todos los aromas.`;
  }
  const all = catalog.aromaGroups.flatMap((g) => g.aromas);
  const slots = aromaSlots(product);
  let aroma: string | null = null;
  let aromas: string[] | null = null;
  if (slots.length > 0) {
    const chosen = line.aromas;
    if (!Array.isArray(chosen) || chosen.length !== slots.length) return `Elige los aromas de ${product.name}.`;
    const bad = chosen.findIndex((a) => typeof a !== 'string' || !all.includes(a));
    if (bad >= 0) return `Elige un aroma para "${slots[bad]}" (n.º ${bad + 1}) en ${product.name}.`;
    aromas = [...chosen];
  } else if (product.aromaRequired) {
    if (!line.aroma || !all.includes(line.aroma)) return `Elige un aroma para ${product.name}.`;
    aroma = line.aroma;
  }
  const price = unitPrice(variant, Math.max(line.qty, tierQty));
  const picked = aromas;
  const detail = picked ? slots.map((s, i) => `${s}: ${picked[i]}`).join(', ') : null;
  let title = [product.name, variant.label !== 'Pack' ? variant.label : null, aroma, detail].filter(Boolean).join(' · ');
  if (title.length > 250) title = title.slice(0, 249) + '…';
  return {
    productId: product.id,
    variantId: variant.id,
    aroma,
    aromas: picked ? slots.map((component, i) => ({ component, aroma: picked[i] })) : null,
    qty: line.qty,
    title,
    unitPrice: price,
    subtotal: price * line.qty,
  };
}

export const REGIONS = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
  "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
  'Aysén', 'Magallanes',
];
