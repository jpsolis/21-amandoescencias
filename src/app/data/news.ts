/** Promociones y noticias del popup de inicio (GET /api/news y /api/admin/news). */
export type NewsKind = 'promocion' | 'noticia';
export type NewsButton = 'ninguno' | 'producto' | 'seccion' | 'whatsapp';

export interface NewsItem {
  id: number;
  kind: NewsKind;
  title: string;
  description: string;
  image: string | null;
  buttonType: NewsButton;
  buttonText: string;
  /** Id del producto o de la sección, según buttonType. */
  buttonTarget: string;
  /** Solo en la página: huella del contenido, para volver a mostrar el popup si cambia. */
  version?: string;
}

/** Datos que la intranet envía al crear o editar. */
export interface NewsInput extends Omit<NewsItem, 'id' | 'version'> {
  /** Días completos en hora de Chile (AAAA-MM-DD); null = sin límite. */
  startsOn: string | null;
  endsOn: string | null;
  active: boolean;
}

export interface NewsAdmin extends NewsInput {
  id: number;
  status: 'visible' | 'programada' | 'vencida' | 'oculta';
}

export const NEWS_KIND_LABELS: Record<NewsKind, string> = { promocion: 'Promoción', noticia: 'Noticia' };

/** Igual que en hosting/api/lib/news.php. */
export const MAX_ACTIVE_NEWS = 5;
export const NEWS_SECTIONS: { id: string; label: string }[] = [
  { id: 'tienda', label: 'Tienda' },
  { id: 'ofertas', label: 'Ofertas' },
  { id: 'packs', label: 'Packs' },
  { id: 'cursos', label: 'Cursos' },
  { id: 'servicios', label: 'Productos y servicios' },
];
