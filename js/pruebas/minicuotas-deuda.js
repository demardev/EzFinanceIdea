/* Pruebas de calc/minicuotas.js: que un traslado no cuente dos veces ni en la
   deuda de la tarjeta ni en el gasto del mes. Mismo caso que pruebas/minicuotas.js. */

import { describir, igual, cierto } from './marco.js';
import { generarTraslado, esCompraTrasladada, esCuotaDeTraslado } from '../calc/minicuotas.js';
import { cargosDeTarjeta } from '../calc/saldo-inicial-tarjeta.js';
import { calcularDeuda } from '../calc/deuda-tarjeta.js';
import { progresoDeCompra, esCuotaYaPagada } from '../calc/cuotas.js';
import { totalesDelMes } from '../calc/saldos.js';
import { TARJETA, TRASLADO, ciclo, cargo, HOY } from './minicuotas.js';
import { calcularCiclo } from '../calc/ciclo-tarjeta.js';
import { normalizarLectura } from '../calc/estado-cuenta.js';
import { emparejarEstado } from '../calc/emparejar-estado.js';
import { RECIENTES } from './estados-bac.js';
import { TARJETA as TARJETA_BAC, COMPRAS, MOVIMIENTOS } from './movimientos-bac.js';

describir('minicuotas: no contar dos veces', (caso) => {
  const originales = [cargo('a', 171.45, '2026-10-23', { traslado_id: 'tr1' }),
                      cargo('b', 128.55, '2026-11-02', { traslado_id: 'tr1' })];
  const otro = cargo('c', 10, '2026-11-01');
  const generados = generarTraslado(TRASLADO).map((m, i) => ({ ...m, id: `g${i}` }));
  const todos = [...originales, otro, ...generados];

  caso('quién es quién', () => {
    cierto(esCompraTrasladada(originales[0]));
    cierto(!esCompraTrasladada(generados[0]));
    cierto(esCuotaDeTraslado(generados.find((m) => m.cuota_num === 1)));
    cierto(!esCuotaDeTraslado(generados.find((m) => m.cuota_num === 0)));
  });

  /* Como BAC: las compras originales siguen siendo cargos en su fecha y el
     traslado entra como un crédito ("CR MINICUOTAS") el día que se hizo, que se
     aplica como un pago, a lo más viejo primero. */
  caso('la deuda cuenta las originales, el crédito del traslado y la comisión', () => {
    const cargos = cargosDeTarjeta(TARJETA, todos, [TRASLADO]);
    igual(cargos.filter(esCompraTrasladada).length, 2);
    const credito = cargos.find((m) => m.trasladoDe === 'tr1');
    igual([credito.tipo, credito.monto, credito.fecha, credito.tarjeta_id], ['ingreso', 300, HOY, 'bac']);
    cierto(cargos.some((m) => m.cuota_num === 0), 'la comisión no se pierde');
  });

  caso('el crédito del traslado cubre primero el corte cerrado', () => {
    const viejo = cargo('v', 100, '2026-10-05');   // del corte que cerró el 12/oct
    const deuda = calcularDeuda(cargosDeTarjeta(TARJETA, [...todos, viejo], [TRASLADO]),
                                { ...ciclo(), hoy: '2026-11-05' });
    igual(deuda.saldoAlCorte, 0);
    igual(deuda.nuevoCiclo, 122.5);   // el crédito pagó primero los 100 del corte cerrado
  });

  caso('el corte abierto baja y las cuotas quedan comprometidas', () => {
    const deuda = calcularDeuda(cargosDeTarjeta(TARJETA, todos, [TRASLADO]),
                                { ...ciclo(), hoy: '2026-11-05' });
    igual(deuda.nuevoCiclo, 22.5);      // 300 de originales − 300 del traslado + 10 + 12.50 de comisión
    igual(deuda.comprometido, 300);
  });

  caso('el gasto del mes cuenta originales y comisión, no las cuotas', () => {
    const delMes = [...originales, ...generados].filter((m) => m.fecha.startsWith('2026-1'));
    igual(totalesDelMes(delMes).salio, 312.5);
  });

  caso('la comisión no cuenta en el avance de cuotas', () => {
    igual(progresoDeCompra(TRASLADO, generados, '2026-11-05').texto, '0/6');
  });

  caso('la comisión no se marca como cuota ya pagada', () => {
    cierto(!esCuotaYaPagada(generados.find((m) => m.cuota_num === 0), [TRASLADO]));
  });
});

/* El caso real del 29/nov: BAC daba el pago de contado del corte del 09/nov en
   −$69.92 (a favor) gracias a los créditos de minicuotas, y la app decía que
   $239.37 de ese corte ya habían vencido. */
describir('minicuotas: el corte de noviembre de BAC queda cubierto', (caso) => {
  /* 1893, Wendys, Parqueo, Puma y el Supercell de $58.11 son del 7–9/nov, pero
     BAC los aplicó después del corte. Con su fecha de compra quedan en el corte
     y faltan $61.24 = $126.54 de esas compras − $69.92 a favor + $4.62 de
     intereses (el pago de contado no los cuenta). Con la fecha del banco, nada. */
  const DEL_SIGUIENTE = ['m31', 'm39', 'm42', 'm43', 'm44'];
  const comoElBanco = MOVIMIENTOS.map((m) => (DEL_SIGUIENTE.includes(m.id) ? { ...m, fecha: '2026-11-10' } : m));

  caso('con las fechas del banco, del corte del 09/nov no queda nada por pagar', () => {
    const deuda = calcularDeuda(cargosDeTarjeta(TARJETA_BAC, comoElBanco, COMPRAS),
                                calcularCiclo(9, 28, '2026-11-18'));
    igual([deuda.deudaVieja, deuda.saldoAlCorte, deuda.aPagarAhora], [0, 0, 0]);
  });

  caso('con la fecha de compra, quedan justo esas compras menos lo que sobró', () => {
    const deuda = calcularDeuda(cargosDeTarjeta(TARJETA_BAC, MOVIMIENTOS, COMPRAS),
                                calcularCiclo(9, 28, '2026-11-18'));
    igual(deuda.saldoAlCorte, 61.24);
  });

  caso('la deuda total es la misma que cuenta el asistente "como el banco"', () => {
    const lectura = normalizarLectura(RECIENTES);
    const r = emparejarEstado({ lectura, tarjeta: TARJETA_BAC, movimientos: MOVIMIENTOS,
                                compras: COMPRAS, hoy: '2026-11-14' });
    const deuda = calcularDeuda(cargosDeTarjeta(TARJETA_BAC, MOVIMIENTOS, COMPRAS),
                                calcularCiclo(9, 28, '2026-11-14'));
    igual(deuda.deudaTotal, r.saldoApp);
  });
});
