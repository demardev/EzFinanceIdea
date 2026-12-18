/* Hub de Ajustes: decide qué subpantalla montar según el hash.
   #/ajustes -> el menú · #/ajustes/cuentas · #/ajustes/categorias
   Lo del negocio vive junto en su propio menú: #/ajustes/negocio/clientes */

import { cerrarSesion, emailSesion } from '../../api/sesion.js';
import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { confirmar } from '../../ui/confirmar.js';
import { montarCuentas } from './cuentas.js';
import { montarCategorias } from './categorias.js';
import { montarFijosVariables } from './fijos-variables.js';
import { montarDatos } from './datos.js';
import { montarNegocio } from './negocio.js';
import { montarClientes } from './clientes.js';
import { montarAtajo } from './atajo.js';
import { montarNotificaciones } from './notificaciones.js';
import { suscripcionAlSalir, recordarAvisosSoltados } from '../../push/dispositivo.js';
import { cargarEstado, tarjetaDelPlan } from './estado.js';

const SECCIONES = {
  cuentas:    { titulo: 'Cuentas',    icono: 'wallet', sub: 'Crear, editar, reordenar', montar: montarCuentas },
  categorias: { titulo: 'Categorías', icono: 'tag',    sub: 'Por tipo de movimiento', montar: montarCategorias },
  plan:       { titulo: 'Fijos y variables', icono: 'repeat', sub: 'Lo que alimenta el plan', montar: montarFijosVariables },
  notificaciones: { titulo: 'Notificaciones', icono: 'campana',
                    sub: 'Avisos en este teléfono', montar: montarNotificaciones },
  applepay:   { titulo: 'Apple Pay y avisos del banco', icono: 'card',
                sub: 'Llegan solos a Por confirmar', montar: montarAtajo },
  datos:      { titulo: 'Datos', icono: 'descarga', sub: 'Exportar e importar respaldo', montar: montarDatos },
  /* `solo` nombra la bandera de `perfiles` sin la cual la sección no aparece. */
  negocio:    { titulo: 'Negocio', icono: 'banknote', sub: 'Cuentas, comisión y clientes',
                montar: montarMenuNegocio, solo: 'negocio' },
  /* `enlace`: no se monta aquí, es otra página (admin/index.html, con PIN). */
  admin:      { titulo: 'Administración', icono: 'persona', sub: 'Usuarios y planes · pide PIN',
                enlace: 'admin/', solo: 'admin' },
};

/* Los apartados del negocio, dentro de Negocio. */
const NEGOCIO = {
  preferencias: { titulo: 'Cuentas y comisión', icono: 'wallet',
                  sub: 'Lo que trae puesto el pago de recibo', montar: montarNegocio },
  clientes:     { titulo: 'Clientes', icono: 'persona',
                  sub: 'De quién son los pagos de recibo', montar: montarClientes },
};

/* `extra`: lo que la fila dice de su estado (un conteo a la derecha, o un
   subtítulo que cambia, como si los avisos están activados). */
function filaSeccion(clave, seccion, base = '#/ajustes', extra = {}) {
  return `
    <a class="lista-fila" href="${seccion.enlace ?? `${base}/${clave}`}">
      <span class="fila-cuerpo">
        <span class="icono-caja">${icono(seccion.icono, 18)}</span>
        <span class="crece truncar">
          <span class="titulo">${escapar(seccion.titulo)}</span><br>
          <span class="sub">${escapar(extra.sub ?? seccion.sub)}</span>
        </span>
      </span>
      ${extra.derecha === undefined ? '' : `<span class="fila-der">${extra.derecha}</span>`}
      <span class="tenue-2">${icono('derecha', 16)}</span>
    </a>`;
}

/* Lo que cada fila del menú dice de sí misma, si se pudo cargar. */
function extraDe(clave, estado) {
  if (!estado) return {};
  if (clave === 'notificaciones') return { sub: estado.avisos };
  return clave in estado.cuantos ? { derecha: estado.cuantos[clave] } : {};
}

function pintarMenu(contenedor, contexto, estado) {
  contenedor.innerHTML = `
    <div class="pila">
      ${estado ? tarjetaDelPlan(estado) : ''}
      <div class="lista">
        ${Object.entries(SECCIONES)
            .filter(([, s]) => !s.solo || contexto.perfil?.[s.solo])
            .map(([c, s]) => filaSeccion(c, s, '#/ajustes', extraDe(c, estado))).join('')}
      </div>
      <section class="sesion">
        <p class="truncar">${escapar(emailSesion())}</p>
        <button class="btn-texto" id="btn-salir" type="button">Cerrar sesión</button>
      </section>
    </div>`;
}

async function montarMenu(contenedor, contexto) {
  const { alSalir } = contexto;
  /* Si el estado no carga, el menú sale igual, sin la tarjeta ni los conteos. */
  const estado = await cargarEstado(contexto).catch(() => null);
  pintarMenu(contenedor, contexto, estado);

  contenedor.querySelector('#btn-salir').addEventListener('click', async () => {
    const seguro = await confirmar({
      titulo: 'Cerrar sesión', textoOk: 'Cerrar sesión',
      mensaje: 'Para volver a entrar vas a necesitar tu email y tu contraseña.',
    });
    if (!seguro) return;
    const soltados = await soltarAvisos(contexto);
    await cerrarSesion();
    if (soltados) recordarAvisosSoltados();
    alSalir();
  });
}

/* Los avisos de esta cuenta no deben seguir llegando a este teléfono cuando
   entre otra. Se da de baja en la base mientras el token aún sirve. Si algo
   falla se sale igual: la siguiente cuenta que active avisos se queda con el
   endpoint (guardar_suscripcion_push lo reasigna).
   @returns true si había avisos activos y se apagaron */
async function soltarAvisos(contexto) {
  try {
    const suscripcion = await suscripcionAlSalir();
    if (!suscripcion) return false;
    await contexto.push.quitar(suscripcion.endpoint).catch(() => {});
    return await suscripcion.unsubscribe();
  } catch { return false; /* sin permiso o sin soporte: no había nada que soltar */ }
}

function montarMenuNegocio(contenedor, contexto, pantalla) {
  const apartado = NEGOCIO[pantalla.detalle];
  if (apartado) {
    pantalla.ponerCabecera(apartado.titulo, '#/ajustes/negocio');
    return apartado.montar(contenedor, contexto);
  }
  contenedor.innerHTML = `
    <div class="lista">
      ${Object.entries(NEGOCIO).map(([c, s]) => filaSeccion(c, s, '#/ajustes/negocio')).join('')}
    </div>`;
}

export function montarAjustes(contenedor, contexto, pantalla) {
  contenedor.classList.add('ajustes');
  const seccion = SECCIONES[pantalla.sub];
  if (!seccion) return montarMenu(contenedor, contexto);
  if (seccion.enlace) { location.href = seccion.enlace; return; }
  pantalla.ponerCabecera(seccion.titulo, '#/ajustes');
  return seccion.montar(contenedor, contexto, pantalla);
}
