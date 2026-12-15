/** Vitrina de Packs tal como la entrega GET /api/packs (solo si está visible). */
export interface PackShowcase {
  title: string;
  description: string;
  /** CLP; null = no se muestra precio. */
  price: number | null;
  /** Nota junto al precio, ej: "desde", "por pack". */
  priceNote: string;
  mainImage: string;
  /** Imágenes secundarias (hasta 3, sin vacíos). */
  images: string[];
}

/** Vitrina en la intranet (GET/PUT /api/admin/packs). */
export interface PackShowcaseAdmin {
  title: string;
  description: string;
  price: number | null;
  priceNote: string;
  mainImage: string | null;
  /** Siempre 3 posiciones; null = vacía. */
  images: (string | null)[];
  active: boolean;
  updatedAt?: string | null;
}
