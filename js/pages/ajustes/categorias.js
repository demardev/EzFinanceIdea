/* CRUD de categorías y subcategorías, agrupadas por tipo de movimiento. Cada
   subcategoría va debajo de su categoría principal.
   Al eliminar una en uso, los movimientos se quedan sin categoría (set null),
   no se borran: el diálogo dice cuántos quedan afectados. Al eliminar una
   principal se van también sus subcategorías. */

import { filaEditable, envolverLista, estadoVacio } from '../../ui/lista.js';
import { confirmar } from '../../ui/confirmar.js';
import { aviso, avisoError } from '../../ui/toast.js';
import { plural } from '../../ui/texto.js';
import { icono } from '../../iconos/render.js';
import { ordenarConSubs, familiaDe } from '../../calc/categorias.js';
import { abrirFormCategoria, TIPOS } from './categorias-form.js';
import { mover } from './orden.js';
import { conectarDeslizar, cerrarDeslizada } from '../../ui/deslizar.js';
import { filaPrincipal, filaSub } from './categorias-vista.js';
import { pastillas, conectarPastillas } from '../../ui/pastillas.js';

/* El tipo que estabas viendo, para volver a él al regresar a la pantalla. */
let tipoElegido = 'egreso';

function subtitulo(c, lista) {
  const subs = lista.filter((x) => x.padre_id === c.id).length;
  const madre = lista.find((x) => x.id === c.padre_id);
  return [madre ? `↳ dentro de ${madre.nombre}` : '',
          subs ? plural(subs, 'subcategoría', 'subcategorías') : '',
          c.archivada ? 'Archivada' : ''].filter(Boolean).join(' · ');
}

/* Al reordenar se ven todas, con flechas; si no, cada principal con sus
   botones y sus subs solo si está desplegada. */
function filas(delTipo, { lista, modoOrden, abiertas }) {
  if (modoOrden) {
    return delTipo.map((c) => filaEditable({ id: c.id, nombre: c.nombre, sub: subtitulo(c, lista),
                                             iconoNombre: c.icono, modoOrden }));
  }
  return delTipo.filter((c) => !c.padre_id).flatMap((c) => {
    const subs = delTipo.filter((x) => x.padre_id === c.id);
    const abierta = abiertas.has(c.id);
    return [filaPrincipal(c, subs, abierta), ...(abierta ? subs.map(filaSub) : [])];
  });
}

function grupo(delTipo, estado) {
  return `
    <div>
      ${delTipo.length ? envolverLista(filas(delTipo, estado))
        : `<p class="tenue-2" style="padding:4px 2px">Ninguna todavía.</p>`}
    </div>`;
}

function pintar(contenedor, estado) {
  const { lista, modoOrden, tipo } = estado;
  const etiqueta = TIPOS.find(([clave]) => clave === tipo)[1];
  contenedor.innerHTML = `
    <div class="pila">
      ${pastillas({ opciones: TIPOS, valor: tipo })}
      <button class="btn btn-primario btn-bloque" id="btn-nueva" type="button">
        ${icono('plus', 18)} Nueva categoría de ${etiqueta.toLowerCase()}
      </button>
      <div class="seccion-barra">
        <span class="seccion-titulo" style="margin:0">${resumen(agrupar(lista)[tipo])}</span>
        <button class="enlace-accion ${modoOrden ? 'activo' : ''}" id="btn-orden" type="button">
          ${modoOrden ? 'Listo' : 'Reordenar'}
        </button>
      </div>
      ${lista.length ? grupo(agrupar(lista)[tipo], estado)
        : estadoVacio({ titulo: 'No tienes categorías.', sub: 'Crea la primera arriba.' })}
    </div>`;
  conectarDeslizar(contenedor);
}

function agrupar(lista) {
  const porTipo = { ingreso: [], egreso: [], transferencia: [] };
  ordenarConSubs(lista).forEach((c) => porTipo[c.tipo]?.push(c));
  return porTipo;
}

/* Cuántas hay del tipo elegido; el tipo ya lo dice la pestaña. */
function resumen(delTipo) {
  const subs = delTipo.filter((c) => c.padre_id).length;
  return [plural(delTipo.length - subs, 'categoría', 'categorías'),
          subs ? plural(subs, 'subcategoría', 'subcategorías') : ''].filter(Boolean).join(' · ');
}

function alternar(conjunto, id) {
  if (!conjunto.delete(id)) conjunto.add(id);
}

/* Se reordena entre hermanas: principales con principales, subs dentro de su madre. */
function hermanas(lista, actual) {
  return lista.filter((c) => c.tipo === actual.tipo && (c.padre_id ?? null) === (actual.padre_id ?? null));
}

async function borrar(categoria, lista, { categorias, movimientos }) {
  const familia = [...familiaDe(categoria.id, lista)];
  const subs = familia.length - 1;
  const cuantos = await movimientos.contarPorCategoria(familia);
  const nota = [
    subs ? `Se eliminan también sus ${plural(subs, 'subcategoría', 'subcategorías')}.` : '',
    cuantos ? `${plural(cuantos, 'movimiento', 'movimientos')} se quedarán sin categoría. No se borra ninguno.`
      : 'No hay movimientos usándola.',
  ].filter(Boolean).join(' ');
  const ok = await confirmar({
    titulo: `¿Eliminar "${categoria.nombre}"?`,
    mensaje: `${nota} Si prefieres conservarla en el historial, edítala y márcala como archivada.`,
  });
  if (!ok) return false;
  await categorias.eliminar(categoria.id);
  aviso(categoria.padre_id ? 'Subcategoría eliminada.' : 'Categoría eliminada.');
  return true;
}

/* El estado de la pantalla: la lista, el modo y cómo recargar. */
function abrirEdicion(categoria, estado, contexto) {
  const { lista } = estado;
  abrirFormCategoria(categoria, {
    madres: lista.filter((c) => !c.padre_id),
    alGuardar: async (datos) => {
      const { categorias } = contexto;
      await (categoria.id ? categorias.actualizar(categoria.id, datos) : categorias.crear(datos));
      if (datos.padre_id) estado.abiertas.add(datos.padre_id);   // que se vea dónde quedó
      await estado.recargar();
    },
    alEliminar: async () => {
      if (!await borrar(categoria, lista, contexto)) return false;
      await estado.recargar();
      return true;
    },
  });
}

async function alTocar(objetivo, estado, contexto) {
  const { lista } = estado;
  if (objetivo.dataset.borrar) {
    cerrarDeslizada();
    const categoria = lista.find((c) => c.id === objetivo.dataset.borrar);
    if (await borrar(categoria, lista, contexto)) await estado.recargar();
    return;
  }
  if (objetivo.id === 'btn-orden') { estado.modoOrden = !estado.modoOrden; estado.repintar(); return; }
  if (objetivo.id === 'btn-nueva') { abrirEdicion({ tipo: estado.tipo }, estado, contexto); return; }
  if (objetivo.dataset.agregarSub) {
    const madre = lista.find((c) => c.id === objetivo.dataset.agregarSub);
    abrirEdicion({ padre_id: madre.id, icono: madre.icono }, estado, contexto);
    return;
  }
  if (objetivo.dataset.desplegar) { alternar(estado.abiertas, objetivo.dataset.desplegar); estado.repintar(); return; }
  if (objetivo.dataset.mover) {
    const actual = lista.find((c) => c.id === objetivo.dataset.id);
    await mover(contexto.categorias, hermanas(lista, actual), actual.id, objetivo.dataset.mover);
    await estado.recargar();
    return;
  }
  abrirEdicion(lista.find((c) => c.id === objetivo.dataset.editar), estado, contexto);
}

export async function montarCategorias(contenedor, contexto) {
  const estado = {
    lista: [],
    modoOrden: false,
    abiertas: new Set(),
    tipo: tipoElegido,
    repintar: () => pintar(contenedor, estado),
    async recargar() {
      contenedor.innerHTML = '<p class="tenue">Cargando…</p>';
      estado.lista = await contexto.categorias.listar();   // incluye archivadas: aquí se administran
      estado.repintar();
    },
  };

  conectarPastillas(contenedor, (tipo) => {
    tipoElegido = tipo;
    Object.assign(estado, { tipo, modoOrden: false });
    estado.repintar();
  });

  contenedor.addEventListener('click', async (evento) => {
    const objetivo = evento.target.closest(
      '[data-editar], [data-borrar], [data-mover], [data-agregar-sub], [data-desplegar], #btn-nueva, #btn-orden');
    if (!objetivo) return;
    try { await alTocar(objetivo, estado, contexto); } catch (e) { avisoError(e); }
  });

  await estado.recargar();
}
