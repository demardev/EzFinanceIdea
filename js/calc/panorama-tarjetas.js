/* Lo que la pantalla de Tarjetas necesita para pintarse y que no es la deuda
   misma: el resumen de la lista, la línea del ciclo, el reparto de los cargos
   y los movimientos por día. Función PURA: sin red, sin DOM. */

import { sumar } from './dinero.js';
import { diasEntre, partes } from './fechas.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const entre0y1 = (n) => Math.min(1, Math.max(0, n));

/** Dónde caen hoy y la fecha de pago en el ciclo, de un corte al siguiente (0 a 1). */
export function posicionEnCiclo(ciclo) {
  const largo = diasEntre(ciclo.fechaUltimoCorte, ciclo.fechaProximoCorte);
  const en = (fecha) => entre0y1(diasEntre(ciclo.fechaUltimoCorte, fecha) / largo);
  return { hoy: en(ciclo.hoy), pago: en(ciclo.fechaLimiteDelCorte) };
}

/**
 * Lo que se debe en todas y el pago que vence primero.
 * @param filas [{ tarjeta, deuda, ciclo }] ya calculadas
 */
export function resumenDeTarjetas(filas) {
  const conPago = filas.filter((f) => f.deuda.aPagarAhora > 0)
    .sort((a, b) => a.ciclo.fechaLimiteDelCorte.localeCompare(b.ciclo.fechaLimiteDelCorte));
  const primero = conPago[0];
  return {
    deudaTotal: sumar(...filas.map((f) => f.deuda.deudaTotal)),
    proximoPago: primero ? {
      id: primero.tarjeta.id,
      nombre: primero.tarjeta.nombre,
      monto: primero.deuda.aPagarAhora,
      fecha: primero.ciclo.fechaLimiteDelCorte,
      dias: primero.ciclo.diasParaLimite,
    } : null,
  };
}

/**
 * Cómo se repartieron los cargos: lo que queda de deuda, lo pagado, los
 * reembolsos y lo pasado a minicuotas. Las fracciones son para la barra.
 * @param d el desglose de calc/desglose-tarjeta.js
 */
export function repartoDeCargos(d) {
  const piezas = [['deuda', d.deudaTotal], ['pagos', d.pagos],
                  ['reembolsos', d.reembolsos], ['minicuotas', d.minicuotas]]
    .filter(([, monto]) => monto > 0);
  const base = sumar(...piezas.map(([, monto]) => monto));
  return {
    cargos: sumar(d.saldoInicial, d.cargos),
    partes: piezas.map(([clave, monto]) => ({ clave, monto, fraccion: monto / base })),
  };
}

/** Junta los movimientos consecutivos del mismo día, en el orden en que llegan. */
export function porDia(movimientos) {
  const grupos = [];
  movimientos.forEach((m) => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.fecha === m.fecha) ultimo.movimientos.push(m);
    else grupos.push({ fecha: m.fecha, movimientos: [m] });
  });
  return grupos;
}

/** '2026-12-17' -> 'jueves'. Con el constructor local, nunca con la cadena. */
export function nombreDelDia(iso) {
  const { anio, mes, dia } = partes(iso);
  return DIAS[new Date(anio, mes - 1, dia).getDay()];
}
