import { ChangeDetectionStrategy, Component, afterNextRender, computed, signal } from '@angular/core';
import { Icon } from './icon';
import { BUSINESS, SERVICES, whatsappLink, type Service } from '../data/site.data';
import type { ServiceItem } from '../data/services';

/** Tarjetas de productos y servicios, administradas desde la intranet. */
@Component({
  selector: 'app-services',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './services.html',
  styleUrl: './services.css',
})
export class Services {
  private readonly items = signal<(Service | ServiceItem)[]>(SERVICES);
  protected readonly services = computed(() =>
    this.items().map((s) => ({
      ...s,
      link: whatsappLink(`Hola, vi su página web y quisiera tener más información sobre: ${s.title}.`),
    })),
  );
  protected readonly catalogUrl = BUSINESS.catalogUrl;

  constructor() {
    afterNextRender(() => void this.load());
  }

  /** Si la API falla o aún no tiene la tabla (null), quedan las tarjetas iniciales. */
  private async load(): Promise<void> {
    try {
      const res = await fetch('/api/services');
      if (!res.ok) return;
      const { services } = (await res.json()) as { services: ServiceItem[] | null };
      if (services) this.items.set(services);
    } catch {
      // Sin conexión: se mantienen las tarjetas iniciales.
    }
  }
}
