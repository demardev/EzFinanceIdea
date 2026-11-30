/* Pruebas de los "movimientos recientes" (lo que pasó después del último corte)
   — escritas antes que la implementación. Caso: las capturas de BAC del 18/nov
   (movimientos recientes + consulta de saldo) contra los movimientos reales. */

import { describir, igual, cierto } from './marco.js';
import { normalizarLectura, revisarLectura } from '../calc/estado-cuenta.js';
import { emparejarEstado } from '../calc/emparejar-estado.js';
import { proponerArreglos } from '../calc/arreglos-estado.js';
import { RECIENTES } from './estados-bac.js';
import { TARJETA, COMPRAS, MOVIMIENTOS } from './movimientos-bac.js';

const HOY = '2026-11-18';
const DESPUES = [   // lo que la app tiene después del 14/nov (el caso termina ahí)
  { id: 'm60', tipo: 'egreso', monto: 11.99, fecha: '2026-11-15', descripcion: 'FS *SUPERCELLSTORE', tarjeta_id: 'bac' },
  { id: 'm61', tipo: 'egreso', monto: 8.99, fecha: '2026-11-16', descripcion: 'DUOLINGO', tarjeta_id: 'bac' },
  { id: 'm62', tipo: 'egreso', monto: 18.48, fecha: '2026-11-16', descripcion: 'FS *SUPERCELLSTORE', tarjeta_id: 'bac' },
];
const LECTURA = normalizarLectura(RECIENTES);
const comparar = (movimientos = [...MOVIMIENTOS, ...DESPUES]) =>
  emparejarEstado({ lectura: LECTURA, tarjeta: TARJETA, movimientos, compras: COMPRAS, hoy: HOY });

describir('recientes: leer y comprobar', (caso) => {
  caso('es de tipo "recientes" y no necesita fecha de corte', () => {
    igual(LECTURA.tipo, 'recientes');
    igual(LECTURA.fecha_corte, null);
  });

  caso('saldo al corte + compras − pagos y créditos = saldo actual del banco', () => {
    const r = revisarLectura(LECTURA);
    cierto(r.cuadra);
    igual([r.cargos, r.creditos], [353.22, 489.17]);
  });

  caso('sin los saldos no se puede comprobar: pide la captura del saldo', () => {
    let mensaje = '';
    try { normalizarLectura({ ...RECIENTES, saldo_anterior: null, saldo_al_corte: null }); }
    catch (e) { mensaje = e.message; }
    cierto(/saldo/i.test(mensaje), mensaje);
  });

  caso('un estado de cuenta sigue exigiendo su fecha de corte', () => {
    let fallo = false;
    try { normalizarLectura({ ...RECIENTES, tipo_documento: 'estado_de_cuenta' }); } catch { fallo = true; }
    cierto(fallo);
  });
});

describir('recientes: comparar el corte abierto', (caso) => {
  const r = comparar();

  caso('va del último corte de la tarjeta a hoy', () => {
    igual(r.periodo, { desde: '2026-11-09', hasta: HOY });
  });

  caso('la app cuadra hoy con el banco y todo coincide', () => {
    igual([r.faltan, r.distintos, r.sobran, r.delSiguiente], [[], [], [], []]);
    igual(r.saldoApp, 287.92);
    igual(r.diferencia, 0);
  });

  /* 1893, Wendys, Parqueo, Puma y el Supercell de $58.11 son del 7–9/nov en la app,
     pero el banco los aplicó después del corte: salen aquí y no son "arrastre". */
  caso('lo que el banco aplicó después del corte no cuenta como arrastre', () => {
    igual(r.arrastre, 0);
    igual(r.sinExplicar, 0);
    cierto(r.emparejados.some((e) => e.movimiento.descripcion === '1893 Restaurante'));
  });

  caso('los 25 créditos de minicuotas se emparejan con el traslado', () => {
    igual(r.emparejados.filter((e) => e.deTraslado).length, 25);
  });
});

describir('recientes: lo que falta o todavía no aplica el banco', (caso) => {
  caso('una compra que no registraste falta, y se propone agregarla', () => {
    const datos = { movimientos: [...MOVIMIENTOS, ...DESPUES.filter((m) => m.id !== 'm62')], compras: COMPRAS };
    const r = emparejarEstado({ lectura: LECTURA, tarjeta: TARJETA, ...datos, hoy: HOY });
    igual(r.faltan.map((f) => f.linea.monto), [18.48]);
    const { arreglos } = proponerArreglos(r, { lectura: LECTURA, tarjeta: TARJETA, ...datos,
                                               categorias: [], hoy: HOY });
    igual([arreglos[0].tipo, arreglos[0].fila.monto, arreglos[0].fila.fecha],
          ['agregar_cargo', 18.48, '2026-11-16']);
  });

  caso('una compra de hoy que el banco aún no aplica va aparte, no como "sobra"', () => {
    const cafe = { id: 'm63', tipo: 'egreso', monto: 5, fecha: HOY, descripcion: 'Café', tarjeta_id: 'bac' };
    const r = comparar([...MOVIMIENTOS, ...DESPUES, cafe]);
    igual(r.sobran, []);
    igual(r.delSiguiente.map((s) => s.movimiento.id), ['m63']);
  });
});
