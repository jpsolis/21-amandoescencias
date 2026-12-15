import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { PackShowcase } from '../data/packs';

/**
 * Vitrina de Packs (GET /api/packs). La usan la sección Packs, la barra de navegación y el
 * menú: si está oculta (null) no se muestran ni la sección ni sus enlaces.
 * En el prerender queda en null; en el navegador se pide al iniciar.
 */
@Injectable({ providedIn: 'root' })
export class PacksService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly pack = signal<PackShowcase | null>(null);

  constructor() {
    if (this.isBrowser) void this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await fetch('/api/packs');
      if (!res.ok) throw new Error(String(res.status));
      this.pack.set(((await res.json()) as { pack: PackShowcase | null }).pack);
    } catch {
      this.pack.set(null); // sin vitrina: la página sigue funcionando igual
    }
  }
}
