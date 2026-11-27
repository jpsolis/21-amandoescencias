/**
 * Catálogo de productos (fuente: Catálogo de aromas 2025 de amandoesencias.cl, revisado el 27-11-2026).
 *
 * IMPORTANTE: este archivo lo usan tanto la página (Angular) como el servidor de pagos
 * (worker/index.ts). El servidor recalcula los precios desde aquí, así que el cliente
 * no puede alterar los montos. No importar nada de Angular en este archivo.
 */

export type Category = 'hogar' | 'auto-viaje' | 'refil-esencias' | 'packs';

export interface Variant {
  id: string;
  label: string;
  price: number; // CLP
  regularPrice?: number; // precio normal si está en oferta
}

export interface Product {
  id: string;
  name: string;
  category: Category;
  description: string;
  image?: string;
  variants: Variant[];
  /** Si el cliente debe elegir aroma al agregar al carro. */
  aromaRequired: boolean;
  inStock: boolean;
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'hogar', label: 'Para el hogar' },
  { id: 'auto-viaje', label: 'Auto y viaje' },
  { id: 'refil-esencias', label: 'Refil y esencias' },
  { id: 'packs', label: 'Packs' },
];

export const AROMA_GROUPS: { label: string; aromas: string[] }[] = [
  { label: 'Cítricos y frescos', aromas: ['Limón de Capri', 'Lima & Verbena', 'Lima & Coco', 'Pepino & Melón', 'Eucalipto', 'Aqua Marine'] },
  { label: 'Frutales', aromas: ['Mango Tentación', 'Frambuesa & Pimienta Rosa', 'Frutos Rojos', 'Tutti Frutti', 'Maracuyá', 'Açaí', 'Cherry'] },
  { label: 'Florales', aromas: ['Base de Rosas', 'Peonías', 'Lavanda', 'Lavanda & Tilo', 'Anthropology', 'Vida Bella'] },
  {
    label: 'Dulces',
    aromas: ['Vainilla & Coco', 'Almendras', 'Vainilla & Canela', 'Naranja Canela', 'Vainilla, Canela & Chocolate', 'Chocolate Menta', 'Galletas', 'Chicle'],
  },
];

export const AROMAS: string[] = AROMA_GROUPS.flatMap((g) => g.aromas);

export const PRODUCTS: Product[] = [
  // Para el hogar
  {
    id: 'home-spray',
    name: 'Home Spray',
    category: 'hogar',
    description: 'Perfuma ambientes, cortinas y textiles al instante.',
    image: '/img/home-spray.webp',
    variants: [
      { id: '250', label: '250 ml', price: 9990 },
      { id: '500', label: '500 ml', price: 16990 },
    ],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'difusor-ambiental',
    name: 'Difusor de varillas',
    category: 'hogar',
    description: 'Aroma continuo y elegante para livings, dormitorios y recepciones.',
    image: '/img/difusor-varillas.webp',
    variants: [
      { id: '100', label: '100 ml', price: 13990 },
      { id: '150', label: '150 ml', price: 16990 },
    ],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'vela-soja',
    name: 'Vela de soja',
    category: 'hogar',
    description: 'Vela aromática de cera de soja de 100 g.',
    image: '/img/velas.webp',
    variants: [{ id: '100g', label: '100 g', price: 7990 }],
    aromaRequired: true,
    inStock: false,
  },
  {
    id: 'difusor-inteligente',
    name: 'Difusor inteligente',
    category: 'hogar',
    description: 'Difusor de 140 ml para aromatizar espacios amplios de forma continua.',
    variants: [{ id: '140', label: '140 ml', price: 55990 }],
    aromaRequired: false,
    inStock: true,
  },
  {
    id: 'pet-spray',
    name: 'Pet Spray',
    category: 'hogar',
    description: 'Spray de 250 ml pensado para los espacios de tus mascotas.',
    variants: [{ id: '250', label: '250 ml', price: 9990 }],
    aromaRequired: false,
    inStock: true,
  },
  // Auto y viaje
  {
    id: 'difusor-auto',
    name: 'Difusor para auto',
    category: 'auto-viaje',
    description: 'Tu fragancia favorita colgando del espejo, en cada viaje.',
    image: '/img/difusor-auto.webp',
    variants: [{ id: '8', label: '8 ml', price: 5990 }],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'difusor-spray-20',
    name: 'Difusor spray de bolsillo',
    category: 'auto-viaje',
    description: 'Formato de 20 ml para la cartera, la oficina o el auto.',
    variants: [{ id: '20', label: '20 ml', price: 2490 }],
    aromaRequired: true,
    inStock: true,
  },
  // Refil y esencias
  {
    id: 'refil-home-spray',
    name: 'Refil Home Spray',
    category: 'refil-esencias',
    description: 'Recarga tu home spray y reutiliza tu envase.',
    variants: [
      { id: '250', label: '250 ml', price: 8990 },
      { id: '500', label: '500 ml', price: 14990 },
    ],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'refil-difusor',
    name: 'Refil difusor ambiental',
    category: 'refil-esencias',
    description: 'Recarga de 150 ml para tu difusor de varillas.',
    variants: [{ id: '150', label: '150 ml', price: 14990 }],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'esencia-gotario',
    name: 'Esencia gotario',
    category: 'refil-esencias',
    description: 'Esencia concentrada de 20 ml con gotario.',
    variants: [{ id: '20', label: '20 ml', price: 7990 }],
    aromaRequired: true,
    inStock: true,
  },
  {
    id: 'esencia-litro',
    name: 'Esencia para difusor',
    category: 'refil-esencias',
    description: 'Un litro de esencia para difusor: ideal para negocios o recargas frecuentes.',
    variants: [{ id: '1l', label: '1 litro', price: 49990 }],
    aromaRequired: true,
    inStock: true,
  },
  // Packs (aromas a elección se indican en "Comentarios" del pedido)
  {
    id: 'pack-aura-esencial',
    name: 'Pack Aura Esencial',
    category: 'packs',
    description: 'Home spray, difusor de varillas y aroma para auto.',
    image: '/img/packs.webp',
    variants: [{ id: 'pack', label: 'Pack', price: 25900, regularPrice: 29970 }],
    aromaRequired: false,
    inStock: true,
  },
  {
    id: 'pack-trio-aromas',
    name: 'Pack Trío de aromas',
    category: 'packs',
    description: 'Tres home spray de 250 ml en aromas a elección.',
    image: '/img/pack-trio.webp',
    variants: [{ id: 'pack', label: 'Pack', price: 24900, regularPrice: 29970 }],
    aromaRequired: false,
    inStock: true,
  },
  {
    id: 'pack-suspiro-esencias',
    name: 'Pack Suspiro de Esencias',
    category: 'packs',
    description: 'Home spray, vela aromática y difusor de varillas.',
    image: '/img/pack-suspiro.webp',
    variants: [{ id: 'pack', label: 'Pack', price: 26900, regularPrice: 31970 }],
    aromaRequired: false,
    inStock: false,
  },
  {
    id: 'pack-pasion-olfativa',
    name: 'Pack Pasión Olfativa',
    category: 'packs',
    description: 'Home spray de 500 ml, vela aromática y difusor ámbar.',
    image: '/img/pack-pasion.webp',
    variants: [{ id: 'pack', label: 'Pack', price: 35900, regularPrice: 41970 }],
    aromaRequired: false,
    inStock: false,
  },
];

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
export function priceLine(line: CartLineInput): PricedLine | string {
  const product = PRODUCTS.find((p) => p.id === line.productId);
  if (!product) return 'Producto no encontrado.';
  if (!product.inStock) return `${product.name} está agotado.`;
  const variant = product.variants.find((v) => v.id === line.variantId);
  if (!variant) return `Formato no válido para ${product.name}.`;
  if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY_PER_LINE) {
    return `Cantidad no válida para ${product.name}.`;
  }
  let aroma: string | null = null;
  if (product.aromaRequired) {
    if (!line.aroma || !AROMAS.includes(line.aroma)) return `Elige un aroma para ${product.name}.`;
    aroma = line.aroma;
  }
  const title = [product.name, variant.label !== 'Pack' ? variant.label : null, aroma]
    .filter(Boolean)
    .join(' · ');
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
