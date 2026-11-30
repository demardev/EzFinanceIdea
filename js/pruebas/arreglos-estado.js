/* Pruebas de calc/arreglos-estado.js — escritas antes que la implementación.
   El corte de noviembre como estaba el 17/nov: los arreglos que propone el
   asistente, aplicados en memoria, tienen que dejarlo como quedó cuadrado a mano. */

import { describir, igual, cierto } from './marco.js';
import { proponerArreglos, aplicarEnMemoria } from '../calc/arreglos-estado.js';
import { emparejarEstado } from '../calc/emparejar-estado.js';
import { normalizarLectura } from '../calc/estado-cuenta.js';
import { NOVIEMBRE } from './estados-bac.js';
import { TARJETA, COMPRAS, MOVIMIENTOS } from './movimientos-bac.js';
import { sumarMeses } from '../calc/fechas.js';

const LECTURA = normalizarLectura(NOVIEMBRE);
const CATEGORIAS = [
  { id: 'otro', nombre: 'Otro gasto', tipo: 'egreso' },
  { id: 'reemb', nombre: 'Reembolso', tipo: 'ingreso' },
];

/* Como estaba antes: sin intereses ni bonificación, el Movistar con otra fecha,
   y las cuotas un corte antes que el banco, con las ya pagadas de entonces
   (Airpods: el día 8 y 10 pagadas; minicuota de junio: el 8 y 3 pagadas). */
function cuotas(compra, monto, ultima, fechaDe) {
  return Array.from({ length: compra.num_cuotas }, (_, i) => ({
    id: `${compra.id}-${i + 1}`, tipo: 'egreso', tarjeta_id: 'bac', compra_id: compra.id,
    cuota_num: i + 1, cuota_total: compra.num_cuotas, fecha: fechaDe(i + 1),
    monto: i + 1 === compra.num_cuotas ? ultima : monto,
    descripcion: `${compra.descripcion} — cuota ${i + 1}/${compra.num_cuotas}`,
  }));
}
const AIRPODS = { ...COMPRAS.find((c) => c.id === 'airpods'), cuotas_pagadas: 10 };
const JUNIO = { ...COMPRAS.find((c) => c.id === 'mc6'), cuotas_pagadas: 3 };

function antes() {
  const sueltos = MOVIMIENTOS.filter((m) => !['m38', 'm40'].includes(m.id)
    && !['airpods', 'mc6'].includes(m.compra_id))
    .map((m) => (m.id === 'm28' ? { ...m, fecha: '2026-11-09' } : m));
  const movimientos = [...sueltos,
    ...cuotas(AIRPODS, 9.97, 10.05, (n) => sumarMeses('2025-11-08', n - 1)),
    ...cuotas(JUNIO, 43.62, 43.62, (n) => (n === 1 ? '2026-06-09' : sumarMeses('2026-07-08', n - 2)))];
  const compras = COMPRAS.map((c) => ({ airpods: AIRPODS, mc6: JUNIO }[c.id] ?? c));
  return { movimientos, compras };
}

const entrada = (datos) => ({ lectura: LECTURA, tarjeta: TARJETA, categorias: CATEGORIAS,
                              hoy: '2026-11-17', ...datos });

describir('arreglos: qué propone para el corte de noviembre', (caso) => {
  const datos = antes();
  const { arreglos } = proponerArreglos(emparejarEstado(entrada(datos)), entrada(datos));
  const de = (tipo) => arreglos.filter((a) => a.tipo === tipo);

  caso('agregar los intereses del corte como cargo, con categoría', () => {
    const [cargo] = de('agregar_cargo');
    igual([cargo.fila.monto, cargo.fila.fecha, cargo.fila.tipo], [4.62, '2026-11-09', 'egreso']);
    igual(cargo.fila.categoria_id, 'otro');
    igual(cargo.fila.tarjeta_id, 'bac');
  });

  caso('agregar la bonificación como reembolso a la tarjeta', () => {
    const [reembolso] = de('agregar_reembolso');
    igual([reembolso.fila.monto, reembolso.fila.tipo, reembolso.fila.fecha], [6.39, 'ingreso', '2026-11-09']);
    igual(reembolso.fila.categoria_id, 'reemb');
  });

  caso('mover el Movistar a la fecha del banco', () => {
    const [mover] = de('mover_fecha');
    igual([mover.movimientoId, mover.cambios.fecha], ['m28', '2026-11-04']);
  });

  caso('fijar la primera cuota de las dos compras corridas', () => {
    const fijar = Object.fromEntries(de('fijar_primera_cuota').map((a) => [a.compraId, a.cambios]));
    igual(fijar.airpods.fecha_primera_cuota, '2025-11-28');
    igual(fijar.mc6.fecha_primera_cuota, '2026-07-09');
  });

  /* El banco ya cobró las que cobró: si al mover las fechas una cuota pasa al
     futuro, una de las "ya pagadas" vuelve a contar (lo que se hizo a mano). */
  caso('y ajustar las ya pagadas para que hoy cuenten las mismas cuotas', () => {
    const fijar = Object.fromEntries(de('fijar_primera_cuota').map((a) => [a.compraId, a.cambios]));
    igual(fijar.airpods.cuotas_pagadas, 9);
    igual(fijar.mc6.cuotas_pagadas, 2);
  });

  caso('nada de lo que sobra se borra solo', () => {
    cierto(!arreglos.some((a) => a.tipo === 'quitar'));
  });
});

describir('arreglos: aplicados en memoria dejan la tarjeta cuadrada', (caso) => {
  const datos = antes();
  const { arreglos } = proponerArreglos(emparejarEstado(entrada(datos)), entrada(datos));
  const despues = aplicarEnMemoria(arreglos, datos);
  const r = emparejarEstado(entrada(despues));

  caso('ya no falta nada ni hay nada distinto', () => {
    igual(r.faltan, []);
    igual(r.distintos, []);
  });

  caso('no sobra nada: lo del corte siguiente también se pasó a su fecha', () => {
    igual(r.sobran, []);
    igual(r.delSiguiente, []);
    igual(r.sinExplicar, 0);
  });

  caso('las cuotas quedan en las fechas del banco', () => {
    const fecha = (id) => despues.movimientos.find((m) => m.id === id).fecha;
    igual([fecha('airpods-12'), fecha('airpods-13'), fecha('mc6-5'), fecha('mc6-6')],
          ['2026-10-28', '2026-11-28', '2026-11-09', '2026-12-09']);
  });

  caso('no cambia los datos originales', () => {
    igual(datos.movimientos.find((m) => m.id === 'm28').fecha, '2026-11-09');
  });
});

describir('arreglos: lo que no se arregla solo', (caso) => {
  /* Fase 2: un pago que falta ya no es manual. Se propone con la cuenta de pago
     de la tarjeta, y si no tiene, queda pidiendo la cuenta (el banco no la dice). */
  caso('un pago que falta se propone como transferencia a la tarjeta', () => {
    const datos = { movimientos: MOVIMIENTOS.filter((m) => m.id !== 'm16'), compras: COMPRAS };
    const cats = [...CATEGORIAS, { id: 'pagotj', nombre: 'Pago de tarjeta', tipo: 'transferencia' }];
    const { arreglos, manuales } = proponerArreglos(emparejarEstado(entrada(datos)),
      { ...entrada(datos), categorias: cats });
    const pago = arreglos.find((a) => a.tipo === 'agregar_pago');
    igual([pago.fila.tipo, pago.fila.monto, pago.fila.fecha], ['transferencia', 64.58, '2026-10-27']);
    igual([pago.fila.tarjeta_destino_id, pago.fila.tarjeta_id, pago.fila.categoria_id], ['bac', null, 'pagotj']);
    igual(pago.fila.cuenta_id, null);
    cierto(pago.pideCuenta);
    cierto(!manuales.some((m) => m.item.linea?.monto === 64.58));
  });

  caso('con cuenta de pago en la tarjeta, ya viene elegida', () => {
    const datos = { movimientos: MOVIMIENTOS.filter((m) => m.id !== 'm16'), compras: COMPRAS };
    const conCuenta = { ...entrada(datos), tarjeta: { ...TARJETA, cuenta_pago_id: 'k1' } };
    const pago = proponerArreglos(emparejarEstado(conCuenta), conCuenta).arreglos
      .find((a) => a.tipo === 'agregar_pago');
    igual(pago.fila.cuenta_id, 'k1');
  });

  caso('aplicado en memoria, el pago hace cuadrar el corte', () => {
    const datos = { movimientos: MOVIMIENTOS.filter((m) => m.id !== 'm16'), compras: COMPRAS };
    const { arreglos } = proponerArreglos(emparejarEstado(entrada(datos)), entrada(datos));
    const r = emparejarEstado(entrada(aplicarEnMemoria(arreglos, datos)));
    igual(r.faltan, []);
    igual(r.sinExplicar, 0);
  });

  caso('un monto distinto en un movimiento normal se corrige', () => {
    const datos = { movimientos: MOVIMIENTOS.map((m) => (m.id === 'm13' ? { ...m, monto: 17.45 } : m)),
                    compras: COMPRAS };
    const { arreglos } = proponerArreglos(emparejarEstado(entrada(datos)), entrada(datos));
    const corregir = arreglos.find((a) => a.tipo === 'corregir_monto');
    igual([corregir.movimientoId, corregir.cambios.monto], ['m13', 171.45]);
  });
});

/* Lo que el banco aplicó en el corte siguiente: se propone pasarlo al día
   después del corte, para que el saldo al corte de la app sea el del banco. */
describir('arreglos: pasar al corte siguiente lo que el banco aplicó después', (caso) => {
  const datos = { movimientos: MOVIMIENTOS, compras: COMPRAS };
  const { arreglos } = proponerArreglos(emparejarEstado(entrada(datos)), entrada(datos));
  const mover = arreglos.filter((a) => a.alSiguiente);

  caso('las 5 compras, al 10/nov', () => {
    igual(mover.map((a) => a.movimientoId).sort(), ['m31', 'm39', 'm42', 'm43', 'm44']);
    cierto(mover.every((a) => a.tipo === 'mover_fecha' && a.cambios.fecha === '2026-11-10'));
  });

  caso('aplicadas, la app queda igual que el banco al corte', () => {
    const r = emparejarEstado(entrada(aplicarEnMemoria(mover, datos)));
    igual([r.diferencia, r.delSiguiente.length, r.sinExplicar], [0, 0, 0]);
  });
});

