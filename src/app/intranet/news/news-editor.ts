import { ChangeDetectionStrategy, Component, ElementRef, type OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Icon } from '../../components/icon';
import { NewsSlide } from '../../components/news-slide';
import { NEWS_SECTIONS, type NewsAdmin, type NewsButton, type NewsInput, type NewsKind } from '../../data/news';
import { AdminApi, ApiError } from '../admin-api.service';
import { ACCEPTED_TYPES, prepareImage } from '../image-manager/image-utils';

/** Panel para crear o editar una novedad (imagen, textos, botón y fechas), con vista previa. */
@Component({
  selector: 'app-news-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon, NewsSlide],
  templateUrl: './news-editor.html',
  styleUrl: '../image-manager/product-editor.css',
  styles: `
    .two.even { grid-template-columns: 1fr 1fr; }
    .sample { overflow: hidden; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-bg); }
    @media (max-width: 520px) { .two.even { grid-template-columns: 1fr; } }
  `,
})
export class NewsEditor implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Novedad a editar; null para crear una nueva. */
  readonly item = input<NewsAdmin | null>(null);
  readonly saved = output<{ item: NewsAdmin; isNew: boolean }>();
  readonly deleted = output<number>();
  readonly closed = output<void>();

  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly isNew = computed(() => !this.item());
  protected readonly sections = NEWS_SECTIONS;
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
  private finished = false;

  /** Productos de la tienda, para elegir a dónde lleva el botón. */
  protected readonly products = signal<{ id: string; name: string }[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    kind: ['promocion' as NewsKind],
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(500)],
    buttonType: ['ninguno' as NewsButton],
    buttonText: ['', Validators.maxLength(40)],
    product: [''],
    section: ['tienda'],
    startsOn: [''],
    endsOn: [''],
    active: [true],
  });
  private readonly values = toSignal(this.form.valueChanges, { initialValue: null });
  /** Lo que se guardará; también alimenta la vista previa. */
  protected readonly data = computed<NewsInput>(() => {
    this.values();
    const raw = this.form.getRawValue();
    const type = raw.buttonType;
    return {
      kind: raw.kind,
      title: raw.title.trim(),
      description: raw.description.trim(),
      image: this.image(),
      buttonType: type,
      buttonText: type === 'ninguno' ? '' : raw.buttonText.trim(),
      buttonTarget: type === 'producto' ? raw.product : type === 'seccion' ? raw.section : '',
      startsOn: raw.startsOn || null,
      endsOn: raw.endsOn || null,
      active: raw.active,
    };
  });
  protected readonly buttonError = computed(() => {
    const d = this.data();
    if (d.buttonType === 'ninguno') return '';
    if (!d.buttonText) return 'Escribe el texto del botón.';
    return d.buttonType === 'producto' && !d.buttonTarget ? 'Elige el producto.' : '';
  });
  protected readonly datesError = computed(() => {
    const { startsOn, endsOn } = this.data();
    return startsOn && endsOn && endsOn < startsOn ? 'La fecha "Hasta" no puede ser anterior a "Desde".' : '';
  });

  ngOnInit(): void {
    const e = this.item();
    if (e) {
      this.form.patchValue({
        kind: e.kind,
        title: e.title,
        description: e.description,
        buttonType: e.buttonType,
        buttonText: e.buttonText,
        product: e.buttonType === 'producto' ? e.buttonTarget : '',
        section: e.buttonType === 'seccion' ? e.buttonTarget : 'tienda',
        startsOn: e.startsOn ?? '',
        endsOn: e.endsOn ?? '',
        active: e.active,
      });
      this.image.set(e.image);
    }
    void this.loadProducts();
    queueMicrotask(() => this.dialog().nativeElement.showModal());
  }

  private async loadProducts(): Promise<void> {
    try {
      const { products } = await this.api.getCatalog();
      this.products.set(products.filter((p) => p.active !== false || p.id === this.item()?.buttonTarget).map(({ id, name }) => ({ id, name })));
    } catch {
      this.error.set('No se pudo cargar la lista de productos. Puedes elegir otro destino para el botón.');
    }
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
      const url = await this.api.uploadImage(await prepareImage(file));
      this.uploaded.push(url);
      this.image.set(url);
    } catch (err) {
      this.imageError.set(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      this.uploading.set(false);
    }
  }

  // ------------------------------------------------------------ guardar / eliminar / cerrar

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.buttonError() || this.datesError()) {
      this.form.markAllAsTouched();
      this.error.set('Revisa los campos marcados en rojo.');
      return;
    }
    const data = this.data();
    this.saving.set(true);
    try {
      const result = await this.api.saveNews(data, this.item()?.id ?? null);
      this.uploaded = this.uploaded.filter((u) => u !== data.image);
      this.finished = true;
      await this.cleanupUploads();
      this.saved.emit({ item: result, isNew: this.isNew() });
      this.dialog().nativeElement.close();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.item();
    if (!e) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteNews(e.id);
      this.finished = true;
      await this.cleanupUploads();
      this.deleted.emit(e.id);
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
