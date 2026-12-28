import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HERO_IMAGE, type HeroData } from '../data/hero';

/** Foto en arco de la portada con su cartelito. También es la vista previa de la intranet. */
@Component({
  selector: 'app-hero-photo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="arch">
      @if (hero(); as h) {
        <img [src]="h.image ?? original" [alt]="alt()" width="900" height="900" fetchpriority="high" />
      }
    </div>
    @if (hero(); as h) {
      @if (h.title || h.text) {
        <p class="badge">
          @if (h.title) { <span class="badge-title">{{ h.title }}</span> }
          @if (h.text) { <span class="badge-sub">{{ h.text }}</span> }
        </p>
      }
    }
  `,
  styles: `
    :host { position: relative; display: block; }
    .arch {
      aspect-ratio: 4 / 5; overflow: hidden; background: var(--green-100);
      border-radius: 999px 999px var(--radius-lg) var(--radius-lg);
      box-shadow: var(--shadow-md); outline: 1px solid var(--green-300); outline-offset: 10px;
    }
    img { width: 100%; height: 100%; object-fit: cover; }
    .badge {
      position: absolute; right: -12px; bottom: 36px; display: grid; max-width: 90%;
      padding: var(--space-3) var(--space-6); background: var(--color-surface);
      border-radius: var(--radius-md); box-shadow: var(--shadow-md); overflow-wrap: anywhere;
    }
    .badge-title { font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; color: var(--green-900); }
    .badge-sub { font-size: 0.8125rem; color: var(--color-text-muted); }
    @media (max-width: 900px) { .badge { right: -8px; } }
  `,
})
export class HeroPhoto {
  /** null mientras carga: se ve el arco vacío, para no mostrar una foto y cambiarla enseguida. */
  readonly hero = input.required<HeroData | null>();
  protected readonly original = HERO_IMAGE;
  protected readonly alt = computed(() => {
    const h = this.hero();
    if (h && !h.image) return 'Home spray Mango Tentación de Amando Esencias sobre un sofá, con una planta de fondo';
    return h?.title ? `${h.title}, de Amando Esencias` : 'Producto de Amando Esencias';
  });
}
