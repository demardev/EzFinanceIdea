/* El texto de las notificaciones push: el cierre del día (8 pm) y el aviso de
   Por confirmar. Función PURA: sin red, sin DOM. La usa la Edge Function
   `avisar` (supabase/functions/avisar/), que corre este mismo archivo.

   Nunca lleva montos: la notificación se ve en la pantalla bloqueada. */

import { diasEntre, sumarDias } from './fechas.js';
import { lineaMananaDelPlan, lineaPorMover, lineaCambioDeNivel, urlDelDia } from './avisos-plan.js';

const conPlural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/* Cómo se lee cada clase de vencimiento en "Mañana: …". */
const FORMA = {
  pago: (nombre) => `pago de ${nombre}`,
  corte: (nombre) => `corte de ${nombre}`,
  gasto: (nombre) => nombre,
  ingreso: (nombre) => `entra ${nombre}`,
};

function lineaRegistro(movimientos, hoy) {
  /* Las cuotas se cargan solas: no son algo que tú hayas registrado hoy. */
  const n = movimientos.filter((m) => m.fecha === hoy && !m.compra_id).length;
  if (!n) return 'Hoy no has registrado movimientos.';
  return `Hoy registraste ${conPlural(n, 'movimiento', 'movimientos')}. ¿Falta alguno?`;
}

function lineaManana(vencimientos) {
  const manana = vencimientos.filter((v) => v.dias === 1);
  if (!manana.length) return null;
  return `Mañana: ${manana.map((v) => (FORMA[v.clase] ?? FORMA.gasto)(v.nombre)).join(', ')}.`;
}

/* Un préstamo sale si se atrasó o si toca mañana. Sin montos, como todo aquí. */
function partePrestamo({ prestamo, estado }, hoy) {
  const { persona, direccion } = prestamo;
  if (estado.atraso > 0) {
    return direccion === 'me_deben' ? `${persona} se atrasó` : `vas atrasado con ${persona}`;
  }
  if (diasEntre(hoy, estado.proximo.fecha) !== 1) return null;
  return direccion === 'me_deben' ? `mañana te paga ${persona}` : `mañana le pagas a ${persona}`;
}

function lineaPrestamos(prestamos, hoy) {
  const partes = prestamos.map((p) => partePrestamo(p, hoy)).filter(Boolean);
  return partes.length ? `Préstamos: ${partes.join(', ')}.` : null;
}

/* Con la agenda del Plan, "Mañana" sale de ella (con qué se paga cada cosa) y
   de los vencimientos solo quedan los cortes, que el plan no agenda. */
function lineasDelPlan(plan, vencimientos, hoy) {
  if (!plan) return { manana: lineaManana(vencimientos), mover: null, cambio: null };
  const cortes = vencimientos.filter((v) => v.dias === 1 && v.clase === 'corte').map((v) => v.nombre);
  return {
    manana: lineaMananaDelPlan(plan.agenda, hoy, cortes),
    mover: lineaPorMover(plan.agenda, hoy, plan.nombres),
    cambio: lineaCambioDeNivel(plan.anterior, plan.actual),
  };
}

function urlDelCierre(plan, { manana, mover, cambio }, hoy) {
  if (plan && (manana || mover)) return urlDelDia(sumarDias(hoy, 1));
  return cambio ? './#/plan' : './#/resumen';
}

/**
 * @param movimientos los cercanos a hoy (sirven los del Resumen)
 * @param vencimientos lo de proximosVencimientos(); se toma lo de mañana
 * @param porConfirmar cuántos esperan en la bandeja
 * @param cobrosViejos cuántos recibos del negocio te deben desde hace 7+ días
 * @param prestamos  los avisos de resumenPrestamos() (calc/prestamos.js)
 * @param plan  { agenda, nombres, anterior, actual } — opcional (avisos-plan.js)
 */
export function armarResumenDiario({ movimientos, vencimientos = [], porConfirmar = 0,
                                     cobrosViejos = 0, prestamos = [], plan }, hoy) {
  const delPlan = lineasDelPlan(plan, vencimientos, hoy);
  const lineas = [
    lineaRegistro(movimientos, hoy),
    porConfirmar ? `Tienes ${porConfirmar} por confirmar.` : null,
    delPlan.manana,
    delPlan.mover,
    cobrosViejos
      ? `Te deben ${conPlural(cobrosViejos, 'recibo', 'recibos')} desde hace una semana o más.`
      : null,
    lineaPrestamos(prestamos, hoy),
    delPlan.cambio,
  ];
  return { titulo: 'Cierre del día', cuerpo: lineas.filter(Boolean).join('\n'),
           url: urlDelCierre(plan, delPlan, hoy), etiqueta: 'resumen-diario' };
}

const LLEGO = {
  applepay: 'Llegó una compra de Apple Pay.',
  sms: 'Llegó un aviso del banco.',
  correo: 'Llegó un correo del banco.',
};

/** Al entrar algo a la bandeja. Misma etiqueta: varias seguidas se juntan en una. */
export function mensajeBandeja(origen) {
  return { titulo: 'Por confirmar', cuerpo: LLEGO[origen] ?? 'Llegó algo nuevo.',
           url: './#/resumen', etiqueta: 'bandeja' };
}
