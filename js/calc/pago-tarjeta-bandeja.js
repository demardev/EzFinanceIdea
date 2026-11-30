/* Un aviso de Por confirmar que en realidad es un pago a una tarjeta (el SMS
   del banco solo dice de qué cuenta salió el dinero, no a dónde fue).
   Función PURA: sin red, sin DOM. La usa pages/resumen/bandeja-pago-tarjeta.js. */

import { sumar } from './dinero.js';

/** ¿Se ofrece "Pago de tarjeta"? Solo un aviso del banco de dinero que sale,
    y no de una tarjeta: con tarjeta (o Apple Pay) es una compra. */
export function puedeSerPagoDeTarjeta(entrada, borrador) {
  return Boolean(entrada.aviso) && borrador.tipo === 'egreso'
    && !String(borrador.origen ?? '').startsWith('tarjeta:');
}

/** La cuenta de la que salió, si el aviso ya se sabe de cuál es. */
export function cuentaDelBorrador(borrador) {
  const [clase, id] = String(borrador.origen ?? '').split(':');
  return clase === 'cuenta' ? id ?? '' : '';
}

/* Qué tan lejos está el monto de lo que toca pagar o de lo que se debe. */
const distancia = ({ deuda }, monto) => Math.min(
  Math.abs(sumar(monto, -deuda.aPagarAhora)), Math.abs(sumar(monto, -deuda.deudaTotal)));

/**
 * Las tarjetas en el orden en que se ofrecen: primero las que se pagan desde
 * esa cuenta, y entre ellas la de saldo al corte o deuda más cerca del monto.
 * @param conDeudas [{ tarjeta, deuda }] — deuda de calcularDeuda()
 * @returns [{ tarjeta, deuda, sugerida }]
 */
export function tarjetasParaPago(conDeudas, { cuentaId, monto }) {
  const deLaCuenta = (t) => (cuentaId && t.tarjeta.cuenta_pago_id === cuentaId ? 0 : 1);
  return [...conDeudas]
    .sort((a, b) => deLaCuenta(a) - deLaCuenta(b) || distancia(a, monto) - distancia(b, monto))
    .map((t, i) => ({ ...t, sugerida: i === 0 }));
}
