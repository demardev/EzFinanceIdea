/* Sheet "Arreglos del asistente": los lotes de arreglos que aplicó el asistente
   en esta tarjeta, guardados en la base (sql/18_asistente_cambios.sql), para
   deshacerlos aunque la hoja donde se aplicaron ya se haya cerrado. */

import { abrirSheet } from '../../ui/sheet.js';
import { escapar } from '../../ui/texto.js';
import { confirmar } from '../../ui/confirmar.js';
import { aviso, avisoError } from '../../ui/toast.js';
import { estadoVacio } from '../../ui/lista.js';
import { formatearFecha, isoLocalDe } from '../../calc/fechas.js';
import { ejecutarReversas } from './arreglos.js';

function fila(lote) {
  return `
    <div class="lista-fila"><span class="fila-cuerpo" style="cursor:default">
      <span class="crece"><span class="titulo">${escapar(lote.descripcion)}</span><br>
        <span class="sub">Aplicado el ${formatearFecha(isoLocalDe(lote.creado))}</span></span>
      <button type="button" class="btn" data-deshacer-lote="${lote.id}">Deshacer</button>
    </span></div>`;
}

function pintar(lotes) {
  if (!lotes.length) {
    return estadoVacio({ iconoNombre: 'rotate', titulo: 'No hay arreglos guardados',
                         sub: 'Aquí aparecen los que apliques desde "Leer estado de cuenta".' });
  }
  return `<p class="tenue" style="font-size:12.5px;margin:0 0 10px">Deshacer revierte lo que hizo el
    asistente en ese lote. Si después cambiaste esos mismos movimientos a mano, esos cambios se pierden.</p>
    <div class="lista">${lotes.map(fila).join('')}</div>`;
}

async function deshacer(contexto, lote, alCambiar) {
  const ok = await confirmar({
    titulo: '¿Deshacer estos arreglos?',
    mensaje: `${lote.descripcion}. Se revierte lo que hizo el asistente.`,
    textoOk: 'Deshacer', peligro: true,
  });
  if (!ok) return false;
  await ejecutarReversas(contexto, lote.reversas);
  await contexto.asistente.borrarCambios(lote.id);
  await alCambiar();
  aviso('Arreglos deshechos.');
  return true;
}

export async function abrirCambiosAsistente(contexto, tarjeta, alCambiar) {
  let lotes = await contexto.asistente.listarCambios(tarjeta.id);
  const { hoja } = abrirSheet({ titulo: `Arreglos del asistente · ${escapar(tarjeta.nombre)}`,
                                cuerpo: '<div data-lotes></div>' });
  const zona = hoja.querySelector('[data-lotes]');
  zona.innerHTML = pintar(lotes);
  zona.addEventListener('click', async (evento) => {
    const boton = evento.target.closest('[data-deshacer-lote]');
    if (!boton) return;
    const lote = lotes.find((l) => l.id === boton.dataset.deshacerLote);
    boton.disabled = true;
    try {
      if (await deshacer(contexto, lote, alCambiar)) {
        lotes = lotes.filter((l) => l !== lote);
        zona.innerHTML = pintar(lotes);
      }
    } catch (e) {
      avisoError(e);
    } finally {
      boton.disabled = false;
    }
  });
}
