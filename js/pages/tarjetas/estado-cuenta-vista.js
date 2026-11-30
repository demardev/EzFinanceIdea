/* Cómo se ve lo que la IA leyó de un estado de cuenta. Solo pinta: el
   veredicto viene de calc/estado-cuenta.js. */

import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { icono } from '../../iconos/render.js';
import { renglon } from './detalle-desglose.js';

/* Un estado de cuenta va de saldo anterior a saldo al corte; los movimientos
   recientes, del saldo al último corte al saldo actual. */
const TEXTOS = {
  estado: { inicio: 'Saldo anterior', fin: 'Saldo al corte del banco', contra: 'el saldo al corte del banco',
            titulo: (l) => (l.fecha_corte ? ` · corte del ${formatearFecha(l.fecha_corte)}` : '') },
  recientes: { inicio: 'Saldo al último corte', fin: 'Saldo actual del banco', contra: 'el saldo actual del banco',
               titulo: (l) => ` · movimientos recientes${l.fecha_corte
                 ? ` desde el ${formatearFecha(l.fecha_corte)}` : ''}` },
};
const textos = (lectura) => TEXTOS[lectura.tipo] ?? TEXTOS.estado;

function veredicto(revision, lectura) {
  if (revision.cuadra) {
    const delPie = revision.interesesDelPie > 0
      ? `<p class="tenue-2" style="font-size:12.5px">Los intereses (${textoMonto(revision.interesesDelPie)})
          se tomaron del pie del documento.</p>` : '';
    return `<p class="pos" style="font-size:13px">${icono('check', 13)}
      Lo leído cuadra con ${textos(lectura).contra}.</p>${delPie}`;
  }
  const sobra = revision.diferencia > 0;
  return `<p class="warn" style="font-size:13px">${icono('alerta', 13)}
    No cuadra: lo leído da ${textoMonto(revision.calculado)} y el banco dice
    ${textoMonto(lectura.saldo_al_corte)} (${sobra ? 'sobran' : 'faltan'}
    ${textoMonto(Math.abs(revision.diferencia))}). Puede que la IA leyera mal una línea:
    revisa la lista o vuelve a intentarlo.</p>`;
}

function resumen(lectura, revision) {
  return `
    <div class="card card-plana pila-sm">
      <p style="font-weight:550">${escapar(lectura.banco ?? 'Estado de cuenta')}${textos(lectura).titulo(lectura)}</p>
      ${renglon(textos(lectura).inicio, lectura.saldo_anterior)}
      ${renglon('Cargos', revision.cargos, '+')}
      ${renglon('Pagos y créditos', revision.creditos, '−', 'pos')}
      ${revision.intereses > 0 ? renglon('Intereses fuera de la lista', revision.intereses, '+') : ''}
      ${renglon(`<strong>${textos(lectura).fin}</strong>`, lectura.saldo_al_corte)}
      ${lectura.pago_contado !== null ? renglon('Pago de contado', lectura.pago_contado) : ''}
      ${lectura.fecha_limite_pago ? `<p class="tenue-2" style="font-size:12.5px">
        Fecha límite: ${formatearFecha(lectura.fecha_limite_pago)}</p>` : ''}
      ${veredicto(revision, lectura)}
    </div>`;
}

function filaMovimiento(m) {
  const credito = m.sentido === 'credito';
  return `
    <div class="lista-fila"><span class="fila-cuerpo" style="cursor:default">
      <span class="crece truncar">
        <span class="titulo">${escapar(m.concepto)}</span><br>
        <span class="sub">${m.fecha ? formatearFecha(m.fecha) : 'Sin fecha'}</span>
      </span>
      <span class="monto ${credito ? 'pos' : 'neg'}">${credito ? '+' : '−'}${textoMonto(m.monto)}</span>
    </span></div>`;
}

/**
 * @param revision de revisarLectura()
 * @param quedan   { hoy, mes } lecturas que le quedan al usuario
 */
export function pintarLectura(lectura, revision, quedan) {
  return `
    ${resumen(lectura, revision)}
    <p class="tenue" style="font-size:12.5px;margin:14px 0 6px">
      ${lectura.movimientos.length} líneas leídas</p>
    <div class="lista">${lectura.movimientos.map(filaMovimiento).join('')}</div>
    <p class="tenue-2" style="font-size:12px;margin-top:12px">
      Te quedan ${quedan.hoy} lecturas hoy (${quedan.mes} este mes). El archivo no se guarda.</p>`;
}
