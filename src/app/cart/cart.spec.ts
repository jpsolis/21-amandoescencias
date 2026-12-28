import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CartService } from './cart.service';
import { MAX_QTY_PER_LINE, priceLine, unitPrice } from '../data/catalog';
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

  it('en packs con componentes exige un aroma válido por componente y los lista en el título', () => {
    const line = priceLine({ productId: 'pack-trio-aromas', variantId: 'pack', aromas: ['Lavanda', 'Lavanda', 'Peonías'], qty: 1 }, C);
    expect(typeof line).toBe('object');
    if (typeof line === 'object') {
      expect(line.unitPrice).toBe(24900);
      expect(line.aroma).toBeNull();
      expect(line.aromas).toEqual([
        { component: 'Home spray 250 ml', aroma: 'Lavanda' },
        { component: 'Home spray 250 ml', aroma: 'Lavanda' },
        { component: 'Vela', aroma: 'Peonías' },
      ]);
      expect(line.title).toBe('Pack Trío de aromas · Home spray 250 ml: Lavanda, Home spray 250 ml: Lavanda, Vela: Peonías');
    }
    expect(priceLine({ productId: 'pack-trio-aromas', variantId: 'pack', qty: 1 }, C)).toContain('Elige los aromas');
    expect(priceLine({ productId: 'pack-trio-aromas', variantId: 'pack', aromas: ['Lavanda', 'Lavanda'], qty: 1 }, C)).toContain('Elige los aromas');
    expect(priceLine({ productId: 'pack-trio-aromas', variantId: 'pack', aromas: ['Lavanda', 'Inventado', 'Lavanda'], qty: 1 }, C))
      .toContain('"Home spray 250 ml"');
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
    cart.add('pack-aura-esencial', 'pack', null, 2);
    expect(cart.toCheckoutItems()).toEqual([{ productId: 'pack-aura-esencial', variantId: 'pack', aroma: null, qty: 2 }]);
  });

  it('guarda los aromas de cada pack: mismos aromas suman, distintos van en otra línea', () => {
    cart.addPack('pack-trio-aromas', 'pack', ['Lavanda', 'Peonías', 'Lavanda']);
    cart.addPack('pack-trio-aromas', 'pack', ['Lavanda', 'Peonías', 'Lavanda']);
    cart.addPack('pack-trio-aromas', 'pack', ['Peonías', 'Peonías', 'Peonías']);
    expect(cart.lines().length).toBe(2);
    expect(cart.count()).toBe(3);
    expect(cart.toCheckoutItems()[0]).toEqual({
      productId: 'pack-trio-aromas', variantId: 'pack', aroma: null, aromas: ['Lavanda', 'Peonías', 'Lavanda'], qty: 2,
    });
  });

  it('aplica el precio por cantidad y suma los litros de distintos aromas', () => {
    const variant = C.products.find((p) => p.id === 'telas')!.variants[0];
    expect([1, 4, 5, 9, 10, 15].map((n) => unitPrice(variant, n))).toEqual([24900, 24900, 19900, 19900, 18500, 18500]);
    cart.add('telas', '1l', 'Lavanda', 4);
    expect(cart.total()).toBe(4 * 24900);
    cart.add('telas', '1l', 'Peonías', 1);
    expect(cart.total()).toBe(5 * 19900);
    cart.add('telas', '1l', 'Peonías', 5);
    expect(cart.lines().map((l) => l.unitPrice)).toEqual([18500, 18500]);
    expect(cart.total()).toBe(10 * 18500);
  });

  it('el máximo propio del formato es por compra: suma todos los aromas', () => {
    cart.add('telas', '1l', 'Lavanda', 6);
    cart.add('telas', '1l', 'Peonías', 8);
    expect(cart.lines().map((l) => [l.qty, l.atMax, l.maxNote])).toEqual([[6, true, false], [4, true, true]]);
    cart.setQty(cart.lines()[0].key, 9);
    expect(cart.lines()[0].qty).toBe(6);
    cart.add('telas', '1l', 'Mango Tentación', 1);
    expect(cart.lines().length).toBe(2);
    cart.setQty(cart.lines()[0].key, 5);
    expect(cart.lines().map((l) => l.atMax)).toEqual([false, false]);
  });

  it('sin máximo propio, el tope general sigue siendo por aroma', () => {
    cart.add('home-spray', '250', 'Lavanda', MAX_QTY_PER_LINE);
    cart.add('home-spray', '250', 'Peonías', MAX_QTY_PER_LINE);
    expect(cart.count()).toBe(2 * MAX_QTY_PER_LINE);
  });

  it('priceLine rechaza superar el máximo combinando aromas', () => {
    const line = { productId: 'telas', variantId: '1l', aroma: 'Lavanda', qty: 5 };
    expect(typeof priceLine(line, C, 10)).toBe('object');
    expect(priceLine(line, C, 11)).toContain('hasta 10');
  });

  it('descarta packs guardados sin aromas (carros anteriores al cambio)', () => {
    cart.add('pack-trio-aromas', 'pack', null);
    expect(cart.lines().length).toBe(0);
  });
});
