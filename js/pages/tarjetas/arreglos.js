/* Aplicar los arreglos del asistente (calc/arreglos-estado.js) a tus datos,
   y deshacerlos. Cada arreglo usa lo que ya existe —crear o actualizar un
   movimiento, editarCompra() para mover las cuotas, crearCompra() o
   crearTraslado()— y devuelve cómo volver atrás COMO DATOS (una "reversa"),
   que se guardan en la base con el lote (sql/18_asistente_cambios.sql): así se
   puede deshacer también después de cerrar la hoja. Si uno falla, se para: lo
   aplicado hasta ahí queda guardado y se puede deshacer. */

import { editarCompra, crearCompra } from './compras.js';
import { crearTraslado } from './minicuotas.js';

const cuotasDe = async ({ movimientos }, compraId) =>
  (await movimientos.listarDeCompra(compraId)).filter((m) => m.cuota_num > 0);

/* Deshacer no puede volver a regenerar: sin primera cuota, editarCompra()
   usaría la regla de la tarjeta, que puede no ser la que tenían. Se guarda
   una copia de las cuotas y se restauran tal cual. */
async function moverCuotas(contexto, tarjeta, arreglo, compra) {
  const cuotas = (await cuotasDe(contexto, compra.id))
    .map(({ id: _i, created_at: _c, user_id: _u, ...resto }) => resto);
  await editarCompra(contexto, tarjeta, compra, arreglo.cambios);
  return { op: 'restaurar_cuotas', compra_id: compra.id, compra: arreglo.antes, cuotas };
}

/** Aplica UNO y devuelve su reversa. */
async function aplicarUno(contexto, tarjeta, arreglo, compras) {
  const { movimientos } = contexto;
  if (arreglo.tipo === 'configurar_tarjeta') {
    await contexto.tarjetas.actualizar(tarjeta.id, arreglo.cambios);
    return { op: 'actualizar_tarjeta', id: tarjeta.id, cambios: arreglo.antes };
  }
  if (arreglo.fila) {
    const creado = await movimientos.crear(arreglo.fila);
    /* Confirmado desde Por confirmar: sale de la bandeja, como al confirmarlo en el Resumen. */
    for (const id of arreglo.bandejaIds ?? []) await contexto.bandeja.eliminar(id);
    return { op: 'eliminar_mov', id: creado.id };
  }
  if (arreglo.movimientoId) {
    await movimientos.actualizar(arreglo.movimientoId, arreglo.cambios);
    return { op: 'actualizar_mov', id: arreglo.movimientoId, cambios: arreglo.antes };
  }
  if (arreglo.compra || arreglo.traslado) {
    /* Borrar la compra se lleva sus cuotas en cascada, y las compras originales
       de un traslado vuelven a ser normales. */
    const { tarjeta_id: _t, ...datos } = arreglo.compra ?? arreglo.traslado;
    const creada = arreglo.compra
      ? await crearCompra(contexto, tarjeta, datos)
      : await crearTraslado(contexto, tarjeta, datos, arreglo.ids);
    return { op: 'eliminar_compra', id: creada.id };
  }
  return moverCuotas(contexto, tarjeta, arreglo, compras.find((c) => c.id === arreglo.compraId));
}

const REVERSAS = {
  eliminar_mov: ({ movimientos }, r) => movimientos.eliminar(r.id),
  actualizar_mov: ({ movimientos }, r) => movimientos.actualizar(r.id, r.cambios),
  eliminar_compra: ({ compras }, r) => compras.eliminar(r.id),
  actualizar_tarjeta: ({ tarjetas }, r) => tarjetas.actualizar(r.id, r.cambios),
  restaurar_cuotas: async (contexto, r) => {
    await contexto.compras.actualizar(r.compra_id, r.compra);
    const ahora = await cuotasDe(contexto, r.compra_id);
    await Promise.all(ahora.map((m) => contexto.movimientos.eliminar(m.id)));
    await contexto.movimientos.crearVarios(r.cuotas);
  },
};

/** Revierte un lote, del último paso al primero. */
export async function ejecutarReversas(contexto, reversas) {
  for (const reversa of [...reversas].reverse()) await REVERSAS[reversa.op](contexto, reversa);
}

/**
 * Aplica y guarda el lote para poder deshacerlo después.
 * @returns { aplicados, error, deshacer } — `deshacer()` revierte y borra el lote.
 */
export async function aplicarArreglos(contexto, tarjeta, arreglos, compras, descripcion) {
  const reversas = [];
  let error = null;
  for (const arreglo of arreglos) {
    try {
      reversas.push(await aplicarUno(contexto, tarjeta, arreglo, compras));
    } catch (e) {
      error = e;
      break;
    }
  }
  const lote = reversas.length
    ? await contexto.asistente.guardarCambios({ tarjeta_id: tarjeta.id, descripcion, reversas })
    : null;
  const deshacer = async () => {
    await ejecutarReversas(contexto, reversas);
    if (lote) await contexto.asistente.borrarCambios(lote.id);
  };
  return { aplicados: reversas.length, error, deshacer };
}
