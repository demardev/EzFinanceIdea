/* La agenda del plan: el horizonte por mes y por día. Qué entra, qué hay que
   mover entre cuentas y qué sale, con qué ingreso se paga y cuánto queda al
   cerrar el día. También la pestaña "Por mover". Recibe todo calculado
   (calc/plan/agenda.js): aquí no se suma nada. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha, nombreDelMes } from '../../calc/fechas.js';
import { nombreDelDia } from '../../calc/panorama-tarjetas.js';

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const cuenta = (nombres, id) => `<strong>${escapar(nombres[id] ?? id)}</strong>`;

function conQue(e) {
  if (e.falta) return `<span class="neg">faltan ${textoMonto(e.falta)}</span>`;
  return e.con.esHoy ? 'con lo que tienes hoy'
    : `con ${escapar(e.con.nombre)} del ${formatearFecha(e.con.fecha)}`;
}

/* Junto al monto de cada transferencia sugerida, en la Agenda y en Por mover:
   abre el formulario ya lleno (mover.js). */
function botonRegistrar({ desde, hacia, monto, antesDe }, nombres) {
  return `<button class="icono-btn btn-mover" type="button" data-registrar-mover data-desde="${desde}"
    data-hacia="${hacia}" data-monto="${monto}" data-antes-de="${antesDe}"
    aria-label="Registrar la transferencia de ${escapar(nombres[desde] ?? '')} a ${escapar(nombres[hacia] ?? '')}">
    ${icono('plus', 16)}</button>`;
}

function evento(e, nombres) {
  if (e.tipo === 'mover') {
    return `
      <div class="ev ev-mover"><span class="ev-ico">${icono('arrows', 16)}</span>
        <span class="crece"><span class="ev-nombre">Mueve de ${cuenta(nombres, e.desde)} a ${cuenta(nombres, e.hacia)}</span>
          <span class="ev-sub">antes de pagar lo de este día</span></span>
        <span class="monto warn">${textoMonto(e.monto)}</span>
        ${botonRegistrar({ ...e, antesDe: e.fecha }, nombres)}</div>`;
  }
  const entra = e.tipo === 'entra';
  return `
    <div class="ev ${entra ? 'ev-entra' : ''}">
      <span class="ev-ico">${icono(entra ? 'entra' : e.origen === 'tarjeta' ? 'card' : 'sale', 16)}</span>
      <span class="crece"><span class="ev-nombre truncar">${escapar(e.nombre)}</span>
        ${entra ? '' : `<span class="ev-sub truncar">${conQue(e)}</span>`}</span>
      <span class="monto ${entra ? 'pos' : 'neg'}">${entra ? '+' : '−'}${textoMonto(e.monto)}</span></div>`;
}

function dia(d, nombres) {
  return `
    <div class="dia" data-dia="${d.fecha}">
      <p class="dia-cabeza"><span>${mayuscula(nombreDelDia(d.fecha))} ${formatearFecha(d.fecha)}</span>
        <span>quedan <span class="monto ${d.saldo < 0 ? 'neg' : ''}">${textoMonto(d.saldo)}</span></span></p>
      ${d.eventos.map((e) => evento(e, nombres)).join('')}
    </div>`;
}

/** @param agenda resultado de agendaDelPlan() */
export function pestanaAgenda(agenda, nombres) {
  if (!agenda.meses.length) return '<p class="tenue">No hay ingresos ni pagos en este horizonte.</p>';
  return `
    <div class="agenda">
      <div class="dia dia-hoy">
        <p class="dia-cabeza"><span>Hoy ${formatearFecha(agenda.hoy.fecha)}</span></p>
        <div class="ev"><span class="ev-ico">${icono('wallet', 16)}</span>
          <span class="crece ev-nombre">Lo que tienes en tus cuentas</span>
          <span class="monto">${textoMonto(agenda.hoy.saldo)}</span></div>
      </div>
      ${agenda.meses.map((m) => `
        <section class="agenda-mes">
          <p class="mes-cabeza"><span>${mayuscula(nombreDelMes(m.mes))}</span>
            <span class="tenue-2">entra <span class="monto pos">${textoMonto(m.entra)}</span>
              · sale <span class="monto">${textoMonto(m.sale)}</span></span></p>
          ${m.dias.map((d) => dia(d, nombres)).join('')}
        </section>`).join('')}
    </div>`;
}

/** @param mover resultado de moverPorFecha() */
export function pestanaPorMover(mover, nombres) {
  return `
    <div class="por-mover">
      <p class="tenue-2">Para que cada pago salga de su cuenta, pasa este dinero antes de la fecha.</p>
      ${mover.map((m) => `
        <div class="por-mover-fila">
          <span class="ev-ico">${icono('arrows', 16)}</span>
          <span class="crece">Antes del ${formatearFecha(m.antesDe)}
            <span class="ev-sub">de ${cuenta(nombres, m.desde)} a ${cuenta(nombres, m.hacia)}</span></span>
          <span class="monto">${textoMonto(m.monto)}</span>
          ${botonRegistrar(m, nombres)}
        </div>`).join('')}
    </div>`;
}
