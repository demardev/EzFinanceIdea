/* Pruebas de calc/categorias.js — escritas antes que la implementación.
   Una subcategoría es una categoría con padre_id; un solo nivel. */

import { describir, igual } from './marco.js';
import { ordenarConSubs, nombreCompleto, opcionesDeCategorias, familiaDe,
         indiceDeNombres, opcionesPrincipales, opcionesSubcategorias } from '../calc/categorias.js';

const cat = (id, nombre, tipo = 'egreso', padre_id = null) => ({ id, nombre, tipo, padre_id });
const LISTA = [
  cat('r', 'Restaurantes', 'egreso', 'c'),
  cat('s', 'Sueldo', 'ingreso'),
  cat('c', 'Comida'),
  cat('d', 'Delivery', 'egreso', 'c'),
  cat('t', 'Transporte'),
];

describir('categorías con subcategorías', (caso) => {
  caso('cada madre va seguida de sus subs, en el orden que llegan', () => {
    igual(ordenarConSubs(LISTA).map((c) => c.id), ['s', 'c', 'r', 'd', 't']);
  });

  caso('una sub cuya madre no está (archivada) no se ofrece', () => {
    const sinMadre = LISTA.filter((c) => c.id !== 'c');
    igual(ordenarConSubs(sinMadre).map((c) => c.id), ['s', 't']);
  });

  caso('el nombre completo de una sub lleva el de su madre', () => {
    igual(nombreCompleto(LISTA[0], LISTA), 'Comida › Restaurantes');
    igual(nombreCompleto(LISTA[2], LISTA), 'Comida');
  });

  caso('las opciones de un tipo: madres y subs con nombre completo', () => {
    igual(opcionesDeCategorias(LISTA, 'egreso'), [
      ['c', 'Comida'], ['r', 'Comida › Restaurantes'], ['d', 'Comida › Delivery'],
      ['t', 'Transporte'],
    ]);
  });

  caso('sin tipo se ofrecen todas', () => {
    igual(opcionesDeCategorias(LISTA, '').length, 5);
  });

  caso('la familia de una madre incluye sus subs; la de una sub, solo ella', () => {
    igual([...familiaDe('c', LISTA)].sort(), ['c', 'd', 'r']);
    igual([...familiaDe('r', LISTA)], ['r']);
  });

  caso('las principales de un tipo, sin sus subs', () => {
    igual(opcionesPrincipales(LISTA, 'egreso'), [['c', 'Comida'], ['t', 'Transporte']]);
    igual(opcionesPrincipales(LISTA, '').map(([id]) => id), ['s', 'c', 't']);
  });

  caso('las subcategorías de una categoría, con su nombre corto', () => {
    igual(opcionesSubcategorias('c', LISTA), [['r', 'Restaurantes'], ['d', 'Delivery']]);
    igual(opcionesSubcategorias('t', LISTA), []);
    igual(opcionesSubcategorias('', LISTA), []);
  });

  caso('el índice de nombres usa el nombre completo', () => {
    const indice = indiceDeNombres(LISTA);
    igual(indice.d, 'Comida › Delivery');
    igual(indice.t, 'Transporte');
  });
});
