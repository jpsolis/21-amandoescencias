import { ChangeDetectionStrategy, Component, type OnInit, inject, signal } from '@angular/core';
import { Icon } from '../../components/icon';
import type { ServiceItem } from '../../data/services';
import { AdminApi, ApiError } from '../admin-api.service';
import { ServiceEditor } from './service-editor';

/** Mantenedor de Servicios: tarjetas de "Productos y servicios" (tabla servicios). */
@Component({
  selector: 'app-service-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ServiceEditor],
  templateUrl: './service-manager.html',
  styleUrl: '../image-manager/packs-manager.css',
  styles: `.live { min-height: var(--space-4); margin: var(--space-3) 0; }`,
})
export class ServiceManager implements OnInit {
  private readonly api = inject(AdminApi);

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly services = signal<ServiceItem[]>([]);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected readonly moving = signal(false);
  /** Servicio en edición: undefined = cerrado, null = nuevo. */
  protected readonly editing = signal<ServiceItem | null | undefined>(undefined);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.services.set(await this.api.getServices());
      this.status.set('ready');
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudieron cargar los servicios.');
      this.status.set('error');
    }
  }

  protected onSaved({ service, isNew }: { service: ServiceItem; isNew: boolean }): void {
    this.services.update((list) => (isNew ? [...list, service] : list.map((s) => (s.id === service.id ? service : s))));
    this.flash(`"${service.title}" ${isNew ? 'creado' : 'guardado'} (${service.active ? 'visible' : 'oculto'} en la página).`);
  }

  protected onDeleted(id: number): void {
    const title = this.services().find((s) => s.id === id)?.title ?? 'Servicio';
    this.services.update((list) => list.filter((s) => s.id !== id));
    this.flash(`"${title}" eliminado.`);
  }

  /** Sube o baja un servicio en la lista y guarda el nuevo orden. */
  protected async move(index: number, direction: -1 | 1): Promise<void> {
    const before = this.services();
    const target = index + direction;
    if (target < 0 || target >= before.length) return;
    const list = [...before];
    [list[index], list[target]] = [list[target], list[index]];
    this.services.set(list);
    this.moving.set(true);
    this.error.set('');
    try {
      this.services.set(await this.api.reorderServices(list.map((s) => s.id)));
    } catch (err) {
      this.services.set(before);
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo cambiar el orden.');
    } finally {
      this.moving.set(false);
    }
  }

  private flash(text: string): void {
    this.error.set('');
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 5000);
  }
}
