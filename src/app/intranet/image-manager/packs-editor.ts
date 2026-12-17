import { ChangeDetectionStrategy, Component, type OnDestroy, type OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icon } from '../../components/icon';
import { aromaSlots, type Product } from '../../data/catalog';
import type { PackShowcaseAdmin } from '../../data/packs';
import { clp } from '../../cart/cart.service';
import { AdminApi, ApiError } from '../admin-api.service';
import { ACCEPTED_TYPES, prepareImage } from './image-utils';

interface Slot {
  label: string;
  help: string;
}

/** 0 = imagen principal; 1..3 = imágenes secundarias (carrusel). */
const SLOTS: Slot[] = [
  { label: 'Imagen principal', help: 'Obligatoria para mostrar el pack. Se ve en grande.' },
  { label: 'Imagen secundaria 1', help: 'Carrusel. Opcional.' },
  { label: 'Imagen secundaria 2', help: 'Carrusel. Opcional.' },
  { label: 'Imagen secundaria 3', help: 'Carrusel. Opcional.' },
];

/** Edita (o crea) un pack de la sección Packs: imagen principal, 3 secundarias, textos, precio y visibilidad. */
@Component({
  selector: 'app-packs-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './packs-editor.html',
  styleUrls: ['./product-editor.css', './packs-editor.css'],
})
export class PacksEditor implements OnInit, OnDestroy {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);

  /** Pack a editar; con id null es uno nuevo. */
  readonly pack = input.required<PackShowcaseAdmin>();
  /** Se puede eliminar (requiere la migración de varios packs). */
  readonly canDelete = input(true);
  /** Productos de la tienda, para enlazar el que se agrega al carro. */
  readonly products = input<Product[]>([]);
  readonly saved = output<{ pack: PackShowcaseAdmin; isNew: boolean }>();
  readonly deleted = output<number>();
  readonly closed = output<void>();

  protected readonly slots = SLOTS;
  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly isNew = computed(() => this.pack().id === null);
  protected readonly confirmDelete = signal(false);
  protected readonly deleting = signal(false);
  /** URLs de las 4 imágenes (null = vacía). */
  protected readonly images = signal<(string | null)[]>([null, null, null, null]);
  protected readonly uploadingSlot = signal<number | null>(null);
  protected readonly dragSlot = signal<number | null>(null);
  protected readonly imageError = signal<{ slot: number; text: string } | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly submitted = signal(false);
  protected readonly updatedAt = signal<string | null>(null);
  /** Productos para el selector: primero los de categoría Packs. */
  protected readonly packProducts = computed(() => this.products().filter((p) => p.category === 'packs'));
  protected readonly otherProducts = computed(() => this.products().filter((p) => p.category !== 'packs'));
  /** Resumen del producto enlazado (o aviso si ya no existe). */
  protected readonly linked = computed(() => {
    const id = this.productId();
    if (!id) return null;
    const p = this.products().find((x) => x.id === id);
    if (!p) return { missing: true as const, id };
    const v = p.variants[0];
    const slots = aromaSlots(p).length;
    const notes: string[] = [];
    if (p.active === false) notes.push('oculto en la tienda');
    if (!p.inStock) notes.push('agotado');
    if (p.variants.length > 1) notes.push('tiene varios formatos: el botón llevará a la tienda');
    else if (p.aromaRequired && slots === 0) notes.push('pide un aroma: el botón llevará a la tienda');
    return {
      missing: false as const,
      price: v ? clp.format(v.price) : '',
      aromas: slots > 0 ? `${slots} aroma${slots === 1 ? '' : 's'} a elección` : '',
      notes,
    };
  });
  protected readonly secondaryCount = computed(() => this.images().slice(1).filter(Boolean).length);

  /** Producto enlazado (espejo del control productId, para los computed). */
  protected readonly productId = signal('');

  /** Imágenes subidas en esta edición y aún no guardadas: se borran si no se usan. */
  private uploaded: string[] = [];

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.minLength(3), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(1000)],
    price: [null as number | null, [Validators.min(0), Validators.max(10_000_000), Validators.pattern(/^\d+$/)]],
    priceNote: ['', Validators.maxLength(100)],
    productId: [''],
    active: [false],
  });

  ngOnInit(): void {
    this.fill(this.pack());
    this.form.controls.productId.valueChanges.subscribe((v) => this.productId.set(v));
    // Sin la migración de varios packs no existe la columna del producto enlazado.
    if (!this.canDelete()) this.form.controls.productId.disable();
  }

  ngOnDestroy(): void {
    void this.cleanupUploads();
  }

  private fill(p: PackShowcaseAdmin): void {
    this.form.reset({
      title: p.title,
      description: p.description,
      price: p.price,
      priceNote: p.priceNote,
      productId: p.productId ?? '',
      active: p.active,
    });
    this.productId.set(p.productId ?? '');
    this.images.set([p.mainImage, p.images[0] ?? null, p.images[1] ?? null, p.images[2] ?? null]);
    this.updatedAt.set(p.updatedAt ?? null);
    this.submitted.set(false);
  }

  // ------------------------------------------------------------ imágenes

  protected onFileInput(slot: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.upload(slot, file);
  }

  protected onDrop(slot: number, event: DragEvent): void {
    event.preventDefault();
    this.dragSlot.set(null);
    const file = event.dataTransfer?.files?.[0];
    if (file) void this.upload(slot, file);
  }

  protected onDragOver(slot: number, event: DragEvent): void {
    event.preventDefault();
    this.dragSlot.set(slot);
  }

  protected removeImage(slot: number): void {
    this.images.update((list) => list.map((u, i) => (i === slot ? null : u)));
  }

  /** Mueve una imagen secundaria hacia la izquierda o derecha en el carrusel. */
  protected move(slot: number, direction: -1 | 1): void {
    const target = slot + direction;
    if (slot < 1 || target < 1 || target > 3) return;
    this.images.update((list) => {
      const next = [...list];
      [next[slot], next[target]] = [next[target], next[slot]];
      return next;
    });
  }

  /** Convierte una imagen secundaria en la principal (intercambian lugares). */
  protected makeMain(slot: number): void {
    if (slot < 1) return;
    this.images.update((list) => {
      const next = [...list];
      [next[0], next[slot]] = [next[slot], next[0]];
      return next;
    });
  }

  private async upload(slot: number, file: File): Promise<void> {
    this.imageError.set(null);
    this.uploadingSlot.set(slot);
    try {
      const url = await this.api.uploadImage(await prepareImage(file));
      this.uploaded.push(url);
      this.images.update((list) => list.map((u, i) => (i === slot ? url : u)));
    } catch (err) {
      this.imageError.set({ slot, text: err instanceof Error ? err.message : 'No se pudo subir la imagen.' });
    } finally {
      this.uploadingSlot.set(null);
    }
  }

  // ------------------------------------------------------------ guardar

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    const raw = this.form.getRawValue();
    const [main, ...secondary] = this.images();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Revisa los campos marcados en rojo.');
      return;
    }
    if (raw.active && (!raw.title.trim() || !main)) {
      this.error.set('Para mostrar el pack en la página, escribe un título y sube la imagen principal.');
      return;
    }

    const data: PackShowcaseAdmin = {
      id: this.pack().id,
      title: raw.title.trim(),
      description: raw.description.trim(),
      price: raw.price === null || String(raw.price) === '' ? null : Number(raw.price),
      priceNote: raw.priceNote.trim(),
      productId: raw.productId || null,
      mainImage: main,
      images: secondary,
      active: raw.active,
    };

    this.saving.set(true);
    try {
      const result = await this.api.savePack(data);
      const used = new Set(this.images().filter(Boolean));
      this.uploaded = this.uploaded.filter((u) => !used.has(u));
      await this.cleanupUploads();
      this.saved.emit({ pack: result, isNew: this.isNew() });
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const id = this.pack().id;
    if (id === null) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deletePack(id);
      await this.cleanupUploads();
      this.deleted.emit(id);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
      this.confirmDelete.set(false);
    } finally {
      this.deleting.set(false);
    }
  }

  private async cleanupUploads(): Promise<void> {
    const pending = this.uploaded;
    this.uploaded = [];
    await Promise.all(pending.map((u) => this.api.deleteImage(u).catch(() => undefined)));
  }
}
