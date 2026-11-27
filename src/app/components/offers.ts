import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { OFFERS, whatsappLink } from '../data/site.data';

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });

/** Carrusel horizontal de packs en oferta (precio normal tachado + precio oferta). */
@Component({
  selector: 'app-offers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './offers.html',
  styleUrl: './offers.css',
})
export class Offers {
  private readonly track = viewChild.required<ElementRef<HTMLUListElement>>('track');
  protected readonly atStart = signal(true);
  protected readonly atEnd = signal(false);

  // Disponibles primero.
  protected readonly offers = [...OFFERS]
    .sort((a, b) => Number(b.inStock) - Number(a.inStock))
    .map((o) => ({
      ...o,
      regular: clp.format(o.regularPrice),
      sale: clp.format(o.salePrice),
      discount: Math.round((1 - o.salePrice / o.regularPrice) * 100),
      link: whatsappLink(
        o.inStock
          ? `Hola, vi su página web y quisiera pedir el ${o.name} en oferta.`
          : `Hola, vi su página web. ¿Me avisan cuando vuelva el ${o.name}?`,
      ),
    }));

  constructor() {
    afterNextRender(() => this.updateEdges());
  }

  protected scroll(direction: 1 | -1): void {
    const el = this.track().nativeElement;
    const card = el.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 24 : el.clientWidth * 0.8;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * step, behavior: reduce ? 'auto' : 'smooth' });
  }

  protected updateEdges(): void {
    const el = this.track().nativeElement;
    this.atStart.set(el.scrollLeft <= 4);
    this.atEnd.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }
}
