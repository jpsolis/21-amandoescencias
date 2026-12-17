import { Injectable, PLATFORM_ID, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { MAX_QTY_PER_LINE, aromaSlots, type Product, type Variant } from '../data/catalog';
import { CatalogService } from '../catalog/catalog.service';

export interface CartItem {
  key: string;
  productId: string;
  variantId: string;
  aroma: string | null;
  /** Packs: un aroma por componente (mismo orden que product.aromaSlots). */
  aromas?: string[] | null;
  qty: number;
}

export interface CartLineView extends CartItem {
  product: Product;
  variant: Variant;
  subtotal: number;
}

const STORAGE_KEY = 'amando-cart-v1';

/** Carro de compras: estado con signals y persistencia en localStorage. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly catalog = inject(CatalogService);
  // Empieza vacío (igual que el HTML prerenderizado) y se carga tras la hidratación.
  private readonly items = signal<CartItem[]>([]);
  private loaded = false;

  readonly isOpen = signal(false);

  /**
   * Líneas con datos del catálogo. Descarta productos que ya no existen y packs cuyos
   * aromas no calzan con sus componentes actuales (ej: carros guardados antes del cambio).
   */
  readonly lines = computed<CartLineView[]>(() =>
    this.items().flatMap((item) => {
      const product = this.catalog.find(item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) return [];
      const slots = aromaSlots(product);
      if (slots.length > 0 && item.aromas?.length !== slots.length) return [];
      return [{ ...item, aromas: slots.length > 0 ? item.aromas : null, product, variant, subtotal: variant.price * item.qty }];
    }),
  );
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.qty, 0));
  readonly total = computed(() => this.lines().reduce((n, l) => n + l.subtotal, 0));
  readonly hasUnavailable = computed(() => this.lines().some((l) => !l.product.inStock));

  constructor() {
    afterNextRender(() => {
      this.items.set(this.load());
      this.loaded = true;
    });
    effect(() => {
      const data = this.items();
      if (this.isBrowser && this.loaded) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch {
          /* almacenamiento lleno o bloqueado: el carro sigue funcionando en memoria */
        }
      }
    });
  }

  add(productId: string, variantId: string, aroma: string | null, qty = 1): void {
    this.addItem({ productId, variantId, aroma, aromas: null }, qty);
  }

  /** Agrega un pack con un aroma por componente. El mismo pack con otros aromas va en otra línea. */
  addPack(productId: string, variantId: string, aromas: string[], qty = 1): void {
    this.addItem({ productId, variantId, aroma: null, aromas: [...aromas] }, qty);
  }

  private addItem(item: Omit<CartItem, 'key' | 'qty'>, qty: number): void {
    const key = [item.productId, item.variantId, item.aroma ?? '', ...(item.aromas ?? [])].join('|');
    this.items.update((list) => {
      const existing = list.find((i) => i.key === key);
      if (existing) {
        return list.map((i) => (i.key === key ? { ...i, qty: Math.min(MAX_QTY_PER_LINE, i.qty + qty) } : i));
      }
      return [...list, { ...item, key, qty: Math.min(MAX_QTY_PER_LINE, qty) }];
    });
    this.isOpen.set(true);
  }

  setQty(key: string, qty: number): void {
    if (qty < 1) return this.remove(key);
    this.items.update((list) => list.map((i) => (i.key === key ? { ...i, qty: Math.min(MAX_QTY_PER_LINE, qty) } : i)));
  }

  remove(key: string): void {
    this.items.update((list) => list.filter((i) => i.key !== key));
  }

  clear(): void {
    this.items.set([]);
  }

  /** Líneas en el formato que espera /api/checkout (sin precios). */
  toCheckoutItems() {
    return this.lines().map(({ productId, variantId, aroma, aromas, qty }) =>
      aromas ? { productId, variantId, aroma, aromas, qty } : { productId, variantId, aroma, qty });
  }

  private load(): CartItem[] {
    if (!this.isBrowser) return [];
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(raw)
        ? raw.filter((i): i is CartItem =>
            typeof i?.key === 'string' && Number.isInteger(i?.qty) && i.qty > 0 &&
            (i.aromas == null || (Array.isArray(i.aromas) && i.aromas.every((a: unknown) => typeof a === 'string'))))
        : [];
    } catch {
      return [];
    }
  }
}

export const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
