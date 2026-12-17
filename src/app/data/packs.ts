/** Pack de la sección Packs tal como lo entrega GET /api/packs (solo los visibles, en orden). */
export interface PackShowcase {
  id: number;
  title: string;
  description: string;
  /** CLP; null = no se muestra precio. */
  price: number | null;
  /** Nota junto al precio, ej: "desde", "por pack". */
  priceNote: string;
  /** Producto de la tienda que se agrega al carro; null = el botón solo lleva a la tienda. */
  productId: string | null;
  mainImage: string;
  /** Imágenes secundarias (0 a 3, sin vacíos). Sin ninguna, no se muestra carrusel. */
  images: string[];
}

/** Pack en la intranet (GET/POST /api/admin/packs, PUT /api/admin/packs/{id}). */
export interface PackShowcaseAdmin {
  /** null = pack nuevo, aún sin guardar. */
  id: number | null;
  title: string;
  description: string;
  price: number | null;
  priceNote: string;
  /** Producto de la tienda que se agrega al carro (null = ninguno). */
  productId: string | null;
  mainImage: string | null;
  /** Siempre 3 posiciones; null = vacía. */
  images: (string | null)[];
  active: boolean;
  sortOrder?: number;
  updatedAt?: string | null;
}

/** Lista de packs de la intranet. canManage = false si falta la migración de varios packs. */
export interface PackListAdmin {
  packs: PackShowcaseAdmin[];
  canManage: boolean;
}
