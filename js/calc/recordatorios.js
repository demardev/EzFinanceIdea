/* El recordatorio del mediodía, para que la app se use y el plan esté al día.
   Función PURA: sin red, sin DOM; la corre la Edge Function `avisar`.

   Uno al día como mucho, el más importante, y ninguno si hoy ya registraste
   algo. Sin montos y sin insistir: cada uno sale en días contados (el día
   después, a los 3 y a los 7 días, los domingos), así que no hace falta
   guardar cuándo se mandó. */

import { diasEntre, partes, sumarDias } from './fechas.js';
import { ocurrenciasMensuales } from './plan/recurrencia.js';
import { yaRegistrado } from './plan/registrado.js';
import { hayGastosVariables, ingresosSinFecha } from './plan/linea-tiempo.js';

function lista(nombres) {
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0];
}

const mensaje = (titulo, cuerpo, url = './#/movimientos') =>
  ({ titulo, cuerpo, url, etiqueta: 'recordatorio' });

/* Los items del plan que tocaban ayer y no tienen movimiento que los cubra. */
function deAyerSinRegistrar(planItems, clase, hoy, movimientos) {
  const ayer = sumarDias(hoy, -1);
  return planItems
    .filter((i) => i.activo && i.clase === clase && i.dia_mes && !i.tarjeta_id
                   && (clase === 'ingreso' || i.variabilidad === 'fijo'))
    .filter((i) => ocurrenciasMensuales(i.dia_mes, ayer, ayer).length
                   && !yaRegistrado(i, ayer, movimientos))
    .map((i) => i.nombre);
}

function pagos(nombres) {
  const varios = nombres.length > 1;
  return mensaje('Pagos de ayer', `¿Ya pagaste ${lista(nombres)}? `
    + `Regístralo${varios ? 's' : ''} para que tu plan ${varios ? 'los' : 'lo'} descuente.`);
}

function ingresos(nombres) {
  const varios = nombres.length > 1;
  return mensaje('Ingresos de ayer', `¿Ya te ${varios ? 'cayeron' : 'cayó el'} ${lista(nombres)}? `
    + `Regístralo${varios ? 's' : ''} y tu plan se acomoda.`);
}

const SIN_REGISTRAR = {
  3: 'Llevas 3 días sin registrar movimientos. Pon al día lo de estos días y tu plan seguirá siendo útil.',
  7: 'Llevas una semana sin registrar movimientos. Cuando tengas un momento, pon al día lo de estos días.',
};

function esDomingo(iso) {
  const { anio, mes, dia } = partes(iso);
  return new Date(anio, mes - 1, dia).getDay() === 0;
}

function faltaAlPlan(planItems) {
  if (!hayGastosVariables(planItems)) {
    return 'Tu plan no sabe cuánto gastas en comida o gasolina. Agrégalo en Ajustes y será más preciso.';
  }
  const sinFecha = ingresosSinFecha(planItems);
  if (!sinFecha.length) return null;
  return `Tu plan no cuenta ${lista(sinFecha)} porque no ${sinFecha.length > 1 ? 'tienen' : 'tiene'} `
    + `día fijo. Ponle${sinFecha.length > 1 ? 's' : ''} un día en Ajustes y entrará en el plan.`;
}

/**
 * @param ultimoRegistro 'YYYY-MM-DD' (en tu zona) del último movimiento que
 *        registraste, por cuándo lo registraste y no por su fecha; null si nunca
 * @param movimientos    los de alrededor de ayer, para saber qué ya está
 * @returns el mensaje listo para enviarPush(), o null
 */
export function elegirRecordatorio({ hoy, ultimoRegistro, planItems, movimientos }) {
  if (ultimoRegistro === hoy) return null;
  const pagosPendientes = deAyerSinRegistrar(planItems, 'gasto', hoy, movimientos);
  if (pagosPendientes.length) return pagos(pagosPendientes);
  const ingresosPendientes = deAyerSinRegistrar(planItems, 'ingreso', hoy, movimientos);
  if (ingresosPendientes.length) return ingresos(ingresosPendientes);
  const dias = ultimoRegistro ? diasEntre(ultimoRegistro, hoy) : null;
  if (SIN_REGISTRAR[dias]) return mensaje('Tus movimientos', SIN_REGISTRAR[dias]);
  const falta = esDomingo(hoy) ? faltaAlPlan(planItems) : null;
  return falta ? mensaje('Tu plan', falta, './#/ajustes/plan') : null;
}
