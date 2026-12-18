/* Notificaciones push de ESTE dispositivo: activarlas y desactivarlas. Cada
   teléfono o computadora se activa aparte.

   Lo que cada quien lee depende de lo que tiene: sin negocio no se nombra el
   negocio, sin el atajo no se nombra Por confirmar, y la notificación de
   prueba es solo para admin o negocio (la función `avisar` también lo exige). */

import { icono } from '../../iconos/render.js';
import { aviso, avisoError } from '../../ui/toast.js';
import { estadoSoporte, suscripcionActual, suscribir, desuscribir, datosDe,
         nombreDispositivo } from '../../push/dispositivo.js';

const EXPLICACION = {
  instalar: 'En el iPhone los avisos solo funcionan con la app instalada: en Safari, '
          + 'Compartir → Añadir a pantalla de inicio, y ábrela desde ese icono.',
  bloqueado: 'Bloqueaste los avisos para esta app. Se vuelven a permitir en los ajustes '
           + 'del teléfono → Notificaciones → Finanzas.',
  'sin-soporte': 'Este navegador no admite notificaciones push.',
};

/* Un día con la app: cada aviso en su hora, con un ejemplo de cómo se ve. Lo
   programan sql/09, 22 y 23 y la función `avisar`. El de Por confirmar solo
   existe para quien configuró el atajo: sin su clave no entra nada a la
   bandeja, así que no hay nada que avisar. */
function momento(hora, nombre, titulo, texto, nota) {
  return `
    <div class="momento">
      <p class="momento-hora"><b>${hora}</b> · ${nombre}</p>
      <div class="burbuja"><p class="burbuja-cabeza"><span>Finanzas</span><span>ahora</span></p>
        <p class="burbuja-titulo">${titulo}</p><p class="burbuja-texto">${texto}</p></div>
      <p class="momento-nota">${nota}</p>
    </div>`;
}

function queTeLlega({ negocio, conAtajo }) {
  return `
    <div class="dia-linea">
      ${momento('7:00 am', 'Lo de hoy', 'Hoy', 'Entra Salario: de ahí salen Renta, Internet y 2 más.',
        'Solo los días con algo en tu plan.')}
      ${momento('1:00 pm', 'Recordatorio', 'Pagos de ayer',
        '¿Ya pagaste Renta? Regístralo para que tu plan lo descuente.',
        'Uno al día como mucho, y ninguno si ya registraste algo.')}
      ${momento('8:00 pm', 'Cierre del día', 'Cierre del día',
        'Hoy registraste 3 movimientos. ¿Falta alguno?<br>Mañana: pagas Internet con el Salario.',
        negocio ? 'Todas las noches, con lo que te deben del negocio.' : 'Todas las noches.')}
      ${conAtajo ? momento('Al llegar', 'Por confirmar', 'Por confirmar', 'Llegó una compra de Apple Pay.',
        'Cuando el banco o Apple Pay te avisa de algo.') : ''}
    </div>
    <p class="nota-avisos">Son ejemplos. Nunca llevan montos: se ven con el teléfono bloqueado.</p>`;
}

/* Arriba, cómo está este teléfono y su botón. Desactivar es secundario: va
   como texto al final. */
function estadoDelTelefono(estado, activa, puedeProbar) {
  const explicacion = EXPLICACION[estado];
  if (explicacion) return `<div class="card"><p>${explicacion}</p></div>`;
  if (!activa) {
    return `<button class="btn btn-bloque btn-primario" type="button" id="btn-activar">
              ${icono('campana', 18)} Activar en este teléfono</button>`;
  }
  return `
    <div class="estado-avisos"><span class="punto"></span><span class="crece">Activadas en este teléfono</span>
      ${puedeProbar ? '<button class="btn btn-sm" type="button" id="btn-probar">Probar</button>' : ''}</div>`;
}

function pintar(contenedor, estado, activa, perfil) {
  contenedor.innerHTML = `
    <div class="pila">
      ${estadoDelTelefono(estado, activa, perfil.puedeProbar)}
      ${queTeLlega(perfil)}
      ${activa ? '<button class="btn-texto" type="button" id="btn-apagar">Desactivar en este teléfono</button>' : ''}
    </div>`;
}

/** Lo que hace cada botón. Si lanza, la pantalla muestra el error. */
function accionesDe(push) {
  return {
    'btn-activar': async () => {
      const datos = await suscribir();             // primero, por iOS: ver dispositivo.js
      await push.guardar(datos, nombreDispositivo());
      aviso('Avisos activados.');
    },
    'btn-probar': async () => {
      const { entregadas } = await push.probar();
      aviso(entregadas ? 'Enviada. Debe llegar en unos segundos.' : 'No se pudo entregar.');
    },
    'btn-apagar': async () => {
      const endpoint = await desuscribir();
      if (endpoint) await push.quitar(endpoint);
      aviso('Avisos desactivados aquí.');
    },
  };
}

/** Si falla la consulta, simplemente no se menciona Por confirmar. */
async function tieneAtajo(bandeja) {
  try { return Boolean(await bandeja.fechaDeClave()); } catch { return false; }
}

export async function montarNotificaciones(contenedor, contexto) {
  const { push, perfil: { negocio = false, admin = false } = {} } = contexto;
  const perfil = { negocio, puedeProbar: admin || negocio, conAtajo: false };

  async function repintar() {
    const estado = estadoSoporte();
    const actual = estado === 'ok' ? await suscripcionActual() : null;
    /* Se vuelve a guardar al entrar: si en este teléfono se cambió de cuenta,
       la suscripción pasa a la cuenta de ahora. */
    if (actual) push.guardar(datosDe(actual), nombreDispositivo()).catch(() => {});
    pintar(contenedor, estado, Boolean(actual), perfil);
  }

  const acciones = accionesDe(push);

  contenedor.addEventListener('click', async (evento) => {
    const objetivo = evento.target.closest('button[id]');
    const accion = objetivo && acciones[objetivo.id];
    if (!accion) return;
    objetivo.disabled = true;
    try { await accion(); await repintar(); }
    catch (e) { avisoError(e); objetivo.disabled = false; }
  });

  contenedor.innerHTML = '<p class="tenue">Cargando…</p>';
  perfil.conAtajo = await tieneAtajo(contexto.bandeja);
  await repintar();
}
