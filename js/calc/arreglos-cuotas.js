/* Arreglos para lo que el banco cobra a cuotas y la app no tiene (fase 3).
   Función PURA: sin red, sin DOM. La usa calc/arreglos-estado.js.

   - Una línea "CUOTA:12/36" sin su compra → crear la compra a cuotas, con su
     primera cuota en la fecha que pone esa cuota en la del banco, y las
     anteriores como ya pagadas (ya pasaron por otros estados de cuenta).
   - Créditos "CR MINICUOTAS …" (y su "DB COMISION MINICUOTAS") → crear el
     traslado con las compras originales de esos montos. El plazo no viene en
     el estado de cuenta: lo elige el usuario (`pidePlazo`). */

import { sumar, redondear } from './dinero.js';
import { sumarMeses, sumarDias } from './fechas.js';
import { generarCuotas } from './cuotas.js';
import { fechasPorDefecto, generarTraslado } from './minicuotas.js';
import { seParecen } from './emparejar-reglas.js';

const CUOTA_EN_CONCEPTO = /\s*CUOTA\s*:?\s*\d+\s*\/\s*\d+/i;
const centavos = (n) => Math.round(Number(n) * 100);

/** Una cuota del banco cuya compra no está en la app: la compra, o null si ya hay una igual. */
export function compraDeCuota(linea, { tarjeta, compras }) {
  const { num, total } = linea.cuota;
  const yaEsta = compras.some((c) => c.tarjeta_id === tarjeta.id && c.num_cuotas === total
    && Math.abs(centavos(c.monto_total) - centavos(linea.monto * total)) <= total);
  if (yaEsta || !linea.fecha) return null;
  const compra = {
    tarjeta_id: tarjeta.id, tipo: 'msi',
    descripcion: linea.concepto.replace(CUOTA_EN_CONCEPTO, '').trim() || 'Compra a cuotas',
    monto_total: redondear(linea.monto * total), num_cuotas: total,
    fecha_compra: sumarMeses(linea.fecha, -num),
    fecha_primera_cuota: sumarMeses(linea.fecha, -(num - 1)),
    cuotas_pagadas: num - 1, categoria_id: null, comercio: null,
  };
  return { tipo: 'crear_compra_cuotas', nombre: compra.descripcion, compra, linea };
}

const esCreditoMinicuota = (l) => l.sentido === 'credito' && /minicuota/i.test(l.concepto);
const esComisionMinicuota = (l) => l.sentido === 'cargo' && /minicuota/i.test(l.concepto)
  && /comisi/i.test(l.concepto);

/** La compra original de cada crédito: mismo monto, antes del traslado, concepto parecido primero. */
function originalesDe(creditos, { tarjeta, movimientos }) {
  const libres = movimientos.filter((m) => m.tipo === 'egreso' && m.tarjeta_id === tarjeta.id
    && !m.compra_id && !m.traslado_id && !m.saldoInicial);
  const usadas = new Set();
  return creditos.map((linea) => {
    const candidatas = libres.filter((m) => !usadas.has(m.id) && centavos(m.monto) === centavos(linea.monto)
      && m.fecha <= linea.fecha && m.fecha > sumarDias(linea.fecha, -75))
      .sort((a, b) => Number(seParecen(linea.concepto, b.descripcion)) - Number(seParecen(linea.concepto, a.descripcion))
        || (a.fecha < b.fecha ? 1 : -1));
    if (candidatas[0]) usadas.add(candidatas[0].id);
    return candidatas[0] ?? null;
  });
}

/**
 * Los créditos de minicuotas que faltan, como UN traslado. Devuelve también
 * las faltas que consume (los créditos y la comisión), para no proponerlas
 * además como líneas sueltas.
 */
export function trasladoDeFaltas(faltan, entrada) {
  const creditos = faltan.map((f) => f.linea).filter((l) => esCreditoMinicuota(l) && l.fecha);
  if (!creditos.length) return { consumidas: new Set() };
  const comision = faltan.map((f) => f.linea).find(esComisionMinicuota) ?? null;
  const consumidas = new Set(faltan.filter((f) => creditos.includes(f.linea) || f.linea === comision));
  const originales = originalesDe(creditos, entrada);
  const sinOriginal = originales.filter((o) => !o).length;
  if (sinOriginal) {
    return { consumidas, manual: `${sinOriginal} de los créditos de minicuotas no tienen su compra en la `
      + 'app: agrégalas primero y vuelve a comparar.', item: faltan.find((f) => consumidas.has(f)) };
  }
  const fecha = creditos[0].fecha;
  const traslado = {
    tipo: 'minicuotas', descripcion: 'Minicuotas', monto_total: sumar(...originales.map((o) => o.monto)),
    num_cuotas: 12, interes: comision?.monto ?? 0, cuota_mensual: null, fecha_compra: fecha,
    fecha_primera_cuota: fechasPorDefecto(entrada.tarjeta, fecha).fecha_primera_cuota,
    fecha_comision: comision ? (comision.fecha ?? fecha) : null,
    categoria_id: null, comercio: null, cuotas_pagadas: 0, tarjeta_id: entrada.tarjeta.id,
  };
  return { consumidas, arreglo: { tipo: 'crear_traslado', nombre: 'Minicuotas', traslado,
                                  ids: originales.map((o) => o.id), pidePlazo: true } };
}

/** En memoria: la compra o el traslado nuevos, con sus cuotas. */
export function aplicarCreacion(a, movs, comps) {
  const id = `nueva-${a.id}`;
  const conIds = (filas) => filas.map((m, i) => ({ ...m, id: `${id}-${i}` }));
  if (a.tipo === 'crear_compra_cuotas') {
    const compra = { ...a.compra, id };
    return { movs: [...movs, ...conIds(generarCuotas(compra))], comps: [...comps, compra] };
  }
  const traslado = { ...a.traslado, id };
  const marcadas = movs.map((m) => (a.ids.includes(m.id) ? { ...m, traslado_id: id } : m));
  return { movs: [...marcadas, ...conIds(generarTraslado(traslado))], comps: [...comps, traslado] };
}
