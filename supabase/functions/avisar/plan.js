/* La agenda del Plan para los avisos, con los MISMOS repos y cálculos que la
   pantalla (repos/plan-datos.js, calc/plan/correr.js). El horizonte es fijo:
   el que eliges en el teléfono vive en ese teléfono. */

import { repoMovimientos } from '../../../js/repos/movimientos.js';
import { repoTarjetas } from '../../../js/repos/tarjetas.js';
import { repoCompras } from '../../../js/repos/compras.js';
import { repoPlanItems } from '../../../js/repos/plan-items.js';
import { repoCuentas } from '../../../js/repos/cuentas.js';
import { cargarDatosDelPlan } from '../../../js/repos/plan-datos.js';
import { planCompleto, nombresDelPlan } from '../../../js/calc/plan/correr.js';
import { agendaDelPlan } from '../../../js/calc/plan/agenda.js';
import { avisoDeHoy } from '../../../js/calc/avisos-plan.js';
import { sumarDias } from '../../../js/calc/fechas.js';
import { nivelAvisado, guardarNivelAvisado } from './servidor.js';

const HORIZONTE = 30;   // días

async function planDe(cliente, hoy) {
  const { datos, saldos } = await cargarDatosDelPlan({
    planItems: repoPlanItems(cliente), cuentas: repoCuentas(cliente),
    tarjetas: repoTarjetas(cliente), movimientos: repoMovimientos(cliente),
    compras: repoCompras(cliente),
  }, hoy);
  const { base, v } = planCompleto(datos, saldos, hoy, sumarDias(hoy, HORIZONTE));
  return { agenda: agendaDelPlan(base), nombres: nombresDelPlan(datos), actual: v.nivel };
}

/** Lo que el cierre del día necesita del plan. Si algo falla, undefined: el
    cierre sale como antes, sin la agenda. */
export async function planParaElCierre(cliente, userId, hoy) {
  try {
    const plan = await planDe(cliente, hoy);
    /* Sin la tabla (falta sql/22) solo se pierde el aviso de cambio. */
    const anterior = await nivelAvisado(userId).catch(() => undefined);
    await guardarNivelAvisado(userId, plan.actual).catch(() => {});
    return { ...plan, anterior };
  } catch (e) {
    console.error(`[plan] ${userId}: ${e.message}`);
    return undefined;
  }
}

/** El aviso de la mañana, o null si hoy la agenda no tiene nada.
    El plan da por hecho lo que tiene fecha de hoy (ya está en el saldo), así
    que el día se mira desde anoche: si no, el sueldo que llega hoy no saldría. */
export async function avisoDeLaManana(cliente, hoy) {
  const { agenda, nombres } = await planDe(cliente, sumarDias(hoy, -1));
  return avisoDeHoy(agenda, hoy, nombres);
}
