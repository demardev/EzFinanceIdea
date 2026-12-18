/* Filas de la pantalla de categorías. Pintan, no deciden nada.

   Una categoría principal lleva a la derecha dos botones con icono: agregar
   una subcategoría y desplegar las que tiene. Cada subcategoría desplegada
   trae sus propios botones, discretos, de editar y eliminar. */

import { icono } from '../../iconos/render.js';
import { escapar, plural } from '../../ui/texto.js';
import { accionBorrar } from '../../ui/lista.js';

function botonIcono({ dato, id, nombreIcono, etiqueta, extra = '' }) {
  return `<button class="icono-btn" type="button" data-${dato}="${id}"
                  aria-label="${escapar(etiqueta)}" ${extra}>${icono(nombreIcono, 18)}</button>`;
}

function subtitulo(categoria, cuantas) {
  return [cuantas ? plural(cuantas, 'subcategoría', 'subcategorías') : '',
          categoria.archivada ? 'Archivada' : ''].filter(Boolean).join(' · ');
}

/** La fila de una principal, deslizable para eliminar como el resto. */
export function filaPrincipal(categoria, subs, abierta) {
  const { id, nombre } = categoria;
  const sub = subtitulo(categoria, subs.length);
  const desplegar = subs.length ? botonIcono({
    dato: 'desplegar', id, nombreIcono: abierta ? 'arriba' : 'abajo',
    etiqueta: `${abierta ? 'Ocultar' : 'Ver'} subcategorías de ${nombre}`,
    extra: `aria-expanded="${abierta}"`,
  }) : '';
  const fila = `
    <div class="lista-fila" data-desliza>
      <button type="button" class="fila-cuerpo" data-editar="${id}">
        <span class="icono-caja">${icono(categoria.icono, 18)}</span>
        <span class="crece truncar">
          <span class="titulo">${escapar(nombre)}</span>
          ${sub ? `<br><span class="sub">${escapar(sub)}</span>` : ''}
        </span>
      </button>
      <span class="fila-acciones">
        ${botonIcono({ dato: 'agregar-sub', id, nombreIcono: 'plus',
                       etiqueta: `Agregar subcategoría a ${nombre}` })}
        ${desplegar}
      </span>
    </div>`;
  return `<div class="fila-deslizable">${accionBorrar(id)}${fila}</div>`;
}

/** Una subcategoría desplegada, con editar y eliminar a la vista. */
export function filaSub(sub) {
  return `
    <div class="lista-fila fila-sub">
      <button type="button" class="fila-cuerpo" data-editar="${sub.id}">
        <span class="icono-caja">${icono(sub.icono, 15)}</span>
        <span class="crece truncar">
          <span class="titulo">${escapar(sub.nombre)}</span>
          ${sub.archivada ? '<br><span class="sub">Archivada</span>' : ''}
        </span>
      </button>
      <span class="fila-acciones sutil">
        ${botonIcono({ dato: 'editar', id: sub.id, nombreIcono: 'lapiz', etiqueta: `Editar ${sub.nombre}` })}
        ${botonIcono({ dato: 'borrar', id: sub.id, nombreIcono: 'basura', etiqueta: `Eliminar ${sub.nombre}` })}
      </span>
    </div>`;
}
