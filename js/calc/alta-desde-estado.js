/* Empezar una tarjeta en la app con su estado de cuenta (fase 6). Función PURA:
   sin red, sin DOM.

   Si la tarjeta no tiene nada en la app hasta la fecha de corte, comparar línea
   por línea no sirve (todo "faltaría"). En vez de eso se propone:
   - día de corte y día límite del estado de cuenta;
   - saldo inicial = saldo al corte, con esa fecha (lo de antes ya está ahí);
   - las compras a cuotas que trae, con las cuotas hasta este corte como ya
     incluidas en ese saldo (`cuotas_pagadas` = la cuota que va).
   Lo que pasó después del corte se revisa con los movimientos recientes. */

import { partes, formatearFecha } from './fechas.js';
import { calcularCiclo } from './ciclo-tarjeta.js';
import { partidasDelBanco } from './emparejar-reglas.js';
import { compraDeCuota } from './arreglos-cuotas.js';
import { aplicarEnMemoria } from './arreglos-estado.js';
import { emparejarEstado } from './emparejar-estado.js';

/** ¿La tarjeta no tiene nada en la app hasta la fecha de corte del estado de cuenta? */
export function esTarjetaNueva({ lectura, tarjeta, movimientos }) {
  if (lectura.tipo !== 'estado' || Number(tarjeta.saldo_inicial) > 0) return false;
  return !movimientos.some((m) => (m.tarjeta_id === tarjeta.id || m.tarjeta_destino_id === tarjeta.id)
    && m.fecha <= lectura.fecha_corte);
}

function configurar({ lectura, tarjeta }) {
  const cambios = {
    dia_corte: partes(lectura.fecha_corte).dia,
    dia_limite_pago: lectura.fecha_limite_pago ? partes(lectura.fecha_limite_pago).dia : tarjeta.dia_limite_pago,
    saldo_inicial: lectura.saldo_al_corte, fecha_saldo_inicial: lectura.fecha_corte,
  };
  const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, tarjeta[k] ?? null]));
  return { tipo: 'configurar_tarjeta', nombre: tarjeta.nombre, cambios, antes };
}

/** Lo que conviene saber antes de aplicar: un estado de cuenta viejo, el día límite. */
function avisosDe({ lectura, hoy }, cambios) {
  const avisos = [];
  const ultimo = calcularCiclo(cambios.dia_corte, cambios.dia_limite_pago, hoy).fechaUltimoCorte;
  if (ultimo > lectura.fecha_corte) {
    avisos.push(`Este estado de cuenta es del ${formatearFecha(lectura.fecha_corte)} y el último corte fue el `
      + `${formatearFecha(ultimo)}: después compara también ese estado de cuenta y tus movimientos recientes.`);
  }
  if (lectura.fecha_limite_pago) {
    avisos.push(`Revisa el día límite (${cambios.dia_limite_pago}): si ese mes cayó en fin de semana, el banco `
      + 'pudo correrlo. Toma el de un estado de cuenta en que no haya pasado.');
  }
  return avisos;
}

/** @returns { arreglos, avisos } */
export function proponerAlta(entrada) {
  const config = configurar(entrada);
  const compras = partidasDelBanco(entrada.lectura).filter((l) => l.cuota)
    .map((linea) => compraDeCuota(linea, entrada))
    .filter(Boolean)
    .map((a) => ({ ...a, compra: { ...a.compra, cuotas_pagadas: a.linea.cuota.num } }));
  const arreglos = [config, ...compras].map((a, i) => ({ ...a, id: `alta${i + 1}` }));
  return { arreglos, avisos: avisosDe(entrada, config.cambios) };
}

/** Con los arreglos del alta aplicados en memoria: ¿la app debe al corte lo que dice el banco? */
export function comprobarAlta(arreglos, entrada) {
  const config = arreglos.find((a) => a.tipo === 'configurar_tarjeta');
  const tarjeta = config ? { ...entrada.tarjeta, ...config.cambios } : entrada.tarjeta;
  const datos = aplicarEnMemoria(arreglos.filter((a) => a !== config), entrada);
  const { saldoApp, saldoBanco } = emparejarEstado({ ...entrada, ...datos, tarjeta });
  return { saldoApp, saldoBanco, cuadra: saldoApp === saldoBanco };
}
