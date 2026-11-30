/* Pruebas de los arreglos de cuotas y minicuotas (fase 3) — escritas antes que la
   implementación. El banco trae cuotas o un traslado a minicuotas que la app no
   tiene: el asistente propone crear la compra a cuotas o el traslado. */

import { describir, igual, cierto } from './marco.js';
import { proponerArreglos, aplicarEnMemoria } from '../calc/arreglos-estado.js';
import { emparejarEstado } from '../calc/emparejar-estado.js';
import { normalizarLectura } from '../calc/estado-cuenta.js';
import { RECIENTES, NOVIEMBRE } from './estados-bac.js';
import { TARJETA, COMPRAS, MOVIMIENTOS } from './movimientos-bac.js';

const HOY = '2026-11-18';
const BAC = { ...TARJETA, nombre: 'BAC ECONOMIA', minicuotas: true, minicuotas_primera: 'corte_abierto' };
const DESPUES = [
  { id: 'm60', tipo: 'egreso', monto: 11.99, fecha: '2026-11-15', descripcion: 'FS *SUPERCELLSTORE', tarjeta_id: 'bac' },
  { id: 'm61', tipo: 'egreso', monto: 8.99, fecha: '2026-11-16', descripcion: 'DUOLINGO', tarjeta_id: 'bac' },
  { id: 'm62', tipo: 'egreso', monto: 18.48, fecha: '2026-11-16', descripcion: 'FS *SUPERCELLSTORE', tarjeta_id: 'bac' },
];
const entrada = (lectura, datos) => ({ lectura, tarjeta: BAC, categorias: [], hoy: HOY, ...datos });

/* Como si el traslado del 13/nov no estuviera en la app: las 25 compras sin
   traslado, sin la compra de minicuotas ni su comisión. */
function sinTraslado() {
  const movimientos = [...MOVIMIENTOS, ...DESPUES]
    .filter((m) => m.compra_id !== 'mc12')
    .map(({ traslado_id: _t, ...m }) => m);
  return { movimientos, compras: COMPRAS.filter((c) => c.id !== 'mc12') };
}

describir('arreglos: un traslado a minicuotas que la app no tiene', (caso) => {
  const datos = sinTraslado();
  const lectura = normalizarLectura(RECIENTES);
  const r = emparejarEstado(entrada(lectura, datos));
  const { arreglos, manuales } = proponerArreglos(r, entrada(lectura, datos));
  const traslado = arreglos.find((a) => a.tipo === 'crear_traslado');

  caso('propone crear el traslado con las 25 compras y la comisión', () => {
    cierto(traslado, 'propone el traslado');
    igual(traslado.ids.length, 25);
    igual(traslado.traslado.monto_total, 469.18);
    igual(traslado.traslado.interes, 29.08);
    igual([traslado.traslado.fecha_compra, traslado.traslado.fecha_comision], ['2026-11-13', '2026-11-13']);
    igual(traslado.traslado.fecha_primera_cuota, '2026-12-09');
    cierto(traslado.pidePlazo);
  });

  caso('la comisión no se propone también como cargo suelto', () => {
    cierto(!arreglos.some((a) => a.tipo === 'agregar_cargo' && a.fila.monto === 29.08));
    cierto(!manuales.some((m) => /minicuota/i.test(m.motivo)));
  });

  caso('con el plazo elegido, aplicado en memoria, la app cuadra hoy', () => {
    const elegido = { ...traslado, traslado: { ...traslado.traslado, num_cuotas: 12 } };
    const despues = emparejarEstado(entrada(lectura, aplicarEnMemoria([elegido], datos)));
    igual([despues.faltan, despues.distintos, despues.sobran], [[], [], []]);
    igual(despues.diferencia, 0);
  });
});

describir('arreglos: una compra a cuotas que la app no tiene', (caso) => {
  /* El estado de noviembre trae "COMPRA EN CUOTA ISHOP CUOTA:12/36" ($9.97);
     sin los Airpods en la app, se propone crearlos. */
  const datos = { movimientos: MOVIMIENTOS.filter((m) => m.compra_id !== 'airpods'),
                  compras: COMPRAS.filter((c) => c.id !== 'airpods') };
  const lectura = normalizarLectura(NOVIEMBRE);
  const { arreglos } = proponerArreglos(emparejarEstado(entrada(lectura, datos)), entrada(lectura, datos));
  const compra = arreglos.find((a) => a.tipo === 'crear_compra_cuotas');

  caso('propone la compra con su plazo, su cuota y las cuotas anteriores como pagadas', () => {
    cierto(compra, 'propone la compra');
    igual([compra.compra.num_cuotas, compra.compra.monto_total], [36, 358.92]);
    igual(compra.compra.fecha_primera_cuota, '2025-11-28');
    igual(compra.compra.cuotas_pagadas, 11);
    igual(compra.compra.descripcion, 'COMPRA EN CUOTA ISHOP');
  });

  caso('aplicada en memoria, la cuota de este corte ya no falta', () => {
    const despues = emparejarEstado(entrada(lectura, aplicarEnMemoria([compra], datos)));
    cierto(!despues.faltan.some((f) => f.linea.cuota));
    cierto(!despues.distintos.length);
  });
});
