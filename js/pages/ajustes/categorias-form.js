/* Bottom sheet de crear/editar categoría o subcategoría. Una categoría
   pertenece a UN tipo de movimiento; una subcategoría va dentro de una
   principal y toma su tipo (la base lo pone, ver sql/19_subcategorias.sql),
   así que con "Dentro de" elegido el campo de tipo se esconde. */

import { abrirSheetFormulario } from '../../ui/sheet-formulario.js';
import { campoTexto, campoSelect, campoInterruptor,
         selectorIcono, conectarSelectorIcono } from '../../ui/campos.js';
import { iconosDeCategoria } from '../../iconos/render.js';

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

function campos(categoria, madres, tieneSubs) {
  return `
    ${campoTexto({ nombre: 'nombre', etiqueta: 'Nombre', valor: categoria.nombre ?? '' })}
    ${campoPadre(categoria, madres, tieneSubs)}
    <div data-tipo>
      ${campoSelect({ nombre: 'tipo', etiqueta: 'Tipo de movimiento',
                      valor: categoria.tipo ?? 'egreso', opciones: TIPOS })}
    </div>
    ${selectorIcono({ nombre: 'icono', valor: categoria.icono ?? 'tag',
                      nombres: iconosDeCategoria() })}
    ${categoria.id ? campoInterruptor({
      nombre: 'archivada', etiqueta: 'Archivada', activo: Boolean(categoria.archivada),
      ayuda: 'Deja de ofrecerse al registrar, sin tocar los movimientos que ya la usan.',
    }) : ''}`;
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
  return categoria.padre_id !== undefined ? 'Nueva subcategoría' : 'Nueva categoría';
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
      const madre = madres.find((m) => m.id === datos.padre_id);
      if (!categoria.id && categoria.padre_id !== undefined && !madre) {
        throw new Error('Elige dentro de qué categoría va.');
      }
      return alGuardar({
        nombre: datos.nombre.trim(),
        padre_id: madre?.id ?? null,
        tipo: madre?.tipo ?? datos.tipo,
        icono: datos.icono || 'tag',
        ...(categoria.id ? { archivada: Boolean(datos.archivada) } : {}),
      });
    },
  });
}
