import { formatRut } from './rut';

/** Pestañas de Pedidos en la intranet. */
export type OrderTab = 'por-despachar' | 'despachados' | 'otros';

export type OrderStatus =
  | 'pending' | 'approved' | 'in_process' | 'rejected' | 'cancelled' | 'refunded' | 'amount_mismatch' | 'error';

/** Pedido de la tienda tal como lo entrega la API de la intranet (hosting/api/lib/orders.php). */
export interface ShopOrder {
  id: string;
  number: string;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  dispatchedAt: string | null;
  name: string;
  rut: string;
  email: string;
  phone: string;
  /** envio = courier por pagar; local = despacho propio en Rancagua o Machalí. */
  delivery: 'envio' | 'local' | 'retiro';
  /** Recargo del despacho propio (0 en los demás), incluido en total. */
  deliveryFee: number;
  address: string;
  comuna: string;
  region: string;
  notes: string;
  items: { title: string; qty: number; subtotal: number; aromas: string[] }[];
  total: number;
  provider: string;
  paymentId: string;
}

export interface OrderList {
  orders: ShopOrder[];
  counts: Record<OrderTab, number>;
  /** false si falta la migración del despacho en la base de datos. */
  canDispatch: boolean;
}

/** Número para wa.me. Los teléfonos chilenos escritos sin código de país reciben el 56. null si no sirve. */
export function whatsappNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  if (/^9\d{8}$/.test(digits)) return '56' + digits;
  if (/^\d{8}$/.test(digits)) return '569' + digits;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** Datos del destinatario listos para pegar en el formulario del courier. */
export function shippingText(o: ShopOrder): string {
  return [
    o.name,
    o.rut && `RUT: ${formatRut(o.rut)}`,
    `Teléfono: ${o.phone}`,
    `Correo: ${o.email}`,
    o.address && `Dirección: ${o.address}`,
    o.comuna && `${o.comuna}, ${o.region}`,
    `Pedido: ${o.number}`,
  ].filter(Boolean).join('\n');
}
