/* SVG inline dibujado a mano: el saldo día a día del horizonte del Plan.
   Sin librerías. Escalones (el saldo cambia de un día a otro, no en rampa),
   un punto verde por cada ingreso, una rayita roja por cada pago (más larga
   cuanto más grande), los meses marcados y la zona bajo cero en rojo. */

import { formatearFecha, mesCorto } from '../calc/fechas.js';
import { textoMonto } from './privacidad.js';

const ANCHO = 358;
const ALTO = 132;
const ARRIBA = 14;
const ABAJO = 26;   // espacio para las rayitas de los pagos y el nombre del mes
const BASE = ALTO - ABAJO;

function escalas(serie) {
  const totales = serie.map((p) => p.total);
  const max = Math.max(...totales, 0);
  const min = Math.min(...totales, 0);
  const rango = max - min || 1;
  const x = (i) => (i * ANCHO) / Math.max(1, serie.length - 1);
  const y = (v) => ARRIBA + ((max - v) / rango) * (BASE - ARRIBA);
  return { x, y };
}

function trazo(serie, { x, y }) {
  return serie.reduce((d, p, i) => (i ? `${d} H${x(i).toFixed(1)} V${y(p.total).toFixed(1)}`
    : `M0,${y(p.total).toFixed(1)}`), '');
}

/* El primer día de cada mes, salvo el de hoy: una línea punteada y su nombre. */
function meses(serie, { x }) {
  return serie.map((p, i) => (i && p.fecha.endsWith('-01') ? `
    <line x1="${x(i).toFixed(1)}" x2="${x(i).toFixed(1)}" y1="${ARRIBA}" y2="${BASE}" class="g-mes"/>
    <text x="${x(i).toFixed(1)}" y="${ALTO - 6}" class="g-txt">${mesCorto(p.fecha.slice(0, 7))}</text>`
    : '')).join('');
}

function marcas(serie, esc, { entradas, salidas }) {
  const indice = new Map(serie.map((p, i) => [p.fecha, i]));
  const raya = (s) => {
    const px = esc.x(indice.get(s.fecha)).toFixed(1);
    const largo = Math.min(10, 3 + s.monto / 40);
    return `<line x1="${px}" x2="${px}" y1="${BASE + 3}" y2="${(BASE + 3 + largo).toFixed(1)}" class="g-sale"/>`;
  };
  const punto = (f) => {
    const i = indice.get(f);
    return `<circle cx="${esc.x(i).toFixed(1)}" cy="${esc.y(serie[i].total).toFixed(1)}" r="3.5" class="g-entra"/>`;
  };
  return salidas.filter((s) => indice.has(s.fecha)).map(raya).join('')
    + entradas.filter((f) => indice.has(f)).map(punto).join('');
}

/**
 * @param serie    [{fecha, total}] del horizonte, de hoy al último día
 * @param entradas fechas en que entra un ingreso
 * @param salidas  [{fecha, monto}] de lo que se paga
 */
export function graficaPlan(serie, { entradas = [], salidas = [] } = {}) {
  if (!serie || serie.length < 2) return '<p class="tenue-2">Sin datos para graficar.</p>';
  const esc = escalas(serie);
  const linea = trazo(serie, esc);
  const cero = esc.y(0).toFixed(1);
  return `
    <svg viewBox="0 0 ${ANCHO} ${ALTO}" class="grafica-plan" role="img"
         aria-label="Saldo día a día del horizonte">
      <defs><clipPath id="bajo-cero"><rect x="0" y="${cero}" width="${ANCHO}" height="${ALTO}"/></clipPath></defs>
      <line x1="0" x2="${ANCHO}" y1="${BASE}" y2="${BASE}" class="g-base"/>
      ${meses(serie, esc)}
      <path d="${linea} V${cero} H0 Z" class="g-area"/>
      <path d="${linea} V${cero} H0 Z" class="g-area-neg" clip-path="url(#bajo-cero)"/>
      <line x1="0" x2="${ANCHO}" y1="${cero}" y2="${cero}" class="g-cero"/>
      <path d="${linea}" class="g-linea"/>
      <path d="${linea}" class="g-linea-neg" clip-path="url(#bajo-cero)"/>
      ${marcas(serie, esc, { entradas, salidas })}
      <circle cx="0" cy="${esc.y(serie[0].total).toFixed(1)}" r="4" class="g-hoy"/>
    </svg>`;
}

/** Pie: hoy y el último día con su saldo, y qué es cada marca. */
export function piesDeGrafica(serie) {
  if (!serie?.length) return '';
  return `
    <div class="grafica-pie">
      <span>Hoy<br><b class="monto">${textoMonto(serie[0].total)}</b></span>
      <span class="grafica-leyenda"><i class="pt-entra"></i>entra<i class="pt-sale"></i>sale</span>
      <span class="derecha">${formatearFecha(serie.at(-1).fecha)}<br>
        <b class="monto">${textoMonto(serie.at(-1).total)}</b></span>
    </div>`;
}
