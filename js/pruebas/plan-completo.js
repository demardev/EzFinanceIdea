/* Pruebas de calc/plan/completo.js — escritas antes que la implementación.
   Qué tan completo está lo que alimenta el plan: los cuatro pasos de la
   tarjeta de Ajustes. */

import { describir, igual } from './marco.js';
import { pasosDelPlan } from '../calc/plan/completo.js';

const item = (nombre, clase, extra = {}) =>
  ({ nombre, clase, variabilidad: 'fijo', dia_mes: 1, activo: true, ...extra });
const CUENTAS = [{ id: 'a' }, { id: 'b' }];

describir('plan completo — los cuatro pasos', (caso) => {
  caso('vacío: nada hecho, y cada paso dice qué falta', () => {
    const r = pasosDelPlan({ cuentas: [], planItems: [] });
    igual(r.hechos, 0);
    igual(r.pasos.map((p) => [p.clave, p.hecho, p.detalle, p.ruta]), [
      ['cuentas', false, 'Dónde tienes tu dinero', '#/ajustes/cuentas'],
      ['ingresos', false, 'Tu sueldo y qué día llega', '#/ajustes/plan'],
      ['fijos', false, 'Renta, servicios, suscripciones', '#/ajustes/plan'],
      ['variables', false, 'Comida, gasolina, salidas', '#/ajustes/plan'],
    ]);
  });

  caso('hecho: dice lo que ya tienes', () => {
    const r = pasosDelPlan({ cuentas: CUENTAS, planItems: [
      item('Salario', 'ingreso', { dia_mes: 28 }),
      item('Renta', 'gasto'), item('Netflix', 'gasto', { tarjeta_id: 't' }),
      item('Comida', 'gasto', { variabilidad: 'variable', dia_mes: null }),
    ] });
    igual(r.hechos, 4);
    igual(r.pasos.map((p) => p.detalle),
      ['2 cuentas', 'Salario, el 28', '2 pagos al mes', 'Comida']);
  });

  caso('singular, varios ingresos y los pausados no cuentan', () => {
    const r = pasosDelPlan({ cuentas: [{ id: 'a' }], planItems: [
      item('Salario', 'ingreso', { dia_mes: 28 }), item('Bono', 'ingreso', { dia_mes: 15 }),
      item('Renta', 'gasto'), item('Gym', 'gasto', { activo: false }),
    ] });
    igual(r.pasos.map((p) => p.detalle).slice(0, 3), ['1 cuenta', 'Salario, el 28 y 1 más', '1 pago al mes']);
    igual(r.hechos, 3);
  });

  caso('un ingreso sin día no cuenta como ingreso con día', () => {
    const r = pasosDelPlan({ cuentas: CUENTAS, planItems: [item('Comisiones', 'ingreso', { dia_mes: null })] });
    igual(r.pasos[1].hecho, false);
  });
});
