/* Pruebas de calc/financiamientos.js (fase 3) — escritas antes que la
   implementación. La pestaña "Financiamientos" de BAC del 18/nov contra las
   compras a cuotas de la app: cuántas cuotas van y cuánto falta de cada una. */

import { describir, igual, cierto } from './marco.js';
import { normalizarLectura, revisarLectura } from '../calc/estado-cuenta.js';
import { compararFinanciamientos } from '../calc/financiamientos.js';
import { generarCuotas } from '../calc/cuotas.js';
import { FINANCIAMIENTOS } from './estados-bac.js';
import { TARJETA, COMPRAS } from './movimientos-bac.js';

const HOY = '2026-11-18';
const PRIMERAS = { airpods: '2025-11-28', mc6: '2026-07-09', mc12: '2026-12-09' };
const comprasHoy = COMPRAS.map((c) => ({ ...c, fecha_primera_cuota: PRIMERAS[c.id] }));
const cuotasDe = (compras) => compras.flatMap((c) => generarCuotas(c).map((m, i) => ({ ...m, id: `${c.id}-${i}` })));
const LECTURA = normalizarLectura(FINANCIAMIENTOS);
const comparar = (compras = comprasHoy, movimientos = cuotasDe(compras)) =>
  compararFinanciamientos(LECTURA, { tarjeta: TARJETA, compras, movimientos, hoy: HOY });

describir('financiamientos: leer y comprobar', (caso) => {
  caso('es de tipo "financiamientos" con sus tres compras', () => {
    igual(LECTURA.tipo, 'financiamientos');
    igual(LECTURA.financiamientos.length, 3);
  });

  caso('los saldos faltantes suman el total del banco', () => {
    const r = revisarLectura(LECTURA);
    cierto(r.cuadra);
    igual(r.calculado, 752.16);
  });

  caso('si no suman, no cuadra', () => {
    cierto(!revisarLectura(normalizarLectura({ ...FINANCIAMIENTOS, total_financiamientos: 700 })).cuadra);
  });
});

describir('financiamientos: comparar con las compras a cuotas', (caso) => {
  caso('como está hoy, las tres coinciden en cuotas y en lo que falta', () => {
    const r = comparar();
    igual(r.items.map((i) => i.estado), ['igual', 'igual', 'igual']);
    igual([r.totalApp, r.totalBanco], [752.16, 752.16]);
    igual(r.sobran, []);
  });

  caso('cuotas corridas: la app lleva una más que el banco', () => {
    const viejas = comprasHoy.map((c) => (c.id === 'airpods' ? { ...c, fecha_primera_cuota: '2025-11-08' } : c));
    const airpods = comparar(viejas).items.find((i) => i.compra?.id === 'airpods');
    igual(airpods.estado, 'distinta');
    igual([airpods.cobradasApp, airpods.banco.cuota_actual], [13, 12]);
    igual([airpods.faltaApp, airpods.banco.saldo_faltante], [229.39, 239.36]);
  });

  caso('una compra del banco que no está en la app', () => {
    const r = comparar(comprasHoy.filter((c) => c.id !== 'mc12'));
    const falta = r.items.find((i) => i.estado === 'falta');
    igual(falta.banco.concepto, 'MINICUOTA 0% 12M');
    igual(r.totalApp, 282.98);
  });

  caso('una compra de la app con cuotas pendientes que el banco no tiene sobra', () => {
    const extra = { id: 'tele', tarjeta_id: 'bac', tipo: 'msi', descripcion: 'Tele', monto_total: 300,
                    num_cuotas: 3, cuotas_pagadas: 0, fecha_compra: '2026-11-01', fecha_primera_cuota: '2026-12-01' };
    const r = comparar([...comprasHoy, extra]);
    igual(r.sobran.map((s) => s.compra.id), ['tele']);
  });
});
