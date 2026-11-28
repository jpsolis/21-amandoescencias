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
  { id: 'refil-esencias', label: 'Refil y esencias' },
  { id: 'packs', label: 'Packs' },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);

export const MAX_QTY_PER_LINE = 20;

/** Línea de carro tal como la envía el navegador (sin precios: el servidor los calcula). */
export interface CartLineInput {
  productId: string;
  variantId: string;
  aroma?: string | null;
  qty: number;
}

export interface PricedLine {
  productId: string;
  variantId: string;
  aroma: string | null;
  qty: number;
  title: string;
  unitPrice: number;
  subtotal: number;
}

/** Valida una línea contra el catálogo y devuelve su precio, o un mensaje de error. */
export function priceLine(line: CartLineInput, catalog: Catalog): PricedLine | string {
  const product = catalog.products.find((p) => p.id === line.productId && p.active !== false);
  if (!product) return 'Producto no encontrado.';
  if (!product.inStock) return `${product.name} está agotado.`;
  const variant = product.variants.find((v) => v.id === line.variantId);
  if (!variant) return `Formato no válido para ${product.name}.`;
  if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
    return `Cantidad no válida para ${product.name}.`;
  }
  let aroma: string | null = null;
  if (product.aromaRequired) {
    const aromas = catalog.aromaGroups.flatMap((g) => g.aromas);
    if (!line.aroma || !aromas.includes(line.aroma)) return `Elige un aroma para ${product.name}.`;
    aroma = line.aroma;
  }
  const title = [product.name, variant.label !== 'Pack' ? variant.label : null, aroma].filter(Boolean).join(' · ');
  return {
    productId: product.id,
    variantId: variant.id,
    aroma,
    qty: line.qty,
    title,
    unitPrice: variant.price,
    subtotal: variant.price * line.qty,
  };
}

export const REGIONS = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana de Santiago',
  "Libertador General Bernardo O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos',
  'Aysén', 'Magallanes',
];
