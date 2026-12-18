/* Correr el plan completo, igual en la pantalla Plan que en los avisos del
   servidor. Función PURA: recibe los datos ya cargados (repos/plan-datos.js). */

import { construirLineaTiempo, colchonDelPeriodo } from './linea-tiempo.js';
import { asignar } from './asignar.js';
import { evaluar } from './veredicto.js';

/**
 * Los INGRESOS variables siempre van al mínimo —escenario conservador, como
 * pide el spec— y lo que cambia entre corridas es el colchón de GASTOS
 * variables.
 */
export function correrPlan(datos, saldos, hoy, hasta, escenarioGastos) {
  const eventos = construirLineaTiempo(datos, { hoy, hasta, escenario: 'min', escenarioGastos });
  const colchon = colchonDelPeriodo(datos.planItems, escenarioGastos, hoy, hasta);
  return asignar({ eventos, saldos, colchon, desde: hoy, hasta });
}

/** Dos corridas: la base con los variables al mínimo y la pesimista al máximo.
    La diferencia es la frase del rango; juntas dan el veredicto. */
export function planCompleto(datos, saldos, hoy, hasta) {
  const base = correrPlan(datos, saldos, hoy, hasta, 'min');
  const pesimista = correrPlan(datos, saldos, hoy, hasta, 'max');
  return { base, pesimista, v: evaluar({ base, pesimista }) };
}

/** id → nombre de cuentas y tarjetas, para decir "de BAC a Cuscatlan". */
export function nombresDelPlan({ cuentas, tarjetas }) {
  const mapa = {};
  [...cuentas, ...tarjetas].forEach((x) => { mapa[x.id] = x.nombre; });
  return mapa;
}
