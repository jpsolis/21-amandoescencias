import { shippingText, whatsappNumber, type ShopOrder } from './orders';

describe('Pedidos', () => {
  it('arma el número de WhatsApp con código de país', () => {
    expect(whatsappNumber('+56 9 1234 5678')).toBe('56912345678');
    expect(whatsappNumber('9 1234 5678')).toBe('56912345678');
    expect(whatsappNumber('12345678')).toBe('56912345678');
    expect(whatsappNumber('123')).toBeNull();
  });

  it('arma los datos de envío sin líneas vacías', () => {
    const order = {
      number: 'AE-00000007', name: 'Ana Ejemplo', rut: '12345678-5', phone: '+56 9 1234 5678', email: 'ana@example.com',
      address: 'Calle Uno 123', comuna: 'Talca', region: 'Maule',
    } as ShopOrder;
    expect(shippingText(order)).toBe(
      'Ana Ejemplo\nRUT: 12.345.678-5\nTeléfono: +56 9 1234 5678\nCorreo: ana@example.com\nDirección: Calle Uno 123\nTalca, Maule\nPedido: AE-00000007',
    );
    expect(shippingText({ ...order, rut: '', address: '', comuna: '', region: '' })).toBe(
      'Ana Ejemplo\nTeléfono: +56 9 1234 5678\nCorreo: ana@example.com\nPedido: AE-00000007',
    );
  });
});
