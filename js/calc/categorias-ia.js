/* Categorías sugeridas por la IA para lo que agrega el asistente (fase 7).
   Función PURA: sin red, sin DOM. La usan la app (qué preguntar) y la Edge
   Function `leer-estado` (validar la respuesta antes de devolverla).

   La IA solo propone; aquí se acepta únicamente una categoría que existe y es
   del tipo del movimiento: de egreso para un cargo, de ingreso para un crédito. */

const TIPO_DE = { agregar_cargo: 'egreso', agregar_reembolso: 'ingreso', confirmar_bandeja: 'egreso' };

/** Lo que se le pregunta: los cargos y créditos que se agregan sin categoría. */
export function itemsParaCategorizar(arreglos) {
  return arreglos.filter((a) => TIPO_DE[a.tipo] && !a.fila.categoria_id)
    .map((a) => ({ id: a.id, concepto: a.fila.descripcion, tipo: TIPO_DE[a.tipo] }));
}

/** De la respuesta de la IA, solo lo válido: { idDelArreglo: categoria_id }. */
export function validarSugerencias(crudo, items, categorias) {
  const lista = Array.isArray(crudo?.sugerencias) ? crudo.sugerencias : [];
  const tipoDeItem = new Map(items.map((i) => [i.id, i.tipo]));
  const tipoDeCategoria = new Map(categorias.map((c) => [c.id, c.tipo]));
  const validas = {};
  for (const s of lista) {
    const tipo = tipoDeItem.get(s?.id);
    if (tipo && s.categoria_id && tipoDeCategoria.get(s.categoria_id) === tipo) validas[s.id] = s.categoria_id;
  }
  return validas;
}
