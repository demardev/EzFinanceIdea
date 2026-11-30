/* Lo que hay en "Por confirmar", listo para que el asistente de tarjetas lo
   compare con el banco (calc/arreglos-bandeja.js): cada entrada con sus ids y
   el mismo borrador que arma el Resumen (tarjeta aprendida, fecha, categoría). */

import { prepararEntradas } from '../resumen/bandeja-datos.js';
import { cargarSugerencias } from '../resumen/bandeja.js';

/** @returns [{ ids, borrador }]; sin bandeja (o si falla), vacío: es un extra. */
export async function porConfirmarDe({ bandeja }) {
  if (!bandeja) return [];
  try {
    const recibidos = await bandeja.pendientes();
    if (!recibidos.length) return [];
    const { origenes, categorias } = await cargarSugerencias(bandeja, recibidos);
    const { entradas, borradores } = prepararEntradas(recibidos, origenes, categorias);
    return entradas.map((e) => ({ ids: (e.partes ?? [e]).map((p) => p.id), borrador: borradores.get(e.id) }));
  } catch {
    return [];
  }
}
