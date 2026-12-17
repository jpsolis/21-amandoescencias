import { ChangeDetectionStrategy, Component, type OnInit, inject, input, output, signal } from '@angular/core';
import { Icon } from '../../components/icon';
import type { Product } from '../../data/catalog';
import type { PackShowcaseAdmin } from '../../data/packs';
import { AdminApi, ApiError } from '../admin-api.service';
import { PacksEditor } from './packs-editor';

/** Pestaña Packs: lista de packs (crear, editar, ordenar) y el editor de uno a la vez. */
@Component({
  selector: 'app-packs-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, PacksEditor],
  templateUrl: './packs-manager.html',
  styleUrl: './packs-manager.css',
})
export class PacksManager implements OnInit {
  private readonly api = inject(AdminApi);
  /** Mensaje para el aviso general del Administrador de imágenes. */
  readonly saved = output<string>();
  /** Productos de la tienda (para enlazar el que se compra). */
  readonly products = input<Product[]>([]);

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly packs = signal<PackShowcaseAdmin[]>([]);
  /** false si falta la migración de varios packs: solo se puede editar el existente. */
  protected readonly canManage = signal(true);
  /** Pack en edición (id null = nuevo); null = se muestra la lista. */
  protected readonly editing = signal<PackShowcaseAdmin | null>(null);
  protected readonly moving = signal(false);
  protected readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      const data = await this.api.getPacks();
      this.packs.set(data.packs);
      this.canManage.set(data.canManage);
      this.status.set('ready');
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudieron cargar los packs.');
      this.status.set('error');
    }
  }

  protected create(): void {
    this.error.set('');
    this.editing.set({
      id: null, title: '', description: '', price: null, priceNote: '', productId: null,
      mainImage: null, images: [null, null, null], active: true,
    });
  }

  protected edit(pack: PackShowcaseAdmin): void {
    this.error.set('');
    this.editing.set(pack);
  }

  /** Cómo se compra el pack desde la página. */
  protected saleLabel(p: PackShowcaseAdmin): string {
    if (p.productId) {
      return 'Se vende: ' + (this.products().find((x) => x.id === p.productId)?.name ?? 'producto eliminado');
    }
    return p.price !== null ? 'Agregar al carro' : 'Sin precio (solo enlace a la tienda)';
  }

  protected photoCount(p: PackShowcaseAdmin): number {
    return [p.mainImage, ...p.images].filter(Boolean).length;
  }

  protected onSaved(event: { pack: PackShowcaseAdmin; isNew: boolean }): void {
    const { pack, isNew } = event;
    this.packs.update((list) => (isNew ? [...list, pack] : list.map((p) => (p.id === pack.id ? pack : p))));
    this.editing.set(null);
    const where = pack.active ? 'visible en la página' : 'oculto en la página';
    this.saved.emit(`Pack "${pack.title || 'sin título'}" ${isNew ? 'creado' : 'guardado'} (${where}).`);
  }

  protected onDeleted(id: number): void {
    const title = this.packs().find((p) => p.id === id)?.title;
    this.packs.update((list) => list.filter((p) => p.id !== id));
    this.editing.set(null);
    this.saved.emit(`Pack "${title || 'sin título'}" eliminado.`);
  }

  /** Sube o baja un pack en la lista y guarda el nuevo orden. */
  protected async move(index: number, direction: -1 | 1): Promise<void> {
    const list = [...this.packs()];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const before = this.packs();
    this.packs.set(list);
    this.moving.set(true);
    this.error.set('');
    try {
      this.packs.set(await this.api.reorderPacks(list.map((p) => p.id as number)));
    } catch (err) {
      this.packs.set(before);
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo cambiar el orden.');
    } finally {
      this.moving.set(false);
    }
  }
}
