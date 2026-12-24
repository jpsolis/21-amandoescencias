import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { CartDrawer } from './cart-drawer';
import { CartService, clp } from '../cart/cart.service';

describe('CartDrawer: despacho en Rancagua y Machalí', () => {
  let fixture: ComponentFixture<CartDrawer>;
  let el: HTMLElement;
  const text = () => el.querySelector('.summary')!.textContent!;
  /** Elige la opción cuyo título (en negrita) es el indicado. */
  const pick = async (title: string) => {
    const option = [...el.querySelectorAll('.option')].find((o) => o.querySelector('strong')?.textContent === title);
    option!.querySelector('input')!.click();
    await fixture.whenStable();
  };

  async function open(localDelivery: { comuna: string; fee: number }[]): Promise<void> {
    spyOn(window, 'fetch').and.callFake(async () => new Response(JSON.stringify({ providers: [], localDelivery })));
    const line = {
      key: 'x', qty: 1, subtotal: 15000, aroma: null, aromas: null,
      product: { name: 'Home Spray', inStock: true }, variant: { label: '500 ml' },
    };
    TestBed.configureTestingModule({
      imports: [CartDrawer],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: CartService,
          useValue: { lines: signal([line]), total: signal(15000), isOpen: signal(false), hasUnavailable: signal(false), toCheckoutItems: () => [] },
        },
      ],
    });
    fixture = TestBed.createComponent(CartDrawer);
    el = fixture.nativeElement;
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    fixture.componentInstance['view'].set('checkout');
    await fixture.whenStable();
  }

  it('suma el recargo de la comuna y lo quita al cambiar la entrega', async () => {
    await open([{ comuna: 'Rancagua', fee: 3000 }, { comuna: 'Machalí', fee: 2000 }]);
    await pick('Despacho en Rancagua o Machalí');
    expect(text()).toContain('Elige tu comuna');
    expect(el.querySelector('#co-address')).not.toBeNull();
    expect(el.querySelector('#co-rut')).toBeNull();

    await pick('Rancagua');
    expect(text()).toContain('Despacho a Rancagua');
    expect(el.querySelector('.summary .total')!.textContent).toContain(clp.format(18000));
    await pick('Machalí');
    expect(el.querySelector('.summary .total')!.textContent).toContain(clp.format(17000));

    await pick('Retiro en Machalí');
    expect(el.querySelector('.summary .total')!.textContent).toContain(clp.format(15000));
    expect(el.querySelector('#co-address')).toBeNull();
  });

  it('exige comuna y dirección, sin RUT ni región', async () => {
    await open([{ comuna: 'Rancagua', fee: 3000 }]);
    const form = fixture.componentInstance['form'];
    form.patchValue({ name: 'Ana Ejemplo', email: 'ana@example.com', phone: '912345678', comuna: 'Talca' });
    await pick('Despacho en Rancagua o Machalí');
    expect(form.controls.comuna.value).toBe('');
    expect(form.valid).toBeFalse();
    await pick('Rancagua');
    expect(form.valid).toBeFalse();
    form.controls.address.setValue('Calle Uno 123');
    expect(form.valid).toBeTrue();
  });

  it('no ofrece la opción si el servidor no la informa', async () => {
    await open([]);
    expect(el.querySelector('input[value="local"]')).toBeNull();
    expect(el.textContent).not.toContain('Despacho en Rancagua');
  });
});
