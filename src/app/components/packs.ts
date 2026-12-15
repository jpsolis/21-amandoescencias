import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Icon } from './icon';
import { PacksService } from '../catalog/packs.service';
import { CatalogService } from '../catalog/catalog.service';
import { clp } from '../cart/cart.service';

/**
 * Vitrina de Packs: imagen principal + carrusel de hasta 3 imágenes secundarias.
 * Al tocar una secundaria, pasa a ser la principal (y la principal ocupa su lugar en el carrusel).
 * Se administra en la intranet: Administrador de imágenes → Packs.
 */
@Component({
  selector: 'app-packs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './packs.html',
  styleUrl: './packs.css',
})
export class Packs {
  private readonly catalog = inject(CatalogService);
  private readonly track = viewChild<ElementRef<HTMLUListElement>>('track');
  protected readonly pack = inject(PacksService).pack;

  /** Orden actual de las imágenes: [principal, ...carrusel]. */
  protected readonly order = signal<string[]>([]);
  protected readonly main = computed(() => this.order()[0] ?? '');
  protected readonly thumbs = computed(() => this.order().slice(1));
  protected readonly price = computed(() => {
    const p = this.pack()?.price;
    return p === null || p === undefined ? null : clp.format(p);
  });
  protected readonly atStart = signal(true);
  protected readonly atEnd = signal(true);
  /** Hay más miniaturas de las que caben: se muestran las flechas. */
  protected readonly overflow = signal(false);

  constructor() {
    // Reinicia la galería cuando llega (o cambia) la vitrina.
    effect(() => {
      const p = this.pack();
      this.order.set(p ? [p.mainImage, ...p.images] : []);
    });
    // Recalcula las flechas con el tamaño real del carrusel (al aparecer y al cambiar el ancho).
    afterRenderEffect((onCleanup) => {
      const el = this.track()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.updateEdges());
      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Posición (1..n) de una imagen dentro de la vitrina, para los textos alternativos. */
  protected position(url: string): number {
    const p = this.pack();
    return p ? [p.mainImage, ...p.images].indexOf(url) + 1 : 0;
  }

  /** Muestra en grande la imagen del carrusel en la posición `index` (intercambia con la principal). */
  protected select(index: number): void {
    const list = [...this.order()];
    const i = index + 1;
    if (!list[i]) return;
    [list[0], list[i]] = [list[i], list[0]];
    this.order.set(list);
  }

  protected goToShop(): void {
    this.catalog.shopFilter.set('packs');
  }

  protected scroll(direction: 1 | -1): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    const item = el.querySelector('li');
    const step = item ? item.getBoundingClientRect().width + 12 : el.clientWidth * 0.8;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * step, behavior: reduce ? 'auto' : 'smooth' });
  }

  protected updateEdges(): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    this.overflow.set(el.scrollWidth > el.clientWidth + 4);
    this.atStart.set(el.scrollLeft <= 4);
    this.atEnd.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }
}
