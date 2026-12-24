import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Icon } from './icon';
import { CartService, clp } from '../cart/cart.service';
import { BUSINESS, whatsappLink } from '../data/site.data';

interface OrderInfo {
  id: string;
  /** Número legible del pedido (ej. AE-00000012); no existe en la versión Cloudflare. */
  number?: string;
  status: 'pending' | 'approved' | 'in_process' | 'rejected' | 'cancelled' | 'refunded' | 'amount_mismatch' | 'error';
  total: number;
  /** 'curso' = inscripción a un curso (no usa el carro). */
  delivery: 'envio' | 'local' | 'retiro' | 'curso';
  /** Despacho propio: comuna y recargo (incluido en total). */
  comuna?: string;
  deliveryFee?: number;
  items: { title: string; qty: number }[];
  /** Datos del pago para el comprobante (solo compras aprobadas). */
  payment?: {
    provider?: 'transbank' | 'mercadopago';
    date: string;
    authorizationCode: string;
    paymentType: string;
    installmentType: string;
    installments: number;
    cardLast4: string;
  } | null;
}

const dateFmt = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  dateStyle: 'short',
  timeStyle: 'short',
});

type Outcome = 'loading' | 'approved' | 'pending' | 'failed' | 'unknown';

/**
 * Resultado del pago al volver de la pasarela (/?pago=exito|pendiente|fallido&pedido=<id>[&payment_id=...]).
 * El estado se confirma con el servidor (Webpay: ya confirmado en /api/webpay/retorno; Mercado Pago: se consulta).
 */
@Component({
  selector: 'app-payment-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './payment-result.html',
  styleUrl: './payment-result.css',
})
export class PaymentResult {
  private readonly cart = inject(CartService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly outcome = signal<Outcome>('loading');
  protected readonly order = signal<OrderInfo | null>(null);
  protected readonly shortId = computed(() => this.order()?.number ?? this.order()?.id.slice(0, 8).toUpperCase() ?? '');
  protected readonly total = computed(() => clp.format(this.order()?.total ?? 0));
  protected readonly deliveryFee = computed(() => clp.format(this.order()?.deliveryFee ?? 0));
  protected readonly commerce = BUSINESS.name;
  protected readonly payment = computed(() => this.order()?.payment ?? null);
  protected readonly isCourse = computed(() => this.order()?.delivery === 'curso');
  protected readonly paidAt = computed(() => {
    const d = this.payment()?.date;
    return d ? dateFmt.format(new Date(d)) : '';
  });
  protected readonly waLink = computed(() =>
    whatsappLink(
      this.isCourse()
        ? `Hola, acabo de inscribirme en un curso en la página web. Mi número de pedido es ${this.shortId()}.`
        : `Hola, acabo de comprar en la página web. Mi número de pedido es ${this.shortId()}.`,
    ),
  );

  constructor() {
    afterNextRender(() => void this.check());
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected retry(): void {
    this.close();
    if (this.isCourse()) document.getElementById('cursos')?.scrollIntoView({ behavior: 'smooth' });
    else this.cart.isOpen.set(true);
  }

  private async check(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const pago = params.get('pago');
    const pedido = params.get('pedido');
    if (!pago || !pedido || !/^[0-9a-f-]{36}$/.test(pedido)) return;

    // Limpia la URL para que recargar la página no vuelva a mostrar el aviso.
    history.replaceState(null, '', location.pathname + location.hash);
    this.dialog().nativeElement.showModal();

    const paymentId = params.get('payment_id') ?? params.get('collection_id');
    const query = paymentId && /^\d+$/.test(paymentId) ? `?payment_id=${paymentId}` : '';
    try {
      const res = await fetch(`/api/orders/${pedido}${query}`);
      if (!res.ok) throw new Error();
      const info = (await res.json()) as OrderInfo;
      this.order.set(info);
      if (info.status === 'approved') {
        this.outcome.set('approved');
        if (info.delivery !== 'curso') this.cart.clear();
      } else if (info.status === 'in_process' || (info.status === 'pending' && pago === 'pendiente')) {
        this.outcome.set('pending');
      } else if (info.status === 'pending' && pago === 'exito') {
        // La pasarela aún no confirma: se muestra como en revisión.
        this.outcome.set('pending');
      } else {
        this.outcome.set('failed');
      }
    } catch {
      this.outcome.set('unknown');
    }
  }
}
