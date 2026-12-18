/* Bottom sheet de crear/editar categoría o subcategoría. Una categoría
   pertenece a UN tipo de movimiento; una subcategoría va dentro de una
   principal y toma su tipo (la base lo pone, ver sql/19_subcategorias.sql),
   así que con "Dentro de" elegido el campo de tipo se esconde. */

import { abrirSheetFormulario } from '../../ui/sheet-formulario.js';
import { campoTexto, campoSelect, campoInterruptor,
         selectorIcono, conectarSelectorIcono } from '../../ui/campos.js';
import { iconosDeCategoria } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';

export const TIPOS = [
  ['ingreso',       'Ingreso'],
  ['egreso',        'Egreso'],
  ['transferencia', 'Transferencia'],
];
const ETIQUETA_TIPO = Object.fromEntries(TIPOS);

/* Una que ya tiene subs no puede ir dentro de otra: un solo nivel. */
function campoPadre(categoria, madres, tieneSubs) {
  if (tieneSubs) return '';
  const opciones = madres.filter((m) => m.id !== categoria.id)
    .map((m) => [m.id, `${m.nombre} (${ETIQUETA_TIPO[m.tipo]})`]);
  return campoSelect({ nombre: 'padre_id', etiqueta: 'Dentro de', valor: categoria.padre_id ?? '',
                       opciones: [['', 'Ninguna: es una categoría principal'], ...opciones] });
}

/* Al crear, el tipo y la categoría ya vienen elegidos (la pestaña o el + de
   la categoría): se dicen, no se preguntan. Al editar sí se pueden cambiar. */
function contexto(categoria, madre) {
  const tipo = ETIQUETA_TIPO[madre?.tipo ?? categoria.tipo].toLowerCase();
  const texto = madre ? `Dentro de <strong>${escapar(madre.nombre)}</strong> · ${tipo}`
                      : `Categoría de ${tipo}`;
  return `<p class="tenue" style="margin:0 0 12px">${texto}</p>`;
}

function campos(categoria, madres, tieneSubs) {
  if (!categoria.id) {
    const madre = madres.find((m) => m.id === categoria.padre_id);
    return `
      ${contexto(categoria, madre)}
      ${campoTexto({ nombre: 'nombre', etiqueta: 'Nombre', valor: '' })}
      ${selectorIcono({ nombre: 'icono', valor: categoria.icono ?? 'tag', nombres: iconosDeCategoria() })}`;
  }
  return `
    ${campoTexto({ nombre: 'nombre', etiqueta: 'Nombre', valor: categoria.nombre ?? '' })}
    ${campoPadre(categoria, madres, tieneSubs)}
    <div data-tipo>
      ${campoSelect({ nombre: 'tipo', etiqueta: 'Tipo de movimiento',
                      valor: categoria.tipo ?? 'egreso', opciones: TIPOS })}
    </div>
    ${selectorIcono({ nombre: 'icono', valor: categoria.icono ?? 'tag',
                      nombres: iconosDeCategoria() })}
    ${campoInterruptor({
      nombre: 'archivada', etiqueta: 'Archivada', activo: Boolean(categoria.archivada),
      ayuda: 'Deja de ofrecerse al registrar, sin tocar los movimientos que ya la usan.',
    })}`;
}

/* El tipo solo se elige para una principal; una sub hereda el de su madre. */
function conectarPadre(hoja) {
  const padre = hoja.querySelector('[name="padre_id"]');
  const tipo = hoja.querySelector('[data-tipo]');
  if (!padre) return;
  const alternar = () => { tipo.hidden = Boolean(padre.value); };
  padre.addEventListener('change', alternar);
  alternar();
}

function titulo(categoria) {
  if (categoria.id) return categoria.padre_id ? 'Editar subcategoría' : 'Editar categoría';
  return categoria.padre_id ? 'Nueva subcategoría' : 'Nueva categoría';
}

/** Al crear lo fija quien abrió el formulario; al editar, lo que se eligió. */
function ubicacion(categoria, datos, madres) {
  const padreId = categoria.id ? datos.padre_id : categoria.padre_id;
  const madre = madres.find((m) => m.id === padreId);
  if (!categoria.id && categoria.padre_id && !madre) throw new Error('No encuentro la categoría principal.');
  return { padre_id: madre?.id ?? null, tipo: madre?.tipo ?? (categoria.id ? datos.tipo : categoria.tipo) };
}

/**
 * @param madres    las categorías principales, para "Dentro de"
 * @param tieneSubs si esta categoría ya tiene subcategorías
 */
export function abrirFormCategoria(categoria, { madres = [], tieneSubs = false,
                                                alGuardar, alEliminar }) {
  abrirSheetFormulario({
    titulo: titulo(categoria),
    id: 'form-categoria',
    cuerpo: campos(categoria, madres, tieneSubs),
    textoGuardar: categoria.id ? 'Guardar' : 'Crear',
    textoBorrar: categoria.id ? 'Eliminar' : '',
    alEliminar: categoria.id ? alEliminar : null,
    alPintar: (hoja) => { conectarSelectorIcono(hoja); conectarPadre(hoja); },
    alGuardar: (datos) => {
      if (!datos.nombre.trim()) throw new Error('Ponle un nombre.');
      return alGuardar({
        nombre: datos.nombre.trim(),
        ...ubicacion(categoria, datos, madres),
        icono: datos.icono || 'tag',
        ...(categoria.id ? { archivada: Boolean(datos.archivada) } : {}),
      });
    },
  });
}
