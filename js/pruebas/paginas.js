/* Pruebas de api/paginas.js — escritas antes que la implementación.
   El servidor corta cada respuesta en N filas sin avisar: una lista sin
   límite propio se pide por páginas hasta que una llegue incompleta. */

import { describir, igual } from './marco.js';
import { leerPorPaginas } from '../api/paginas.js';

/** Un servidor falso con `total` filas que entrega de a `tope`. */
function servidor(total, tope) {
  const pedidas = [];
  const pedir = async ({ limit, offset }) => {
    pedidas.push(offset);
    const desde = Number(offset);
    const hasta = Math.min(total, desde + Math.min(Number(limit), tope));
    return Array.from({ length: Math.max(0, hasta - desde) }, (_, i) => desde + i);
  };
  return { pedir, pedidas };
}

describir('lectura por páginas', (caso) => {
  caso('con menos de una página, una sola petición', async () => {
    const s = servidor(7, 3 * 10);
    igual((await leerPorPaginas(s.pedir, 10)).length, 7);
    igual(s.pedidas, ['0']);
  });

  caso('con más de una página, las junta todas en orden', async () => {
    const s = servidor(25, 10);
    igual(await leerPorPaginas(s.pedir, 10), Array.from({ length: 25 }, (_, i) => i));
    igual(s.pedidas, ['0', '10', '20']);
  });

  caso('si el total es múltiplo exacto, pide una vacía y para', async () => {
    const s = servidor(20, 10);
    igual((await leerPorPaginas(s.pedir, 10)).length, 20);
    igual(s.pedidas, ['0', '10', '20']);
  });

  caso('una respuesta que no es lista se devuelve tal cual', async () => {
    igual(await leerPorPaginas(async () => null, 10), null);
  });
});
