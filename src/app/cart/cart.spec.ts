import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CartService } from './cart.service';
import { MAX_QTY_PER_LINE, priceLine } from '../data/catalog';
import { CatalogService } from '../catalog/catalog.service';
import { CATALOG_FIXTURE as C } from '../testing/catalog.fixture';

describe('priceLine (validación de precios del servidor)', () => {
  it('calcula el precio desde el catálogo', () => {
    const line = priceLine({ productId: 'home-spray', variantId: '500', aroma: 'Lavanda', qty: 2 }, C);
    expect(typeof line).toBe('object');
    if (typeof line === 'object') {
      expect(line.unitPrice).toBe(16990);
      expect(line.subtotal).toBe(33980);
      expect(line.title).toBe('Home Spray · 500 ml · Lavanda');
    }
  });

  it('rechaza productos agotados, aromas inválidos y cantidades fuera de rango', () => {
    expect(priceLine({ productId: 'vela-soja', variantId: '100g', aroma: 'Lavanda', qty: 1 }, C)).toContain('agotado');
    expect(priceLine({ productId: 'home-spray', variantId: '250', aroma: 'Inventado', qty: 1 }, C)).toContain('aroma');
    expect(priceLine({ productId: 'home-spray', variantId: '250', aroma: null, qty: 1 }, C)).toContain('aroma');
    expect(priceLine({ productId: 'home-spray', variantId: '999', aroma: 'Lavanda', qty: 1 }, C)).toContain('Formato');
    expect(priceLine({ productId: 'home-spray', variantId: '250', aroma: 'Lavanda', qty: 0 }, C)).toContain('Cantidad');
    expect(priceLine({ productId: 'home-spray', variantId: '250', aroma: 'Lavanda', qty: 1.5 }, C)).toContain('Cantidad');
  });

  it('rechaza productos ocultos (inactivos)', () => {
    expect(priceLine({ productId: 'oculto', variantId: 'u', qty: 1 }, C)).toContain('no encontrado');
  });

  it('usa el precio de oferta en los packs y no pide aroma', () => {
    const line = priceLine({ productId: 'pack-aura-esencial', variantId: 'pack', aroma: 'Lavanda', qty: 1 }, C);
    expect(typeof line === 'object' && line.unitPrice).toBe(25900);
    expect(typeof line === 'object' && line.aroma).toBeNull();
  });
});

describe('CartService', () => {
  let cart: CartService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    TestBed.inject(CatalogService).set(C);
    cart = TestBed.inject(CartService);
  });

  it('agrupa el mismo producto/formato/aroma y suma cantidades', () => {
    cart.add('home-spray', '250', 'Lavanda');
    cart.add('home-spray', '250', 'Lavanda');
    cart.add('home-spray', '250', 'Peonías');
    expect(cart.lines().length).toBe(2);
    expect(cart.count()).toBe(3);
    expect(cart.total()).toBe(9990 * 3);
    expect(cart.isOpen()).toBeTrue();
  });

  it('limita la cantidad y elimina al llegar a cero', () => {
    cart.add('difusor-auto', '8', 'Lavanda');
    const key = cart.lines()[0].key;
    cart.setQty(key, 500);
    expect(cart.lines()[0].qty).toBe(MAX_QTY_PER_LINE);
    cart.setQty(key, 0);
    expect(cart.lines().length).toBe(0);
  });

  it('envía al servidor solo ids, aroma y cantidad (sin precios)', () => {
    cart.add('pack-trio-aromas', 'pack', null, 2);
    expect(cart.toCheckoutItems()).toEqual([{ productId: 'pack-trio-aromas', variantId: 'pack', aroma: null, qty: 2 }]);
  });
});
