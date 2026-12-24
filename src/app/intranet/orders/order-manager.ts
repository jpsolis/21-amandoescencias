import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from '@angular/core';
import { Icon } from '../../components/icon';
import { clp } from '../../cart/cart.service';
import { shippingText, whatsappNumber, type OrderList, type OrderStatus, type OrderTab, type ShopOrder } from '../../data/orders';
import { formatRut } from '../../data/rut';
import { AdminApi, ApiError } from '../admin-api.service';

const TABS: { id: OrderTab; label: string; help: string; empty: string }[] = [
  {
    id: 'por-despachar',
    label: 'Por despachar',
    help: 'Compras con el pago confirmado. Márcalas cuando las envíes o entregues.',
    empty: 'No hay pedidos por despachar.',
  },
  { id: 'despachados', label: 'Despachados', help: 'Pedidos que ya enviaste o entregaste.', empty: 'Aún no hay pedidos despachados.' },
  {
    id: 'otros',
    label: 'Sin pago confirmado',
    help: 'Compras sin terminar, rechazadas, en revisión o devueltas. No las despaches.',
    empty: 'No hay pedidos en esta lista.',
  },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  approved: 'Pagado',
  pending: 'Sin pago confirmado',
  in_process: 'Pago en revisión',
  rejected: 'Pago rechazado',
  cancelled: 'Pago cancelado',
  refunded: 'Dinero devuelto',
  amount_mismatch: 'Revisar: monto distinto',
  error: 'Error en el pago',
};

const DELIVERY_LABEL: Record<ShopOrder['delivery'], string> = {
  envio: 'Envío a domicilio',
  local: 'Despacho Rancagua/Machalí',
  retiro: 'Retiro en Machalí',
};

const dateFmt = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' });

/** Pedidos de la tienda: datos para el despacho, estado del pago y marca de despachado. */
@Component({
  selector: 'app-order-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './order-manager.html',
  styleUrls: ['../image-manager/image-manager.css', './order-manager.css'],
})
export class OrderManager implements OnInit {
  private readonly api = inject(AdminApi);
  /** Evita que una respuesta atrasada pise a una búsqueda o pestaña más nueva. */
  private request = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;

  protected readonly tabs = TABS;
  protected readonly tab = signal(TABS[0]);
  protected readonly query = signal('');
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly notice = signal<{ text: string; ok: boolean } | null>(null);
  protected readonly orders = signal<ShopOrder[]>([]);
  protected readonly counts = signal<OrderList['counts'] | null>(null);
  protected readonly canDispatch = signal(true);
  protected readonly loadingMore = signal(false);
  /** Pedido que se está guardando. */
  protected readonly saving = signal<string | null>(null);

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly deliveryLabel = DELIVERY_LABEL;
  protected readonly fmt = (n: number) => clp.format(n);
  protected readonly date = (iso: string) => dateFmt.format(new Date(iso));
  protected readonly rut = formatRut;

  ngOnInit(): void {
    void this.load();
  }

  protected select(tab: (typeof TABS)[number]): void {
    this.tab.set(tab);
    void this.load();
  }

  protected search(value: string): void {
    this.query.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), 300);
  }

  protected async load(): Promise<void> {
    const request = ++this.request;
    this.status.set('loading');
    this.loadingMore.set(false);
    try {
      const data = await this.api.getOrders(this.tab().id, this.query().trim(), 0);
      if (request !== this.request) return;
      this.orders.set(data.orders);
      this.counts.set(data.counts);
      this.canDispatch.set(data.canDispatch);
      this.status.set('ready');
    } catch (err) {
      if (request !== this.request) return;
      this.error.set(err instanceof ApiError ? err.message : 'No se pudieron cargar los pedidos.');
      this.status.set('error');
    }
  }

  protected async more(): Promise<void> {
    const request = this.request;
    this.loadingMore.set(true);
    try {
      const data = await this.api.getOrders(this.tab().id, this.query().trim(), this.orders().length);
      if (request !== this.request) return;
      const known = new Set(this.orders().map((o) => o.id));
      this.orders.update((list) => [...list, ...data.orders.filter((o) => !known.has(o.id))]);
      this.counts.set(data.counts);
    } catch (err) {
      this.flash(err instanceof ApiError ? err.message : 'No se pudieron cargar más pedidos.', false);
    } finally {
      if (request === this.request) this.loadingMore.set(false);
    }
  }

  protected async setDispatched(o: ShopOrder, dispatched: boolean): Promise<void> {
    if (this.saving()) return;
    this.saving.set(o.id);
    try {
      await this.api.setDispatched(o.id, dispatched);
      const done = o.delivery === 'retiro' ? 'entregado' : 'despachado';
      this.flash(dispatched ? `Pedido ${o.number} marcado como ${done}.` : `Pedido ${o.number} volvió a "Por despachar".`);
      await this.load();
    } catch (err) {
      this.flash(err instanceof ApiError ? err.message : 'No se pudo guardar el cambio.', false);
    } finally {
      this.saving.set(null);
    }
  }

  protected async copy(o: ShopOrder): Promise<void> {
    try {
      await navigator.clipboard.writeText(shippingText(o));
      this.flash(`Datos de ${o.name} copiados.`);
    } catch {
      this.flash('El navegador no permitió copiar. Selecciona los datos y cópialos a mano.', false);
    }
  }

  protected whatsapp(o: ShopOrder): string | null {
    const number = whatsappNumber(o.phone);
    const text = `Hola ${o.name}, te escribimos de Amando Esencias por tu pedido ${o.number}.`;
    return number && `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  }

  private flash(text: string, ok = true): void {
    const notice = { text, ok };
    this.notice.set(notice);
    setTimeout(() => this.notice() === notice && this.notice.set(null), 6000);
  }
}
