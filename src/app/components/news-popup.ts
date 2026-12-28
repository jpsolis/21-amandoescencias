import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, InjectionToken, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { CatalogService } from '../catalog/catalog.service';
import type { NewsItem } from '../data/news';
import { Icon } from './icon';
import { NewsSlide } from './news-slide';

const STORAGE_KEY = 'amando-novedades-v1';
/** Espera tras cargar la página, para que primero se vea la portada. */
export const NEWS_DELAY_MS = new InjectionToken('NEWS_DELAY_MS', { factory: () => 900 });

interface Seen {
  day: string;
  versions: string[];
}

/**
 * Popup de promociones y noticias al entrar a la página. Una vez al día por visitante, y de nuevo
 * si se publica o cambia una novedad. No se abre al volver de un pago ni sobre otra ventana.
 */
@Component({
  selector: 'app-news-popup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, NewsSlide],
  template: `
    <dialog #dialog class="popup" aria-label="Novedades" (click)="onBackdrop($event)"
            (keydown.arrowleft)="go(-1)" (keydown.arrowright)="go(1)">
      <div class="panel">
        <button type="button" class="close" (click)="close()" aria-label="Cerrar novedades"><app-icon name="x" /></button>
        <div class="slides" (touchstart)="onTouchStart($event)" (touchend)="onTouchEnd($event)">
          @for (n of items(); track n.id; let i = $index) {
            <app-news-slide [item]="n" [class.current]="i === index()" [inert]="i !== index()" (action)="follow(n)" />
          }
        </div>
        @if (items().length > 1) {
          <div class="nav">
            <button type="button" class="arrow" (click)="go(-1)" aria-label="Novedad anterior"><app-icon name="chevron-left" /></button>
            <div class="dots">
              @for (n of items(); track n.id; let i = $index) {
                <button type="button" class="dot" (click)="index.set(i)" [attr.aria-label]="'Novedad ' + (i + 1) + ': ' + n.title"
                        [attr.aria-current]="i === index() ? 'true' : null"></button>
              }
            </div>
            <button type="button" class="arrow" (click)="go(1)" aria-label="Novedad siguiente"><app-icon name="chevron-right" /></button>
          </div>
          <p class="visually-hidden" aria-live="polite">Novedad {{ index() + 1 }} de {{ items().length }}</p>
        }
      </div>
    </dialog>
  `,
  styles: `
    .popup {
      width: min(480px, calc(100vw - 2 * var(--space-4))); max-height: calc(100dvh - 2 * var(--space-4));
      padding: 0; border: 0; border-radius: var(--radius-lg); overflow: hidden;
      background: var(--color-bg); color: var(--color-text); box-shadow: 0 30px 60px -20px rgb(0 0 0 / 0.4);
    }
    .popup::backdrop { background: rgb(24 37 30 / 0.5); }
    .popup[open] { animation: pop-in 260ms var(--ease-out); }
    @keyframes pop-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } }
    .panel { position: relative; display: flex; flex-direction: column; max-height: calc(100dvh - 2 * var(--space-4)); }
    /* Todas ocupan la misma celda: el popup no cambia de tamaño al pasar de una a otra. */
    .slides { display: grid; align-items: center; min-height: 0; overflow-y: auto; }
    app-news-slide { grid-area: 1 / 1; min-width: 0; visibility: hidden; opacity: 0; transition: opacity var(--dur-base) var(--ease-out); }
    app-news-slide.current { visibility: visible; opacity: 1; }
    .close {
      position: absolute; top: var(--space-3); right: var(--space-3); z-index: 1; display: grid; place-items: center;
      width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--color-surface); color: var(--color-text);
      box-shadow: var(--shadow-sm); cursor: pointer; --icon-size: 1.25rem;
    }
    .nav { display: flex; align-items: center; justify-content: space-between; padding: var(--space-2) var(--space-4); border-top: 1px solid var(--color-border); }
    .arrow { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: none; color: var(--color-primary); cursor: pointer; --icon-size: 1.375rem; }
    .arrow:hover { background: var(--green-100); }
    .dots { display: flex; }
    .dot { display: grid; place-items: center; width: 32px; height: 44px; padding: 0; border: 0; background: none; cursor: pointer; }
    .dot::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--green-300); }
    .dot[aria-current]::before { background: var(--color-primary); transform: scale(1.25); }
    @media (prefers-reduced-motion: reduce) { .popup[open] { animation: none; } app-news-slide { transition: none; } }
  `,
})
export class NewsPopup {
  private readonly catalog = inject(CatalogService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly items = signal<NewsItem[]>([]);
  protected readonly index = signal(0);
  private readonly versions = computed(() => this.items().map((n) => `${n.id}:${n.version ?? ''}`));
  private readonly delay = inject(NEWS_DELAY_MS);
  private destroyed = false;
  private touchX = 0;
  private touchY = 0;

  constructor() {
    // Se lee aquí porque el aviso de pago borra estos datos de la dirección al iniciar.
    const fromPayment = typeof location !== 'undefined' && new URLSearchParams(location.search).has('pago');
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    afterNextRender(() => {
      if (!fromPayment) void this.load();
    });
  }

  private async load(): Promise<void> {
    try {
      const res = await fetch('/api/news');
      if (!res.ok) return;
      this.items.set(((await res.json()) as { news: NewsItem[] }).news);
    } catch {
      return; // Sin conexión: no hay popup.
    }
    if (this.items().length === 0 || !this.pending()) return;
    await new Promise((r) => setTimeout(r, this.delay));
    // Si el visitante ya abrió el carro, el menú u otra ventana, no se le interrumpe.
    if (this.destroyed || document.querySelector('dialog[open]')) return;
    this.dialog().nativeElement.showModal();
    this.remember();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected go(step: 1 | -1): void {
    const total = this.items().length;
    this.index.update((i) => (i + step + total) % total);
  }

  /** Botón de la novedad: cierra el popup y lleva al producto o a la sección. */
  protected follow(n: NewsItem): void {
    this.close();
    if (n.buttonType === 'whatsapp') return; // el enlace se abre en otra pestaña
    if (n.buttonType === 'producto') this.catalog.shopFilter.set('todos');
    // Espera a que la tienda muestre todas las categorías antes de buscar el producto.
    setTimeout(() => {
      const target =
        n.buttonType === 'producto'
          ? document.getElementById('p-' + n.buttonTarget)?.closest('article')
          : document.getElementById(n.buttonTarget);
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Secciones sin contenido (por ejemplo Ofertas) no se muestran: se lleva a la tienda.
      (target ?? document.getElementById('tienda'))?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }, 50);
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected onTouchStart(event: TouchEvent): void {
    this.touchX = event.changedTouches[0].clientX;
    this.touchY = event.changedTouches[0].clientY;
  }

  protected onTouchEnd(event: TouchEvent): void {
    const dx = event.changedTouches[0].clientX - this.touchX;
    const dy = event.changedTouches[0].clientY - this.touchY;
    if (this.items().length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.go(dx < 0 ? 1 : -1);
  }

  /** ¿Hay algo que este visitante no haya visto hoy? */
  private pending(): boolean {
    try {
      const seen = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Seen | null;
      return seen?.day !== today() || this.versions().some((v) => !seen.versions.includes(v));
    } catch {
      return true;
    }
  }

  private remember(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: today(), versions: this.versions() } satisfies Seen));
    } catch {
      /* almacenamiento bloqueado: se mostrará en la próxima visita */
    }
  }
}

function today(): string {
  return new Date().toLocaleDateString('en-CA');
}
