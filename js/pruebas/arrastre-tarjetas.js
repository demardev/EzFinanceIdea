/* Pruebas de calc/arrastre-tarjetas.js — escritas antes que la implementación.

   Las tarjetas ya no bajan todo su historial: lo suelto de hace más de seis
   meses llega SUMADO por Postgres (un renglón por tipo y tarjeta) y entra
   como un movimiento más, viejo. La promesa es que la deuda sale IGUAL, al
   centavo, que con el historial completo. La última prueba lo comprueba
   contra miles de historiales al azar. */

import { describir, igual, cierto } from './marco.js';
import { inicioDeVentana, entraEnVentana, agruparAnteriores, conArrastre }
  from '../calc/arrastre-tarjetas.js';
import { calcularCiclo } from '../calc/ciclo-tarjeta.js';
import { calcularDeuda } from '../calc/deuda-tarjeta.js';
import { cargosDeTarjeta } from '../calc/saldo-inicial-tarjeta.js';
import { desgloseDeDeuda } from '../calc/desglose-tarjeta.js';
import { sumarDias, aISO } from '../calc/fechas.js';

const mov = (id, tipo, monto, fecha, extra = {}) => ({ id, tipo, monto, fecha,
  tarjeta_id: null, tarjeta_destino_id: null, compra_id: null, ...extra });

describir('arrastre de tarjetas — la ventana', (caso) => {
  caso('empieza el primer día del mes de hace seis meses', () => {
    igual(inicioDeVentana('2026-12-17'), '2026-06-01');
    igual(inicioDeVentana('2026-03-31'), '2025-09-01');
  });

  caso('siempre antes del corte anterior, sea cual sea el día de corte', () => {
    for (let dia = 1; dia <= 28; dia++) {
      for (const hoy of ['2026-01-01', '2026-03-31', '2026-12-17', '2027-02-28']) {
        const ciclo = calcularCiclo(dia, ((dia + 20) % 28) + 1, hoy);
        cierto(inicioDeVentana(hoy) <= ciclo.fechaCorteAnterior, `corte ${dia}, hoy ${hoy}`);
      }
    }
  });

  caso('entra lo reciente y toda cuota, aunque sea vieja', () => {
    const desde = '2026-06-01';
    igual(entraEnVentana(mov('a', 'egreso', 1, '2026-06-01'), desde), true);
    igual(entraEnVentana(mov('b', 'egreso', 1, '2026-05-31'), desde), false);
    igual(entraEnVentana(mov('c', 'egreso', 1, '2025-01-10', { compra_id: 'k' }), desde), true);
  });
});

describir('arrastre de tarjetas — los renglones sumados', (caso) => {
  const viejos = [
    mov('1', 'egreso', 10.10, '2026-01-05', { tarjeta_id: 'A' }),
    mov('2', 'egreso', 5.25, '2026-02-05', { tarjeta_id: 'A' }),
    mov('3', 'transferencia', 7, '2026-02-07', { tarjeta_destino_id: 'A' }),
    mov('4', 'egreso', 3, '2026-07-01', { tarjeta_id: 'A' }),          // reciente: no se suma
    mov('5', 'egreso', 9, '2026-01-01', { tarjeta_id: 'A', compra_id: 'k' }), // cuota: no se suma
    mov('6', 'egreso', 2, '2026-01-01', { cuenta_id: 'X' }),            // no toca tarjeta
  ];

  caso('agrupa por tipo y tarjetas lo suelto anterior a la ventana', () => {
    igual(agruparAnteriores(viejos, '2026-06-01'), [
      { tipo: 'egreso', tarjeta_id: 'A', tarjeta_destino_id: null, monto: 15.35 },
      { tipo: 'transferencia', tarjeta_id: null, tarjeta_destino_id: 'A', monto: 7 },
    ]);
  });

  caso('cada grupo entra como un movimiento del día anterior a la ventana', () => {
    const grupos = [{ tipo: 'egreso', tarjeta_id: 'A', tarjeta_destino_id: null, monto: '15.35' }];
    const [fila] = conArrastre([], grupos, '2026-06-01');
    igual([fila.tipo, fila.monto, fila.fecha, fila.tarjeta_id, fila.compra_id, fila.arrastre],
          ['egreso', 15.35, '2026-05-31', 'A', null, true]);
  });

  caso('lo de la ventana se queda y lo anterior suelto se va', () => {
    const ids = conArrastre(viejos, [], '2026-06-01').map((m) => m.id);
    igual(ids, ['4', '5', '6']);
  });
});

/* ------------------------------------------- equivalencia contra el todo --- */

function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

function historial(r, hoy) {
  const ent = (n) => Math.floor(r() * n);
  const fecha = () => sumarDias(hoy, ent(1100) - 1000);
  const monto = () => Math.round(r() * 50000) / 100;
  const tarjeta = () => ['A', 'B', null][ent(3)];
  const compras = [0, 1, 2].map((i) => ({ id: `k${i}`, tipo: i === 2 ? 'minicuotas' : 'cuotas',
    tarjeta_id: 'A', cuotas_pagadas: ent(4), monto_total: monto(), fecha_compra: fecha() }));
  const movs = Array.from({ length: 40 + ent(80) }, (_, i) => {
    const tipo = ['egreso', 'egreso', 'transferencia', 'ingreso'][ent(4)];
    const cuota = tipo === 'egreso' && r() < 0.25;
    return mov(`m${i}`, tipo, monto(), fecha(), {
      tarjeta_id: tarjeta(), tarjeta_destino_id: tipo === 'transferencia' ? tarjeta() : null,
      ...(cuota ? { compra_id: `k${ent(3)}`, cuota_num: 1 + ent(8) } : {}) });
  });
  return { movs, compras };
}

describir('arrastre de tarjetas — igual que con todo el historial', (caso) => {
  caso('deuda, cubetas, disponible y desglose al centavo en 3000 casos', () => {
    const r = azar(20261217);
    for (let n = 0; n < 3000; n++) {
      const hoy = aISO(2026 + Math.floor(r() * 3), 1 + Math.floor(r() * 12), 1 + Math.floor(r() * 28));
      const { movs, compras } = historial(r, hoy);
      const tarjeta = { id: 'A', dia_corte: 1 + Math.floor(r() * 28), dia_limite_pago: 1 + Math.floor(r() * 28),
        limite_credito: 1500, saldo_inicial: r() < 0.5 ? 120.5 : 0, fecha_saldo_inicial: sumarDias(hoy, -900) };
      const ciclo = calcularCiclo(tarjeta.dia_corte, tarjeta.dia_limite_pago, hoy);
      const desde = inicioDeVentana(hoy);
      const recortado = conArrastre(movs, agruparAnteriores(movs, desde), desde);
      const calcular = (lista) => {
        const deudores = cargosDeTarjeta(tarjeta, lista, compras);
        return [calcularDeuda(deudores, { ...ciclo, hoy }, tarjeta.limite_credito),
                desgloseDeDeuda(deudores, { ...ciclo, hoy })];
      };
      igual(calcular(recortado), calcular(movs), `caso ${n}, hoy ${hoy}`);
    }
  });
});
