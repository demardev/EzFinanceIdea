/* Cómo se ve la pestaña "Financiamientos" leída y su comparación con las
   compras a cuotas de la app (calc/financiamientos.js). Solo pinta. */

import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { icono } from '../../iconos/render.js';
import { renglon } from './detalle-desglose.js';

const van = (n, total) => `van ${n} de ${total}`;

function filaBanco(f) {
  return `
    <div class="lista-fila"><span class="fila-cuerpo" style="cursor:default">
      <span class="crece" style="min-width:0;overflow-wrap:anywhere"><span class="titulo">${escapar(f.concepto)}</span><br>
        <span class="sub">${f.fecha ? formatearFecha(f.fecha) : 'sin fecha'} · ${van(f.cuota_actual, f.cuotas_total)}
          de ${textoMonto(f.monto_cuota)}</span></span>
      <span class="monto">${textoMonto(f.saldo_faltante)}</span>
    </span></div>`;
}

/** Lo leído: cada compra a cuotas con lo que le falta, y si suman el total del banco. */
export function pintarLecturaFin(lectura, revision, quedan) {
  return `
    <div class="card card-plana pila-sm">
      <p style="font-weight:550">${escapar(lectura.banco ?? 'Banco')} · financiamientos</p>
      ${renglon('<strong>Total pendiente del banco</strong>', lectura.total)}
      <p class="${revision.cuadra ? 'pos' : 'warn'}" style="font-size:13px">${icono(revision.cuadra ? 'check' : 'alerta', 13)}
        ${revision.cuadra ? 'Lo que falta de cada compra suma el total del banco.'
          : `Lo leído suma ${textoMonto(revision.calculado)}: puede que la IA leyera mal una línea.`}</p>
    </div>
    <div class="lista" style="margin-top:12px">${lectura.financiamientos.map(filaBanco).join('')}</div>
    <p class="tenue-2" style="font-size:12px;margin-top:12px">
      Te quedan ${quedan.hoy} lecturas hoy (${quedan.mes} este mes). El archivo no se guarda.</p>`;
}

const EXPLICACION = {
  igual: (i) => `<span class="pos">${icono('check', 12)} Coincide</span>: ${van(i.cobradasApp, i.banco.cuotas_total)}, faltan ${textoMonto(i.faltaApp)}.`,
  distinta: (i) => `<span class="warn">${icono('alerta', 12)} No coincide.</span> El banco: ${van(i.banco.cuota_actual, i.banco.cuotas_total)},
    faltan ${textoMonto(i.banco.saldo_faltante)}. La app: ${van(i.cobradasApp, i.banco.cuotas_total)}, faltan ${textoMonto(i.faltaApp)}.
    ${i.cobradasApp !== i.banco.cuota_actual ? 'Las fechas de las cuotas están corridas: compara el estado de cuenta, que propone moverlas.' : ''}`,
  falta: () => `<span class="warn">${icono('alerta', 12)} No está en la app.</span> Compara el estado de cuenta (propone crearla)
    o regístrala como compra a cuotas.`,
};

function filaItem(i) {
  return `
    <div class="lista-fila"><span class="fila-cuerpo" style="cursor:default">
      <span class="crece" style="min-width:0;overflow-wrap:anywhere">
        <span class="titulo">${escapar(i.compra?.descripcion ?? i.banco.concepto)}</span><br>
        <span class="sub">${EXPLICACION[i.estado](i)}</span></span>
    </span></div>`;
}

const filaSobra = (s) => `
  <div class="lista-fila"><span class="fila-cuerpo" style="cursor:default">
    <span class="crece"><span class="titulo">${escapar(s.compra.descripcion)}</span><br>
      <span class="sub">En la app faltan ${textoMonto(s.faltaApp)} y el banco no la tiene: revisa si ya
        la terminaste de pagar o si es de otra tarjeta.</span></span>
  </span></div>`;

/** @param r de compararFinanciamientos() */
export function pintarComparacionFin(r) {
  const cuadra = r.totalApp === r.totalBanco && r.items.every((i) => i.estado === 'igual') && !r.sobran.length;
  return `
    <div class="card card-plana pila-sm">
      <p style="font-weight:550">Pendiente en cuotas</p>
      <p class="tenue" style="font-size:13px">La app dice ${textoMonto(r.totalApp)} y el banco ${textoMonto(r.totalBanco)}.</p>
      <p class="${cuadra ? 'pos' : 'tenue'}" style="font-size:13px">${cuadra
        ? `${icono('check', 13)} Tus compras a cuotas cuadran con el banco.` : 'Revisa las que no coinciden:'}</p>
    </div>
    <div class="lista">${r.items.map(filaItem).join('')}${r.sobran.map(filaSobra).join('')}</div>`;
}
