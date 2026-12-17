import { formatRut, isValidRut } from './rut';

describe('RUT', () => {
  it('acepta RUT válidos con o sin puntos y guion, incluidos los dígitos K y 0', () => {
    for (const rut of ['12.345.678-5', '12345678-5', '123456785', ' 12 345 678-5 ', '7.654.321-6', '10.000.013-K', '10000013k', '10.000.004-0']) {
      expect(isValidRut(rut)).withContext(rut).toBeTrue();
    }
  });

  it('rechaza dígito verificador incorrecto, incompletos y texto', () => {
    for (const rut of ['', '12.345.678-9', '12345678', '1-9', '00000000-0', 'abc', '123.456.789-2']) {
      expect(isValidRut(rut)).withContext(rut).toBeFalse();
    }
  });

  it('formatea solo los válidos', () => {
    expect(formatRut('123456785')).toBe('12.345.678-5');
    expect(formatRut('10000013k')).toBe('10.000.013-K');
    expect(formatRut('12345678-9')).toBe('12345678-9');
  });
});
