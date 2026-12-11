import { ChangeDetectionStrategy, Component, computed, inject, signal, type OnInit } from '@angular/core';
import { Icon } from '../../components/icon';
import { clp } from '../../cart/cart.service';
import { formatEventDate, formatEventTime, type CourseEvent } from '../../data/events';
import { AdminApi, ApiError } from '../admin-api.service';
import { EventEditor } from './event-editor';
import { EventEnrollments } from './event-enrollments';

type Tab = 'proximos' | 'pasados';

/** Mantenedor de Cursos: crear, modificar, eliminar (tabla cursos) y ver inscritos. */
@Component({
  selector: 'app-event-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, EventEditor, EventEnrollments],
  templateUrl: './event-manager.html',
  styleUrls: ['../image-manager/image-manager.css'],
  styles: `
    .meta div { grid-template-columns: 80px 1fr; }
    .actions { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-2) var(--space-4) var(--space-4); }
    .tag-ok { background: var(--green-100); color: var(--color-primary); }
  `,
})
export class EventManager implements OnInit {
  private readonly api = inject(AdminApi);

  protected readonly tab = signal<Tab>('proximos');
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly events = signal<CourseEvent[]>([]);
  protected readonly notice = signal('');
  protected readonly fmt = (n: number) => clp.format(n);
  protected readonly dateLabel = formatEventDate;
  protected readonly timeLabel = formatEventTime;

  /** Curso en edición: undefined = cerrado, null = nuevo. */
  protected readonly editing = signal<CourseEvent | null | undefined>(undefined);
  /** Curso cuyos inscritos se están viendo. */
  protected readonly viewing = signal<CourseEvent | null>(null);

  /** Próximos: del más cercano al más lejano. Pasados: del más reciente al más antiguo. */
  protected readonly upcoming = computed(() => this.events().filter((e) => !e.past).reverse());
  protected readonly pastEvents = computed(() => this.events().filter((e) => e.past));
  protected readonly visible = computed(() => (this.tab() === 'proximos' ? this.upcoming() : this.pastEvents()));

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.events.set(await this.api.getEvents());
      this.status.set('ready');
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudieron cargar los cursos.');
      this.status.set('error');
    }
  }

  protected onSaved(event: { event: CourseEvent; isNew: boolean }): void {
    this.flash(event.isNew ? `"${event.event.title}" creado.` : `"${event.event.title}" guardado.`);
    void this.load();
  }

  protected onDeleted(id: number): void {
    const title = this.events().find((e) => e.id === id)?.title ?? 'Curso';
    this.flash(`"${title}" eliminado.`);
    void this.load();
  }

  private flash(text: string): void {
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 5000);
  }
}
