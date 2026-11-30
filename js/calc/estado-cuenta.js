/* Lo que la IA leyó de un estado de cuenta. Función PURA: sin red, sin DOM.

   La IA lee (cualquier banco, cualquier formato); el código decide si lo leído
   es creíble. Un estado de cuenta se comprueba solo:
     saldo anterior + cargos − créditos + intereses fuera de la lista
       = saldo al corte que dice el mismo estado de cuenta.
   Si no da, la IA leyó mal algo y no se usa. Así un monto inventado o mal
   leído no llega nunca a tus datos.

   La usan la Edge Function `leer-estado` (para limpiar la respuesta) y la
   pantalla (para el veredicto). */

import { redondear, sumar } from './dinero.js';
import { partes, ultimoDiaDelMes } from './fechas.js';

const SENTIDOS = ['cargo', 'credito'];

function fechaValida(valor, campo) {
  if (valor === null || valor === undefined || valor === '') return null;
  const texto = String(valor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new Error(`Fecha inválida en ${campo}: ${texto}`);
  const { anio, mes, dia } = partes(texto);
  if (mes < 1 || mes > 12 || dia < 1 || dia > ultimoDiaDelMes(anio, mes)) {
    throw new Error(`Fecha inválida en ${campo}: ${texto}`);
  }
  return texto;
}

function numero(valor, campo) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error(`Monto inválido en ${campo}.`);
  }
  return redondear(valor);
}

function movimiento(m, i) {
  if (!m || typeof m !== 'object') throw new Error(`Movimiento ${i + 1} inválido.`);
  const monto = numero(m.monto, `el movimiento ${i + 1}`);
  if (monto < 0) throw new Error(`El movimiento ${i + 1} tiene monto negativo.`);
  if (!SENTIDOS.includes(m.sentido)) throw new Error(`El movimiento ${i + 1} no dice si es cargo o crédito.`);
  return {
    fecha: fechaValida(m.fecha, `el movimiento ${i + 1}`),
    concepto: String(m.concepto ?? '').trim(),
    monto,
    sentido: m.sentido,
  };
}

const falta = (valor) => valor === null || valor === undefined;

function entero(valor, donde) {
  if (!Number.isInteger(valor) || valor < 0) throw new Error(`Cuotas inválidas en ${donde}.`);
  return valor;
}

/** Una compra de la pestaña "Financiamientos": cuántas cuotas van y cuánto falta. */
function financiamiento(f, i) {
  const donde = `el financiamiento ${i + 1}`;
  return {
    fecha: fechaValida(f.fecha, donde), concepto: String(f.concepto ?? '').trim(),
    cuota_actual: entero(f.cuota_actual, donde), cuotas_total: entero(f.cuotas_total, donde),
    monto_cuota: numero(f.monto_cuota, donde), saldo_inicial: numero(f.saldo_inicial, donde),
    saldo_faltante: numero(f.saldo_faltante, donde),
  };
}

/** La pestaña de financiamientos (compras a cuotas): se comprueba con su total. */
function normalizarFinanciamientos(crudo) {
  if (!Array.isArray(crudo.financiamientos) || !crudo.financiamientos.length) {
    throw new Error('No se encontraron financiamientos en el documento.');
  }
  if (falta(crudo.total_financiamientos)) throw new Error('No se encontró el total de los financiamientos.');
  return {
    tipo: 'financiamientos', banco: crudo.banco ? String(crudo.banco).trim() : null,
    moneda: crudo.moneda ? String(crudo.moneda).trim() : null,
    financiamientos: crudo.financiamientos.map(financiamiento),
    total: numero(crudo.total_financiamientos, 'el total'), movimientos: [],
  };
}

/**
 * La fecha y los dos saldos con que el documento se comprueba solo.
 * - estado de cuenta: saldo anterior → saldo al corte, con su fecha de corte.
 * - movimientos recientes: saldo al último corte → saldo actual (de la captura
 *   "Consulta de saldo"); la fecha de corte es opcional.
 * En los dos, `saldo_anterior` es el de inicio y `saldo_al_corte` el final.
 */
function cabeceraDe(crudo, tipo) {
  const fechaCorte = fechaValida(crudo.fecha_corte, 'la fecha de corte');
  if (tipo === 'recientes') {
    if (falta(crudo.saldo_anterior) || falta(crudo.saldo_al_corte)) {
      throw new Error('Para revisar los movimientos recientes hace falta el saldo al corte y el '
        + 'saldo actual: sube también la captura del saldo y léelas juntas.');
    }
  } else if (!fechaCorte) {
    throw new Error('No se encontró la fecha de corte en el documento.');
  } else if (falta(crudo.saldo_anterior) || falta(crudo.saldo_al_corte)) {
    throw new Error('No se encontraron los saldos del estado de cuenta.');
  }
  return {
    fecha_corte: fechaCorte,
    saldo_anterior: numero(crudo.saldo_anterior, 'el saldo anterior'),
    saldo_al_corte: numero(crudo.saldo_al_corte, 'el saldo final'),
  };
}

/**
 * Deja la respuesta de la IA en una forma fija, o lanza un Error si no sirve.
 * Las líneas en cero (puntos, cashback) se quitan: no mueven el saldo.
 */
export function normalizarLectura(crudo) {
  if (!crudo || typeof crudo !== 'object') throw new Error('La lectura vino vacía.');
  /* La forma es obligatoria, así que la IA contesta aunque el documento sea
     otra cosa: todo en cero "cuadraría". Por eso dice si lo es, y sin sus
     fechas o saldos tampoco se acepta. */
  if (crudo.es_estado_de_cuenta === false) {
    throw new Error('Ese documento no parece un estado de cuenta de tarjeta.');
  }
  if (crudo.tipo_documento === 'financiamientos') return normalizarFinanciamientos(crudo);
  if (!Array.isArray(crudo.movimientos)) throw new Error('La lectura no trae movimientos.');
  const tipo = crudo.tipo_documento === 'movimientos_recientes' ? 'recientes' : 'estado';
  return {
    tipo,
    banco: crudo.banco ? String(crudo.banco).trim() : null,
    moneda: crudo.moneda ? String(crudo.moneda).trim() : null,
    ...cabeceraDe(crudo, tipo),
    fecha_limite_pago: fechaValida(crudo.fecha_limite_pago, 'la fecha límite'),
    intereses_fuera_de_lista: numero(crudo.intereses_fuera_de_lista ?? 0, 'los intereses'),
    pago_contado: crudo.pago_contado === null || crudo.pago_contado === undefined
      ? null : numero(crudo.pago_contado, 'el pago de contado'),
    movimientos: crudo.movimientos.map(movimiento).filter((m) => m.monto > 0),
    montos_fuera_de_lista: (Array.isArray(crudo.montos_fuera_de_lista) ? crudo.montos_fuera_de_lista : [])
      .filter((m) => m && typeof m.monto === 'number' && Number.isFinite(m.monto))
      .map((m) => ({ concepto: String(m.concepto ?? '').trim(), monto: redondear(Math.abs(m.monto)) }))
      .filter((m) => m.monto > 0),
  };
}

const ES_INTERES = /inter[eé]s/i;

/**
 * Red de seguridad: si la IA dejó los intereses en 0 pero copió al pie uno de
 * intereses que es exactamente lo que falta para cuadrar, ese es. Solo con
 * esa coincidencia exacta: si no, no se toca nada.
 */
function interesesDelPie(lectura, faltante) {
  if (lectura.intereses_fuera_de_lista > 0 || faltante <= 0) return 0;
  const delPie = lectura.montos_fuera_de_lista.find(
    (m) => ES_INTERES.test(m.concepto) && m.monto === faltante);
  return delPie ? delPie.monto : 0;
}

/**
 * ¿Lo leído da el saldo al corte del banco? `diferencia` = calculado − banco.
 * `interesesDelPie` > 0 cuando hubo que tomar los intereses del pie (se avisa).
 */
export function revisarLectura(lectura) {
  if (lectura.tipo === 'financiamientos') {
    const calculado = sumar(...lectura.financiamientos.map((f) => f.saldo_faltante));
    const diferencia = redondear(calculado - lectura.total);
    return { calculado, diferencia, cuadra: diferencia === 0, interesesDelPie: 0 };
  }
  const total = (sentido) => sumar(...lectura.movimientos
    .filter((m) => m.sentido === sentido).map((m) => m.monto));
  const cargos = total('cargo');
  const creditos = total('credito');
  const sinPie = sumar(lectura.saldo_anterior, cargos, -creditos, lectura.intereses_fuera_de_lista);
  const delPie = interesesDelPie(lectura, redondear(lectura.saldo_al_corte - sinPie));
  const intereses = sumar(lectura.intereses_fuera_de_lista, delPie);
  const calculado = sumar(sinPie, delPie);
  const diferencia = redondear(calculado - lectura.saldo_al_corte);
  return { cargos, creditos, intereses, calculado, diferencia, cuadra: diferencia === 0,
           interesesDelPie: delPie };
}

/**
 * Para revisar varios documentos en orden: los estados de cuenta del más viejo
 * al más nuevo (arreglar uno cambia lo que se compara en el siguiente), luego
 * los movimientos recientes (lo de hoy) y al final los financiamientos.
 */
export function ordenDeLectura(lectura) {
  if (lectura.tipo === 'financiamientos') return '3';
  if (lectura.tipo === 'recientes') return '2';
  return `1-${lectura.fecha_corte}`;
}
