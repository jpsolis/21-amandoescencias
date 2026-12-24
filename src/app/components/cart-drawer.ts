import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, type AbstractControl, type ValidationErrors } from '@angular/forms';
import { Icon } from './icon';
import { CartService, clp } from '../cart/cart.service';
import { MAX_QTY_PER_LINE, REGIONS } from '../data/catalog';
import { formatRut, isValidRut } from '../data/rut';
import {
  PROVIDER_HINTS,
  fetchPaymentInfo,
  gatewayName,
  goToGateway,
  type CheckoutResponse,
  type LocalDelivery,
  type PaymentProvider,
  type ProviderId,
} from '../cart/gateway';

type View = 'cart' | 'checkout';
/** envio = courier por pagar; local = despacho propio con recargo; retiro = gratis en Machalí. */
type Delivery = 'envio' | 'local' | 'retiro';

const rutValidator = (c: AbstractControl<string>): ValidationErrors | null => (isValidRut(c.value) ? null : { rut: true });

/** Panel lateral del carro + formulario de compra (el comprador elige Webpay o Mercado Pago). */
@Component({
  selector: 'app-cart-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, ReactiveFormsModule, Icon],
  templateUrl: './cart-drawer.html',
  styleUrl: './cart-drawer.css',
})
export class CartDrawer {
  protected readonly cart = inject(CartService);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly view = signal<View>('cart');
  protected readonly submitting = signal(false);
  protected readonly submitError = signal('');
  protected readonly submitted = signal(false);
  protected readonly regions = REGIONS;
  protected readonly maxQty = MAX_QTY_PER_LINE;
  /** Suma de los productos, sin despacho. */
  protected readonly productsLabel = computed(() => clp.format(this.cart.total()));
  protected readonly fmt = (n: number) => clp.format(n);
  /** Pasarelas disponibles y la elegida por el comprador. */
  protected readonly providers = signal<PaymentProvider[]>([]);
  protected readonly selectedProvider = signal<ProviderId | ''>('');
  protected readonly hints = PROVIDER_HINTS;
  protected readonly gatewayName = gatewayName;
  /** Nombre de la pasarela elegida para los textos ("Webpay", "Mercado Pago"); vacío si no se pudo consultar. */
  protected readonly gateway = computed(
    () => this.providers().find((p) => p.id === this.selectedProvider())?.label ?? '',
  );

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+\d\s()-]{8,20}$/)]],
    delivery: ['envio' as Delivery, Validators.required],
    rut: [''],
    region: [''],
    comuna: [''],
    address: [''],
    notes: ['', Validators.maxLength(500)],
  });

  /** Comunas con despacho propio; vacío = la opción no se ofrece. */
  protected readonly localDelivery = signal<LocalDelivery[]>([]);
  protected readonly localHint = computed(() =>
    this.localDelivery().map((d) => `${d.comuna} ${clp.format(d.fee)}`).join(' · '),
  );
  protected readonly delivery = toSignal(this.form.controls.delivery.valueChanges, { initialValue: 'envio' as Delivery });
  private readonly comuna = toSignal(this.form.controls.comuna.valueChanges, { initialValue: '' });
  /** Comuna elegida para el despacho propio (null si no aplica o falta elegirla). */
  protected readonly localChoice = computed(() =>
    this.delivery() === 'local' ? (this.localDelivery().find((d) => d.comuna === this.comuna()) ?? null) : null,
  );
  /** Lo que se cobra: productos + recargo. El servidor lo vuelve a calcular. */
  protected readonly totalLabel = computed(() => clp.format(this.cart.total() + (this.localChoice()?.fee ?? 0)));

  constructor() {
    // Abre/cierra el <dialog> según el estado del carro.
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.cart.isOpen() && !el.open) {
        this.view.set('cart');
        el.showModal();
      } else if (!this.cart.isOpen() && el.open) {
        el.close();
      }
    });

    this.form.controls.delivery.valueChanges.subscribe((d) => this.onDelivery(d));
    this.onDelivery('envio');

    afterNextRender(() => void this.loadPaymentInfo());
  }

  /** Sin conexión, la lista queda vacía y los textos quedan genéricos. */
  private async loadPaymentInfo(): Promise<void> {
    const { providers: list, localDelivery } = await fetchPaymentInfo();
    this.providers.set(list);
    this.localDelivery.set(localDelivery);
    if (list.length) this.selectedProvider.set(list[0].id);
  }

  protected chooseProvider(id: ProviderId): void {
    this.selectedProvider.set(id);
    this.submitError.set('');
  }

  protected close(): void {
    this.cart.isOpen.set(false);
  }

  /** Clic fuera del panel (en el fondo del dialog) cierra. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected goShop(): void {
    this.close();
    document.getElementById('tienda')?.scrollIntoView({ behavior: 'smooth' });
  }

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  /** Al salir del campo, deja el RUT con puntos y guion. */
  protected onRutBlur(): void {
    const { rut } = this.form.controls;
    rut.setValue(formatRut(rut.value));
  }

  protected async pay(): Promise<void> {
    this.submitted.set(true);
    this.submitError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      // Enfoca el primer campo con error (en el orden del formulario).
      const first = (Object.keys(this.form.controls) as (keyof typeof this.form.controls)[]).find(
        (k) => this.form.controls[k].invalid,
      );
      if (first) this.dialog().nativeElement.querySelector<HTMLElement>(`#co-${first}`)?.focus();
      return;
    }
    this.submitting.set(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: this.cart.toCheckoutItems(),
          customer: this.form.getRawValue(),
          ...(this.selectedProvider() ? { provider: this.selectedProvider() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CheckoutResponse;
      if (!res.ok || !goToGateway(data)) {
        throw new Error(data.error || 'No pudimos iniciar el pago. Intenta nuevamente.');
      }
    } catch (err) {
      const message = err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Sin conexión. Revisa tu internet e intenta nuevamente.';
      this.submitError.set(message);
      this.submitting.set(false);
    }
  }

  /** RUT y región: solo con envío por courier. Comuna y dirección: también con despacho propio. */
  private onDelivery(delivery: Delivery): void {
    const { rut, region, comuna, address } = this.form.controls;
    const courier = delivery === 'envio';
    const required = delivery !== 'retiro';
    // Una comuna escrita para el courier no sirve si no tiene despacho propio.
    if (delivery === 'local' && !this.localDelivery().some((d) => d.comuna === comuna.value)) comuna.reset();
    rut.setValidators(courier ? [Validators.required, rutValidator] : []);
    region.setValidators(courier ? [Validators.required] : []);
    comuna.setValidators(required ? [Validators.required, Validators.minLength(2), Validators.maxLength(60)] : []);
    address.setValidators(required ? [Validators.required, Validators.minLength(5), Validators.maxLength(160)] : []);
    [rut, region, comuna, address].forEach((c) => c.updateValueAndValidity({ emitEvent: false }));
  }
}
