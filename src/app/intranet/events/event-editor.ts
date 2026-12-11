import { ChangeDetectionStrategy, Component, ElementRef, type OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icon } from '../../components/icon';
import type { CourseEvent, CourseEventInput } from '../../data/events';
import { AdminApi, ApiError } from '../admin-api.service';
import { ACCEPTED_TYPES, prepareImage } from '../image-manager/image-utils';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Panel para crear o editar un curso (imagen, datos, fecha, lugar, valor y cupos). */
@Component({
  selector: 'app-event-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './event-editor.html',
  styleUrls: ['../image-manager/product-editor.css', './event-editor.css'],
})
export class EventEditor implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Curso a editar; null para crear uno nuevo. */
  readonly event = input<CourseEvent | null>(null);
  readonly saved = output<{ event: CourseEvent; isNew: boolean }>();
  readonly deleted = output<number>();
  readonly closed = output<void>();

  protected readonly accept = ACCEPTED_TYPES.join(',');
  protected readonly isNew = computed(() => !this.event());
  /** Cupos con pago (no se puede bajar la capacidad de ahí). */
  protected readonly paidSeats = computed(() => this.event()?.seatsConfirmed ?? 0);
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
    description: ['', Validators.maxLength(2000)],
    date: ['', Validators.required],
    startTime: ['', [Validators.required, Validators.pattern(TIME)]],
    endTime: ['', Validators.pattern(TIME)],
    location: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(160)]],
    price: [null as number | null, [Validators.required, Validators.min(50), Validators.max(10_000_000), Validators.pattern(/^\d+$/)]],
    priceNote: ['', Validators.maxLength(100)],
    capacity: [null as number | null, [Validators.required, Validators.min(1), Validators.max(1000), Validators.pattern(/^\d+$/)]],
    active: [true],
  });

  ngOnInit(): void {
    const e = this.event();
    if (e) {
      this.form.patchValue({
        title: e.title,
        description: e.description,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime ?? '',
        location: e.location,
        price: e.price,
        priceNote: e.priceNote,
        capacity: e.capacity,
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

  /** Problemas que dependen de más de un campo. */
  private crossError(): string {
    const { startTime, endTime, capacity } = this.form.getRawValue();
    if (endTime && startTime && endTime <= startTime) return 'La hora de término debe ser posterior a la de inicio.';
    if (capacity != null && capacity < this.paidSeats()) return `Ya hay ${this.paidSeats()} cupos pagados: los cupos no pueden ser menos.`;
    return '';
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    const cross = this.crossError();
    if (this.form.invalid || cross) {
      this.form.markAllAsTouched();
      this.error.set(cross || 'Revisa los campos marcados en rojo.');
      return;
    }
    const raw = this.form.getRawValue();
    const data: CourseEventInput = {
      title: raw.title.trim(),
      description: raw.description.trim(),
      date: raw.date,
      startTime: raw.startTime,
      endTime: raw.endTime || null,
      location: raw.location.trim(),
      price: Number(raw.price),
      priceNote: raw.priceNote.trim(),
      capacity: Number(raw.capacity),
      image: this.image(),
      active: raw.active,
    };

    this.saving.set(true);
    try {
      const result = await this.api.saveEvent(data, this.event()?.id ?? null);
      this.uploaded = this.uploaded.filter((u) => u !== data.image);
      this.finished = true;
      await this.cleanupUploads();
      this.saved.emit({ event: result, isNew: this.isNew() });
      this.dialog().nativeElement.close();
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo guardar. Intenta nuevamente.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const e = this.event();
    if (!e) return;
    this.deleting.set(true);
    this.error.set('');
    try {
      await this.api.deleteEvent(e.id);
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
