/* Categorías con subcategorías. Función PURA: sin red, sin DOM.

   Una subcategoría es una categoría con `padre_id` (un solo nivel; la base lo
   exige en sql/19_subcategorias.sql). Un movimiento apunta a la principal o a
   una sub. Donde se elige categoría, la sub va debajo de su madre y se ve con
   el nombre de las dos: "Comida › Restaurantes". */

export const SEPARADOR = ' › ';

/** Cada madre seguida de sus subs, respetando el orden en que llegan.
    Una sub cuya madre no vino en la lista (archivada) se deja fuera. */
export function ordenarConSubs(categorias) {
  const madres = categorias.filter((c) => !c.padre_id);
  return madres.flatMap((m) => [m, ...categorias.filter((c) => c.padre_id === m.id)]);
}

/** "Comida › Restaurantes" para una sub; el nombre a secas para una madre. */
export function nombreCompleto(categoria, categorias) {
  if (!categoria?.padre_id) return categoria?.nombre ?? '';
  const madre = categorias.find((c) => c.id === categoria.padre_id);
  return madre ? `${madre.nombre}${SEPARADOR}${categoria.nombre}` : categoria.nombre;
}

/** [[id, nombre completo]] de un tipo de movimiento; sin tipo, de todos. */
export function opcionesDeCategorias(categorias, tipo) {
  const delTipo = tipo ? categorias.filter((c) => c.tipo === tipo) : categorias;
  return ordenarConSubs(delTipo).map((c) => [c.id, nombreCompleto(c, categorias)]);
}

/** [[id, nombre]] de las principales de un tipo; sin tipo, de todos. */
export function opcionesPrincipales(categorias, tipo) {
  return categorias.filter((c) => !c.padre_id && (!tipo || c.tipo === tipo)).map((c) => [c.id, c.nombre]);
}

/** [[id, nombre]] de las subcategorías de una categoría. */
export function opcionesSubcategorias(id, categorias) {
  if (!id) return [];
  return categorias.filter((c) => c.padre_id === id).map((c) => [c.id, c.nombre]);
}

/** La categoría y sus subs: filtrar por "Comida" trae también "Delivery". */
export function familiaDe(id, categorias) {
  return new Set([id, ...categorias.filter((c) => c.padre_id === id).map((c) => c.id)]);
}

/** { id: nombre completo }, para pintar filas de movimientos. */
export function indiceDeNombres(categorias) {
  return Object.fromEntries(categorias.map((c) => [c.id, nombreCompleto(c, categorias)]));
}
