/* Pruebas de calc/alta-desde-estado.js (fase 6) — escritas antes que la
   implementación. Una tarjeta recién creada en la app, sin nada hasta el corte:
   se empieza con el estado de cuenta de BAC del 09/nov/2026. */

import { describir, igual, cierto } from './marco.js';
import { esTarjetaNueva, proponerAlta, comprobarAlta } from '../calc/alta-desde-estado.js';
import { normalizarLectura } from '../calc/estado-cuenta.js';
import { NOVIEMBRE, OCTUBRE } from './estados-bac.js';

const NUEVA = { id: 'nueva', nombre: 'BAC ECONOMIA', dia_corte: 15, dia_limite_pago: 5,
                saldo_inicial: 0, fecha_saldo_inicial: null };
const LECTURA = normalizarLectura(NOVIEMBRE);
const entrada = (extra = {}) => ({ lectura: LECTURA, tarjeta: NUEVA, movimientos: [], compras: [],
                                   categorias: [], hoy: '2026-11-18', ...extra });

describir('alta: ¿la tarjeta es nueva?', (caso) => {
  caso('sin movimientos ni saldo inicial hasta el corte, sí', () => {
    cierto(esTarjetaNueva(entrada()));
  });

  caso('con un movimiento antes del corte, no', () => {
    const movimientos = [{ id: 'x', tipo: 'egreso', monto: 5, fecha: '2026-11-01', tarjeta_id: 'nueva' }];
    cierto(!esTarjetaNueva(entrada({ movimientos })));
  });

  caso('con movimientos solo después del corte, sigue siendo nueva', () => {
    const movimientos = [{ id: 'x', tipo: 'egreso', monto: 5, fecha: '2026-11-15', tarjeta_id: 'nueva' }];
    cierto(esTarjetaNueva(entrada({ movimientos })));
  });

  caso('con saldo inicial, no', () => {
    cierto(!esTarjetaNueva(entrada({ tarjeta: { ...NUEVA, saldo_inicial: 100, fecha_saldo_inicial: '2026-10-01' } })));
  });
});

describir('alta: qué propone', (caso) => {
  const { arreglos, avisos } = proponerAlta(entrada());
  const config = arreglos.find((a) => a.tipo === 'configurar_tarjeta');
  const compras = arreglos.filter((a) => a.tipo === 'crear_compra_cuotas');

  caso('día de corte, día límite y saldo inicial del estado de cuenta', () => {
    igual(config.cambios, { dia_corte: 9, dia_limite_pago: 30, saldo_inicial: 423.87,
                            fecha_saldo_inicial: '2026-11-09' });
    igual(config.antes, { dia_corte: 15, dia_limite_pago: 5, saldo_inicial: 0, fecha_saldo_inicial: null });
  });

  caso('las compras a cuotas, con las cuotas hasta este corte ya incluidas en el saldo', () => {
    const porPlazo = Object.fromEntries(compras.map((a) => [a.compra.num_cuotas, a.compra]));
    igual([porPlazo[36].cuotas_pagadas, porPlazo[36].fecha_primera_cuota], [12, '2025-11-28']);
    igual([porPlazo[6].cuotas_pagadas, porPlazo[6].fecha_primera_cuota, porPlazo[6].monto_total],
          [5, '2026-07-09', 261.72]);
  });

  caso('avisa que el día límite puede estar corrido por un fin de semana', () => {
    cierto(avisos.some((a) => /límite/i.test(a)));
  });

  caso('con todo aplicado, la app debe al corte lo mismo que el banco', () => {
    const r = comprobarAlta(arreglos, entrada());
    igual([r.saldoApp, r.saldoBanco], [423.87, 423.87]);
    cierto(r.cuadra);
  });
});

describir('alta: con un estado de cuenta viejo', (caso) => {
  caso('avisa que hay cortes más nuevos por revisar', () => {
    const { avisos } = proponerAlta(entrada({ lectura: normalizarLectura(OCTUBRE) }));
    cierto(avisos.some((a) => /09\/nov\/2026/.test(a)), avisos.join(' | '));
  });
});
