import { ChangeDetectionStrategy, Component, ElementRef, type OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icon } from '../../components/icon';
import { SERVICE_ICONS, type ServiceInput, type ServiceItem } from '../../data/services';
import type { IconName } from '../../data/site.data';
import { AdminApi, ApiError } from '../admin-api.service';
import { ACCEPTED_TYPES, prepareImage } from '../image-manager/image-utils';

/** Panel para crear o editar un servicio (imagen o ícono, textos y precio). */
@Component({
  selector: 'app-service-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './service-editor.html',
  styleUrls: ['../image-manager/product-editor.css', './service-editor.css'],
})
export class ServiceEditor implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Servicio a editar; null para crear uno nuevo. */
  readonly service = input<ServiceItem | null>(null);
  readonly saved = output<{ service: ServiceItem; isNew: boolean }>();
  readonly deleted = output<number>();
  readonly closed = output<void>();

  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly isNew = computed(() => !this.service());
  protected readonly icons = SERVICE_ICONS;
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

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    description: ['', Validators.maxLength(300)],
    price: ['', Validators.maxLength(60)],
    icon: ['leaf' as IconName, Validators.required],
    active: [true],
  });

  ngOnInit(): void {
    const e = this.service();
    if (e) {
      this.form.patchValue({
        title: e.title,
        description: e.description,
        price: e.price,
        icon: e.icon,
        active: e.active !== false,
      });
      this.image.set(e.image);
    }
    queueMicrotask(() => this.dialog().nativeElement.showModal());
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
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Revisa los campos marcados en rojo.');
      return;
    }
    const raw = this.form.getRawValue();
    const data: ServiceInput = {
      title: raw.title.trim(),
      description: raw.description.trim(),
      price: raw.price.trim(),
      image: this.image(),
      icon: raw.icon,
      active: raw.active,
    };

    this.saving.set(true);
    try {
      const result = await this.api.saveService(data, this.service()?.id ?? null);
      this.uploaded = this.uploaded.filter((u) => u !== data.image);
      this.finished = true;
      await this.cleanupUploads();
      this.saved.emit({ service: result, isNew: this.isNew() });
      this.dialog().nativeElement.close();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.service();
    if (!e) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteService(e.id);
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
