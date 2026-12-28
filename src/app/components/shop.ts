import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { Icon } from './icon';
import { CATEGORIES, aromaSlots, roomFor, unitPrice, type Product } from '../data/catalog';
import { CatalogService } from '../catalog/catalog.service';
import { CartService, clp } from '../cart/cart.service';
import { PackPicker } from '../cart/pack-picker.service';

/** Tarjeta de producto: elige formato y aroma, y agrega al carro (los packs abren el selector de aromas). */
@Component({
  selector: 'app-product-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, Icon],
  templateUrl: './product-card.html',
  styleUrl: './product-card.css',
})
export class ProductCard {
  private readonly cart = inject(CartService);
  private readonly picker = inject(PackPicker);
  readonly product = input.required<Product>();

  protected readonly aromaGroups = inject(CatalogService).aromaGroups;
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

  // ---- precio por cantidad
  private readonly chosenQty = signal(1);
  /** Tramos: [{ range: '1 a 4', price }, …]; vacío si el precio es único. */
  protected readonly tiers = computed(() => {
    const v = this.variant();
    const list = v.priceTiers ?? [];
    if (list.length === 0) return [];
    return [{ min: 1, price: v.price }, ...list].map((t, i) => {
      const next = list[i]?.min;
      const last = next === undefined ? v.maxQty : next - 1;
      const range = last == null ? `${t.min} o más` : last <= t.min ? `${t.min}` : `${t.min} a ${last}`;
      return { min: t.min, range, price: clp.format(t.price), current: this.unit() === t.price };
    });
  });
  /** "1 litro" se cuenta en litros; el resto, en unidades. */
  protected readonly byLiter = computed(() => /^1 (litro|l)$/i.test(this.variant().label));
  protected readonly inCart = computed(() => this.cart.units(this.product().id, this.variant().id));
  /** Unidades que aún se pueden agregar; 0 = el carro ya tiene el máximo por compra. */
  protected readonly room = computed(() => roomFor(this.variant(), this.inCart()));
  protected readonly qty = computed(() => Math.max(1, Math.min(this.chosenQty(), this.room())));
  protected readonly quantities = computed(() => Array.from({ length: this.room() }, (_, i) => i + 1));
  /** Precio de cada unidad sumando las que ya están en el carro. */
  protected readonly unit = computed(() => unitPrice(this.variant(), this.inCart() + this.qty()));
  protected readonly unitLabel = computed(() => clp.format(this.unit()));
  protected readonly totalLabel = computed(() => clp.format(this.unit() * this.qty()));

  protected onQty(value: string): void {
    this.chosenQty.set(Number(value));
  }

  /** Pack con aromas a elección: el botón abre la ventana para elegirlos. */
  protected readonly isPack = computed(() => aromaSlots(this.product()).length > 0);

  protected add(): void {
    const p = this.product();
    if (this.room() === 0) return;
    if (this.isPack()) {
      this.picker.open(p);
      return;
    }
    if (p.aromaRequired && !this.aroma()) {
      this.showError.set(true);
      return;
    }
    this.cart.add(p.id, this.variant().id, p.aromaRequired ? this.aroma() : null, this.tiers().length ? this.qty() : 1);
    this.chosenQty.set(1);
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
  protected readonly catalog = inject(CatalogService);
  protected readonly categories = CATEGORIES;
  protected readonly skeletons = [1, 2, 3, 4, 5, 6];
  protected readonly filter = this.catalog.shopFilter;
  protected readonly products = computed(() => {
    const f = this.filter();
    const all = this.catalog.products().filter((p) => !p.showcase);
    const list = f === 'todos' ? all : all.filter((p) => p.category === f);
    // Disponibles primero, manteniendo el orden del catálogo.
    return [...list].sort((a, b) => Number(b.inStock) - Number(a.inStock));
  });
}
