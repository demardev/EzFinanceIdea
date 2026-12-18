/* Cómo se ven los arreglos que propone el asistente y qué pasaría con los
   marcados. Solo pinta: los arreglos y la comprobación vienen hechos
   (calc/arreglos-estado.js). */

import { escapar, plural } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { campoInterruptor, campoSelect } from '../../ui/campos.js';
import { icono } from '../../iconos/render.js';
import { opcionesDeCategorias } from '../../calc/categorias.js';

const f = (iso) => formatearFecha(iso);
const PLAZOS = [3, 6, 9, 12, 18, 24, 36, 48];
const n = (a) => `«${escapar(a.nombre)}»`;

const TEXTO = {
  agregar_cargo: (a) => [`Agregar el cargo ${n(a)}`, `${textoMonto(a.fila.monto)} el ${f(a.fila.fecha)}`],
  agregar_reembolso: (a) => [`Agregar el crédito ${n(a)}`,
    `${textoMonto(a.fila.monto)} el ${f(a.fila.fecha)}, como reembolso a la tarjeta`],
  corregir_monto: (a) => [`Corregir el monto de ${n(a)}`,
    `${textoMonto(a.antes.monto)} → ${textoMonto(a.cambios.monto)}`],
  mover_fecha: (a) => (a.alSiguiente
    ? [`Pasar ${n(a)} al corte siguiente, como el banco`,
      `${f(a.antes.fecha)} → ${f(a.cambios.fecha)}: el banco la aplicó después del corte. Así el saldo al `
        + 'corte de la app es el del banco.']
    : [`Cambiar la fecha de ${n(a)}`, `${f(a.antes.fecha)} → ${f(a.cambios.fecha)}`]),
  configurar_tarjeta: (a) => [`Empezar ${n(a)} con este estado de cuenta`,
    `Corte el día ${a.cambios.dia_corte}, límite el día ${a.cambios.dia_limite_pago} y saldo inicial de `
      + `${textoMonto(a.cambios.saldo_inicial)} al ${f(a.cambios.fecha_saldo_inicial)}.`],
  crear_compra_cuotas: (a) => [`Crear la compra a cuotas ${n(a)}`,
    `${textoMonto(a.compra.monto_total)} en ${a.compra.num_cuotas} cuotas, primera el `
      + `${f(a.compra.fecha_primera_cuota)}; las primeras ${a.compra.cuotas_pagadas} como ya pagadas. `
      + 'El monto sale de la cuota: si tu compra fue de otro, corrígelo después.'],
  crear_traslado: (a) => [`Pasar ${a.ids.length} compras a minicuotas`,
    `${textoMonto(a.traslado.monto_total)}${a.traslado.interes ? ` + comisión ${textoMonto(a.traslado.interes)}` : ''}`
      + `, primera cuota el ${f(a.traslado.fecha_primera_cuota)}. Elige el plazo que te dio el banco.`],
  confirmar_bandeja: (a) => [`Confirmar ${n(a)} de Por confirmar`,
    `${textoMonto(a.fila.monto)} el ${f(a.fila.fecha)}: ya lo tenías en Por confirmar. Se registra y sale de ahí `
      + '(si después lo deshaces, se borra el movimiento pero no vuelve a Por confirmar).'],
  agregar_pago: (a) => [`Registrar el pago de ${textoMonto(a.fila.monto)}`,
    `El ${f(a.fila.fecha)}, a la tarjeta. Elige de qué cuenta salió: el banco no lo dice.`],
  fijar_primera_cuota: (a) => [`Mover las cuotas de ${n(a)}`,
    `Primera cuota el ${f(a.cambios.fecha_primera_cuota)}, como el banco${
      a.cambios.cuotas_pagadas === a.antes.cuotas_pagadas ? ''
        : ` · ya pagadas: ${a.antes.cuotas_pagadas} → ${a.cambios.cuotas_pagadas}`}`],
};

const TIPO_DE_FILA = { agregar_cargo: 'egreso', agregar_reembolso: 'ingreso', confirmar_bandeja: 'egreso' };

/* Lo que se agrega lleva su categoría: la que trae o la que elijas (o sugiera la IA). */
function selectorCategoria(a, categorias) {
  const tipo = TIPO_DE_FILA[a.tipo];
  if (!tipo) return '';
  return campoSelect({ nombre: `categoria_${a.id}`, etiqueta: 'Categoría', valor: a.fila.categoria_id ?? '',
    opciones: [['', 'Sin categoría'], ...opcionesDeCategorias(categorias, tipo)] });
}

/* Un pago se marca solo si ya tiene cuenta (la de pago de la tarjeta). */
function casilla(a, cuentas, categorias = []) {
  const [etiqueta, ayuda] = TEXTO[a.tipo](a);
  const marcada = campoInterruptor({ nombre: `arreglo_${a.id}`, etiqueta, ayuda,
                                     activo: !a.pideCuenta || Boolean(a.fila.cuenta_id) });
  if (a.pidePlazo) {
    return marcada + campoSelect({ nombre: `plazo_${a.id}`, etiqueta: 'Plazo', valor: String(a.traslado.num_cuotas),
      opciones: PLAZOS.map((p) => [String(p), `${p} meses`]) });
  }
  if (!a.pideCuenta) return marcada + selectorCategoria(a, categorias);
  return marcada + campoSelect({ nombre: `cuenta_${a.id}`, etiqueta: 'Sale de', valor: a.fila.cuenta_id ?? '',
    opciones: [['', 'Elige la cuenta'], ...cuentas.map((c) => [c.id, c.nombre])] });
}

function manual({ item, motivo }) {
  const p = item.linea ?? item.movimiento;
  return `<li>${escapar(p.concepto ?? p.descripcion)} (${textoMonto(p.monto)}): ${escapar(motivo)}</li>`;
}

/** "Con los marcados la app cuadra" o lo que todavía quedaría. */
export function pintarComprobacion(despues, marcados, sinCuenta = 0) {
  if (!marcados) return '<p class="tenue-2" style="font-size:12.5px">Marca al menos un arreglo.</p>';
  const avisoCuenta = sinCuenta ? `<p class="warn" style="font-size:12.5px">${icono('alerta', 13)}
    Elige de qué cuenta salió ${sinCuenta === 1 ? 'el pago marcado' : 'cada pago marcado'}.</p>` : '';
  return avisoCuenta + resumenComprobacion(despues);
}

function resumenComprobacion(despues) {
  const pendientes = despues.faltan.length + despues.distintos.length + despues.sobran.length;
  if (despues.diferencia === 0 && !pendientes) {
    return `<p class="pos" style="font-size:13px">${icono('check', 13)} Con estos arreglos la app
      queda igual que el banco.</p>`;
  }
  if (!pendientes && despues.sinExplicar === 0) {
    const arrastre = despues.arrastre !== 0 ? `<p class="warn" style="font-size:12.5px">
      ${icono('alerta', 13)} Además, la app ya no cuadraba en el corte anterior
      (${textoMonto(despues.arrastre, { signo: true })}): compara también ese estado de cuenta.</p>` : '';
    const siguiente = despues.delSiguiente.length
      ? ` Solo quedan ${plural(despues.delSiguiente.length, 'compra', 'compras')} que el banco aplicó
        después del corte (${textoMonto(despues.totalDelSiguiente, { signo: true })}): están bien.` : '';
    return `<p class="pos" style="font-size:13px">${icono('check', 13)} Con estos arreglos tu app
      queda bien.${siguiente}</p>${arrastre}`;
  }
  return `<p class="warn" style="font-size:13px">${icono('alerta', 13)} Con estos arreglos todavía
    ${pendientes ? `quedan ${plural(pendientes, 'diferencia', 'diferencias')} por revisar a mano`
      : `quedan ${textoMonto(despues.sinExplicar)} sin explicar`}.</p>`;
}

/**
 * @param propuesta de proponerArreglos()
 * @param cuentas    para elegir de dónde salió un pago
 * @param categorias para elegir la de lo que se agrega
 */
export function pintarArreglos({ arreglos, manuales }, cuentas = [], categorias = []) {
  if (!arreglos.length && !manuales.length) return '';
  return `
    <div class="card card-plana pila-sm" data-arreglos>
      <p style="font-weight:550">Arreglos que propongo</p>
      ${arreglos.length ? `<form data-arreglos-form class="pila-sm">${arreglos.map((a) => casilla(a, cuentas, categorias)).join('')}</form>
        ${arreglos.some((a) => TIPO_DE_FILA[a.tipo]) ? `<button type="button" class="btn btn-bloque" data-sugerir>
          Sugerir categorías con IA (usa 1 lectura)</button>` : ''}
        <div data-comprobacion></div>
        <button type="button" class="btn btn-primario btn-bloque" data-aplicar>Aplicar los marcados</button>`
        : '<p class="tenue" style="font-size:13px">No hay nada que pueda arreglar solo.</p>'}
      ${manuales.length ? `<p class="tenue" style="font-size:12.5px;margin-top:6px">Estos los tienes que
        hacer tú:</p><ul class="tenue" style="font-size:12.5px;padding-left:16px;list-style:disc">
        ${manuales.map(manual).join('')}</ul>` : ''}
    </div>`;
}

export function pintarAplicado({ aplicados, error }) {
  return `
    <div class="card card-plana pila-sm">
      <p class="${error ? 'warn' : 'pos'}" style="font-size:13px">${icono(error ? 'alerta' : 'check', 13)}
        ${error ? `Se aplicaron ${aplicados} y luego falló: ${escapar(error.message)}`
          : `Listo: ${plural(aplicados, 'arreglo aplicado', 'arreglos aplicados')}.`}</p>
      <button type="button" class="btn btn-bloque" data-deshacer>Deshacer</button>
    </div>`;
}

/* -------------------------------------------------------------------- alta --- */

/** Una tarjeta sin nada en la app hasta el corte: empezarla con el estado de cuenta. */
export function pintarAlta({ arreglos, avisos }, fechaCorte) {
  return `
    <div class="card card-plana pila-sm" data-arreglos>
      <p style="font-weight:550">Empezar la tarjeta con este estado de cuenta</p>
      <p class="tenue" style="font-size:12.5px">En la app esta tarjeta todavía no tiene nada hasta el
        ${f(fechaCorte)}. En vez de agregar cada línea, toma el saldo al corte como punto de partida y crea
        las compras a cuotas que trae. Lo de después del corte lo revisas con tus movimientos recientes.</p>
      <form data-arreglos-form class="pila-sm">${arreglos.map((a) => casilla(a, [])).join('')}</form>
      ${avisos.map((a) => `<p class="warn" style="font-size:12.5px">${icono('alerta', 13)} ${escapar(a)}</p>`).join('')}
      <div data-comprobacion></div>
      <button type="button" class="btn btn-primario btn-bloque" data-aplicar>Aplicar los marcados</button>
    </div>`;
}

export function pintarComprobacionAlta({ saldoApp, saldoBanco, cuadra }, marcados) {
  if (!marcados) return '<p class="tenue-2" style="font-size:12.5px">Marca al menos un arreglo.</p>';
  return cuadra
    ? `<p class="pos" style="font-size:13px">${icono('check', 13)} Con esto la app debe al corte lo mismo que el
        banco (${textoMonto(saldoBanco)}).</p>`
    : `<p class="warn" style="font-size:13px">${icono('alerta', 13)} Con esto la app diría ${textoMonto(saldoApp)}
        al corte y el banco ${textoMonto(saldoBanco)}.</p>`;
}

/** Lo de esta tarjeta en Por confirmar que el banco todavía no trae: en proceso. */
export function pintarPorConfirmar(enProceso) {
  if (!enProceso.length) return '';
  const filas = enProceso.map(({ borrador }) => `<li>${escapar(borrador.descripcion)}: ${textoMonto(borrador.monto)}
    el ${f(borrador.fecha)}</li>`).join('');
  return `<div class="card card-plana pila-sm">
    <p style="font-weight:550">En Por confirmar</p>
    <p class="tenue" style="font-size:12.5px">De esta tarjeta tienes estas en Por confirmar que el banco todavía
      no trae (seguramente están en proceso). Confírmalas desde el Resumen para que la app las cuente.</p>
    <ul class="tenue" style="font-size:12.5px;padding-left:16px;list-style:disc">${filas}</ul></div>`;
}

