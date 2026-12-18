/* Pruebas de calc/recordatorios.js — escritas antes que la implementación.
   El recordatorio del mediodía: uno al día como mucho, sin montos y sin
   insistir. Ninguno si hoy ya registraste algo. */

import { describir, igual } from './marco.js';
import { elegirRecordatorio } from '../calc/recordatorios.js';

const VIERNES = '2026-12-18', DOMINGO = '2026-12-20';
const item = (nombre, clase, dia_mes, extra = {}) => ({
  id: nombre, nombre, clase, dia_mes, variabilidad: 'fijo', monto: 100, activo: true, ...extra });
const VARIABLE = item('Comida', 'gasto', null, { variabilidad: 'variable', monto_min: 50, monto_max: 80 });
const mov = (descripcion, tipo, fecha) => ({ descripcion, tipo, fecha, monto: 100 });

const elegir = (datos) => elegirRecordatorio({
  hoy: VIERNES, ultimoRegistro: '2026-12-17', planItems: [VARIABLE], movimientos: [], ...datos });
const cuerpo = (datos) => elegir(datos)?.cuerpo ?? null;

describir('recordatorios — lo de ayer sin registrar', (caso) => {
  caso('un pago fijo de ayer que no está registrado', () => {
    igual(elegir({ planItems: [VARIABLE, item('Renta', 'gasto', 17)] }), {
      titulo: 'Pagos de ayer',
      cuerpo: '¿Ya pagaste Renta? Regístralo para que tu plan lo descuente.',
      url: './#/movimientos', etiqueta: 'recordatorio',
    });
  });

  caso('varios, en plural', () => {
    igual(cuerpo({ planItems: [VARIABLE, item('Renta', 'gasto', 17), item('Luz', 'gasto', 17)] }),
      '¿Ya pagaste Renta y Luz? Regístralos para que tu plan los descuente.');
  });

  caso('si ya está registrado, o se paga con tarjeta, no se recuerda', () => {
    igual(cuerpo({ planItems: [VARIABLE, item('Renta', 'gasto', 17)],
                   movimientos: [mov('Renta', 'egreso', '2026-12-16')] }), null);
    igual(cuerpo({ planItems: [VARIABLE, item('Netflix', 'gasto', 17, { tarjeta_id: 't1' })] }), null);
  });

  caso('un ingreso de ayer que no llegó', () => {
    igual(elegir({ planItems: [VARIABLE, item('Salario', 'ingreso', 17)] }), {
      titulo: 'Ingresos de ayer',
      cuerpo: '¿Ya te cayó el Salario? Regístralo y tu plan se acomoda.',
      url: './#/movimientos', etiqueta: 'recordatorio',
    });
  });

  caso('primero los pagos, después los ingresos', () => {
    igual(elegir({ planItems: [VARIABLE, item('Salario', 'ingreso', 17), item('Renta', 'gasto', 17)] })
      .titulo, 'Pagos de ayer');
  });

  caso('si hoy ya registraste algo, nada', () => {
    igual(elegir({ ultimoRegistro: VIERNES, planItems: [VARIABLE, item('Renta', 'gasto', 17)] }), null);
  });
});

describir('recordatorios — días sin registrar', (caso) => {
  caso('a los 3 días, una vez', () => {
    igual(elegir({ ultimoRegistro: '2026-12-15' }), {
      titulo: 'Tus movimientos',
      cuerpo: 'Llevas 3 días sin registrar movimientos. Pon al día lo de estos días y tu plan seguirá siendo útil.',
      url: './#/movimientos', etiqueta: 'recordatorio',
    });
    igual(cuerpo({ ultimoRegistro: '2026-12-14' }), null);
  });

  caso('a la semana, otra vez y ya no más', () => {
    igual(cuerpo({ ultimoRegistro: '2026-12-11' }),
      'Llevas una semana sin registrar movimientos. Cuando tengas un momento, pon al día lo de estos días.');
    igual(cuerpo({ ultimoRegistro: '2026-12-01' }), null);
  });

  caso('quien nunca ha registrado nada no recibe este', () => {
    igual(cuerpo({ ultimoRegistro: null }), null);
  });
});

describir('recordatorios — lo que le falta al plan (domingos)', (caso) => {
  caso('sin gastos variables', () => {
    igual(elegir({ hoy: DOMINGO, ultimoRegistro: '2026-12-19', planItems: [] }), {
      titulo: 'Tu plan',
      cuerpo: 'Tu plan no sabe cuánto gastas en comida o gasolina. Agrégalo en Ajustes y será más preciso.',
      url: './#/ajustes/plan', etiqueta: 'recordatorio',
    });
  });

  caso('ingresos sin día fijo', () => {
    igual(cuerpo({ hoy: DOMINGO, ultimoRegistro: '2026-12-19',
                   planItems: [VARIABLE, item('Comisiones', 'ingreso', null)] }),
      'Tu plan no cuenta Comisiones porque no tiene día fijo. Ponle un día en Ajustes y entrará en el plan.');
  });

  caso('entre semana no se dice', () => {
    igual(cuerpo({ planItems: [] }), null);
  });

  caso('los días sin registrar van antes', () => {
    igual(elegir({ hoy: DOMINGO, ultimoRegistro: '2026-12-17', planItems: [] }).titulo, 'Tus movimientos');
  });
});
