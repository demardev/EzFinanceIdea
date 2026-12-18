/* Los gastos fijos del plan que van a esta tarjeta y aún no registras.
   Recibe la lista ya calculada (calc/fijos-tarjeta.js): aquí solo se pinta.
   Tocar uno abre el formulario con todo puesto, igual que en el Resumen. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';

function cuando(dias) {
  if (dias === 0) return 'hoy';
  if (dias < 0) return dias === -1 ? 'hace 1 día' : `hace ${-dias} días`;
  return dias === 1 ? 'mañana' : `en ${dias} días`;
}

function fila(p, indice) {
  return `
    <div class="mov">
      <span class="mov-icono">${icono('repeat', 18)}</span>
      <span class="mov-texto">
        <span class="truncar">${escapar(p.item.nombre)}</span>
        <span class="mov-sub ${p.dias < 0 ? 'warn' : ''}">${formatearFecha(p.fecha)}, ${cuando(p.dias)}</span>
      </span>
      <button type="button" class="btn btn-sm" data-fijo="${indice}">
        Registrar <span class="monto">${textoMonto(p.monto)}</span></button>
    </div>`;
}

/** Nada si no falta nada: la pestaña solo aparece cuando hay algo que hacer. */
export function bloqueFijos(pendientes) {
  if (!pendientes.length) return '';
  return `
    <p class="tenue-2 detalle-nota">Gastos fijos del plan con esta tarjeta que todavía no
      aparecen en el ciclo abierto</p>
    ${pendientes.map((p, i) => fila(p, i)).join('')}`;
}
