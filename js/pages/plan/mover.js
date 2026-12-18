/* "Por mover": registrar la transferencia que el plan sugiere. Abre el mismo
   formulario de siempre ya lleno (monto, de qué cuenta a cuál, hoy), para
   cambiar lo que haga falta antes de guardarla. */

import { abrirRegistro } from '../../movimientos/registrar.js';
import { formatearFecha, hoyISO } from '../../calc/fechas.js';

/* La categoría que traen todas las cuentas nuevas; si ya no existe, se elige a mano. */
const CATEGORIA = 'entre cuentas';

function borrador(boton, categorias) {
  const { desde, hacia, monto, antesDe } = boton.dataset;
  const categoria = categorias.find((c) => c.tipo === 'transferencia' && !c.padre_id
    && c.nombre.trim().toLowerCase() === CATEGORIA);
  return {
    tipo: 'transferencia',
    monto: Number(monto),
    fecha: hoyISO(),
    descripcion: `Para los pagos del ${formatearFecha(antesDe)}`,
    categoria_id: categoria?.id ?? '',
    cuenta_id: desde,
    destino: `cuenta:${hacia}`,
  };
}

/** @param alCambiar se llama al guardarla: el plan se vuelve a calcular. */
export async function registrarMovimientoSugerido(boton, contexto, alCambiar) {
  const [cuentas, tarjetas, categorias] = await Promise.all([
    contexto.cuentas.listarActivas(), contexto.tarjetas.listarActivas(), contexto.categorias.listarActivas(),
  ]);
  await abrirRegistro(contexto, borrador(boton, categorias), alCambiar, { cuentas, tarjetas, categorias });
}
