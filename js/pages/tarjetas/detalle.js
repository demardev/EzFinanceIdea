/* Detalle de una tarjeta: el plástico, lo que pide el corte con la línea del
   ciclo, cómo se repartieron los cargos y, en pestañas, los movimientos, las
   compras a cuotas y los fijos por registrar.

   El estado de la vista —pestaña, orden, tramo y qué compra muestra sus
   cuotas— vive aquí y no en la pantalla: la pantalla se repinta entera con
   cada cambio de datos y se perdería. */

import { icono } from '../../iconos/render.js';
import { hoyISO } from '../../calc/fechas.js';
import { direccionOpuesta, ordenarPorFecha } from '../../movimientos/orden.js';
import { plastico, bloquePago } from './plastico.js';
import { bloqueCompras } from './detalle-compras.js';
import { bloqueDesglose } from './detalle-desglose.js';
import { bloqueFijos } from './detalle-fijos.js';
import { repartirPorCiclo, pestanaMovimientos, botonOrden } from './detalle-movimientos.js';

const CLAVE_ORDEN = 'finanzas.orden-tarjeta';
const CLAVE_TRAMO = 'finanzas.tramo-tarjeta';
const TRAMOS = ['anteriores', 'alCorte', 'abierto'];
const PESTANAS = ['movimientos', 'cuotas', 'fijos'];

/* Se abre en el último tramo que viste; la primera vez, en lo que está corriendo. */
function leerTramo() {
  try {
    const guardado = localStorage.getItem(CLAVE_TRAMO);
    return TRAMOS.includes(guardado) ? guardado : 'abierto';
  } catch { return 'abierto'; }
}

let orden = localStorage.getItem(CLAVE_ORDEN) === 'asc' ? 'asc' : 'desc';
let tramo = leerTramo();
let pestana = 'movimientos';
let compraAbierta = null;

export function alternarOrden() {
  orden = direccionOpuesta(orden);
  localStorage.setItem(CLAVE_ORDEN, orden);
}

export function elegirTramo(valor) {
  if (!TRAMOS.includes(valor)) return;
  tramo = valor;
  try { localStorage.setItem(CLAVE_TRAMO, valor); } catch { /* solo se pierde el recuerdo */ }
}

export function elegirPestana(valor) {
  if (PESTANAS.includes(valor)) pestana = valor;
}

/** Tocar el contador de una compra abre sus cuotas; tocarlo de nuevo las cierra. */
export function alternarCuotasDe(compraId) {
  compraAbierta = compraAbierta === compraId ? null : compraId;
}

/* Solo aparecen las pestañas que tienen algo; Movimientos siempre. */
function barraPestanas(cuantos, activa) {
  const nombres = { movimientos: 'Movimientos', cuotas: 'Cuotas', fijos: 'Fijos por registrar' };
  const botones = PESTANAS.filter((p) => p === 'movimientos' || cuantos[p] > 0).map((p) => `
    <button type="button" class="pestana ${p === activa ? 'activa' : ''}" data-pestana="${p}"
            aria-pressed="${p === activa}">${nombres[p]}
      <span class="pestana-n ${p === 'fijos' ? 'warn' : ''}">${cuantos[p]}</span></button>`);
  return `<div class="pestanas">${botones.join('')}<span class="crece"></span>
    ${activa === 'movimientos' ? botonOrden(orden) : ''}</div>`;
}

function contenido(activa, d) {
  if (activa === 'cuotas') {
    return bloqueCompras(d.compras, d.movimientos,
      { abierta: compraAbierta, ordenar: (movs) => ordenarPorFecha(movs, orden) });
  }
  if (activa === 'fijos') return bloqueFijos(d.porRegistrar);
  return pestanaMovimientos(d.tramos, d.ciclo, { tramo, orden, iconos: d.iconos,
    compras: d.todasLasCompras, fijos: d.fijos });
}

export function pintarDetalle(contenedor, {
  tarjeta, ciclo, deuda, desglose, movimientos, compras, todasLasCompras = compras,
  iconos, fijos = [], porRegistrar = [],
}) {
  /* Las cuotas por cobrar salen de los tramos del ciclo: se ven dentro de su
     compra, en la pestaña Cuotas. */
  const delCiclo = movimientos.filter((m) => !(m.compra_id && m.fecha > hoyISO()));
  const tramos = repartirPorCiclo(delCiclo, ciclo);
  const cuantos = { movimientos: delCiclo.length, cuotas: compras.length, fijos: porRegistrar.length };
  const activa = cuantos[pestana] > 0 || pestana === 'movimientos' ? pestana : 'movimientos';

  contenedor.innerHTML = `
    <div class="tarjetas-detalle">
      ${plastico(tarjeta, deuda)}
      ${bloquePago(tarjeta, deuda, ciclo, 'Falta para cubrir el corte')}
      <div class="tarjeta-enlaces">
        <button type="button" data-cuotas="${tarjeta.id}">${icono('plus', 16)} Compra a cuotas</button>
        <button type="button" data-acciones="${tarjeta.id}">Más acciones ${icono('mas', 16)}</button>
      </div>
      ${bloqueDesglose(desglose)}
      ${barraPestanas(cuantos, activa)}
      <div class="pestana-cuerpo">
        ${contenido(activa, { tramos, ciclo, iconos, todasLasCompras, fijos, compras, movimientos, porRegistrar })}
      </div>
    </div>`;
}
