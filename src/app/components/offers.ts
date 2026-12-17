import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { whatsappLink } from '../data/site.data';
import { CatalogService } from '../catalog/catalog.service';
import { CartService, clp } from '../cart/cart.service';
import { PackPicker } from '../cart/pack-picker.service';
import { aromaSlots } from '../data/catalog';

/** Carrusel horizontal de packs en oferta (desde el catálogo). Los disponibles se agregan al carro. */
@Component({
  selector: 'app-offers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './offers.html',
  styleUrl: './offers.css',
})
export class Offers {
  private readonly cart = inject(CartService);
  private readonly catalog = inject(CatalogService);
  private readonly picker = inject(PackPicker);
  private readonly track = viewChild<ElementRef<HTMLUListElement>>('track');
  protected readonly atStart = signal(true);
  protected readonly atEnd = signal(false);

  // Packs con precio rebajado; disponibles primero.
  protected readonly offers = computed(() => this.catalog.products()
    .filter((p) => p.category === 'packs' && !p.showcase && p.variants[0]?.regularPrice)
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
    .map((p) => {
      const v = p.variants[0];
      const regular = v.regularPrice ?? v.price;
      return {
        id: p.id,
        variantId: v.id,
        name: p.name,
        contents: p.description,
        image: p.image ?? '/img/packs.webp',
        inStock: p.inStock,
        pickAromas: aromaSlots(p).length > 0,
        regular: clp.format(regular),
        sale: clp.format(v.price),
        discount: Math.round((1 - v.price / regular) * 100),
        notifyLink: whatsappLink(`Hola, vi su página web. ¿Me avisan cuando vuelva el ${p.name}?`),
      };
    }));

  constructor() {
    // Recalcula las flechas cuando el carrusel aparece o cambia su contenido.
    afterRenderEffect(() => {
      this.offers();
      this.updateEdges();
    });
  }

  /** Packs con aromas a elección abren la ventana para elegirlos; el resto se agrega directo. */
  protected addToCart(productId: string, variantId: string): void {
    const product = this.catalog.find(productId);
    if (product && aromaSlots(product).length > 0) {
      this.picker.open(product);
      return;
    }
    this.cart.add(productId, variantId, null);
  }

  protected scroll(direction: 1 | -1): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    const card = el.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 24 : el.clientWidth * 0.8;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * step, behavior: reduce ? 'auto' : 'smooth' });
  }

  protected updateEdges(): void {
    const el = this.track()?.nativeElement;
    if (!el) return;
    this.atStart.set(el.scrollLeft <= 4);
    this.atEnd.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }
}
