import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Icon } from './icon';
import type { PackShowcase } from '../data/packs';
import { aromaSlots } from '../data/catalog';
import { CatalogService } from '../catalog/catalog.service';
import { CartService, clp } from '../cart/cart.service';
import { PackPicker } from '../cart/pack-picker.service';

/**
 * Tarjeta de un pack: imagen principal + carrusel de hasta 3 imágenes secundarias.
 * Al tocar una secundaria, pasa a ser la principal (y la principal ocupa su lugar en el carrusel).
 * Si el pack solo tiene imagen principal, no se muestra carrusel.
 * Con precio, el pack se agrega al carro tal cual. Con un producto de la tienda enlazado, se usan
 * su precio, stock y aromas (los packs con aromas a elección abren la ventana para elegirlos).
 */
@Component({
  selector: 'app-pack-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './pack-card.html',
  styleUrl: './pack-card.css',
})
export class PackCard {
  private readonly catalog = inject(CatalogService);
  private readonly cart = inject(CartService);
  private readonly picker = inject(PackPicker);
  private readonly track = viewChild<ElementRef<HTMLUListElement>>('track');

  readonly pack = input.required<PackShowcase>();
  /** La primera tarjeta lleva el antetítulo "Packs". */
  readonly first = input(false);
  /** En escritorio, la imagen va a la derecha (tarjetas alternadas). */
  readonly reverse = input(false);

  /** Orden actual de las imágenes: [principal, ...carrusel]. */
  protected readonly order = signal<string[]>([]);
  protected readonly main = computed(() => this.order()[0] ?? '');
  protected readonly thumbs = computed(() => this.order().slice(1));
  /**
   * Lo que se agrega al carro: el producto de la tienda enlazado o, si no hay, el propio pack
   * (que el servidor publica en el catálogo como "vitrina-pack-{id}" cuando tiene precio).
   * undefined si no está disponible o el catálogo no ha cargado.
   */
  protected readonly product = computed(() => {
    const p = this.pack();
    return this.catalog.find(p.productId ?? `vitrina-pack-${p.id}`);
  });
  /** Pack con aromas a elección: el botón abre la ventana para elegirlos. */
  protected readonly choosesAromas = computed(() => {
    const p = this.product();
    return !!p && aromaSlots(p).length > 0;
  });
  /**
   * Se puede agregar directo desde la tarjeta: hay stock, un solo formato y no pide un aroma suelto
   * (esos casos se eligen en la tienda).
   */
  protected readonly buyable = computed(() => {
    const p = this.product();
    return !!p && p.inStock && p.variants.length === 1 && (this.choosesAromas() || !p.aromaRequired);
  });
  protected readonly soldOut = computed(() => this.product()?.inStock === false);
  /** Precio que se muestra: el del producto enlazado; si no hay, el manual de la vitrina. */
  protected readonly price = computed(() => {
    const variant = this.product()?.variants[0];
    if (variant) return clp.format(variant.price);
    const p = this.pack().price;
    return p === null || p === undefined ? null : clp.format(p);
  });
  /** Precio normal tachado si el producto enlazado está en oferta. */
  protected readonly regular = computed(() => {
    const r = this.product()?.variants[0]?.regularPrice;
    return r ? clp.format(r) : null;
  });
  protected readonly atStart = signal(true);
  protected readonly atEnd = signal(true);
  /** Hay más miniaturas de las que caben: se muestran las flechas. */
  protected readonly overflow = signal(false);

  constructor() {
    // Reinicia la galería cuando llega (o cambia) el pack.
    effect(() => {
      const p = this.pack();
      this.order.set([p.mainImage, ...p.images]);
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

  /** Posición (1..n) de una imagen dentro del pack, para los textos alternativos. */
  protected position(url: string): number {
    const p = this.pack();
    return [p.mainImage, ...p.images].indexOf(url) + 1;
  }

  /** Muestra en grande la imagen del carrusel en la posición `index` (intercambia con la principal). */
  protected select(index: number): void {
    const list = [...this.order()];
    const i = index + 1;
    if (!list[i]) return;
    [list[0], list[i]] = [list[i], list[0]];
    this.order.set(list);
  }

  protected add(): void {
    const p = this.product();
    if (!p || !this.buyable()) return;
    if (this.choosesAromas()) {
      this.picker.open(p);
      return;
    }
    this.cart.add(p.id, p.variants[0].id, null);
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
