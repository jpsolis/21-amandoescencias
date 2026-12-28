/** Foto principal de la página y su cartelito (GET /api/hero y /api/admin/hero). */
export interface HeroData {
  /** null = foto original. */
  image: string | null;
  title: string;
  text: string;
}

export const HERO_IMAGE = '/img/hero.webp';

/** Portada original: se usa mientras no se guarde otra en la intranet. */
export const DEFAULT_HERO: HeroData = { image: null, title: 'Mango Tentación', text: 'Tropical, dulce y jugoso' };
