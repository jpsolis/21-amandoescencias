import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Icon } from './icon';
import { CartService, clp } from '../cart/cart.service';
import { MAX_QTY_PER_LINE, REGIONS } from '../data/catalog';

type View = 'cart' | 'checkout';

type ProviderId = 'transbank' | 'mercadopago';

/** Pasarela ofrecida por el servidor (GET /api/payment-info → providers). */
interface PaymentProvider {
  id: ProviderId;
  label: string;
  test?: boolean;
}

/** Descripción breve de cada medio de pago en el formulario. */
const PROVIDER_HINTS: Record<ProviderId, string> = {
  transbank: 'Tarjetas de débito, crédito y prepago (Transbank)',
  mercadopago: 'Tarjetas, saldo en Mercado Pago y otros medios',
};

/** Respuesta de POST /api/checkout: Webpay entrega url + token; Mercado Pago, una URL. */
interface CheckoutResponse {
  orderId?: string;
  checkoutUrl?: string;
  redirect?: { url: string; token: string };
  error?: string;
}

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
  protected readonly totalLabel = computed(() => clp.format(this.cart.total()));
  protected readonly fmt = (n: number) => clp.format(n);
  /** Pasarelas disponibles y la elegida por el comprador. */
  protected readonly providers = signal<PaymentProvider[]>([]);
  protected readonly selectedProvider = signal<ProviderId | ''>('');
  protected readonly hints = PROVIDER_HINTS;
  /** Nombre de la pasarela elegida para los textos ("Webpay", "Mercado Pago"); vacío si no se pudo consultar. */
  protected readonly gateway = computed(
    () => this.providers().find((p) => p.id === this.selectedProvider())?.label ?? '',
  );

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+\d\s()-]{8,20}$/)]],
    delivery: ['envio' as 'envio' | 'retiro', Validators.required],
    region: [''],
    comuna: [''],
    address: [''],
    notes: ['', Validators.maxLength(500)],
  });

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

    // Región, comuna y dirección solo son obligatorias con envío a domicilio.
    this.form.controls.delivery.valueChanges.subscribe((d) => this.toggleAddress(d === 'envio'));
    this.toggleAddress(true);

    afterNextRender(() => void this.loadPaymentInfo());
  }

  private async loadPaymentInfo(): Promise<void> {
    try {
      const res = await fetch('/api/payment-info');
      if (!res.ok) return;
      const info = (await res.json()) as { providers?: PaymentProvider[] };
      const list = (info.providers ?? []).filter((p) => p.id in PROVIDER_HINTS);
      this.providers.set(list);
      if (list.length) this.selectedProvider.set(list[0].id);
    } catch {
      /* sin conexión: los textos quedan genéricos */
    }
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
      if (res.ok && data.redirect?.url && data.redirect.token) {
        this.submitToGateway(data.redirect.url, data.redirect.token);
        return;
      }
      if (!res.ok || !data.checkoutUrl) {
        throw new Error(data.error || 'No pudimos iniciar el pago. Intenta nuevamente.');
      }
      window.location.href = data.checkoutUrl;
    } catch (err) {
      const message = err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Sin conexión. Revisa tu internet e intenta nuevamente.';
      this.submitError.set(message);
      this.submitting.set(false);
    }
  }

  /** Webpay exige llegar con un formulario POST que lleve el token en el campo token_ws. */
  private submitToGateway(url: string, token: string): void {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'token_ws';
    input.value = token;
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
  }

  private toggleAddress(required: boolean): void {
    const { region, comuna, address } = this.form.controls;
    region.setValidators(required ? [Validators.required] : []);
    comuna.setValidators(required ? [Validators.required, Validators.minLength(2), Validators.maxLength(60)] : []);
    address.setValidators(required ? [Validators.required, Validators.minLength(5), Validators.maxLength(160)] : []);
    [region, comuna, address].forEach((c) => c.updateValueAndValidity({ emitEvent: false }));
  }
}
