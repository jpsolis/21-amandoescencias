import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NEWS_KIND_LABELS, type NewsItem } from '../data/news';
import { whatsappLink } from '../data/site.data';

/** Contenido de una novedad del popup. También es la vista previa de la intranet. */
@Component({
  selector: 'app-news-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let n = item();
    @if (n.image) { <img [src]="n.image" alt="" /> }
    <div class="text">
      <p class="kind" [class.news]="n.kind === 'noticia'">{{ labels[n.kind] }}</p>
      <h2>{{ n.title || 'Título' }}</h2>
      @if (n.description) { <p class="desc">{{ n.description }}</p> }
      @if (n.buttonType === 'whatsapp') {
        <a class="btn btn-primary" [href]="waLink()" target="_blank" rel="noopener" (click)="action.emit()">{{ n.buttonText }}</a>
      } @else if (n.buttonType !== 'ninguno') {
        <button type="button" class="btn btn-primary" (click)="action.emit()">{{ n.buttonText }}</button>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    img { width: 100%; max-height: min(46dvh, 400px); object-fit: contain; background: var(--sand); }
    .text { display: grid; justify-items: center; gap: var(--space-3); padding: var(--space-6); text-align: center; overflow-wrap: anywhere; }
    .kind {
      padding: 2px var(--space-3); border-radius: 999px; background: #fdf0e1; color: var(--color-accent);
      font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .kind.news { background: var(--green-100); color: var(--color-primary); }
    h2 { font-size: clamp(1.75rem, 5vw, 2.25rem); }
    .desc { white-space: pre-line; color: var(--color-text-muted); }
    .btn { margin-top: var(--space-2); }
  `,
})
export class NewsSlide {
  readonly item = input.required<Omit<NewsItem, 'id'>>();
  /** Se presionó el botón de la novedad. */
  readonly action = output<void>();
  protected readonly labels = NEWS_KIND_LABELS;
  protected readonly waLink = computed(() => whatsappLink(`Hola, vi en su página web: ${this.item().title}. Quisiera más información.`));
}
