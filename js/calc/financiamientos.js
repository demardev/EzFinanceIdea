/* La pestaña "Financiamientos" del banco contra las compras a cuotas de la app
   (fase 3). Función PURA: sin red, sin DOM.

   Cada financiamiento dice cuántas cuotas van (cuota_actual de cuotas_total) y
   cuánto falta. En la app: las cuotas con fecha hasta hoy (cobradas) y la suma
   de las que faltan. Se emparejan por plazo y monto total. */

import { sumar } from './dinero.js';

const centavos = (n) => Math.round(Number(n) * 100);

/** Cuántas cuotas lleva la compra hasta hoy y cuánto le falta. */
function avanceDe(compra, movimientos, hoy) {
  const cuotas = movimientos.filter((m) => m.compra_id === compra.id && m.cuota_num > 0);
  return {
    cobradas: cuotas.filter((m) => m.fecha <= hoy).length,
    falta: sumar(...cuotas.filter((m) => m.fecha > hoy).map((m) => m.monto)),
  };
}

/** La compra de la app que es ese financiamiento: mismo plazo y mismo monto (al centavo por cuota). */
function compraDe(banco, libres) {
  return libres.find((c) => c.num_cuotas === banco.cuotas_total
    && Math.abs(centavos(c.monto_total) - centavos(banco.saldo_inicial)) <= banco.cuotas_total) ?? null;
}

/**
 * @param lectura de normalizarLectura() con tipo 'financiamientos'
 * @returns { items: [{ banco, compra, estado: 'igual'|'distinta'|'falta', cobradasApp, faltaApp }],
 *            sobran: [{ compra, cobradasApp, faltaApp }], totalApp, totalBanco }
 */
export function compararFinanciamientos(lectura, { tarjeta, compras, movimientos, hoy }) {
  const libres = compras.filter((c) => c.tarjeta_id === tarjeta.id);
  const items = lectura.financiamientos.map((banco) => {
    const compra = compraDe(banco, libres);
    if (!compra) return { banco, compra: null, estado: 'falta', cobradasApp: 0, faltaApp: 0 };
    libres.splice(libres.indexOf(compra), 1);
    const { cobradas, falta } = avanceDe(compra, movimientos, hoy);
    const igual = cobradas === banco.cuota_actual && falta === banco.saldo_faltante;
    return { banco, compra, estado: igual ? 'igual' : 'distinta', cobradasApp: cobradas, faltaApp: falta };
  });
  const sobran = libres.map((compra) => ({ compra, ...renombrar(avanceDe(compra, movimientos, hoy)) }))
    .filter((s) => s.faltaApp > 0);
  return {
    items, sobran, totalBanco: lectura.total,
    totalApp: sumar(...items.map((i) => i.faltaApp), ...sobran.map((s) => s.faltaApp)),
  };
}

const renombrar = ({ cobradas, falta }) => ({ cobradasApp: cobradas, faltaApp: falta });
