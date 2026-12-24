/** Pasarelas de pago compartidas por el carro y la inscripción a cursos. */

export type ProviderId = 'transbank' | 'mercadopago';

/** Pasarela ofrecida por el servidor (GET /api/payment-info → providers). */
export interface PaymentProvider {
  id: ProviderId;
  label: string;
  test?: boolean;
}

/** Descripción breve de cada medio de pago en los formularios. */
export const PROVIDER_HINTS: Record<ProviderId, string> = {
  transbank: 'Tarjetas de débito, crédito y prepago (Transbank)',
  mercadopago: 'Tarjetas, saldo en Mercado Pago y otros medios',
};

/** Respuesta al iniciar un pago: Webpay entrega url + token; Mercado Pago, una URL. */
export interface CheckoutResponse {
  orderId?: string;
  checkoutUrl?: string;
  redirect?: { url: string; token: string };
  error?: string;
}

/** Comuna con despacho propio y su recargo por pedido (los define el servidor). */
export interface LocalDelivery {
  comuna: string;
  fee: number;
}

/** Pasarelas y despacho propio disponibles; listas vacías si no se pudo consultar. */
export async function fetchPaymentInfo(): Promise<{ providers: PaymentProvider[]; localDelivery: LocalDelivery[] }> {
  try {
    const res = await fetch('/api/payment-info');
    if (!res.ok) return { providers: [], localDelivery: [] };
    const info = (await res.json()) as { providers?: PaymentProvider[]; localDelivery?: LocalDelivery[] };
    return {
      providers: (info.providers ?? []).filter((p) => p.id in PROVIDER_HINTS),
      localDelivery: info.localDelivery ?? [],
    };
  } catch {
    return { providers: [], localDelivery: [] };
  }
}

/** Solo las pasarelas (inscripción a cursos). */
export async function fetchPaymentProviders(): Promise<PaymentProvider[]> {
  return (await fetchPaymentInfo()).providers;
}

/** "Serás redirigido a …" según la pasarela elegida. */
export function gatewayName(label: string): string {
  return label === 'Webpay' ? 'Webpay (Transbank)' : label || 'la plataforma de pago';
}

/**
 * Envía al comprador a la pasarela. Devuelve false si la respuesta no trae a dónde ir.
 * Webpay exige llegar con un formulario POST que lleve el token en el campo token_ws.
 */
export function goToGateway(data: CheckoutResponse): boolean {
  if (data.redirect?.url && data.redirect.token) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = data.redirect.url;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'token_ws';
    input.value = data.redirect.token;
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
    return true;
  }
  if (data.checkoutUrl) {
    window.location.href = data.checkoutUrl;
    return true;
  }
  return false;
}
