/** RUT chileno: limpieza, validación (módulo 11) y formato. El servidor repite la validación (shop.php). */

/** Deja solo el cuerpo y el dígito verificador, sin puntos ni guion: "12.345.678-k" → "12345678K". */
function compact(value: string): string {
  return value.replace(/[.\s\-–]/g, '').toUpperCase();
}

/** Dígito verificador que corresponde al cuerpo del RUT. */
function checkDigit(body: string): string {
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const r = 11 - (sum % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}

export function isValidRut(value: string): boolean {
  const m = /^0*([1-9]\d{6,7})([\dK])$/.exec(compact(value));
  return !!m && checkDigit(m[1]) === m[2];
}

/** "123456785" → "12.345.678-5". Si no es un RUT válido, lo devuelve tal como se escribió. */
export function formatRut(value: string): string {
  if (!isValidRut(value)) return value;
  const clean = compact(value).replace(/^0+/, '');
  return clean.slice(0, -1).replace(/\B(?=(\d{3})+$)/g, '.') + '-' + clean.slice(-1);
}
