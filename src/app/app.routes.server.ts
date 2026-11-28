import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // La landing se prerenderiza (HTML listo para buscadores).
  { path: '', renderMode: RenderMode.Prerender },
  // La intranet se renderiza solo en el navegador (requiere sesión y no debe indexarse).
  { path: '**', renderMode: RenderMode.Client },
];
