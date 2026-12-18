/* Las piezas que comparten la lista y el detalle de una tarjeta: el plástico
   (la tarjeta dibujada), lo que hay que pagar y la línea del ciclo, de un
   corte al siguiente. Reciben los cálculos hechos: aquí no se suma nada. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { posicionEnCiclo } from '../../calc/panorama-tarjetas.js';

/** Ámbar si faltan 5 días o menos; rojo si ya venció. */
function acentoPorDias(c) {
  if (c.vencido) return 'neg';
  return c.diasParaLimite <= 5 ? 'warn' : '';
}

function cuentaAtras(c) {
  const n = Math.abs(c.diasParaLimite);
  const dias = `${n} ${n === 1 ? 'día' : 'días'}`;
  if (c.vencido) return `venció hace ${dias}`;
  return c.diasParaLimite === 0 ? 'vence hoy' : `en ${dias}`;
}

function usoDelLimite(t, d) {
  if (!(t.limite_credito > 0)) return '';
  const uso = d.usoDelLimite ?? 0;
  const acento = uso >= 80 ? 'neg' : uso >= 50 ? 'warn' : '';
  return `
    <span class="plastico-disp">Disponible <b class="monto">${textoMonto(d.disponible ?? 0)}</b><br>
      de <span class="monto">${textoMonto(t.limite_credito)}</span></span>
    <span class="plastico-uso ${acento}" role="img" aria-label="${uso.toFixed(0)}% del límite usado">
      <span style="width:${Math.min(100, Math.max(0, uso))}%"></span></span>`;
}

/** La tarjeta dibujada. En la pila de la lista es un botón que la despliega;
    plegada solo asoma su franja de arriba, con el nombre y la deuda. */
export function plastico(t, d, { elegible = false, abierta = false } = {}) {
  const etiqueta = elegible ? 'button' : 'div';
  return `
    <${etiqueta} class="plastico" ${elegible ? `type="button" data-elegir="${t.id}"
      aria-expanded="${abierta}" aria-label="${escapar(t.nombre)}"` : ''}>
      <span class="plastico-arriba">
        <span class="truncar"><span class="plastico-nombre">${escapar(t.nombre)}</span>
          ${t.banco ? `<span class="plastico-banco">${escapar(t.banco)}</span>` : ''}</span>
        <span class="plastico-chip" aria-hidden="true"></span>
        ${elegible ? `<span class="plastico-mini monto">${textoMonto(d.deudaTotal)}</span>` : ''}
      </span>
      <span>
        <span class="plastico-etq">Deuda total</span>
        <span class="plastico-deuda monto">${textoMonto(d.deudaTotal)}</span>
        ${d.saldoAFavor > 0 ? `<span class="plastico-favor monto">A favor ${textoMonto(d.saldoAFavor)}</span>` : ''}
      </span>
      <span class="plastico-abajo">
        <span class="plastico-num monto">${t.ultimos_4 ? `•••• ${escapar(t.ultimos_4)}` : ''}</span>
        ${usoDelLimite(t, d)}
      </span>
    </${etiqueta}>`;
}

/* Lo que pide el corte, o que ya está cubierto. `etiqueta` cambia entre la
   lista ("Saldo al corte") y el detalle ("Falta para cubrir…"). */
function textoPago(d, c, etiqueta) {
  if (d.aPagarAhora <= 0) {
    return `<p class="pago-monto pos">${icono('check', 18)} Corte cubierto</p>
      <p class="pago-cuando">Con tus pagos, el corte del ${formatearFecha(c.fechaUltimoCorte)} ya está</p>`;
  }
  return `<p class="pago-monto monto">${textoMonto(d.aPagarAhora)}</p>
    <p class="pago-cuando">${etiqueta}. <span class="${acentoPorDias(c)}">Vence el
      ${formatearFecha(c.fechaLimiteDelCorte)}, ${cuentaAtras(c)}</span></p>`;
}

/** Hoy, el pago y los dos cortes. Las etiquetas no se encimen: ver los ifs. */
function lineaDelCiclo(d, c) {
  const p = posicionEnCiclo(c);
  const pct = (n) => `${(n * 100).toFixed(2)}%`;
  const lado = p.pago > 0.8 ? 'al-final' : p.pago < 0.2 ? 'al-inicio' : '';
  const marca = d.aPagarAhora > 0 ? acentoPorDias(c) : 'cubierto';
  return `
    <div class="ciclo" style="--hoy:${p.hoy.toFixed(4)}" role="img" aria-label="Ciclo del ${formatearFecha(c.fechaUltimoCorte)} al
      ${formatearFecha(c.fechaProximoCorte)}; se paga el ${formatearFecha(c.fechaLimiteDelCorte)}">
      <span class="ciclo-via"></span><span class="ciclo-hecho" style="width:${pct(p.hoy)}"></span>
      <span class="ciclo-pago ${marca}" style="left:${pct(p.pago)}"></span>
      <span class="ciclo-hoy" style="left:${pct(p.hoy)}"></span>
      ${Math.abs(p.pago - p.hoy) > 0.22
        ? `<span class="ciclo-l ciclo-l-hoy" style="left:${pct(p.hoy)}">hoy</span>` : ''}
      <span class="ciclo-l ciclo-l-pago ${marca} ${lado}" style="left:${pct(p.pago)}">pago
        ${formatearFecha(c.fechaLimiteDelCorte)}</span>
      <span class="ciclo-l">${formatearFecha(c.fechaUltimoCorte)}</span>
      <span class="ciclo-l ciclo-l-fin">${formatearFecha(c.fechaProximoCorte)}</span>
    </div>`;
}

export function bloquePago(t, d, c, etiqueta = 'Saldo al corte') {
  return `
    <div class="pago">
      <div class="crece">${textoPago(d, c, etiqueta)}</div>
      <button class="btn pago-btn" type="button" data-pagar="${t.id}">Pagar</button>
    </div>
    ${lineaDelCiclo(d, c)}`;
}
