/* Qué tan completo está lo que alimenta el plan: cuentas, ingresos con día,
   gastos fijos y gastos variables. Lo muestra la tarjeta de Ajustes y es lo
   mismo que vigila el recordatorio de los domingos. Función PURA. */

import { hayGastosVariables } from './linea-tiempo.js';

const PLAN = '#/ajustes/plan';
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function lista(nombres) {
  const n = nombres.length > 3 ? [...nombres.slice(0, 2), `${nombres.length - 2} más`] : nombres;
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0];
}

function paso(clave, titulo, hecho, detalle, falta, ruta = PLAN) {
  return { clave, titulo, hecho, detalle: hecho ? detalle : falta, ruta };
}

/**
 * @param cuentas   las activas
 * @param planItems todos los del plan; los pausados no cuentan
 * @returns { hechos, pasos: [{ clave, titulo, hecho, detalle, ruta }] }
 */
export function pasosDelPlan({ cuentas, planItems }) {
  const activos = planItems.filter((i) => i.activo);
  const ingresos = activos.filter((i) => i.clase === 'ingreso' && i.dia_mes);
  const fijos = activos.filter((i) => i.clase === 'gasto' && i.variabilidad === 'fijo');
  const variables = activos.filter((i) => i.clase === 'gasto' && i.variabilidad === 'variable');
  const [primero] = ingresos;
  const pasos = [
    paso('cuentas', 'Cuentas', cuentas.length > 0, plural(cuentas.length, 'cuenta', 'cuentas'),
      'Dónde tienes tu dinero', '#/ajustes/cuentas'),
    paso('ingresos', 'Ingresos con día', ingresos.length > 0,
      primero && `${primero.nombre}, el ${primero.dia_mes}${ingresos.length > 1 ? ` y ${ingresos.length - 1} más` : ''}`,
      'Tu sueldo y qué día llega'),
    paso('fijos', 'Gastos fijos', fijos.length > 0, plural(fijos.length, 'pago al mes', 'pagos al mes'),
      'Renta, servicios, suscripciones'),
    paso('variables', 'Gastos variables', hayGastosVariables(activos),
      lista(variables.map((i) => i.nombre)), 'Comida, gasolina, salidas'),
  ];
  return { hechos: pasos.filter((p) => p.hecho).length, pasos };
}
