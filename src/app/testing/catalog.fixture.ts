import type { Catalog } from '../data/catalog';

/** Catálogo reducido para tests (mismos datos que el catálogo inicial en D1). */
export const CATALOG_FIXTURE: Catalog = {
  products: [
    {
      id: 'home-spray', name: 'Home Spray', category: 'hogar', description: 'Perfuma ambientes.', image: '/img/home-spray.webp',
      aromaRequired: true, inStock: true,
      variants: [{ id: '250', label: '250 ml', price: 9990 }, { id: '500', label: '500 ml', price: 16990 }],
    },
    {
      id: 'difusor-auto', name: 'Difusor para auto', category: 'auto-viaje', description: 'Para el auto.', image: '/img/difusor-auto.webp',
      aromaRequired: true, inStock: true, variants: [{ id: '8', label: '8 ml', price: 5990 }],
    },
    {
      id: 'vela-soja', name: 'Vela de soja', category: 'hogar', description: 'Vela.', image: '/img/velas.webp',
      aromaRequired: true, inStock: false, variants: [{ id: '100g', label: '100 g', price: 7990 }],
    },
    {
      id: 'pack-aura-esencial', name: 'Pack Aura Esencial', category: 'packs', description: 'Pack.', image: '/img/packs.webp',
      aromaRequired: false, inStock: true, variants: [{ id: 'pack', label: 'Pack', price: 25900, regularPrice: 29970 }],
    },
    {
      id: 'pack-trio-aromas', name: 'Pack Trío de aromas', category: 'packs', description: 'Pack.', image: '/img/pack-trio.webp',
      aromaRequired: false, aromaSlots: ['Home spray 250 ml', 'Home spray 250 ml', 'Vela'], inStock: true, variants: [{ id: 'pack', label: 'Pack', price: 24900, regularPrice: 29970 }],
    },
    {
      id: 'telas', name: 'Perfume para telas por mayor', category: 'refil-esencias', description: '', aromaRequired: true, inStock: true,
      variants: [{ id: '1l', label: '1 litro', price: 24900, maxQty: 10, priceTiers: [{ min: 5, price: 19900 }, { min: 10, price: 18500 }] }],
    },
    {
      id: 'oculto', name: 'Producto oculto', category: 'hogar', description: '', aromaRequired: false, inStock: true, active: false,
      variants: [{ id: 'u', label: 'Unidad', price: 1000 }],
    },
  ],
  aromaGroups: [
    { label: 'Florales', aromas: ['Lavanda', 'Peonías'] },
    { label: 'Frutales', aromas: ['Mango Tentación'] },
  ],
};
