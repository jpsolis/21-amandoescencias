/**
 * Contenido editable de la landing de Amando Esencias.
 * Fuentes: amandoesencias.cl e Instagram @amando_esencias (revisados en nov. 2026).
 */

export type IconName =
  | 'map-pin' | 'clock' | 'phone' | 'mail' | 'instagram' | 'globe'
  | 'arrow-right' | 'file-down' | 'shirt' | 'flask' | 'truck' | 'users'
  | 'quote' | 'external' | 'whatsapp' | 'leaf' | 'chevron-left' | 'chevron-right';

/** Mensajes de la barra de anuncio superior. */
export const ANNOUNCEMENTS = ['Envíos a todo Chile', 'Talleres de aromas', 'Venta por mayor y marca propia'];

export const BUSINESS = {
  name: 'Amando Esencias',
  tagline: 'Aromatización y armonía para tus espacios',
  description:
    'Home spray, difusores y perfumes para telas creados en Machalí, para que tu casa, tu auto o tu negocio tengan un aroma propio. Envíos a todo Chile.',
  whatsappNumber: '56942204126',
  whatsappDisplay: '+56 9 4220 4126',
  whatsappMessage: 'Hola, vi su página web y quisiera tener más información.',
  email: 'amandoesencias@gmail.com',
  instagramUrl: 'https://www.instagram.com/amando_esencias/',
  instagramHandle: '@amando_esencias',
  websiteUrl: 'https://amandoesencias.cl/',
  catalogUrl: 'https://amandoesencias.cl/wp-content/uploads/2025/11/Catalogo2025.pdf',
  location: 'Machalí, Región de O’Higgins, Chile',
  mapLinkUrl: 'https://www.google.com/maps/search/?api=1&query=Machal%C3%AD%2C%20O%27Higgins%2C%20Chile',
};

/** Arma un enlace wa.me con el mensaje ya escrito. */
export function whatsappLink(message: string = BUSINESS.whatsappMessage): string {
  return `https://wa.me/${BUSINESS.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

/** Horario de atención por WhatsApp (referencial: confirmar con el negocio). */
export const HOURS = [
  { days: 'Lunes a viernes', time: '10:00 – 19:00' },
  { days: 'Sábado', time: '10:00 – 14:00' },
  { days: 'Domingo', time: 'Cerrado' },
];

export interface Service {
  title: string;
  description: string;
  price: string;
  image?: string;
  icon?: IconName;
}

export const SERVICES: Service[] = [
  {
    title: 'Home Spray',
    description: 'Perfuma ambientes, cortinas y textiles al instante, en formatos de 250 y 500 ml.',
    price: 'Desde $9.990',
    image: '/img/home-spray.webp',
  },
  {
    title: 'Difusor de varillas',
    description: 'Aroma continuo y elegante para livings, dormitorios y recepciones.',
    price: 'Desde $13.990',
    image: '/img/difusor-varillas.webp',
  },
  {
    title: 'Difusor para auto',
    description: 'Tu fragancia favorita colgando del espejo, en cada viaje.',
    price: '$5.990',
    image: '/img/difusor-auto.webp',
  },
  {
    title: 'Packs de regalo',
    description: 'Combinaciones de home spray, difusor y aroma de auto listas para regalar.',
    price: 'Desde $24.900',
    image: '/img/packs.webp',
  },
  {
    title: 'Perfume para telas por mayor',
    description: 'Litros para tu emprendimiento o tu marca propia, con precio especial sobre 5 litros.',
    price: '$24.900 / litro',
    icon: 'shirt',
  },
  {
    title: 'Talleres olfativos',
    description: 'Experiencias guiadas para crear tus propias mezclas y llevarte tus productos.',
    price: 'Consulta fechas',
    icon: 'flask',
  },
];

export interface Testimonial {
  name: string;
  role: string;
  quote: string;
  source: string;
  url: string;
  kind: 'comment' | 'case';
}

/** Testimonios reales publicados en Instagram (no hay ficha de Google Maps del negocio). */
export const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Trini del Solar',
    role: 'Creadora de contenido · asistió al taller de aromas',
    quote:
      'Amé poder experimentar, mezclar distintas esencias y terminar creando aromas que se sintieran realmente míos. Me fui con mi home spray, difusor de varillas y aroma para el auto, pero también con una experiencia demasiado linda y diferente.',
    source: 'Publicación en Instagram · ago. 2026',
    url: 'https://www.instagram.com/p/DcriBOHxdDr/',
    kind: 'comment',
  },
  {
    name: 'Úrsula, San Antonio',
    role: 'Clienta mayorista · emprendedora',
    quote:
      'Va por su quinto pedido: esta vez encargó 10 litros de perfume para telas (Limón de Capri y Mango Tentación) para seguir haciendo crecer su propia marca.',
    source: 'Caso publicado por Amando Esencias · nov. 2026',
    url: 'https://www.instagram.com/p/Df3SVr0u5hT/',
    kind: 'case',
  },
  {
    name: 'Anita Villegas',
    role: 'Seguidora de Amando Esencias',
    quote: '¡Amo la mezcla de cítricos y dulces!',
    source: 'Comentario en Instagram · sept. 2026',
    url: 'https://www.instagram.com/p/DdSlDZHMkGq/',
    kind: 'comment',
  },
];

export interface Offer {
  name: string;
  contents: string;
  regularPrice: number;
  salePrice: number;
  image: string;
  inStock: boolean;
}

/**
 * Packs en oferta según amandoesencias.cl (precios y stock revisados el 27-11-2026).
 * Actualiza `inStock` y los precios cuando cambien en la tienda.
 */
export const OFFERS: Offer[] = [
  {
    name: 'Pack Aura Esencial',
    contents: 'Home spray, difusor de varillas y aroma para auto',
    regularPrice: 29970,
    salePrice: 25900,
    image: '/img/packs.webp',
    inStock: true,
  },
  {
    name: 'Pack Trío de aromas',
    contents: 'Tres home spray de 250 ml en aromas a elección',
    regularPrice: 29970,
    salePrice: 24900,
    image: '/img/pack-trio.webp',
    inStock: true,
  },
  {
    name: 'Pack Suspiro de Esencias',
    contents: 'Home spray, vela aromática y difusor de varillas',
    regularPrice: 31970,
    salePrice: 26900,
    image: '/img/pack-suspiro.webp',
    inStock: false,
  },
  {
    name: 'Pack Pasión Olfativa',
    contents: 'Home spray de 500 ml, vela aromática y difusor ámbar',
    regularPrice: 41970,
    salePrice: 35900,
    image: '/img/pack-pasion.webp',
    inStock: false,
  },
];
