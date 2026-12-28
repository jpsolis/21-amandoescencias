import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators, type FormControl } from '@angular/forms';
import { Icon } from '../../components/icon';
import { CATEGORIES, MAX_AROMA_SLOTS, MAX_PRICE_TIERS, MAX_QTY_PER_LINE, type Category, type Product, type Variant } from '../../data/catalog';
import { AdminApi, ApiError } from '../admin-api.service';
import { ACCEPTED_TYPES, prepareImage, slugify, uniqueSlug } from './image-utils';

type TierForm = FormGroup<{ min: FormControl<number | null>; price: FormControl<number | null> }>;
type VariantForm = FormGroup<{
  id: FormControl<string>;
  label: FormControl<string>;
  price: FormControl<number | null>;
  regularPrice: FormControl<number | null>;
  priceTiers: FormArray<TierForm>;
  maxQty: FormControl<number | null>;
}>;

/** Panel para crear o editar un producto (imagen, datos, formatos y opciones). */
@Component({
  selector: 'app-product-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './product-editor.html',
  styleUrl: './product-editor.css',
})
export class ProductEditor implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Producto a editar; null para crear uno nuevo. */
  readonly product = input<Product | null>(null);
  /** Identificadores ya usados (para no repetir al crear). */
  readonly takenIds = input<string[]>([]);
  /** Orden sugerido para un producto nuevo (al final de la lista). */
  readonly nextOrder = input(0);
  readonly saved = output<{ product: Product; isNew: boolean }>();
  readonly deleted = output<string>();
  readonly closed = output<void>();

  protected readonly categories = CATEGORIES;
  protected readonly maxSlots = MAX_AROMA_SLOTS;
  protected readonly maxTiers = MAX_PRICE_TIERS;
  protected readonly defaultMaxQty = MAX_QTY_PER_LINE;
  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly isNew = computed(() => !this.product());
  protected readonly image = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly dragOver = signal(false);
  protected readonly imageError = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly confirmDelete = signal(false);
  protected readonly deleting = signal(false);
  protected readonly submitted = signal(false);

  /** Imágenes subidas durante esta edición; las no usadas se borran al salir. */
  private uploaded: string[] = [];
  private idEdited = false;
  private finished = false;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    id: ['', [Validators.required, Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), Validators.maxLength(60)]],
    description: ['', Validators.maxLength(300)],
    category: ['hogar' as Category, Validators.required],
    aromaRequired: [true],
    inStock: [true],
    active: [true],
    sortOrder: [0, [Validators.required, Validators.pattern(/^-?\d+$/)]],
    variants: this.fb.array<VariantForm>([]),
    /** Packs: ¿el cliente elige los aromas antes de agregarlo al carro? */
    chooseAromas: [true],
    /** Packs: productos del pack que llevan aroma (el cliente elige uno por cada uno). */
    aromaSlots: this.fb.array<FormControl<string>>([]),
  });

  get variants(): FormArray<VariantForm> {
    return this.form.controls.variants;
  }

  get aromaSlots(): FormArray<FormControl<string>> {
    return this.form.controls.aromaSlots;
  }

  ngOnInit(): void {
    const p = this.product();
    if (p) {
      this.form.patchValue({
        name: p.name,
        id: p.id,
        description: p.description,
        category: p.category,
        aromaRequired: p.aromaRequired,
        chooseAromas: p.category !== 'packs' || (p.aromaSlots ?? []).length > 0,
        inStock: p.inStock,
        active: p.active !== false,
        sortOrder: p.sortOrder ?? 0,
      });
      this.form.controls.id.disable();
      p.variants.forEach((v) => this.variants.push(this.variantGroup(v)));
      (p.aromaSlots ?? []).forEach((s) => this.addSlot(s));
      this.image.set(p.image ?? null);
    } else {
      this.addVariant();
      this.form.controls.sortOrder.setValue(this.nextOrder());
    }
    queueMicrotask(() => this.dialog().nativeElement.showModal());
  }

  // ------------------------------------------------------------ identificador

  protected onNameInput(): void {
    if (this.isNew() && !this.idEdited) {
      this.form.controls.id.setValue(uniqueSlug(this.form.controls.name.value, this.takenIds(), ''));
    }
  }

  protected onIdInput(): void {
    this.idEdited = true;
    const c = this.form.controls.id;
    c.setValue(slugify(c.value).slice(0, 60), { emitEvent: false });
  }

  // ------------------------------------------------------------ formatos

  protected addVariant(): void {
    this.variants.push(this.variantGroup());
  }

  protected removeVariant(index: number): void {
    if (this.variants.length > 1) this.variants.removeAt(index);
  }

  protected addTier(i: number, min: number | null = null, price: number | null = null): void {
    this.variants.at(i).controls.priceTiers.push(this.tierGroup(min, price));
  }

  private tierGroup(min: number | null, price: number | null): TierForm {
    const whole = Validators.pattern(/^\d+$/);
    return this.fb.group({
      min: this.fb.control<number | null>(min, [Validators.required, Validators.min(2), Validators.max(1000), whole]),
      price: this.fb.control<number | null>(price, [Validators.required, Validators.min(1), whole]),
    });
  }

  private variantGroup(v?: Variant): VariantForm {
    const { id = '', label = '', price = null, regularPrice = null, maxQty = null } = v ?? {};
    return this.fb.group({
      priceTiers: this.fb.array((v?.priceTiers ?? []).map((t) => this.tierGroup(t.min, t.price))),
      maxQty: this.fb.control<number | null>(maxQty, [Validators.min(1), Validators.max(100), Validators.pattern(/^\d+$/)]),
      id: this.fb.nonNullable.control(id),
      label: this.fb.nonNullable.control(label, [Validators.required, Validators.maxLength(40)]),
      price: this.fb.control<number | null>(price, [Validators.required, Validators.min(1), Validators.max(10_000_000), Validators.pattern(/^\d+$/)]),
      regularPrice: this.fb.control<number | null>(regularPrice, [Validators.min(1), Validators.max(10_000_000), Validators.pattern(/^\d+$/)]),
    });
  }

  protected variantError(i: number): string {
    const g = this.variants.at(i);
    if (!(this.submitted() || g.touched)) return '';
    if (g.controls.label.invalid) return 'Escribe el nombre del formato (ej: 250 ml).';
    if (g.controls.price.invalid) return 'Ingresa un precio entero mayor que 0.';
    const { price, regularPrice } = g.getRawValue();
    if (regularPrice != null && price != null && regularPrice <= price) return 'El precio normal debe ser mayor que el precio de venta.';
    if (g.controls.regularPrice.invalid) return 'El precio normal debe ser un número entero.';
    if (g.controls.priceTiers.invalid) return 'En los precios por cantidad, escribe desde cuántas unidades (2 o más) y su precio.';
    let previous = { min: 1, price: Number(price) };
    for (const t of sortedTiers(g)) {
      if (t.min === previous.min) return `Hay dos precios desde ${t.min} unidades.`;
      if (t.price >= previous.price) return `El precio desde ${t.min} unidades debe ser menor que el anterior.`;
      previous = t;
    }
    if (g.controls.maxQty.invalid) return 'El máximo por compra debe ser un número entre 1 y 100.';
    return '';
  }

  // ------------------------------------------------------------ componentes con aroma (packs)

  protected addSlot(label = ''): void {
    if (this.aromaSlots.length < MAX_AROMA_SLOTS) {
      this.aromaSlots.push(this.fb.nonNullable.control(label, Validators.maxLength(40)));
    }
  }

  protected removeSlot(index: number): void {
    this.aromaSlots.removeAt(index);
  }

  // ------------------------------------------------------------ imagen

  protected onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.upload(file);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) void this.upload(file);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected removeImage(): void {
    this.image.set(null);
  }

  private async upload(file: File): Promise<void> {
    this.imageError.set('');
    this.uploading.set(true);
    try {
      const blob = await prepareImage(file);
      const url = await this.api.uploadImage(blob);
      this.uploaded.push(url);
      this.image.set(url);
    } catch (err) {
      this.imageError.set(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      this.uploading.set(false);
    }
  }

  // ------------------------------------------------------------ guardar / eliminar / cerrar

  protected invalid(name: 'name' | 'id' | 'sortOrder'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    const variantProblem = this.variants.controls.map((_, i) => this.variantError(i)).find(Boolean);
    if (this.form.invalid || variantProblem) {
      this.form.markAllAsTouched();
      this.error.set(variantProblem || 'Revisa los campos marcados en rojo.');
      return;
    }

    const raw = this.form.getRawValue();
    const isPack = raw.category === 'packs';
    const slots = isPack && raw.chooseAromas ? raw.aromaSlots.map((s) => s.trim()).filter(Boolean) : [];
    if (isPack && raw.chooseAromas && slots.length === 0) {
      this.error.set('Agrega al menos un componente con aroma, o desmarca "El cliente elige los aromas de este pack".');
      return;
    }
    const used = new Set(raw.variants.map((v) => v.id).filter(Boolean));
    const product: Product = {
      id: raw.id,
      name: raw.name.trim(),
      description: raw.description.trim(),
      category: raw.category,
      image: this.image(),
      // Un pack nunca pide un aroma suelto: o elige por componente, o se agrega directo.
      aromaRequired: isPack ? false : raw.aromaRequired,
      aromaSlots: slots,
      inStock: raw.inStock,
      active: raw.active,
      sortOrder: Number(raw.sortOrder),
      variants: raw.variants.map((v, i) => {
        let id = v.id;
        if (!id) {
          id = uniqueSlug(v.label, used, 'formato');
          used.add(id);
        }
        return { id, label: v.label.trim(), price: Number(v.price), regularPrice: v.regularPrice == null ? null : Number(v.regularPrice),
          priceTiers: sortedTiers(this.variants.at(i)), maxQty: v.maxQty == null ? null : Number(v.maxQty) };
      }),
    };

    this.saving.set(true);
    try {
      const result = await this.api.saveProduct(product, this.isNew());
      this.uploaded = this.uploaded.filter((u) => u !== product.image);
      this.finished = true;
      await this.cleanupUploads();
      this.saved.emit({ product: result, isNew: this.isNew() });
      this.dialog().nativeElement.close();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const p = this.product();
    if (!p) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteProduct(p.id);
      this.finished = true;
      await this.cleanupUploads();
      this.deleted.emit(p.id);
      this.dialog().nativeElement.close();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
      this.confirmDelete.set(false);
    } finally {
      this.deleting.set(false);
    }
  }

  protected cancel(): void {
    this.dialog().nativeElement.close();
  }

  /** Evento close del dialog (botón, Esc o tras guardar). */
  protected async onClose(): Promise<void> {
    if (!this.finished) await this.cleanupUploads();
    this.closed.emit();
  }

  private async cleanupUploads(): Promise<void> {
    const pending = this.uploaded;
    this.uploaded = [];
    await Promise.all(pending.map((u) => this.api.deleteImage(u).catch(() => undefined)));
  }
}

function sortedTiers(variant: VariantForm): { min: number; price: number }[] {
  return variant.controls.priceTiers
    .getRawValue()
    .map((t) => ({ min: Number(t.min), price: Number(t.price) }))
    .sort((a, b) => a.min - b.min);
}
