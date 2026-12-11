import { ChangeDetectionStrategy, Component, ElementRef, type OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Icon } from '../../components/icon';
import { clp } from '../../cart/cart.service';
import { formatEventDate, formatEventTime, type CourseEvent, type Enrollment } from '../../data/events';
import { AdminApi, ApiError } from '../admin-api.service';

const STATUS_LABEL: Record<Enrollment['status'], string> = {
  approved: 'Pagado',
  in_process: 'Pago en revisión',
  pending: 'Pagando ahora',
};

const dateFmt = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' });

/** Lista de inscritos de un curso (pagados, en revisión o pagando en este momento). */
@Component({
  selector: 'app-event-enrollments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  styleUrls: ['../image-manager/product-editor.css'],
  styles: `
    .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-3); margin: 0; }
    .summary div { padding: var(--space-3); border-radius: var(--radius-sm); background: var(--color-surface); border: 1px solid var(--color-border); }
    .summary dt { font-size: 0.75rem; color: var(--color-text-muted); }
    .summary dd { margin: 0; font-size: 1.5rem; font-weight: 600; color: var(--green-900); font-variant-numeric: tabular-nums; }
    .when { font-size: 0.875rem; color: var(--color-text-muted); }
    .list { display: grid; gap: var(--space-3); margin: 0; padding: 0; list-style: none; }
    .person { display: grid; gap: var(--space-1); padding: var(--space-4); border-radius: var(--radius-sm); background: var(--color-surface); border: 1px solid var(--color-border); font-size: 0.875rem; }
    .person header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--space-2); }
    .person strong { font-size: 1rem; }
    .person a { color: var(--color-primary); }
    .contact { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); }
    .muted { color: var(--color-text-muted); }
    .notes { white-space: pre-line; }
    .st-approved { background: var(--green-100); color: var(--color-primary); }
    .st-in_process, .st-pending { background: var(--sand); color: var(--color-accent); }
    .state { display: flex; align-items: center; gap: var(--space-3); }
    .spinner.dark { border-color: var(--green-100); border-top-color: var(--color-primary); }
  `,
  template: `
    <dialog #dialog class="editor" aria-labelledby="en-title" (close)="closed.emit()">
      <div class="shell">
        <header class="top">
          <h2 id="en-title">Inscritos</h2>
          <button type="button" class="icon-btn" (click)="close()" aria-label="Cerrar"><app-icon name="x" /></button>
        </header>
        <div class="body">
          <section class="block">
            <h3>{{ event().title }}</h3>
            <p class="when">{{ when() }}</p>
            <dl class="summary">
              <div><dt>Pagados</dt><dd>{{ paidSeats() }}</dd></div>
              <div><dt>Disponibles</dt><dd>{{ event().seatsLeft }}</dd></div>
              <div><dt>Cupos totales</dt><dd>{{ event().capacity }}</dd></div>
            </dl>
          </section>

          <section class="block" aria-live="polite">
            @switch (status()) {
              @case ('loading') {
                <p class="state" role="status"><span class="spinner dark" aria-hidden="true"></span> Cargando inscritos…</p>
              }
              @case ('error') {
                <p class="notice notice-error" role="alert">{{ error() }}</p>
                <div><button type="button" class="btn btn-ghost btn-sm" (click)="load()">Reintentar</button></div>
              }
              @default {
                <ul class="list">
                  @for (p of enrollments(); track p.number) {
                    <li class="person">
                      <header>
                        <strong>{{ p.name }}</strong>
                        <span class="tag" [class]="'st-' + p.status">{{ statusLabel[p.status] }}</span>
                      </header>
                      <p>{{ p.seats }} {{ p.seats === 1 ? 'cupo' : 'cupos' }} · {{ fmt(p.total) }}{{ p.provider ? ' · ' + p.provider : '' }}</p>
                      <p class="contact">
                        <a [href]="'mailto:' + p.email">{{ p.email }}</a>
                        <a [href]="'tel:' + p.phone">{{ p.phone }}</a>
                      </p>
                      @if (p.notes) { <p class="notes muted">{{ p.notes }}</p> }
                      <p class="muted">Pedido {{ p.number }} · {{ date(p.createdAt) }}</p>
                    </li>
                  } @empty {
                    <li class="muted">Aún no hay inscritos en este curso.</li>
                  }
                </ul>
              }
            }
          </section>
        </div>
      </div>
    </dialog>
  `,
})
export class EventEnrollments implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly event = input.required<CourseEvent>();
  readonly closed = output<void>();

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly fmt = (n: number) => clp.format(n);
  protected readonly date = (iso: string) => dateFmt.format(new Date(iso));
  protected readonly when = computed(() => `${formatEventDate(this.event().date)} · ${formatEventTime(this.event())} · ${this.event().location}`);
  protected readonly paidSeats = computed(() =>
    this.enrollments().filter((p) => p.status === 'approved').reduce((n, p) => n + p.seats, 0),
  );

  ngOnInit(): void {
    queueMicrotask(() => this.dialog().nativeElement.showModal());
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.enrollments.set(await this.api.getEnrollments(this.event().id));
      this.status.set('ready');
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : 'No se pudieron cargar los inscritos.');
      this.status.set('error');
    }
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }
}
