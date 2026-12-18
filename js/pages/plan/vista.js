/* Pinta el planificador: el horizonte, un tablero con el veredicto y la
   gráfica, lo que no se cubre y tres pestañas (agenda, sobres, por mover).
   No hace aritmética: recibe todo calculado y lo redacta en español llano. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { graficaPlan, piesDeGrafica } from '../../ui/grafica.js';
import { pastillas } from '../../ui/pastillas.js';
import { bloqueSobres } from './sobres.js';
import { pestanaAgenda, pestanaPorMover } from './agenda.js';

const TITULO = { alcanza: 'Alcanza', justo: 'Justo', 'no-alcanza': 'No alcanza' };

function frase(v, hoy) {
  if (v.nivel === 'no-alcanza' && v.primerFaltante) {
    const f = v.primerFaltante;
    return `Lo primero que se cae es ${escapar(f.nombre)} el ${formatearFecha(f.fecha)}. `
         + `En total te faltan ${textoMonto(v.faltanteTotal)} en el horizonte.`;
  }
  if (v.nivel === 'no-alcanza') {
    return `Los pagos con fecha sí los cubres, pero el colchón de gastos variables no cabe: `
         + `te quedas ${textoMonto(Math.abs(v.libreBase))} corto para el mes.`;
  }
  if (v.nivel === 'justo') {
    return v.apretadoEnPesimista
      ? `Sale con los gastos variables en su mínimo, pero si se van al máximo te quedas corto.`
      : `Cubres todo, pero no te sobra nada: quedas en ${textoMonto(v.libreBase)}.`;
  }
  /* "Alcanza" ya lo dice el título y lo libre está en las cifras: aquí va
     lo más justo del camino. */
  const d = v.diaMasAjustado;
  return !d || d.fecha === hoy ? 'Cubres todo y nunca bajas de lo que tienes hoy.'
    : `Cubres todo. Lo más justo es el ${formatearFecha(d.fecha)}, con ${textoMonto(d.total)}.`;
}

/* El tablero: el veredicto, cuánto entra, sale y queda, y la gráfica. */
function tablero(v, base, { totales, agenda, hasta }) {
  const salidas = agenda.meses.flatMap((m) => m.dias.flatMap((d) =>
    d.eventos.filter((e) => e.tipo === 'sale')));
  return `
    <section class="tablero ${v.nivel}">
      <p class="tablero-veredicto"><span class="punto"></span><b>${TITULO[v.nivel]}</b></p>
      <p class="tablero-frase">${frase(v, base.serie[0]?.fecha)}</p>
      <div class="tablero-cifras">
        <div><span>Entra</span><b class="monto">${textoMonto(totales.entra)}</b></div>
        <div><span>Sale</span><b class="monto">${textoMonto(totales.sale)}</b></div>
        ${cifraFinal(v, hasta)}
      </div>
      ${graficaPlan(base.serie, {
        entradas: base.sobres.filter((s) => !s.esHoy).map((s) => s.fecha), salidas })}
      ${piesDeGrafica(base.serie)}
      ${rango(v)}
    </section>`;
}

/* Con pagos sin cubrir, lo libre al final engaña: supone que los huecos se
   taparon. Ahí la cifra que importa es lo que falta. */
function cifraFinal(v, hasta) {
  if (v.faltantes.length) {
    return `<div><span>Te faltan</span><b class="monto neg">${textoMonto(v.faltanteTotal)}</b></div>`;
  }
  return `<div><span>Libre al ${formatearFecha(hasta)}</span>
    <b class="monto ${v.libreBase < 0 ? 'neg' : 'pos'}">${textoMonto(v.libreBase)}</b></div>`;
}

/* Lo que no se cubre va siempre a la vista, fuera de las pestañas: un solo
   bloque con una fila por pago, no una caja por cada uno. */
function faltantes(v) {
  if (!v.faltantes.length) return '';
  return `
    <section class="no-cubre">
      <p class="no-cubre-titulo">${icono('alerta', 16)}No se cubren</p>
      ${v.faltantes.map((f) => `
        <div class="no-cubre-fila"><span class="crece truncar">${escapar(f.nombre)}
          <span class="ev-sub">vence el ${formatearFecha(f.fecha)}</span></span>
          <span class="monto neg">faltan ${textoMonto(f.monto)}</span></div>`).join('')}
    </section>`;
}

function rango(v) {
  /* Con pagos sin cubrir, "te quedan" contradice el veredicto. */
  if (v.libreBase === v.librePesimista || v.faltantes.length) return '';
  return `
    <p class="tablero-nota">Si los gastos variables se van al máximo, te quedan
      ${textoMonto(v.librePesimista)} en vez de ${textoMonto(v.libreBase)}.</p>`;
}

const ETIQUETA = { agenda: 'Agenda', sobres: 'Sobres', mover: 'Por mover' };

function pestanas(activa, cuantos) {
  return `
    <div class="pestanas" role="tablist">${Object.keys(cuantos).map((p) => `
      <button type="button" class="pestana ${p === activa ? 'activa' : ''}" data-pestana="${p}"
              role="tab" aria-selected="${p === activa}">${ETIQUETA[p]}
        <span class="pestana-n ${p === 'mover' ? 'warn' : ''}">${cuantos[p]}</span></button>`).join('')}
    </div>`;
}

/* El horizonte, como las pastillas de los tramos de Tarjetas. */
function barraHorizonte({ horizonte, horizontes }) {
  return `<div class="plan-horizonte">${pastillas({ opciones: horizontes, valor: horizonte })}</div>`;
}

function sinDatos() {
  return `
    <div class="vacio">
      <span class="icono-caja">${icono('plan', 22)}</span>
      <p>Todavía no hay nada que planear.</p>
      <p class="tenue-2" style="font-size:12.5px">
        El plan trabaja con tus ingresos y tus gastos fijos: agrégalos en
        Ajustes → Fijos y variables. Con eso te dice si te alcanza hasta la
        fecha del horizonte.
      </p>
    </div>`;
}

/* Sin gastos variables el veredicto asume que no comes ni te mueves: hay que
   decirlo junto al veredicto, no enterrado en Ajustes. */
function avisoSinVariables() {
  return `<p class="aviso-quieto">${icono('alerta', 14)}<span class="crece">Sin gastos variables, el
    plan supone que no gastas en comida, gasolina ni salidas. Agrégalos en Ajustes → Fijos y
    variables.</span></p>`;
}

/* Decir qué ingresos no se cuentan: si no, un ingreso que desaparece del plan
   parece un error. */
function notaSinFecha(nombres) {
  if (!nombres.length) return '';
  return `<p class="tenue-2" style="font-size:12.5px">No cuento
    ${nombres.map(escapar).join(', ')}: los ingresos variables sin día fijo entran al
    plan cuando los registras como movimiento.</p>`;
}

function cuerpo(pestana, d) {
  if (pestana === 'sobres') return bloqueSobres(d.base.sobres, { nombresColchon: d.nombresColchon });
  if (pestana === 'mover') return pestanaPorMover(d.mover, d.nombres);
  return `${d.sinVariables ? avisoSinVariables() : ''}${notaSinFecha(d.sinFecha)}
    ${pestanaAgenda(d.agenda, d.nombres)}`;
}

export function pintarPlan(contenedor, d) {
  const { v, horizonte, horizontes } = d;
  if (v.nivel === 'vacio') {
    contenedor.innerHTML = `
      <div class="pila">${barraHorizonte({ horizonte, horizontes })}${sinDatos()}</div>`;
    return;
  }
  const cuantos = { agenda: d.agenda.meses.reduce((n, m) => n + m.dias.length, 0),
    sobres: d.base.sobres.length, ...(d.mover.length ? { mover: d.mover.length } : {}) };
  const pestana = cuantos[d.pestana] === undefined ? 'agenda' : d.pestana;
  contenedor.innerHTML = `
    <div class="pila plan">
      ${barraHorizonte({ horizonte, horizontes })}
      ${tablero(v, d.base, d)}
      ${faltantes(v)}
      ${pestanas(pestana, cuantos)}
      <div class="pestana-cuerpo">${cuerpo(pestana, d)}</div>
    </div>`;
}
