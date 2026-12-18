/* Debajo de una lectura que cuadra: comparar con tus movimientos (paso 2) y
   proponer los arreglos (paso 3). Se ve qué pasaría con los marcados antes
   de aplicarlos, se pide confirmación, y lo aplicado se puede deshacer
   mientras la hoja siga abierta. Siempre con los datos de ESTE momento. */

import { emparejarEstado } from '../../calc/emparejar-estado.js';
import { proponerArreglos, comprobarArreglos } from '../../calc/arreglos-estado.js';
import { esTarjetaNueva, proponerAlta, comprobarAlta } from '../../calc/alta-desde-estado.js';
import { itemsParaCategorizar } from '../../calc/categorias-ia.js';
import { nombreCompleto } from '../../calc/categorias.js';
import { porConfirmarSinBanco } from '../../calc/arreglos-bandeja.js';
import { porConfirmarDe } from './por-confirmar.js';
import { hoyISO, formatearFecha } from '../../calc/fechas.js';
import { confirmar } from '../../ui/confirmar.js';
import { aviso, avisoError } from '../../ui/toast.js';
import { plural } from '../../ui/texto.js';
import { pintarComparacion } from './comparacion-vista.js';
import { pintarArreglos, pintarComprobacion, pintarAplicado, pintarAlta,
         pintarComprobacionAlta, pintarPorConfirmar } from './arreglos-vista.js';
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
    const categoria = valorDe(zona, `categoria_${a.id}`);
    return categoria === undefined ? a : { ...a, fila: { ...a.fila, categoria_id: categoria || null } };
  });

const sinCuentaDe = (marcados) => marcados.filter((a) => a.pideCuenta && !a.fila.cuenta_id).length;

/**
 * Repinta "qué pasaría" cada vez que se marca, desmarca o elige algo.
 * @param revisar (marcados, sinCuenta) => HTML de la comprobación
 */
function conectarCasillas(zona, arreglos, revisar) {
  const refrescar = () => {
    const marcados = marcadosDe(zona, arreglos);
    const sinCuenta = sinCuentaDe(marcados);
    zona.querySelector('[data-comprobacion]').innerHTML = revisar(marcados, sinCuenta);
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
  const resultado = await aplicarArreglos(ctx.contexto, entrada.tarjeta, marcados, entrada.compras, descripcion);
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

/** "Sugerir categorías con IA": llena los selectores de lo que no tiene categoría. */
function conectarSugerir(zona, arreglos, ctx, categorias) {
  const boton = zona.querySelector('[data-sugerir]');
  if (!boton) return;
  boton.addEventListener('click', async () => {
    const actuales = arreglos.map((a) => ({ ...a, fila: a.fila && { ...a.fila,
      categoria_id: valorDe(zona, `categoria_${a.id}`) || null } }));
    const items = itemsParaCategorizar(actuales);
    if (!items.length) return aviso('Todo ya tiene categoría.');
    boton.disabled = true;
    try {
      const { categorias: sugeridas, quedan } = await ctx.contexto.asistente.sugerirCategorias(items,
        categorias.map((c) => ({ id: c.id, nombre: nombreCompleto(c, categorias), tipo: c.tipo })));
      Object.entries(sugeridas).forEach(([id, categoria]) => {
        zona.querySelector(`[name="categoria_${id}"]`).value = categoria;
      });
      aviso(`${Object.keys(sugeridas).length} de ${items.length} con categoría. Te quedan ${quedan.hoy} lecturas hoy.`);
    } catch (e) {
      avisoError(e);
    } finally {
      boton.disabled = false;
    }
  });
}

function conectarAplicar(destino, zona, arreglos, ctx, entrada) {
  zona.querySelector('[data-aplicar]').addEventListener('click', () =>
    aplicar(zona, arreglos, ctx, entrada, () => comparar(destino, entrada.lectura, ctx).catch(avisoError))
      .catch(avisoError));
}

/* Una tarjeta sin nada en la app hasta el corte: empezarla con el estado de cuenta. */
function mostrarAlta(destino, entrada, ctx) {
  const propuesta = proponerAlta(entrada);
  destino.innerHTML = pintarAlta(propuesta, entrada.lectura.fecha_corte);
  const zona = destino.querySelector('[data-arreglos]');
  conectarCasillas(zona, propuesta.arreglos,
    (marcados) => pintarComprobacionAlta(comprobarAlta(marcados, entrada), marcados.length));
  conectarAplicar(destino, zona, propuesta.arreglos, ctx, entrada);
}

/** Compara y pinta comparación + arreglos en `destino`. */
async function comparar(destino, lectura, ctx) {
  const porConfirmar = await porConfirmarDe(ctx.contexto);
  const { movimientos, compras, categorias, cuentas = [], tarjetas = [] } = ctx.obtenerDatos();
  /* La tarjeta recién recargada: un alta le cambia el corte y el saldo inicial. */
  const tarjeta = tarjetas.find((t) => t.id === ctx.tarjeta.id) ?? ctx.tarjeta;
  const entrada = { lectura, tarjeta, movimientos, compras, categorias, hoy: hoyISO(), porConfirmar };
  destino.recomparar = () => comparar(destino, lectura, ctx).catch(avisoError);
  if (esTarjetaNueva(entrada)) return mostrarAlta(destino, entrada, ctx);
  const resultado = emparejarEstado(entrada);
  const propuesta = proponerArreglos(resultado, entrada);
  const enProceso = porConfirmarSinBanco(porConfirmar, propuesta.arreglos.flatMap((a) => a.bandejaIds ?? []), tarjeta);
  destino.innerHTML = pintarComparacion(resultado) + pintarArreglos(propuesta, cuentas, categorias)
    + pintarPorConfirmar(enProceso);
  const zona = destino.querySelector('[data-arreglos]');
  if (!zona || !propuesta.arreglos.length) return;
  conectarCasillas(zona, propuesta.arreglos, (marcados, sinCuenta) =>
    pintarComprobacion(comprobarArreglos(marcados, entrada), marcados.length, sinCuenta));
  conectarSugerir(zona, propuesta.arreglos, ctx, categorias);
  conectarAplicar(destino, zona, propuesta.arreglos, ctx, entrada);
}

/**
 * @param ctx { contexto, tarjeta, obtenerDatos: () => datos, alCambiar: () => Promise }
 */
export function conectarComparar(bloque, lectura, ctx) {
  bloque.insertAdjacentHTML('beforeend', BOTON);
  const boton = bloque.querySelector('[data-comparar]');
  boton.addEventListener('click', () => {
    boton.disabled = true;
    comparar(bloque.querySelector('[data-comparacion]'), lectura, ctx)
      .then(() => boton.remove(), (e) => { boton.disabled = false; avisoError(e); });
  });
}
