/* Bottom sheet de crear/editar categoría o subcategoría.

   El tipo de movimiento y la categoría principal NO se eligen aquí: los fija
   quien abre el formulario (la pestaña de tipo, o el + de una categoría) y no
   cambian después. El formulario solo los dice. Una subcategoría toma el tipo
   de su madre (la base también lo exige, ver sql/19_subcategorias.sql). */

import { abrirSheetFormulario } from '../../ui/sheet-formulario.js';
import { campoTexto, campoInterruptor, selectorIcono, conectarSelectorIcono } from '../../ui/campos.js';
import { iconosDeCategoria } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';

export const TIPOS = [
  ['ingreso',       'Ingreso'],
  ['egreso',        'Egreso'],
  ['transferencia', 'Transferencia'],
];
const ETIQUETA_TIPO = Object.fromEntries(TIPOS);

function contexto(categoria, madre) {
  const tipo = ETIQUETA_TIPO[madre?.tipo ?? categoria.tipo].toLowerCase();
  const texto = madre ? `Dentro de <strong>${escapar(madre.nombre)}</strong> · ${tipo}`
                      : `Categoría de ${tipo}`;
  return `<p class="tenue" style="margin:0 0 12px">${texto}</p>`;
}

function campos(categoria, madre) {
  return `
    ${contexto(categoria, madre)}
    ${campoTexto({ nombre: 'nombre', etiqueta: 'Nombre', valor: categoria.nombre ?? '' })}
    ${selectorIcono({ nombre: 'icono', valor: categoria.icono ?? 'tag', nombres: iconosDeCategoria() })}
    ${categoria.id ? campoInterruptor({
      nombre: 'archivada', etiqueta: 'Archivada', activo: Boolean(categoria.archivada),
      ayuda: 'Deja de ofrecerse al registrar, sin tocar los movimientos que ya la usan.',
    }) : ''}`;
}

function titulo(categoria) {
  const sub = Boolean(categoria.padre_id);
  if (categoria.id) return sub ? 'Editar subcategoría' : 'Editar categoría';
  return sub ? 'Nueva subcategoría' : 'Nueva categoría';
}

/**
 * @param categoria la que se edita, o para crear: { tipo } o { padre_id, icono }
 * @param madres    las categorías principales, para saber la de una sub
 */
export function abrirFormCategoria(categoria, { madres = [], alGuardar, alEliminar }) {
  const madre = madres.find((m) => m.id === categoria.padre_id);
  if (categoria.padre_id && !madre) throw new Error('No encuentro la categoría principal.');
  abrirSheetFormulario({
    titulo: titulo(categoria),
    id: 'form-categoria',
    cuerpo: campos(categoria, madre),
    textoGuardar: categoria.id ? 'Guardar' : 'Crear',
    textoBorrar: categoria.id ? 'Eliminar' : '',
    alEliminar: categoria.id ? alEliminar : null,
    alPintar: (hoja) => conectarSelectorIcono(hoja),
    alGuardar: (datos) => {
      if (!datos.nombre.trim()) throw new Error('Ponle un nombre.');
      return alGuardar({
        nombre: datos.nombre.trim(),
        icono: datos.icono || 'tag',
        ...(categoria.id ? { archivada: Boolean(datos.archivada) }
          : { padre_id: madre?.id ?? null, tipo: madre?.tipo ?? categoria.tipo }),
      });
    },
  });
}
