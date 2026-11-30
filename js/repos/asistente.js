/* Asistente de tarjetas (premium, sql/15_asistente_tarjetas.sql): la Edge
   Function que lee estados de cuenta con IA (supabase/functions/leer-estado). */

export function repoAsistente(cliente) {
  return {
    /**
     * @param archivo el documento en base64, sin el prefijo "data:…;base64,"
     * @param tipo    'application/pdf', 'image/png', 'image/jpeg', 'image/webp' o 'text/plain'
     * @returns { lectura, quedan: { hoy, mes } } — lectura ya limpia (calc/estado-cuenta.js)
     */
    leerEstado: (archivo, tipo) => cliente.funcion('leer-estado', { archivo, tipo }),

    /** Varias partes de un mismo documento (capturas, páginas) en una sola lectura. */
    leerJuntos: (archivos) => cliente.funcion('leer-estado', { archivos }),

    /** Categorías sugeridas por la IA (cuenta como una lectura). @returns { categorias, quedan } */
    sugerirCategorias: (items, categorias) =>
      cliente.funcion('leer-estado', { accion: 'categorizar', items, categorias }),

    /* Lotes de arreglos aplicados, para deshacerlos (sql/18_asistente_cambios.sql). */
    listarCambios: (tarjetaId) => cliente.seleccionar('asistente_cambios',
      { tarjeta_id: `eq.${tarjetaId}`, order: 'creado.desc' }),
    guardarCambios: async (fila) => (await cliente.insertar('asistente_cambios', fila))[0],
    borrarCambios: (id) => cliente.eliminar('asistente_cambios', { id: `eq.${id}` }),
  };
}
