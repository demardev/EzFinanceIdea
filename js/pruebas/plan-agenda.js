/* Pruebas de calc/plan/agenda.js — escritas antes que la implementación.
   Con números del plan real (dic/2026): dos cuentas, el pago de NIU sale de
   Cuscatlan y no alcanza, así que hay que mover desde BAC. */

import { describir, igual, cierto } from './marco.js';
import { asignar } from '../calc/plan/asignar.js';
import { agendaDelPlan, moverPorFecha, totalesDelPlan } from '../calc/plan/agenda.js';

const ingreso = (nombre, fecha, monto, cuentaId = 'bac') =>
  ({ clase: 'ingreso', nombre, fecha, monto, cuentaId, origen: 'plan' });
const obligacion = (nombre, fecha, monto, cuentaId = 'bac', origen = 'plan') =>
  ({ clase: 'obligacion', nombre, fecha, monto, cuentaId, origen });

const BASE = () => asignar({
  eventos: [
    ingreso('Aguinaldo', '2026-12-19', 1559.59),
    obligacion('Pago BAC ECONOMIA', '2026-12-28', 13.66, 'bac', 'tarjeta'),
    ingreso('Salario', '2026-12-28', 520.55),
    obligacion('Claude', '2027-01-04', 20),
    obligacion('Pago NIU CREDITO', '2027-01-05', 168.12, 'cusca', 'tarjeta'),
    obligacion('Pago CUSCATLAN TIGO', '2027-01-05', 46.48, 'cusca', 'tarjeta'),
  ],
  saldos: { bac: 88.91, cusca: 31.40 },
  colchon: 0,
  desde: '2026-12-18', hasta: '2027-01-18',
});

describir('agenda del plan: totales', (caso) => {
  caso('entra lo de los ingresos del horizonte, sin contar el saldo de hoy', () => {
    const t = totalesDelPlan(BASE());
    igual(t.entra, 2080.14);
    igual(t.sale, 248.26);
  });
});

describir('agenda del plan: lo que hay que mover', (caso) => {
  caso('se suma por fecha y por par de cuentas', () => {
    const m = moverPorFecha([
      { desde: 'bac', hacia: 'cusca', monto: 136.72, antesDe: '2027-01-05' },
      { desde: 'bac', hacia: 'cusca', monto: 46.48, antesDe: '2027-01-05' },
      { desde: 'bac', hacia: 'cusca', monto: 28.19, antesDe: '2027-02-05' },
    ]);
    igual(m.length, 2);
    igual(m[0].monto, 183.20);
    igual(m[0].antesDe, '2027-01-05');
    igual(m[1].monto, 28.19);
  });

  caso('sin transferencias no hay nada que mover', () => {
    igual(moverPorFecha([]).length, 0);
  });
});

describir('agenda del plan: días', (caso) => {
  caso('se agrupa por mes y por día, en orden', () => {
    const a = agendaDelPlan(BASE());
    igual(a.meses.map((m) => m.mes).join(','), '2026-12,2027-01');
    igual(a.meses[0].dias.map((d) => d.fecha).join(','), '2026-12-19,2026-12-28');
  });

  caso('el mes dice cuánto entra y cuánto sale en él', () => {
    const dic = agendaDelPlan(BASE()).meses[0];
    igual(dic.entra, 2080.14);
    igual(dic.sale, 13.66);
  });

  caso('cada día cierra con el saldo de la serie', () => {
    const dia = agendaDelPlan(BASE()).meses[0].dias[0];
    igual(dia.saldo, 1679.90);
  });

  caso('cada pago dice con qué ingreso se paga', () => {
    const dia28 = agendaDelPlan(BASE()).meses[0].dias[1];
    const pago = dia28.eventos.find((e) => e.tipo === 'sale');
    igual(pago.con.nombre, 'Aguinaldo');
    igual(pago.con.fecha, '2026-12-19');
    igual(pago.origen, 'tarjeta');
  });

  caso('en un día va primero lo que entra, luego lo que se mueve y al final lo que sale', () => {
    const dias = agendaDelPlan(BASE()).meses.flatMap((m) => m.dias);
    igual(dias.find((d) => d.fecha === '2026-12-28').eventos.map((e) => e.tipo).join(','), 'entra,sale');
    const dia5 = dias.find((d) => d.fecha === '2027-01-05');
    igual(dia5.eventos[0].tipo, 'mover');
    igual(dia5.eventos[0].desde, 'bac');
    igual(dia5.eventos[0].hacia, 'cusca');
  });

  caso('hoy va aparte, con lo que tienes', () => {
    const a = agendaDelPlan(BASE());
    igual(a.hoy.fecha, '2026-12-18');
    igual(a.hoy.saldo, 120.31);
  });

  caso('un pago que no se cubre lleva lo que falta', () => {
    const a = agendaDelPlan(asignar({
      eventos: [obligacion('Renta', '2026-12-20', 300)],
      saldos: { bac: 100 }, colchon: 0, desde: '2026-12-18', hasta: '2026-12-31',
    }));
    const renta = a.meses[0].dias[0].eventos[0];
    igual(renta.falta, 200);
    cierto(renta.con.esHoy, 'sin ingresos antes, se paga con lo de hoy');
  });
});
