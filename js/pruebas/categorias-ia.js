/* Pruebas de calc/categorias-ia.js (fase 7) — escritas antes que la
   implementación. La IA sugiere categorías para lo que agrega el asistente;
   el código solo acepta las que existen y son del tipo correcto. */

import { describir, igual } from './marco.js';
import { itemsParaCategorizar, validarSugerencias } from '../calc/categorias-ia.js';

const CATEGORIAS = [
  { id: 'comida', nombre: 'Comida', tipo: 'egreso' },
  { id: 'entret', nombre: 'Entretenimiento', tipo: 'egreso' },
  { id: 'reemb', nombre: 'Reembolso', tipo: 'ingreso' },
  { id: 'pagotj', nombre: 'Pago de tarjeta', tipo: 'transferencia' },
];
const fila = (tipo, descripcion, categoria_id = null) => ({ tipo, descripcion, monto: 1, categoria_id });
const ARREGLOS = [
  { id: 'a1', tipo: 'agregar_cargo', fila: fila('egreso', 'PEDIDOSYA RESTAURANTES') },
  { id: 'a2', tipo: 'agregar_reembolso', fila: fila('ingreso', 'DEVOLUCION APPLE') },
  { id: 'a3', tipo: 'mover_fecha', cambios: { fecha: '2026-11-04' } },
  { id: 'a4', tipo: 'agregar_cargo', fila: fila('egreso', 'Intereses', 'comida') },
  { id: 'a5', tipo: 'agregar_pago', fila: fila('transferencia', 'Pago BAC') },
];

describir('categorías con IA: qué se le pregunta', (caso) => {
  caso('solo cargos y créditos que se agregan y no tienen categoría', () => {
    igual(itemsParaCategorizar(ARREGLOS), [
      { id: 'a1', concepto: 'PEDIDOSYA RESTAURANTES', tipo: 'egreso' },
      { id: 'a2', concepto: 'DEVOLUCION APPLE', tipo: 'ingreso' },
    ]);
  });
});

describir('categorías con IA: qué se acepta de la respuesta', (caso) => {
  const items = itemsParaCategorizar(ARREGLOS);

  caso('una categoría que existe y es del tipo correcto', () => {
    igual(validarSugerencias({ sugerencias: [{ id: 'a1', categoria_id: 'comida' },
      { id: 'a2', categoria_id: 'reemb' }] }, items, CATEGORIAS), { a1: 'comida', a2: 'reemb' });
  });

  caso('no acepta una de otro tipo, una inventada ni un arreglo que no se preguntó', () => {
    igual(validarSugerencias({ sugerencias: [{ id: 'a1', categoria_id: 'reemb' },
      { id: 'a2', categoria_id: 'no-existe' }, { id: 'a3', categoria_id: 'comida' }] }, items, CATEGORIAS), {});
  });

  caso('null o una respuesta rara no rompe nada', () => {
    igual(validarSugerencias({ sugerencias: [{ id: 'a1', categoria_id: null }] }, items, CATEGORIAS), {});
    igual(validarSugerencias(null, items, CATEGORIAS), {});
    igual(validarSugerencias({ sugerencias: 'x' }, items, CATEGORIAS), {});
  });
});
