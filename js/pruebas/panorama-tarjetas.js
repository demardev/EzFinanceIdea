/* Pruebas de calc/panorama-tarjetas.js — escritas antes que la implementación. */

import { describir, igual, cierto } from './marco.js';
import { posicionEnCiclo, resumenDeTarjetas, repartoDeCargos, porDia,
         nombreDelDia } from '../calc/panorama-tarjetas.js';
import { calcularCiclo } from '../calc/ciclo-tarjeta.js';

describir('panorama de tarjetas: línea del ciclo', (caso) => {
  caso('hoy y el pago, como fracción del ciclo de corte a corte', () => {
    // Corte 9, pago 28. Hoy 18/dic: ciclo 09/dic → 09/ene (31 días).
    const p = posicionEnCiclo(calcularCiclo(9, 28, '2026-12-18'));
    igual(p.hoy, 9 / 31);
    igual(p.pago, 19 / 31);
  });

  caso('el día del corte, hoy está al inicio', () => {
    igual(posicionEnCiclo(calcularCiclo(9, 28, '2026-12-09')).hoy, 0);
  });

  caso('nunca se sale de la línea', () => {
    const p = posicionEnCiclo({ hoy: '2026-12-20', fechaUltimoCorte: '2026-12-09',
      fechaProximoCorte: '2027-01-09', fechaLimiteDelCorte: '2026-12-01' });
    igual(p.pago, 0);
    cierto(p.hoy > 0 && p.hoy < 1);
  });
});

const fila = (nombre, aPagarAhora, deudaTotal, fecha, dias) => ({
  tarjeta: { id: `id-${nombre}`, nombre }, deuda: { aPagarAhora, deudaTotal },
  ciclo: { fechaLimiteDelCorte: fecha, diasParaLimite: dias },
});

describir('panorama de tarjetas: resumen de la lista', (caso) => {
  caso('suma la deuda y elige el pago que vence primero', () => {
    const r = resumenDeTarjetas([
      fila('NIU', 168.12, 188.57, '2027-01-05', 18),
      fila('BAC', 13.66, 522.60, '2026-12-28', 10),
      fila('TIGO', 46.48, 171.69, '2027-01-05', 18),
    ]);
    igual(r.deudaTotal, 882.86);
    igual(r.proximoPago.nombre, 'BAC');
    igual(r.proximoPago.id, 'id-BAC');   // la lista abre esa tarjeta primero
    igual(r.proximoPago.monto, 13.66);
    igual(r.proximoPago.fecha, '2026-12-28');
  });

  caso('una tarjeta con el corte cubierto no cuenta como próximo pago', () => {
    const r = resumenDeTarjetas([fila('BAC', 0, 500, '2026-12-28', 10), fila('NIU', 20, 20, '2027-01-05', 18)]);
    igual(r.proximoPago.nombre, 'NIU');
  });

  caso('sin nada que pagar no hay próximo pago', () => {
    igual(resumenDeTarjetas([fila('BAC', 0, 0, '2026-12-28', 10)]).proximoPago, null);
    igual(resumenDeTarjetas([]).deudaTotal, 0);
  });
});

describir('panorama de tarjetas: reparto de los cargos', (caso) => {
  const d = { saldoInicial: 0, cargos: 2117.73, pagos: 1093.53, reembolsos: 32.42,
              minicuotas: 469.18, deudaTotal: 522.60, saldoAFavor: 0 };

  caso('las partes suman los cargos y sus fracciones suman 1', () => {
    const r = repartoDeCargos(d);
    igual(r.cargos, 2117.73);
    igual(r.partes.map((p) => p.clave).join(','), 'deuda,pagos,reembolsos,minicuotas');
    igual(Math.round(r.partes.reduce((a, p) => a + p.fraccion, 0) * 1e9) / 1e9, 1);
  });

  caso('el saldo inicial cuenta como cargo', () => {
    igual(repartoDeCargos({ ...d, saldoInicial: 100 }).cargos, 2217.73);
  });

  caso('lo que vale cero no se pinta', () => {
    const r = repartoDeCargos({ ...d, reembolsos: 0, minicuotas: 0 });
    igual(r.partes.length, 2);
  });

  caso('sin cargos no hay partes', () => {
    igual(repartoDeCargos({ saldoInicial: 0, cargos: 0, pagos: 0, reembolsos: 0,
                            minicuotas: 0, deudaTotal: 0 }).partes.length, 0);
  });
});

describir('panorama de tarjetas: movimientos por día', (caso) => {
  caso('junta los del mismo día sin cambiar el orden', () => {
    const g = porDia([{ id: 1, fecha: '2026-12-17' }, { id: 2, fecha: '2026-12-16' },
                      { id: 3, fecha: '2026-12-16' }, { id: 4, fecha: '2026-12-12' }]);
    igual(g.map((x) => x.fecha).join(','), '2026-12-17,2026-12-16,2026-12-12');
    igual(g[1].movimientos.map((m) => m.id).join(','), '2,3');
  });

  caso('el nombre del día sale de la fecha local', () => {
    igual(nombreDelDia('2026-12-17'), 'jueves');
    igual(nombreDelDia('2026-12-13'), 'domingo');
  });
});
