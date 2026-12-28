import { Injectable, PLATFORM_ID, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { aromaSlots, roomFor, unitPrice, type Product, type Variant } from '../data/catalog';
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
  /** Precio de cada unidad según la cantidad total de ese formato en el carro. */
  unitPrice: number;
  subtotal: number;
  /** No se puede sumar otra unidad. */
  atMax: boolean;
  /** Mostrar el aviso de máximo por compra (solo en la última línea de ese formato). */
  maxNote: boolean;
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
  readonly lines = computed<CartLineView[]>(() => {
    const items = this.items();
    return items.flatMap((item) => {
      const product = this.catalog.find(item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) return [];
      const slots = aromaSlots(product);
      if (slots.length > 0 && item.aromas?.length !== slots.length) return [];
      const units = unitsOf(items, item.productId, item.variantId);
      const price = unitPrice(variant, units);
      const atMax = item.qty >= roomFor(variant, units - item.qty);
      const last = items.filter((i) => i.productId === item.productId && i.variantId === item.variantId).at(-1);
      return [{
        ...item, aromas: slots.length > 0 ? item.aromas : null, product, variant, unitPrice: price, subtotal: price * item.qty,
        atMax, maxNote: atMax && variant.maxQty != null && last === item,
      }];
    });
  });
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

  /** Unidades de un formato en el carro, sumando todos sus aromas. */
  units(productId: string, variantId: string): number {
    return unitsOf(this.items(), productId, variantId);
  }

  /** Recorta la cantidad de una línea al máximo, contando las otras líneas del mismo formato. */
  private limit(list: CartItem[], item: Pick<CartItem, 'productId' | 'variantId'>, key: string, qty: number): number {
    const variant = this.catalog.find(item.productId)?.variants.find((v) => v.id === item.variantId);
    if (!variant) return qty;
    return Math.min(roomFor(variant, unitsOf(list.filter((i) => i.key !== key), item.productId, item.variantId)), qty);
  }

  private addItem(item: Omit<CartItem, 'key' | 'qty'>, qty: number): void {
    const key = [item.productId, item.variantId, item.aroma ?? '', ...(item.aromas ?? [])].join('|');
    this.items.update((list) => {
      const existing = list.find((i) => i.key === key);
      if (existing) {
        return list.map((i) => (i.key === key ? { ...i, qty: Math.max(1, this.limit(list, i, key, i.qty + qty)) } : i));
      }
      const allowed = this.limit(list, item, key, qty);
      return allowed > 0 ? [...list, { ...item, key, qty: allowed }] : list;
    });
    this.isOpen.set(true);
  }

  setQty(key: string, qty: number): void {
    if (qty < 1) return this.remove(key);
    this.items.update((list) => list.map((i) => (i.key === key ? { ...i, qty: Math.max(1, this.limit(list, i, key, qty)) } : i)));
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

function unitsOf(items: CartItem[], productId: string, variantId: string): number {
  return items.reduce((n, i) => (i.productId === productId && i.variantId === variantId ? n + i.qty : n), 0);
}

export const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
