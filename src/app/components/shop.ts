import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { AROMA_GROUPS, CATEGORIES, PRODUCTS, type Category, type Product } from '../data/catalog';
import { CartService, clp } from '../cart/cart.service';

/** Tarjeta de producto: elige formato y aroma, y agrega al carro. */
@Component({
  selector: 'app-product-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  private readonly cart = inject(CartService);
  readonly product = input.required<Product>();

  protected readonly aromaGroups = AROMA_GROUPS;
  protected readonly variantId = signal<string | null>(null);
  protected readonly aroma = signal('');
  protected readonly showError = signal(false);

  protected readonly variant = computed(() => {
    const p = this.product();
    return p.variants.find((v) => v.id === this.variantId()) ?? p.variants[0];
  });
  protected readonly price = computed(() => clp.format(this.variant().price));
  protected readonly regular = computed(() => {
    const r = this.variant().regularPrice;
    return r ? clp.format(r) : null;
  });

  protected add(): void {
    const p = this.product();
    if (p.aromaRequired && !this.aroma()) {
      this.showError.set(true);
      return;
    }
    this.cart.add(p.id, this.variant().id, p.aromaRequired ? this.aroma() : null);
    this.showError.set(false);
  }

  protected onAroma(value: string): void {
    this.aroma.set(value);
    if (value) this.showError.set(false);
  }
}

@Component({
  selector: 'app-shop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProductCard],
  templateUrl: './shop.html',
  styleUrl: './shop.css',
})
export class Shop {
  protected readonly categories = CATEGORIES;
  protected readonly filter = signal<Category | 'todos'>('todos');
  protected readonly products = computed(() => {
    const f = this.filter();
    const list = f === 'todos' ? PRODUCTS : PRODUCTS.filter((p) => p.category === f);
    // Disponibles primero, manteniendo el orden del catálogo.
    return [...list].sort((a, b) => Number(b.inStock) - Number(a.inStock));
  });
}
