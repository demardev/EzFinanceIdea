/* Pruebas de calc/avisos-plan.js — escritas antes que la implementación.
   Lo que la agenda del Plan pone en las notificaciones: solo conceptos, nunca
   montos ni la fecha del ingreso, y sin regañar cuando algo no se cubre. */

import { describir, igual } from './marco.js';
import { asignar } from '../calc/plan/asignar.js';
import { agendaDelPlan } from '../calc/plan/agenda.js';
import { lineaMananaDelPlan, lineaPorMover, lineaCambioDeNivel, avisoDeHoy, urlDelDia }
  from '../calc/avisos-plan.js';
import { armarResumenDiario } from '../calc/resumen-diario.js';

const HOY = '2026-12-27';
const NOMBRES = { bac: 'BAC', cusca: 'Cuscatlan' };
const ingreso = (nombre, fecha, monto, cuentaId = 'bac') =>
  ({ clase: 'ingreso', nombre, fecha, monto, cuentaId, origen: 'plan' });
const pago = (nombre, fecha, monto, cuentaId = 'bac', origen = 'plan') =>
  ({ clase: 'obligacion', nombre, fecha, monto, cuentaId, origen });

/* Ordenados como los deja construirLineaTiempo: por fecha, el ingreso primero. */
const enOrden = (eventos) => [...eventos].sort((a, b) => a.fecha.localeCompare(b.fecha)
  || (a.clase === 'ingreso' ? -1 : 0) - (b.clase === 'ingreso' ? -1 : 0));
const agendaCon = (eventos, saldos = { bac: 50, cusca: 0 }) => agendaDelPlan(asignar({
  eventos: enOrden(eventos), saldos, colchon: 0, desde: HOY, hasta: '2027-01-26' }));

/* Mañana entra el Salario y de él se pagan tres cosas; la Renta, después.
   NIU sale de Cuscatlan, que no tiene: hay que mover desde BAC. */
const AGENDA = () => agendaCon([
  pago('Youtube', '2026-12-28', 7.99),
  ingreso('Salario', '2026-12-28', 520.55),
  pago('Claude', '2026-12-28', 20),
  pago('Pago NIU', '2026-12-28', 168.12, 'cusca', 'tarjeta'),
  pago('Renta', '2027-01-05', 300),
]);

describir('avisos del plan — lo de mañana', (caso) => {
  caso('qué entra y con qué se paga cada cosa, sin montos ni la fecha del ingreso', () => {
    igual(lineaMananaDelPlan(AGENDA(), HOY),
      'Mañana: entra Salario; pagas Youtube, Claude y NIU con el Salario.');
  });

  caso('los cortes de tarjeta se suman a la misma línea', () => {
    igual(lineaMananaDelPlan(agendaCon([pago('Luz', '2026-12-28', 10)]), HOY, ['BAC']),
      'Mañana: pagas Luz con lo que tienes; corte de BAC.');
  });

  caso('lo que no se cubre se dice sin alarmar', () => {
    igual(lineaMananaDelPlan(agendaCon([pago('Renta', '2026-12-28', 300)]), HOY),
      'Mañana: Renta todavía está por cubrir.');
  });

  caso('sin nada mañana, no hay línea', () => {
    igual(lineaMananaDelPlan(agendaCon([pago('Renta', '2027-01-05', 10)]), HOY), null);
  });

  caso('con muchos pagos del mismo ingreso, los primeros y cuántos más', () => {
    const muchos = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => pago(n, '2026-12-28', 1));
    igual(lineaMananaDelPlan(agendaCon(muchos), HOY),
      'Mañana: pagas A, B, C y 3 más con lo que tienes.');
  });
});

describir('avisos del plan — por mover y cambios', (caso) => {
  caso('lo que hay que mover para mañana, sin monto', () => {
    igual(lineaPorMover(AGENDA(), HOY, NOMBRES),
      'Pasa dinero de BAC a Cuscatlan antes de los pagos de mañana.');
  });

  caso('pasado mañana lleva la fecha; más lejos todavía no se avisa', () => {
    const lejos = (fecha) => agendaCon([pago('NIU', fecha, 30, 'cusca')]);
    igual(lineaPorMover(lejos('2026-12-29'), HOY, NOMBRES),
      'Pasa dinero de BAC a Cuscatlan antes del 29/dic/2026.');
    igual(lineaPorMover(lejos('2026-12-30'), HOY, NOMBRES), null);
  });

  caso('el cambio de estado solo se dice cuando cambia, y con calma', () => {
    igual(lineaCambioDeNivel(undefined, 'no-alcanza'), null);
    igual(lineaCambioDeNivel('no-alcanza', 'no-alcanza'), null);
    igual(lineaCambioDeNivel('alcanza', 'no-alcanza'),
      'Tu plan cambió: hay un pago por cubrir. Échale un ojo cuando puedas.');
    igual(lineaCambioDeNivel('alcanza', 'justo'),
      'Tu plan quedó justo. Échale un ojo cuando puedas.');
    igual(lineaCambioDeNivel('no-alcanza', 'alcanza'), 'Tu plan ya cubre todo.');
    igual(lineaCambioDeNivel('alcanza', 'vacio'), null);
  });
});

describir('avisos del plan — el aviso de la mañana', (caso) => {
  caso('el día que entra un ingreso dice qué sale de él', () => {
    igual(avisoDeHoy(AGENDA(), '2026-12-28', NOMBRES), {
      titulo: 'Hoy',
      cuerpo: 'Entra Salario: de ahí salen Youtube, Claude, Pago NIU y Renta.\n'
        + 'Pasa dinero de BAC a Cuscatlan antes de pagar.\n'
        + 'Pagas Youtube, Claude y NIU con el Salario.',
      url: './#/plan/2026-12-28', etiqueta: 'plan-hoy',
    });
  });

  caso('con un solo pago, en singular', () => {
    const agenda = agendaCon([ingreso('Aguinaldo', '2026-12-28', 100), pago('Pago BAC', '2027-01-02', 10)]);
    igual(avisoDeHoy(agenda, '2026-12-28', NOMBRES).cuerpo, 'Entra Aguinaldo: de ahí sale Pago BAC.');
  });

  caso('un día sin nada no manda aviso', () => {
    igual(avisoDeHoy(AGENDA(), '2026-12-30', NOMBRES), null);
  });

  caso('la liga abre el Plan en ese día', () => {
    igual(urlDelDia('2027-01-05'), './#/plan/2027-01-05');
  });
});

describir('avisos del plan — dentro del cierre del día', (caso) => {
  const cierre = (plan, vencimientos = []) =>
    armarResumenDiario({ movimientos: [], vencimientos, plan }, HOY);

  caso('la agenda reemplaza a "mañana" sin repetir pagos; los cortes se quedan', () => {
    const venc = [{ clase: 'pago', nombre: 'Pago NIU', dias: 1 },
                  { clase: 'corte', nombre: 'Amex', dias: 1 }];
    const r = cierre({ agenda: AGENDA(), nombres: NOMBRES, anterior: 'alcanza', actual: 'alcanza' }, venc);
    igual(r.cuerpo, 'Hoy no has registrado movimientos.\n'
      + 'Mañana: entra Salario; pagas Youtube, Claude y NIU con el Salario; corte de Amex.\n'
      + 'Pasa dinero de BAC a Cuscatlan antes de los pagos de mañana.');
    igual(r.url, './#/plan/2026-12-28');
  });

  caso('el cambio de estado va al final y abre el Plan', () => {
    const r = cierre({ agenda: agendaCon([]), nombres: NOMBRES, anterior: 'alcanza', actual: 'justo' });
    igual(r.cuerpo, 'Hoy no has registrado movimientos.\n'
      + 'Tu plan quedó justo. Échale un ojo cuando puedas.');
    igual(r.url, './#/plan');
  });

  caso('sin plan (si falló) queda como antes', () => {
    const r = cierre(undefined, [{ clase: 'pago', nombre: 'Visa', dias: 1 }]);
    igual(r.cuerpo, 'Hoy no has registrado movimientos.\nMañana: pago de Visa.');
    igual(r.url, './#/resumen');
  });
});
