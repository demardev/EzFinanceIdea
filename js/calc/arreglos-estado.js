/* De las diferencias con el estado de cuenta (calc/emparejar-estado.js) a
   arreglos concretos. Función PURA: sin red, sin DOM. Los aplica
   pages/tarjetas/arreglos.js, solo con la confirmación del usuario.

   Montos y fechas salen siempre de lo leído del banco. Lo que pide algo que
   el banco no dice (de qué cuenta salió un pago) o que es generado (una cuota)
   no se toca: queda como "manual" con la razón. Lo que sobra nunca se borra
   solo: puede ser del corte siguiente. */

import { sumarMeses, sumarDias } from './fechas.js';
import { fechaDeCuota } from './fecha-cuota.js';
import { emparejarEstado } from './emparejar-estado.js';
import { compraDeCuota, trasladoDeFaltas, aplicarCreacion } from './arreglos-cuotas.js';
import { confirmarDeBandeja } from './arreglos-bandeja.js';

const NOTA = 'Agregado por el asistente desde el estado de cuenta';
const SIN_RUTEO = { cuenta_id: null, cuenta_destino_id: null, tarjeta_destino_id: null };

function categoria(categorias, tipo, ...patrones) {
  for (const patron of patrones) {
    const encontrada = categorias.find((c) => c.tipo === tipo && patron.test(c.nombre));
    if (encontrada) return encontrada.id;
  }
  return null;
}

/**
 * Un pago que falta: transferencia de una cuenta a la tarjeta. El banco no dice
 * de qué cuenta salió: viene la cuenta de pago de la tarjeta si la tiene, y si
 * no, el usuario la elige (`pideCuenta`).
 */
/* Sin fecha en la línea: la del corte; en movimientos recientes no hay, hoy. */
const fechaDe = (linea, { lectura, hoy }) => linea.fecha ?? lectura.fecha_corte ?? hoy;

function agregarPago(linea, entrada) {
  const { tarjeta, categorias } = entrada;
  const fila = {
    tipo: 'transferencia', monto: linea.monto, fecha: fechaDe(linea, entrada),
    descripcion: `Pago ${tarjeta.nombre ?? 'de tarjeta'}`, nota: NOTA,
    cuenta_id: tarjeta.cuenta_pago_id ?? null, cuenta_destino_id: null,
    tarjeta_id: null, tarjeta_destino_id: tarjeta.id,
    categoria_id: categoria(categorias, 'transferencia', /pago de tarjeta/i),
  };
  return { tipo: 'agregar_pago', nombre: fila.descripcion, fila, linea, pideCuenta: true };
}

/** Lo que falta en la app: un cargo, un reembolso o un pago nuevo, o manual con su razón. */
function arregloDeFalta({ linea }, entrada) {
  const { tarjeta, categorias } = entrada;
  if (linea.cuota) {
    return compraDeCuota(linea, entrada)
      ?? { manual: 'Es una cuota que la app no tiene, pero ya hay una compra parecida: revísala.' };
  }
  if (linea.sentido === 'credito' && /minicuota/i.test(linea.concepto)) {
    return { manual: 'Es un crédito de minicuotas: pasa esas compras a minicuotas desde la tarjeta.' };
  }
  /* "BONIFICACION PAGO SALDO" dice "pago" y es una bonificación, no un pago. */
  const devolucion = /bonific|devoluc|reembols|reverso|cashback/i.test(linea.concepto);
  if (linea.sentido === 'credito' && !devolucion && /\bpago\b/i.test(linea.concepto)) {
    return agregarPago(linea, entrada);
  }
  /* Si ya está en "Por confirmar", se confirma eso en vez de crear otro igual. */
  const deBandeja = !linea.esInteres
    && confirmarDeBandeja(linea, entrada.porConfirmar ?? [], tarjeta, entrada.usadosBandeja);
  if (deBandeja) return deBandeja;
  const cargo = linea.sentido === 'cargo';
  const fila = {
    tipo: cargo ? 'egreso' : 'ingreso', monto: linea.monto, ...SIN_RUTEO, tarjeta_id: tarjeta.id,
    fecha: fechaDe(linea, entrada), nota: NOTA,
    descripcion: linea.esInteres ? 'Intereses' : linea.concepto,
    categoria_id: cargo
      ? (linea.esInteres ? categoria(categorias, 'egreso', /inter[eé]s/i, /otro gasto/i) : null)
      : categoria(categorias, 'ingreso', /reembolso/i),
  };
  return { tipo: cargo ? 'agregar_cargo' : 'agregar_reembolso', nombre: fila.descripcion, fila, linea };
}

/**
 * La primera cuota que pone la cuota n en la fecha del banco, y cuántas "ya
 * pagadas" hacen que hoy cuenten las mismas cuotas cobradas que antes: el
 * banco ya cobró las que cobró, mover fechas no cambia eso.
 */
function fijarPrimeraCuota(compra, linea, { movimientos, hoy }) {
  const nueva = { ...compra, fecha_primera_cuota: sumarMeses(linea.fecha, -(linea.cuota.num - 1)) };
  const suyas = movimientos.filter((m) => m.compra_id === compra.id && m.cuota_num > 0);
  const cobradas = (pagadas, fechaDeMov) => suyas
    .filter((m) => m.cuota_num > pagadas && fechaDeMov(m) <= hoy).length;
  const antes = cobradas(compra.cuotas_pagadas, (m) => m.fecha);
  const pagadas = Array.from({ length: compra.num_cuotas + 1 }, (_, p) => p)
    .sort((a, b) => Math.abs(a - compra.cuotas_pagadas) - Math.abs(b - compra.cuotas_pagadas))
    .find((p) => cobradas(p, (m) => fechaDeCuota(nueva, m.cuota_num)) === antes)
    ?? compra.cuotas_pagadas;
  return {
    tipo: 'fijar_primera_cuota', compraId: compra.id, nombre: compra.descripcion, linea,
    cambios: { fecha_primera_cuota: nueva.fecha_primera_cuota, cuotas_pagadas: pagadas },
    antes: { fecha_primera_cuota: compra.fecha_primera_cuota ?? null, cuotas_pagadas: compra.cuotas_pagadas },
  };
}

/**
 * Lo que el banco aplicó después del corte (calc/emparejar-estado.js →
 * delSiguiente): pasarlo al día siguiente del corte, para que el saldo al corte
 * de la app sea el del banco. Solo en un estado de cuenta: en los movimientos
 * recientes, lo que falta es que el banco lo aplique.
 */
function alCorteSiguiente({ movimiento }, { lectura }) {
  return { tipo: 'mover_fecha', alSiguiente: true, movimientoId: movimiento.id, nombre: movimiento.descripcion,
           cambios: { fecha: sumarDias(lectura.fecha_corte, 1) }, antes: { fecha: movimiento.fecha } };
}

/** Lo que está distinto: corregir monto o fecha, o mover las cuotas de su compra. */
function arregloDeDistinto({ linea, movimiento, motivo }, entrada) {
  if (motivo === 'cuota') {
    const compra = entrada.compras.find((c) => c.id === movimiento.compra_id);
    if (!compra || !linea.fecha) return { manual: 'No se sabe en qué fecha la cobra el banco.' };
    return fijarPrimeraCuota(compra, linea, entrada);
  }
  if (movimiento.compra_id) return { manual: 'Es una cuota generada: corrige la compra a cuotas.' };
  if (motivo === 'monto') {
    return { tipo: 'corregir_monto', movimientoId: movimiento.id, nombre: movimiento.descripcion, linea,
             cambios: { monto: linea.monto }, antes: { monto: movimiento.monto } };
  }
  if (!linea.fecha) return { manual: 'El banco no dice la fecha.' };
  return { tipo: 'mover_fecha', movimientoId: movimiento.id, nombre: movimiento.descripcion, linea,
           cambios: { fecha: linea.fecha }, antes: { fecha: movimiento.fecha } };
}

/**
 * @param resultado de emparejarEstado()
 * @param entradaSola { lectura, tarjeta, movimientos, compras, categorias, hoy, porConfirmar? }
 *                    porConfirmar: [{ ids, borrador }] de "Por confirmar" (calc/arreglos-bandeja.js)
 * @returns { arreglos: [...], manuales: [{ item, motivo }] }
 */
export function proponerArreglos(resultado, entradaSola) {
  const entrada = { ...entradaSola, usadosBandeja: new Set() };
  const arreglos = [];
  const manuales = [];
  const anotar = (item, arreglo) => {
    if (arreglo.manual) manuales.push({ item, motivo: arreglo.manual });
    else if (!(arreglo.compraId && arreglos.some((a) => a.compraId === arreglo.compraId))) {
      arreglos.push({ ...arreglo, id: `a${arreglos.length + 1}` });
    }
  };
  /* Los créditos de minicuotas (y su comisión) van juntos, como un traslado. */
  const traslado = trasladoDeFaltas(resultado.faltan, entrada);
  if (traslado.arreglo) anotar(null, traslado.arreglo);
  if (traslado.manual) anotar(traslado.item, traslado);
  resultado.faltan.filter((f) => !traslado.consumidas.has(f))
    .forEach((f) => anotar(f, arregloDeFalta(f, entrada)));
  resultado.distintos.forEach((d) => anotar(d, arregloDeDistinto(d, entrada)));
  if (entrada.lectura.tipo === 'estado') {
    (resultado.delSiguiente ?? []).forEach((s) => anotar(s, alCorteSiguiente(s, entrada)));
  }
  return { arreglos, manuales };
}

/** Los datos como quedarían con esos arreglos, sin tocar los originales. */
export function aplicarEnMemoria(arreglos, { movimientos, compras }) {
  let movs = [...movimientos];
  let comps = [...compras];
  for (const a of arreglos) {
    if (a.fila) movs.push({ ...a.fila, id: `nuevo-${a.id}` });
    if (a.compra || a.traslado) ({ movs, comps } = aplicarCreacion(a, movs, comps));
    if (a.movimientoId) movs = movs.map((m) => (m.id === a.movimientoId ? { ...m, ...a.cambios } : m));
    if (a.compraId) {
      comps = comps.map((c) => (c.id === a.compraId ? { ...c, ...a.cambios } : c));
      const compra = comps.find((c) => c.id === a.compraId);
      movs = movs.map((m) => (m.compra_id === a.compraId && m.cuota_num > 0
        ? { ...m, fecha: fechaDeCuota(compra, m.cuota_num) } : m));
    }
  }
  return { movimientos: movs, compras: comps };
}

/** Cómo quedaría la comparación con los arreglos elegidos. */
export function comprobarArreglos(arreglos, entrada) {
  return emparejarEstado({ ...entrada, ...aplicarEnMemoria(arreglos, entrada) });
}
