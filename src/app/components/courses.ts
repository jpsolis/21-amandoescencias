import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icon } from './icon';
import { clp } from '../cart/cart.service';
import { whatsappLink } from '../data/site.data';
import { MAX_SEATS_PER_ORDER, formatEventDate, formatEventTime, type CourseEvent } from '../data/events';
import {
  PROVIDER_HINTS,
  fetchPaymentProviders,
  gatewayName,
  goToGateway,
  type CheckoutResponse,
  type PaymentProvider,
  type ProviderId,
} from '../cart/gateway';

/** Cursos y talleres publicados desde la intranet; el alumno compra sus cupos y paga en línea. */
@Component({
  selector: 'app-courses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './courses.html',
  styleUrl: './courses.css',
})
export class Courses {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly events = signal<CourseEvent[]>([]);
  protected readonly fmt = (n: number) => clp.format(n);
  protected readonly dateLabel = formatEventDate;
  protected readonly timeLabel = formatEventTime;
  protected readonly waLink = whatsappLink('Hola, me gustaría saber cuándo serán los próximos cursos de esencias.');

  /** Curso que se está inscribiendo (diálogo abierto). */
  protected readonly selected = signal<CourseEvent | null>(null);
  protected readonly providers = signal<PaymentProvider[]>([]);
  protected readonly selectedProvider = signal<ProviderId | ''>('');
  protected readonly hints = PROVIDER_HINTS;
  protected readonly gatewayName = gatewayName;
  protected readonly gateway = computed(() => this.providers().find((p) => p.id === this.selectedProvider())?.label ?? '');
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly submitError = signal('');
  private providersLoaded = false;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+\d\s()-]{8,20}$/)]],
    seats: [1, [Validators.required, Validators.min(1)]],
    notes: ['', Validators.maxLength(500)],
  });

  /** Cupos que se pueden elegir en el formulario (1 … mín(10, disponibles)). */
  protected readonly seatOptions = computed(() => {
    const left = this.selected()?.seatsLeft ?? 0;
    return Array.from({ length: Math.min(MAX_SEATS_PER_ORDER, left) }, (_, i) => i + 1);
  });
  private readonly seats = signal(1);
  protected readonly totalLabel = computed(() => clp.format((this.selected()?.price ?? 0) * this.seats()));

  constructor() {
    this.form.controls.seats.valueChanges.subscribe((n) => this.seats.set(Number(n) || 1));
    afterNextRender(() => void this.load());
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      const res = await fetch('/api/events');
      if (!res.ok) throw new Error(String(res.status));
      this.events.set(((await res.json()) as { events: CourseEvent[] }).events);
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  protected open(event: CourseEvent): void {
    this.selected.set(event);
    this.submitted.set(false);
    this.submitError.set('');
    this.form.controls.seats.setValue(1);
    this.dialog().nativeElement.showModal();
    if (!this.providersLoaded) {
      this.providersLoaded = true;
      void fetchPaymentProviders().then((list) => {
        this.providers.set(list);
        if (list.length && !this.selectedProvider()) this.selectedProvider.set(list[0].id);
      });
    }
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement && !this.submitting()) this.close();
  }

  protected chooseProvider(id: ProviderId): void {
    this.selectedProvider.set(id);
    this.submitError.set('');
  }

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected async pay(): Promise<void> {
    const event = this.selected();
    if (!event) return;
    this.submitted.set(true);
    this.submitError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const first = (Object.keys(this.form.controls) as (keyof typeof this.form.controls)[]).find(
        (k) => this.form.controls[k].invalid,
      );
      if (first) this.dialog().nativeElement.querySelector<HTMLElement>(`#ev-${first}`)?.focus();
      return;
    }
    const { seats, ...customer } = this.form.getRawValue();
    this.submitting.set(true);
    try {
      const res = await fetch(`/api/events/${event.id}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seats: Number(seats),
          customer,
          ...(this.selectedProvider() ? { provider: this.selectedProvider() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CheckoutResponse & { seatsLeft?: number };
      if (res.status === 409 && typeof data.seatsLeft === 'number') this.updateSeats(event.id, data.seatsLeft);
      if (!res.ok || !goToGateway(data)) {
        throw new Error(data.error || 'No pudimos iniciar el pago. Intenta nuevamente.');
      }
    } catch (err) {
      const message = err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Sin conexión. Revisa tu internet e intenta nuevamente.';
      this.submitError.set(message);
      this.submitting.set(false);
    }
  }

  /** Actualiza los cupos mostrados cuando el servidor informa que quedan menos. */
  private updateSeats(id: number, seatsLeft: number): void {
    this.events.update((list) => list.map((e) => (e.id === id ? { ...e, seatsLeft } : e)));
    const current = this.selected();
    if (current?.id === id) this.selected.set({ ...current, seatsLeft });
    if (this.seats() > seatsLeft && seatsLeft > 0) this.form.controls.seats.setValue(seatsLeft);
  }
}
