/* Las tarjetas sin bajar todo su historial. Función PURA: sin red, sin DOM.

   La deuda de una tarjeta solo depende de CUÁNTO se cargó y se pagó antes del
   corte anterior, no de cada compra vieja: los pagos se aplican en cascada a
   lo más viejo primero, así que todo lo anterior cae en la misma cubeta.
   Entonces lo suelto de hace más de seis meses llega sumado por Postgres
   (sql/20_arrastre_tarjetas.sql, un renglón por tipo y tarjetas) y entra
   como un movimiento más, viejo, que la cascada trata igual que a los que
   resume. Las cuotas se bajan TODAS: su progreso y la regla de las que ya
   venían pagadas necesitan cada una. Así la deuda sale igual al centavo
   (lo prueba js/pruebas/arrastre-tarjetas.js contra miles de casos). */

import { sumar } from './dinero.js';
import { sumarMeses, sumarDias, mesDe } from './fechas.js';

/** Seis meses cubren de sobra el corte anterior (a lo más ~2 meses atrás)
    y dejan ver en el detalle varios cortes con cada movimiento. */
export function inicioDeVentana(hoy) {
  return `${mesDe(sumarMeses(hoy, -6))}-01`;
}

/** Lo que se baja fila por fila: lo reciente y toda cuota. */
export const entraEnVentana = (m, desde) => m.fecha >= desde || Boolean(m.compra_id);

const tocaTarjeta = (m) => Boolean(m.tarjeta_id || m.tarjeta_destino_id);

/** Lo mismo que suma Postgres, para las pruebas: lo suelto anterior a la
    ventana, agrupado por tipo y tarjetas. */
export function agruparAnteriores(movimientos, desde) {
  const grupos = new Map();
  for (const m of movimientos) {
    if (!tocaTarjeta(m) || entraEnVentana(m, desde)) continue;
    const clave = [m.tipo, m.tarjeta_id ?? '', m.tarjeta_destino_id ?? ''].join('|');
    const previo = grupos.get(clave);
    grupos.set(clave, { tipo: m.tipo, tarjeta_id: m.tarjeta_id ?? null,
                        tarjeta_destino_id: m.tarjeta_destino_id ?? null,
                        monto: sumar(previo?.monto ?? 0, m.monto) });
  }
  return [...grupos.values()];
}

/**
 * Los movimientos de tarjetas listos para cualquier cálculo de deuda: los de
 * la ventana más un movimiento por grupo sumado, fechado el día anterior a la
 * ventana. Si llegara algo anterior suelto, se quita: ya viene en los grupos.
 */
export function conArrastre(movimientos, grupos, desde) {
  const fecha = sumarDias(desde, -1);
  const resumidos = grupos.map((g) => ({
    id: `arrastre-${g.tipo}-${g.tarjeta_id ?? ''}-${g.tarjeta_destino_id ?? ''}`,
    tipo: g.tipo, monto: Number(g.monto), fecha,
    tarjeta_id: g.tarjeta_id ?? null, tarjeta_destino_id: g.tarjeta_destino_id ?? null,
    cuenta_id: null, cuenta_destino_id: null, compra_id: null,
    descripcion: 'Movimientos anteriores, sumados', arrastre: true,
  }));
  return [...movimientos.filter((m) => !tocaTarjeta(m) || entraEnVentana(m, desde)), ...resumidos];
}
