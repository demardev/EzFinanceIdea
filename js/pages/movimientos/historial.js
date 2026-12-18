/* "Todos los meses" sin bajar el historial entero: Postgres filtra con los
   mismos filtros (sql/21_historial_filtrado.sql), la lista llega de 50 en 50
   ya ordenada y los totales llegan agrupados. Pesa lo mismo con mil
   movimientos que con diez mil. Un mes suelto se sigue filtrando en memoria:
   son pocas filas y así la búsqueda responde mientras se escribe. */

import { totalesDeGrupos } from '../../calc/saldos.js';
import { hoyISO } from '../../calc/fechas.js';
import { filtrosDelServidor } from './filtros.js';

export function crearHistorial(movimientos, porPagina) {
  let filas = [];
  let resumen = totalesDeGrupos([]);

  /** @param mas  true agrega la página siguiente; false empieza de cero */
  async function cargar(filtros, categorias, orden, { mas = false } = {}) {
    const f = filtrosDelServidor(filtros, categorias);
    const hasta = hoyISO();
    if (mas) {
      const pagina = await movimientos.buscarEnHistorial(hasta, f,
        { orden, desde: filas.length, cuantos: porPagina });
      filas = [...filas, ...pagina];
      return;
    }
    const [pagina, grupos] = await Promise.all([
      movimientos.buscarEnHistorial(hasta, f, { orden, cuantos: porPagina }),
      movimientos.totalesDelHistorial(hasta, f),
    ]);
    filas = pagina;
    resumen = totalesDeGrupos(grupos);
  }

  /** Lo que pinta la lista, con la misma forma que la del mes. */
  function lista() {
    const { cuantos, ...totales } = resumen;
    return { visibles: filas, total: cuantos, hayMas: cuantos > filas.length, totales };
  }

  return { cargar, lista, get filas() { return filas; } };
}
