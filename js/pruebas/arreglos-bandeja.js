/* Pruebas de calc/arreglos-bandeja.js — escritas antes que la implementación.
   Lo que el banco trae y la app no tiene, pero está en "Por confirmar": se
   propone confirmarlo (con su comercio y su categoría) en vez de crear otro.
   Pasó el 29/nov: las 3 compras en proceso estaban en Por confirmar. */

import { describir, igual, cierto } from './marco.js';
import { proponerArreglos } from '../calc/arreglos-estado.js';
import { porConfirmarSinBanco } from '../calc/arreglos-bandeja.js';
import { emparejarEstado } from '../calc/emparejar-estado.js';
import { normalizarLectura } from '../calc/estado-cuenta.js';
import { RECIENTES } from './estados-bac.js';
import { TARJETA, COMPRAS, MOVIMIENTOS } from './movimientos-bac.js';

const HOY = '2026-11-18';
const DESPUES = [
  { id: 'm60', tipo: 'egreso', monto: 11.99, fecha: '2026-11-15', descripcion: 'FS *SUPERCELLSTORE', tarjeta_id: 'bac' },
  { id: 'm61', tipo: 'egreso', monto: 8.99, fecha: '2026-11-16', descripcion: 'DUOLINGO', tarjeta_id: 'bac' },
];   // falta el Supercell de $18.48 del 16/nov
const LECTURA = normalizarLectura(RECIENTES);
const pendiente = (id, monto, fecha, descripcion, origen = 'tarjeta:bac', categoria_id = 'entret') =>
  ({ ids: [id], borrador: { tipo: 'egreso', monto, fecha, descripcion, origen, categoria_id } });

function proponer(porConfirmar) {
  const entrada = { lectura: LECTURA, tarjeta: TARJETA, movimientos: [...MOVIMIENTOS, ...DESPUES],
                    compras: COMPRAS, categorias: [], hoy: HOY, porConfirmar };
  return proponerArreglos(emparejarEstado(entrada), entrada);
}

describir('arreglos: lo que falta y está en Por confirmar', (caso) => {
  caso('se propone confirmarlo, con su comercio y su categoría', () => {
    const { arreglos } = proponer([pendiente('b1', 18.48, '2026-11-16', 'Supercell Store')]);
    igual(arreglos.length, 1);
    igual([arreglos[0].tipo, arreglos[0].bandejaIds], ['confirmar_bandeja', ['b1']]);
    igual([arreglos[0].fila.monto, arreglos[0].fila.fecha, arreglos[0].fila.descripcion, arreglos[0].fila.categoria_id],
          [18.48, '2026-11-16', 'Supercell Store', 'entret']);
    igual(arreglos[0].fila.tarjeta_id, 'bac');
  });

  caso('también si Por confirmar no sabe de qué tarjeta es', () => {
    const { arreglos } = proponer([pendiente('b1', 18.48, '2026-11-17', 'Supercell', '')]);
    igual(arreglos[0].tipo, 'confirmar_bandeja');
  });

  caso('si es de otra tarjeta o de días lejanos, no: se agrega como cargo', () => {
    igual(proponer([pendiente('b1', 18.48, '2026-11-16', 'X', 'tarjeta:otra')]).arreglos[0].tipo, 'agregar_cargo');
    igual(proponer([pendiente('b1', 18.48, '2026-11-02', 'X')]).arreglos[0].tipo, 'agregar_cargo');
  });

  caso('un mismo pendiente no se usa dos veces', () => {
    const { arreglos } = proponer([pendiente('b1', 18.48, '2026-11-16', 'X')]);
    igual(arreglos.filter((a) => a.tipo === 'confirmar_bandeja').length, 1);
  });
});

describir('arreglos: lo de Por confirmar que el banco todavía no trae', (caso) => {
  caso('las compras en proceso de esta tarjeta se avisan; las de otra no', () => {
    const lista = [pendiente('p1', 34, '2026-11-17', 'Texaco Navarra'),
                   pendiente('p2', 9, '2026-11-17', 'Otra', 'tarjeta:otra'),
                   pendiente('b1', 18.48, '2026-11-16', 'Supercell')];
    const { arreglos } = proponer(lista);
    const usados = arreglos.flatMap((a) => a.bandejaIds ?? []);
    igual(porConfirmarSinBanco(lista, usados, TARJETA).map((p) => p.ids[0]), ['p1']);
  });
});
