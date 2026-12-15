import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { AromaGroup, Catalog, Category, Product } from '../data/catalog';

export type CatalogStatus = 'loading' | 'ready' | 'error';

/**
 * Catálogo público (productos activos y aromas) obtenido de GET /api/catalog.
 * En el prerender (servidor) queda en 'loading' y la tienda muestra tarjetas de carga;
 * en el navegador se pide al iniciar.
 */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly status = signal<CatalogStatus>('loading');
  readonly products = signal<Product[]>([]);
  readonly aromaGroups = signal<AromaGroup[]>([]);
  readonly aromas = computed(() => this.aromaGroups().flatMap((g) => g.aromas));
  /** Categoría elegida en la tienda (compartida para que otras secciones, como Packs, la cambien). */
  readonly shopFilter = signal<Category | 'todos'>('todos');

  constructor() {
    if (this.isBrowser) void this.load();
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error(String(res.status));
      this.set((await res.json()) as Catalog);
    } catch {
      this.status.set('error');
    }
  }

  /** Carga un catálogo directamente (usado en tests). */
  set(catalog: Catalog): void {
    this.products.set(catalog.products);
    this.aromaGroups.set(catalog.aromaGroups);
    this.status.set('ready');
  }

  find(productId: string): Product | undefined {
    return this.products().find((p) => p.id === productId);
  }
}
