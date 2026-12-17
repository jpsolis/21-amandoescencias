import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { PackShowcase } from '../data/packs';

/**
 * Packs visibles de la sección Packs (GET /api/packs). La usan la sección, la barra de navegación
 * y el menú: si no hay ninguno visible no se muestran ni la sección ni sus enlaces.
 * En el prerender queda vacía; en el navegador se pide al iniciar.
 */
@Injectable({ providedIn: 'root' })
export class PacksService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly packs = signal<PackShowcase[]>([]);
  readonly hasPacks = computed(() => this.packs().length > 0);

  constructor() {
    if (this.isBrowser) void this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await fetch('/api/packs');
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { packs?: PackShowcase[] };
      this.packs.set(Array.isArray(data.packs) ? data.packs : []);
    } catch {
      this.packs.set([]); // sin packs: la página sigue funcionando igual
    }
  }
}
