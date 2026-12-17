import { ChangeDetectionStrategy, Component, computed, inject, signal, type OnInit } from '@angular/core';
import { Icon } from '../../components/icon';
import { CATEGORIES, type AromaGroup, type Category, type Product } from '../../data/catalog';
import { clp } from '../../cart/cart.service';
import { AdminApi, ApiError } from '../admin-api.service';
import { AromaEditor } from './aroma-editor';
import { ProductEditor } from './product-editor';
import { PacksManager } from './packs-manager';

type Tab = 'productos' | 'aromas' | 'packs';

/** Administrador de imágenes: todos los productos de la tienda con su imagen y atributos. */
@Component({
  selector: 'app-image-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ProductEditor, AromaEditor, PacksManager],
  templateUrl: './image-manager.html',
  styleUrl: './image-manager.css',
})
export class ImageManager implements OnInit {
  private readonly api = inject(AdminApi);

  protected readonly categories = CATEGORIES;
  protected readonly tab = signal<Tab>('productos');
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly products = signal<Product[]>([]);
  protected readonly aromaGroups = signal<AromaGroup[]>([]);
  protected readonly search = signal('');
  protected readonly category = signal<Category | 'todas'>('todas');
  protected readonly notice = signal('');

  /** Producto en edición: undefined = cerrado, null = nuevo. */
  protected readonly editing = signal<Product | null | undefined>(undefined);

  protected readonly takenIds = computed(() => this.products().map((p) => p.id));
  protected readonly nextOrder = computed(() => Math.max(0, ...this.products().map((p) => p.sortOrder ?? 0)) + 10);
  protected readonly aromaCount = computed(() => this.aromaGroups().reduce((n, g) => n + g.aromas.length, 0));

  protected readonly filtered = computed(() => {
    const q = normalize(this.search());
    const cat = this.category();
    return this.products().filter(
      (p) => (cat === 'todas' || p.category === cat) && (!q || normalize(`${p.name} ${p.description} ${p.id}`).includes(q)),
    );
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      const catalog = await this.api.getCatalog();
      this.products.set(catalog.products);
      this.aromaGroups.set(catalog.aromaGroups);
      this.status.set('ready');
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudo cargar el catálogo.');
      this.status.set('error');
    }
  }

  protected categoryLabel(id: Category): string {
    return CATEGORIES.find((c) => c.id === id)?.label ?? id;
  }

  protected priceRange(p: Product): string {
    const prices = p.variants.map((v) => v.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max ? clp.format(min) : `${clp.format(min)} – ${clp.format(max)}`;
  }

  protected formats(p: Product): string {
    return p.variants.map((v) => v.label).join(' · ');
  }

  protected onSaved(event: { product: Product; isNew: boolean }): void {
    this.flash(event.isNew ? `"${event.product.name}" creado.` : `"${event.product.name}" guardado.`);
    void this.load();
  }

  protected onDeleted(id: string): void {
    const name = this.products().find((p) => p.id === id)?.name ?? 'Producto';
    this.flash(`"${name}" eliminado.`);
    void this.load();
  }

  protected onAromasSaved(groups: AromaGroup[]): void {
    this.aromaGroups.set(groups);
  }

  protected onPacksSaved(message: string): void {
    this.flash(message);
  }

  private flash(text: string): void {
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 5000);
  }
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
