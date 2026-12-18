/* La pestaña Movimientos del detalle: un tramo del ciclo a la vez (anterior,
   al corte, abierto), con los movimientos juntos por día. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { pastillas } from '../../ui/pastillas.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha, hoyISO, sumarDias } from '../../calc/fechas.js';
import { esCuotaYaPagada } from '../../calc/cuotas.js';
import { esCompraTrasladada } from '../../calc/minicuotas.js';
import { esGastoFijo } from '../../calc/vencimientos.js';
import { porDia, nombreDelDia } from '../../calc/panorama-tarjetas.js';
import { ordenarPorFecha, DIRECCIONES } from '../../movimientos/orden.js';

/** Reparte los movimientos de la tarjeta en los tres tramos del ciclo. */
export function repartirPorCiclo(movimientos, ciclo) {
  return {
    anteriores: movimientos.filter((m) => m.fecha <= ciclo.fechaCorteAnterior),
    alCorte: movimientos.filter((m) => m.fecha > ciclo.fechaCorteAnterior
                                    && m.fecha <= ciclo.fechaUltimoCorte),
    abierto: movimientos.filter((m) => m.fecha > ciclo.fechaUltimoCorte),
  };
}

/* Las cuotas y los gastos fijos se repiten: una marca discreta los separa de
   las compras sueltas. */
function marca(mov, fijos) {
  const con = (nombre, texto) => `<span class="mov-marca">${icono(nombre, 12)}${texto}</span>`;
  if (mov.traslado_id) return con('rotate', 'minicuotas');
  if (mov.compra_id) return con('card', 'a cuotas');
  return esGastoFijo(mov, fijos) ? con('repeat', 'fijo') : '';
}

function fila(mov, { iconos, compras, fijos }) {
  const esPago = mov.tipo !== 'egreso';   // un pago o un reembolso: baja la deuda
  /* Se atenúa lo que no pesa en la deuda de hoy: lo que aún no se cobra, y
     las cuotas que ya venían pagadas al registrar la compra. Una compra
     pasada a minicuotas sí pesa: la compensa el crédito del traslado. */
  const futuro = mov.fecha > hoyISO();
  const yaPagada = esCuotaYaPagada(mov, compras);
  const nota = futuro ? 'aún no se cobra' : yaPagada ? 'ya pagada'
    : esCompraTrasladada(mov) ? 'pasada a minicuotas' : '';
  return `
    <div class="mov ${futuro || yaPagada ? 'mov-tenue' : ''}">
      <span class="mov-icono">${icono(iconos[mov.categoria_id] || (esPago ? 'arrows' : 'card'), 18)}</span>
      <span class="mov-texto">
        <span class="truncar">${escapar(mov.descripcion)}</span>
        ${nota || marca(mov, fijos) ? `<span class="mov-sub">${nota ? escapar(nota) : ''}${marca(mov, fijos)}</span>` : ''}
      </span>
      <span class="monto ${esPago ? 'pos' : 'neg'}">${esPago ? '+' : '−'}${textoMonto(mov.monto)}</span>
    </div>`;
}

function lista(movs, ctx) {
  if (!movs.length) return '<p class="tenue-2 detalle-vacio">Nada en este tramo.</p>';
  return porDia(movs).map((g) => {
    const dia = nombreDelDia(g.fecha);
    return `
      <p class="mov-dia">${dia[0].toUpperCase()}${dia.slice(1)} ${formatearFecha(g.fecha)}</p>
      ${g.movimientos.map((m) => fila(m, ctx)).join('')}`;
  }).join('');
}

/** Lo que va debajo de la barra de tramos, para saber qué se está viendo. */
function pieDelTramo(tramo, ciclo) {
  const despues = (fecha) => formatearFecha(sumarDias(fecha, 1));
  return {
    anteriores: `Hasta el ${formatearFecha(ciclo.fechaCorteAnterior)}, cortes ya pasados`,
    alCorte: `Del ${despues(ciclo.fechaCorteAnterior)} al ${formatearFecha(ciclo.fechaUltimoCorte)}, lo que pide el corte`,
    abierto: `Desde el ${despues(ciclo.fechaUltimoCorte)}, lo que entrará en el corte del ${formatearFecha(ciclo.fechaProximoCorte)}`,
  }[tramo];
}

/** El botón de orden va en la fila de pestañas; ver detalle.js. */
export function botonOrden(orden) {
  const d = DIRECCIONES[orden];
  return `<button class="icono-btn" id="btn-orden-tarjeta" type="button"
            aria-label="${d.etiqueta}" title="${d.etiqueta}">${icono(d.icono, 18)}</button>`;
}

export function pestanaMovimientos(tramos, ciclo, { tramo, orden, ...ctx }) {
  const opciones = [['anteriores', 'Anterior'], ['alCorte', 'Al corte'], ['abierto', 'Abierto']]
    .map(([valor, texto]) => [valor, `${texto} ${tramos[valor].length}`]);
  return `
    ${pastillas({ opciones, valor: tramo, compactas: true })}
    <p class="tenue-2 detalle-nota">${escapar(pieDelTramo(tramo, ciclo))}</p>
    ${lista(ordenarPorFecha(tramos[tramo], orden), ctx)}`;
}
