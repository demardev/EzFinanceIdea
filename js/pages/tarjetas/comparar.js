/* Debajo de una lectura que cuadra: comparar con tus movimientos (paso 2) y
   proponer los arreglos (paso 3). Se ve qué pasaría con los marcados antes
   de aplicarlos, se pide confirmación, y lo aplicado se puede deshacer
   mientras la hoja siga abierta. Siempre con los datos de ESTE momento. */

import { emparejarEstado } from '../../calc/emparejar-estado.js';
import { proponerArreglos, comprobarArreglos } from '../../calc/arreglos-estado.js';
import { hoyISO, formatearFecha } from '../../calc/fechas.js';
import { confirmar } from '../../ui/confirmar.js';
import { avisoError } from '../../ui/toast.js';
import { plural } from '../../ui/texto.js';
import { pintarComparacion } from './comparacion-vista.js';
import { pintarArreglos, pintarComprobacion, pintarAplicado } from './arreglos-vista.js';
import { aplicarArreglos } from './arreglos.js';

const BOTON = `
  <button type="button" class="btn btn-bloque" data-comparar style="margin-top:12px">
    Comparar con mis movimientos</button>
  <div data-comparacion class="pila" style="margin-top:12px"></div>`;

/** "estado de cuenta del 09/nov/2026" o "movimientos recientes del 29/nov/2026", para el lote. */
const documentoDe = (lectura) => (lectura.tipo === 'recientes'
  ? `movimientos recientes del ${formatearFecha(hoyISO())}`
  : `estado de cuenta del ${formatearFecha(lectura.fecha_corte)}`);

const valorDe = (zona, nombre) => zona.querySelector(`[name="${nombre}"]`)?.value;

/** Los marcados, con lo elegido en sus selectores: la cuenta de un pago, el plazo de un traslado. */
const marcadosDe = (zona, arreglos) => arreglos
  .filter((a) => zona.querySelector(`[name="arreglo_${a.id}"]`)?.checked)
  .map((a) => {
    if (a.pideCuenta) return { ...a, fila: { ...a.fila, cuenta_id: valorDe(zona, `cuenta_${a.id}`) || null } };
    if (a.pidePlazo) {
      return { ...a, traslado: { ...a.traslado, num_cuotas: Number(valorDe(zona, `plazo_${a.id}`)) } };
    }
    return a;
  });

const sinCuentaDe = (marcados) => marcados.filter((a) => a.pideCuenta && !a.fila.cuenta_id).length;

/** Repinta "qué pasaría" cada vez que se marca, desmarca o elige una cuenta. */
function conectarCasillas(zona, arreglos, entrada) {
  const refrescar = () => {
    const marcados = marcadosDe(zona, arreglos);
    const sinCuenta = sinCuentaDe(marcados);
    zona.querySelector('[data-comprobacion]').innerHTML =
      pintarComprobacion(comprobarArreglos(marcados, entrada), marcados.length, sinCuenta);
    zona.querySelector('[data-aplicar]').disabled = !marcados.length || sinCuenta > 0;
  };
  zona.querySelector('[data-arreglos-form]').addEventListener('change', (evento) => {
    /* Elegir la cuenta de un pago es querer registrarlo: se marca solo. */
    const id = evento.target.name?.startsWith('cuenta_') && evento.target.name.slice('cuenta_'.length);
    if (id && evento.target.value) zona.querySelector(`[name="arreglo_${id}"]`).checked = true;
    refrescar();
  });
  refrescar();
}

async function aplicar(zona, arreglos, ctx, entrada, volver) {
  const marcados = marcadosDe(zona, arreglos);
  const ok = await confirmar({
    titulo: `¿Aplicar ${plural(marcados.length, 'arreglo', 'arreglos')}?`,
    mensaje: 'Se guardan en tus movimientos y compras a cuotas. Podrás deshacerlos aquí o después, '
      + 'desde "Arreglos del asistente" en el menú de la tarjeta.',
    textoOk: 'Aplicar', peligro: false,
  });
  if (!ok) return;
  const descripcion = `${plural(marcados.length, 'arreglo', 'arreglos')} · ${documentoDe(entrada.lectura)}`;
  const resultado = await aplicarArreglos(ctx.contexto, ctx.tarjeta, marcados, entrada.compras, descripcion);
  await ctx.alCambiar();
  ctx.alAplicar?.(zona.closest('[data-comparacion]'));
  zona.innerHTML = pintarAplicado(resultado);
  zona.querySelector('[data-deshacer]').addEventListener('click', async (evento) => {
    evento.target.disabled = true;
    try {
      await resultado.deshacer();
      await ctx.alCambiar();
      ctx.alAplicar?.(zona.closest('[data-comparacion]'));
      volver();
    } catch (e) {
      avisoError(e);
    }
  });
}

/** Compara y pinta comparación + arreglos en `destino`. */
function comparar(destino, lectura, ctx) {
  const { movimientos, compras, categorias, cuentas = [] } = ctx.obtenerDatos();
  const entrada = { lectura, tarjeta: ctx.tarjeta, movimientos, compras, categorias, hoy: hoyISO() };
  const resultado = emparejarEstado(entrada);
  const propuesta = proponerArreglos(resultado, entrada);
  destino.recomparar = () => comparar(destino, lectura, ctx);
  destino.innerHTML = pintarComparacion(resultado) + pintarArreglos(propuesta, cuentas);
  const zona = destino.querySelector('[data-arreglos]');
  if (!zona || !propuesta.arreglos.length) return;
  conectarCasillas(zona, propuesta.arreglos, entrada);
  zona.querySelector('[data-aplicar]').addEventListener('click', () =>
    aplicar(zona, propuesta.arreglos, ctx, entrada, () => comparar(destino, lectura, ctx))
      .catch(avisoError));
}

/**
 * @param ctx { contexto, tarjeta, obtenerDatos: () => datos, alCambiar: () => Promise }
 */
export function conectarComparar(bloque, lectura, ctx) {
  bloque.insertAdjacentHTML('beforeend', BOTON);
  const boton = bloque.querySelector('[data-comparar]');
  boton.addEventListener('click', () => {
    comparar(bloque.querySelector('[data-comparacion]'), lectura, ctx);
    boton.remove();
  });
}
