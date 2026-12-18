/* Lo que se hace con UNA tarjeta: editarla, sus compras a cuotas, pagarla,
   conciliarla. Recibe el estado de la pantalla (`s`): { contexto, datos,
   acciones, recargar }. No calcula dinero (calc/) ni pinta. */

import { abrirFormTarjeta } from './form.js';
import { abrirSheetPago } from './pagar.js';
import { abrirFormCompra } from './cuotas-form.js';
import { crearCompra, editarCompra, eliminarCompra } from './compras.js';
import { abrirTraslado, deshacerTraslado } from './minicuotas.js';
import { abrirConciliacion } from './conciliar.js';
import { abrirLecturaEstado } from './estado-cuenta.js';
import { abrirCambiosAsistente } from './cambios-asistente.js';
import { calcularTodo, deLaTarjeta, entradaDe } from './calculos.js';
import { efectoDeSaldoInicial } from '../../calc/desglose-tarjeta.js';
import { hoyISO } from '../../calc/fechas.js';
import { confirmar } from '../../ui/confirmar.js';
import { aviso } from '../../ui/toast.js';
import { plural } from '../../ui/texto.js';

/** Lo que haría el saldo inicial escrito en el formulario, con su día de corte. */
function simuladorDe(tarjeta, datos) {
  return (form) => efectoDeSaldoInicial({
    tarjeta: { ...tarjeta, dia_corte: Number(form.dia_corte),
               dia_limite_pago: Number(form.dia_limite_pago) },
    movimientos: datos.movimientos, compras: datos.compras,
  }, { monto: form.saldo_inicial, fecha: form.fecha_saldo_inicial }, hoyISO());
}

async function eliminarTarjeta(s, tarjeta) {
  const cuantos = deLaTarjeta(s.datos.movimientos, tarjeta.id).length;
  const ok = await confirmar({
    titulo: `¿Eliminar "${tarjeta.nombre}"?`,
    mensaje: cuantos
      ? `Se van a BORRAR también ${plural(cuantos, 'movimiento', 'movimientos')} de esta tarjeta, cargos y pagos incluidos. No se puede deshacer.`
      : 'No tiene movimientos asociados.',
  });
  if (!ok) return false;
  await s.contexto.tarjetas.eliminar(tarjeta.id);
  aviso('Tarjeta eliminada.');
  location.hash = '#/tarjetas';
  return true;
}

export function editarTarjeta(s, tarjeta) {
  const { tarjetas } = s.contexto;
  abrirFormTarjeta(tarjeta, s.datos.cuentas, {
    simular: simuladorDe(tarjeta, s.datos),
    alGuardar: async (fila) => {
      await (tarjeta.id ? tarjetas.actualizar(tarjeta.id, fila) : tarjetas.crear(fila));
      await s.recargar();
    },
    alEliminar: () => eliminarTarjeta(s, tarjeta),
  });
}

export async function abrirCompra(s, tarjeta, compra) {
  if (compra.tipo === 'minicuotas') {
    if (await deshacerTraslado(s.contexto, compra)) await s.recargar();
    return;
  }
  abrirFormCompra(compra, s.datos, {
    tarjeta,
    alGuardar: async (d) => {
      await (compra.id ? editarCompra(s.contexto, tarjeta, compra, d)
                       : crearCompra(s.contexto, tarjeta, d));
      await s.recargar();
    },
    alEliminar: async () => {
      if (!await eliminarCompra(s.contexto, compra)) return false;
      await s.recargar();
      return true;
    },
  });
}

/* Desde su menú ⋯, o "Pagar" y "Compra a cuotas" en la lista. */
export function actuar(s, accion, tarjeta) {
  const { contexto, recargar } = s;
  if (accion === 'conciliar') {
    return abrirConciliacion(() => entradaDe(s.datos, tarjeta.id), s.acciones);
  }
  if (accion === 'editar') return editarTarjeta(s, tarjeta);
  if (accion === 'cuotas') return abrirCompra(s, tarjeta, {});
  if (accion === 'minicuotas') return abrirTraslado(contexto, tarjeta, s.datos, recargar);
  if (accion === 'estado') return abrirLecturaEstado(contexto, tarjeta, () => s.datos, recargar);
  if (accion === 'cambios') return abrirCambiosAsistente(contexto, tarjeta, recargar);
  const { deuda } = calcularTodo(tarjeta, s.datos.movimientos, s.datos.compras);
  return abrirSheetPago(tarjeta, deuda, s.datos, async (fila) => {
    await contexto.movimientos.crear(fila);
    aviso('Pago registrado.');
    await recargar();
  });
}
