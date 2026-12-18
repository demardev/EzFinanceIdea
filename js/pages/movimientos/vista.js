/* Pinta la lista agrupada por día. No hace red, no calcula dinero, no
   decide filtros: recibe las filas ya listas. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { etiquetaDia, nombreDelMes } from '../../calc/fechas.js';
import { TIPOS, tipoDe } from '../../movimientos/tipos.js';
import { DIRECCIONES } from '../../movimientos/orden.js';
import { agruparOperaciones } from '../../negocio/agrupar.js';
import { pastillasAmbito } from '../../ui/ambito.js';

const SIGNO = { ingreso: '+', egreso: '−', transferencia: '' };

/* Ligado a un préstamo: un enlace chico junto al título. */
export function marcaPrestamo(mov) {
  return mov.prestamo_id
    ? `<span class="marca-prestamo" title="Abono de un préstamo" aria-label="Abono de un préstamo">${icono('enlace', 13)}</span>`
    : '';
}

/** "Banco → Ahorros" · "Amex" · "Efectivo" */
function origenDestino(mov, nombres) {
  const de = nombres[mov.cuenta_id] || nombres[mov.tarjeta_id] || '';
  const a = nombres[mov.cuenta_destino_id] || nombres[mov.tarjeta_destino_id] || '';
  return a ? `${de} → ${a}` : de;
}

function fila(mov, nombres, iconos) {
  const tipo = tipoDe(mov);
  const categoria = nombres[mov.categoria_id] || 'Sin categoría';
  return `
    <div class="fila-deslizable">
      <button class="borrar-deslizado" type="button" data-borrar="${mov.id}">
        ${icono('basura', 18)} Eliminar
      </button>
      <div class="lista-fila" data-desliza>
      <button type="button" class="fila-cuerpo" data-editar="${mov.id}">
        <span class="icono-caja">${icono(iconos[mov.categoria_id] || tipo.icono, 18)}</span>
        <span class="crece truncar">
          <span class="titulo">${marcaPrestamo(mov)}${escapar(mov.descripcion)}</span><br>
          <span class="sub">${escapar(categoria)} · ${escapar(origenDestino(mov, nombres))}</span>
        </span>
        <span class="monto ${tipo.acento}">${SIGNO[mov.tipo]}${textoMonto(mov.monto)}</span>
      </button>
      </div>
    </div>`;
}

/* Discreto: con cliente, su nombre en gris; sin él, "sin cliente" en un
   amarillo apagado, como el select del formulario cuando no tiene. */
function marcaCliente(clienteId, nombres) {
  const nombre = clienteId && nombres[clienteId];
  return nombre
    ? `<span class="marca-cliente">${icono('persona', 12)}${escapar(nombre)}</span>`
    : `<span class="marca-cliente sin">${icono('persona', 12)}sin cliente</span>`;
}

/* Una operación del negocio se muestra como una sola fila: el egreso, el
   cobro y la comisión son un mismo hecho. Se agrupa por operación Y día,
   así que un cobro diferido sale en su propio día, como debe. */
function filaOperacion(f, nombres) {
  const cuentas = [...new Set(f.movimientos.map((m) => nombres[m.cuenta_id]).filter(Boolean))];
  const recibo = f.movimientos.find((m) => m.tipo === 'egreso');
  /* El título es la descripción que escribiste —el cliente— y ya dice si esto
     fue el pago o el cobro; las operaciones viejas no la tienen. */
  const titulo = (recibo || f.movimientos[0]).descripcion
              || (f.incluyeEgreso ? 'Pago de recibo' : 'Cobro de recibo');
  return `
    <div class="lista-fila">
      <button type="button" class="fila-cuerpo" data-operacion="${f.pagoId}">
        <span class="icono-caja">${icono('banknote', 18)}</span>
        <span class="crece" style="min-width:0">
          <span class="titulo truncar" style="display:block">
            ${escapar(titulo)}
            ${recibo ? `<span class="tenue-2">· ${textoMonto(recibo.monto)}</span>` : ''}
          </span>
          <span class="sub">${escapar(cuentas.join(' → '))}
            <span class="badge badge-sm">negocio</span>
            ${marcaCliente(f.movimientos[0].cliente_id, nombres)}</span>
        </span>
        <span class="monto ${f.neto >= 0 ? 'pos' : 'neg'}">
          ${f.neto >= 0 ? '+' : '−'}${textoMonto(Math.abs(f.neto))}
        </span>
      </button>
    </div>`;
}

function grupoDia(fecha, movs, nombres, iconos) {
  const filas = agruparOperaciones(movs)
    .map((f) => (f.grupo ? filaOperacion(f, nombres) : fila(f.movimiento, nombres, iconos)));
  return `
    <div>
      <p class="seccion-titulo">${etiquetaDia(fecha)}</p>
      <div class="lista">${filas.join('')}</div>
    </div>`;
}

/** Agrupa manteniendo el orden descendente que ya trae la lista. */
function porDia(movimientos) {
  const grupos = new Map();
  movimientos.forEach((m) => {
    if (!grupos.has(m.fecha)) grupos.set(m.fecha, []);
    grupos.get(m.fecha).push(m);
  });
  return [...grupos.entries()];
}

function resumenMes(totales) {
  return `
    <div class="card fila-entre">
      <span><span class="cifra-etiqueta">Entró</span><br>
        <span class="monto pos">${textoMonto(totales.entro)}</span></span>
      <span><span class="cifra-etiqueta">Salió</span><br>
        <span class="monto neg">${textoMonto(totales.salio)}</span></span>
      <span><span class="cifra-etiqueta">Neto</span><br>
        <span class="monto">${textoMonto(totales.neto)}</span></span>
    </div>`;
}

function barra({ mes, activos, orden }) {
  const d = DIRECCIONES[orden];
  return `
    <div class="seccion-barra">
      <button class="enlace-accion activo crece truncar" id="btn-mes" type="button"
              style="text-align:left">
        ${mes ? nombreDelMes(mes) : 'Todos los meses'} ${icono('abajo', 14)}
      </button>
      <button class="icono-btn" id="btn-orden" type="button"
              aria-label="${d.etiqueta}" title="${d.etiqueta}">
        ${icono(d.icono, 18)}
      </button>
      <button class="enlace-accion ${activos ? 'activo' : ''}" id="btn-filtros" type="button">
        ${icono('filtro', 15)} Filtros${activos ? ` (${activos})` : ''}
      </button>
    </div>`;
}

/* Lo que tiene fecha adelante: todavía no está en tu saldo y se cargará solo
   el día que le toca. Va plegado por omisión para no tapar el mes, con el
   número al lado. Las cuotas no salen aquí: viven dentro de su compra. */
function bloqueProgramados({ programados, verProgramados, nombres, iconos }) {
  if (!programados.length) return '';
  return `
    <div>
      <button type="button" class="seccion-titulo titulo-plegable" data-programados>
        Programados ${icono(verProgramados ? 'arriba' : 'abajo', 13)}
        <span class="crece"></span>
        <span class="tenue-2" style="text-transform:none">${programados.length}</span>
      </button>
      ${verProgramados ? `
        <p class="tenue-2" style="font-size:12px;margin:-4px 0 8px">
          Se cargan solos el día que les toca. Todavía no cuentan en tu saldo.
        </p>
        <div class="programados">
          ${porDia(programados).map(([f, ms]) => grupoDia(f, ms, nombres, iconos)).join('')}
        </div>` : ''}
    </div>`;
}

export function pintarMovimientos(contenedor, estado) {
  const { visibles, totales, nombres, iconos, mes, activos, orden, hayMas, total } = estado;
  contenedor.innerHTML = `
    <div class="pila">
      ${barra({ mes, activos, orden })}
      ${estado.negocio ? pastillasAmbito(estado.ambito) : ''}
      ${resumenMes(totales)}
      ${bloqueProgramados(estado)}
      ${visibles.length
        ? porDia(visibles).map(([f, ms]) => grupoDia(f, ms, nombres, iconos)).join('')
        : `<div class="vacio"><span class="icono-caja">${icono('movimientos', 22)}</span>
             <p>Sin movimientos con estos filtros.</p></div>`}
      ${hayMas ? `<button class="btn btn-bloque" id="btn-mas" type="button">
                    Cargar más (${total - visibles.length} restantes)</button>` : ''}
    </div>`;
}

export { TIPOS };
