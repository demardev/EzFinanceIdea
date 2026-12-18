/* El servidor (max-rows de Supabase, 1000) corta cada respuesta sin avisar:
   una lista más larga llegaría incompleta y nadie se enteraría. Por eso las
   listas sin límite propio se piden por páginas hasta que una llegue
   incompleta. Sin red: `pedir` la pone quien llama. */

export const TAMANO_PAGINA = 1000;

/** @param pedir ({ limit, offset }) => Promise<filas> */
export async function leerPorPaginas(pedir, tamano = TAMANO_PAGINA) {
  const filas = [];
  for (let desde = 0; ; desde += tamano) {
    const pagina = await pedir({ limit: String(tamano), offset: String(desde) });
    if (!Array.isArray(pagina)) return desde === 0 ? pagina : filas;
    filas.push(...pagina);
    if (pagina.length < tamano) return filas;
  }
}
