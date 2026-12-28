import { ChangeDetectionStrategy, Component, type OnInit, inject, signal } from '@angular/core';
import { Icon } from '../../components/icon';
import { MAX_ACTIVE_NEWS, NEWS_KIND_LABELS, type NewsAdmin } from '../../data/news';
import { AdminApi, ApiError } from '../admin-api.service';
import { NewsEditor } from './news-editor';

/** Promociones y noticias del popup de inicio (tabla novedades). */
@Component({
  selector: 'app-news-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, NewsEditor],
  templateUrl: './news-manager.html',
  styleUrl: '../image-manager/packs-manager.css',
  styles: `.live { min-height: var(--space-4); margin: var(--space-3) 0; }`,
})
export class NewsManager implements OnInit {
  private readonly api = inject(AdminApi);

  protected readonly maxActive = MAX_ACTIVE_NEWS;
  protected readonly kinds = NEWS_KIND_LABELS;
  protected readonly statusLabels = { visible: 'Visible', programada: 'Programada', vencida: 'Vencida', oculta: 'Oculta' };
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly news = signal<NewsAdmin[]>([]);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected readonly moving = signal(false);
  /** Novedad en edición: undefined = cerrado, null = nueva. */
  protected readonly editing = signal<NewsAdmin | null | undefined>(undefined);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.news.set(await this.api.getNews());
      this.status.set('ready');
    } catch (err) {
      this.loadError.set(err instanceof ApiError ? err.message : 'No se pudieron cargar las novedades.');
      this.status.set('error');
    }
  }

  protected onSaved({ item, isNew }: { item: NewsAdmin; isNew: boolean }): void {
    this.news.update((list) => (isNew ? [...list, item] : list.map((n) => (n.id === item.id ? item : n))));
    this.flash(`"${item.title}" guardada (${item.status}).`);
  }

  protected onDeleted(id: number): void {
    const title = this.news().find((s) => s.id === id)?.title ?? 'Novedad';
    this.news.update((list) => list.filter((s) => s.id !== id));
    this.flash(`"${title}" eliminada.`);
  }

  /** Sube o baja una novedad en la lista y guarda el nuevo orden. */
  protected async move(index: number, direction: -1 | 1): Promise<void> {
    const before = this.news();
    const target = index + direction;
    if (target < 0 || target >= before.length) return;
    const list = [...before];
    [list[index], list[target]] = [list[target], list[index]];
    this.news.set(list);
    this.moving.set(true);
    this.error.set('');
    try {
      this.news.set(await this.api.reorderNews(list.map((s) => s.id)));
    } catch (err) {
      this.news.set(before);
      this.error.set(err instanceof ApiError ? err.message : 'No se pudo cambiar el orden.');
    } finally {
      this.moving.set(false);
    }
  }

  /** "Del 28-12-2026 al 05-01-2027", "Desde el …", "Hasta el …" o "Sin fecha de término". */
  protected dates(n: NewsAdmin): string {
    const day = (d: string) => d.split('-').reverse().join('-');
    if (n.startsOn && n.endsOn) return `Del ${day(n.startsOn)} al ${day(n.endsOn)}`;
    if (n.startsOn) return `Desde el ${day(n.startsOn)}`;
    return n.endsOn ? `Hasta el ${day(n.endsOn)}` : 'Sin fecha de término';
  }

  private flash(text: string): void {
    this.error.set('');
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 5000);
  }
}
