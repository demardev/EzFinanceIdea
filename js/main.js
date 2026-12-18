/* Arranque: arma el cliente, los repos y el contexto; decide login o app.
   Este es el único lugar donde se conectan las piezas entre sí. */

import { crearClienteDatos, crearClienteAlmacen } from './api/client.js';
import { hayConfig } from './config.js';
import { tokenVigente, haySesion, enSesionInvalida, idUsuario } from './api/sesion.js';
import { borrarDatosCacheados } from './api/dispositivo.js';
import { repoCuentas } from './repos/cuentas.js';
import { repoCategorias } from './repos/categorias.js';
import { repoMovimientos } from './repos/movimientos.js';
import { repoTarjetas } from './repos/tarjetas.js';
import { repoCompras } from './repos/compras.js';
import { repoPlanItems } from './repos/plan-items.js';
import { repoPerfiles } from './repos/perfiles.js';
import { repoPagosRecibo } from './repos/pagos-recibo.js';
import { repoClientes } from './repos/clientes.js';
import { repoBandeja } from './repos/bandeja.js';
import { repoAdmin } from './repos/admin.js';
import { repoPush } from './repos/push.js';
import { repoPrestamos } from './repos/prestamos.js';
import { repoFunciones } from './repos/funciones.js';
import { repoAsistente } from './repos/asistente.js';
import { abrirNuevoDesdeFab } from './movimientos/registrar.js';
import { abrirPagoRecibo } from './pages/negocio/registrar.js';
import { montarLogin } from './pages/login.js';
import { iniciarRouter } from './router.js';
import { icono } from './iconos/render.js';
import { estaOculto, alternarOculto } from './ui/privacidad.js';
import { aviso, avisoError } from './ui/toast.js';
import { tomarAvisosSoltados } from './push/dispositivo.js';
import { recargarConVersionNueva } from './ui/version-nueva.js';

const pantallaLogin = document.getElementById('login');
const app = document.getElementById('app');

/* La inyección de dependencias, sin ceremonia: el cliente se construye una
   vez y se le pasa a cada repo. Los repos se le pasan a las páginas. */
const cliente = crearClienteDatos(tokenVigente);
const contexto = {
  cliente,                      // solo lo usa el respaldo, que toca todas las tablas
  almacen: crearClienteAlmacen(tokenVigente),
  cuentas: repoCuentas(cliente),
  categorias: repoCategorias(cliente),
  movimientos: repoMovimientos(cliente),
  tarjetas: repoTarjetas(cliente),
  compras: repoCompras(cliente),
  planItems: repoPlanItems(cliente),
  perfiles: repoPerfiles(cliente),
  pagos: repoPagosRecibo(cliente),
  clientes: repoClientes(cliente),
  bandeja: repoBandeja(cliente),
  admin: repoAdmin(cliente),       // solo responde si perfiles.admin
  push: repoPush(cliente),
  prestamos: repoPrestamos(cliente),
  asistente: repoAsistente(cliente),   // premium: lee estados de cuenta con IA
  /* Se llenan al entrar; hasta entonces la app se comporta como si no
     hubiera negocio, que es lo correcto para casi todos. */
  perfil: { negocio: false, admin: false },
  funciones: [],                // las del plan: ['prestamos', …]
  userId: null,
  alSalir: arrancarDeCero,
};

/* El RPC es idempotente (no duplica si ya hay datos), pero no hace falta
   pagarle un viaje en cada arranque: basta la primera vez en este equipo. */
const CLAVE_SIEMBRA = 'finanzas.sembrado';

/* La bandera del negocio decide si aparecen los pagos de recibo. Si falla la
   lectura no se rompe nada: se queda apagada. */
async function cargarPerfil() {
  contexto.userId = idUsuario();
  const [perfil, funciones] = await Promise.all([
    contexto.perfiles.mio().catch(() => ({ negocio: false, admin: false })),
    repoFunciones(cliente).mias(),
  ]);
  contexto.perfil = perfil;
  contexto.funciones = funciones;
}

async function sembrarSiHaceFalta() {
  /* La marca es POR USUARIO: si en este teléfono entra una cuenta nueva,
     también necesita sus cuentas y categorías, y con una marca compartida se
     quedaría vacía. */
  const clave = `${CLAVE_SIEMBRA}.${idUsuario() ?? 'anon'}`;
  if (localStorage.getItem(clave) === '1') return;
  try {
    await contexto.cuentas.sembrarIniciales();
    localStorage.setItem(clave, '1');
  } catch (e) {
    avisoError(e);
  }
}

function mostrarLogin() {
  app.hidden = true;
  pantallaLogin.hidden = false;
  montarLogin(pantallaLogin, mostrarApp);
}

/* La app guarda cosas en memoria mientras está abierta (cuentas, categorías,
   lo que dejaste escrito o abierto). Al cambiar de usuario no se limpian
   pieza por pieza: se recarga la página y todo arranca vacío. Se va a `./`
   para que el siguiente no aterrice en la pantalla donde se quedó el otro. */
function arrancarDeCero() {
  location.replace('./');
}

let yaArranco = false;

async function mostrarApp() {
  /* Entrar otra vez sin recargar (tras una sesión expirada) dejaría la
     memoria del usuario anterior y un segundo router encima del primero. */
  if (yaArranco) return arrancarDeCero();
  yaArranco = true;
  pantallaLogin.hidden = true;
  pantallaLogin.innerHTML = '';
  app.hidden = false;
  await sembrarSiHaceFalta();
  await cargarPerfil();
  await iniciarRouter(contexto);
  sugerirAvisos();
}

/* Cerrar sesión apaga los avisos de este teléfono. Al volver a entrar se
   recuerda una vez, sin insistir; tocar el mensaje lleva a activarlos. */
function sugerirAvisos() {
  if (!tomarAvisosSoltados()) return;
  aviso('Los avisos se apagaron al cerrar sesión. Toca para activarlos.', {
    duracion: 6000,
    alTocar: () => { location.hash = '#/ajustes/notificaciones'; },
  });
}

/** Vuelve a montar la ruta actual: la forma barata de refrescar tras un cambio. */
function repintarVista() {
  dispatchEvent(new HashChangeEvent('hashchange'));
}

function pintarBotonOcultar() {
  const boton = document.getElementById('btn-ocultar');
  boton.innerHTML = icono(estaOculto() ? 'ojo-off' : 'ojo', 20);
  boton.setAttribute('aria-label', estaOculto() ? 'Mostrar montos' : 'Ocultar montos');
}

function conectarCabecera() {
  pintarBotonOcultar();
  document.getElementById('btn-ocultar').addEventListener('click', () => {
    alternarOculto();
    pintarBotonOcultar();
    repintarVista();
  });
  const fab = document.getElementById('fab');
  fab.innerHTML = icono('plus', 24);
  /* Registrar desde cualquier pantalla; al guardar se repinta la vista actual. */
  fab.addEventListener('click', async () => {
    try {
      await abrirNuevoDesdeFab(contexto, repintarVista, async () => {
        const [cuentas, categorias] = await Promise.all([
          contexto.cuentas.listarActivas(), contexto.categorias.listarActivas(),
        ]);
        await abrirPagoRecibo(contexto, {}, { cuentas, categorias }, repintarVista);
      });
    } catch (e) { avisoError(e); }
  });
  document.getElementById('btn-atras').innerHTML = icono('atras', 20);
}

/* Si el refresh del token falla, se vuelve al login sin dejar la app a medias. */
enSesionInvalida(async () => {
  aviso('Tu sesión expiró.');
  await borrarDatosCacheados();
  mostrarLogin();
});

/* El service worker precachea el shell: la app abre sin internet y arranca
   al instante. `updateViaCache: none` obliga a revisar si hay versión nueva. */
function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .catch(() => { /* sin SW la app sigue funcionando, solo pierde el offline */ });
  });
}

registrarServiceWorker();
recargarConVersionNueva();
conectarCabecera();
if (haySesion() && hayConfig()) mostrarApp(); else mostrarLogin();
