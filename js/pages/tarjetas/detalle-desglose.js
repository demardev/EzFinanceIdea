/* De dónde sale la deuda: una barra con el reparto de los cargos (lo que
   queda, lo pagado, los reembolsos y lo pasado a minicuotas) y sus cifras.
   Recibe las cifras hechas: aquí no se suma. */

import { textoMonto } from '../../ui/privacidad.js';
import { repartoDeCargos } from '../../calc/panorama-tarjetas.js';

/** "Cargos   +$100.00": una cifra con su etiqueta. También la usa estado-cuenta-vista.js. */
export function renglon(etiqueta, monto, signo = '', acento = '') {
  return `
    <div class="fila-entre" style="font-size:13.5px">
      <span class="tenue">${etiqueta}</span>
      <span class="monto ${acento}">${signo}${textoMonto(monto)}</span>
    </div>`;
}

const PIEZAS = {
  deuda: ['Deuda que queda', 'var(--fg)', ''],
  pagos: ['Pagos', 'var(--pos)', 'pos'],
  reembolsos: ['Reembolsos', 'color-mix(in srgb, var(--pos) 45%, var(--line))', 'pos'],
  minicuotas: ['Pasado a minicuotas', 'var(--fg-3)', ''],
};

export function bloqueDesglose(d) {
  const { cargos, partes } = repartoDeCargos(d);
  if (!partes.length) return '';
  const barra = partes.map((p) =>
    `<i style="background:${PIEZAS[p.clave][1]};width:${(p.fraccion * 100).toFixed(2)}%"></i>`).join('');
  const filas = partes.map((p) => {
    const [texto, color, acento] = PIEZAS[p.clave];
    return `<div><i style="background:${color}"></i><span>${texto}</span>
      <span class="monto ${acento}">${textoMonto(p.monto)}</span></div>`;
  }).join('');
  return `
    <div class="reparto">
      <p class="reparto-titulo">Cómo se llega a <span class="monto">${textoMonto(d.deudaTotal)}</span></p>
      <p class="tenue-2 detalle-nota">De ${textoMonto(cargos)} en cargos${
        d.saldoInicial > 0 ? `, contando ${textoMonto(d.saldoInicial)} de saldo al empezar` : ''}</p>
      <div class="reparto-barra" role="img" aria-label="Reparto de los cargos">${barra}</div>
      <div class="reparto-filas">${filas}</div>
      ${d.saldoAFavor > 0 ? `<p class="pos detalle-nota">Tienes ${textoMonto(d.saldoAFavor)} a favor</p>` : ''}
    </div>`;
}
