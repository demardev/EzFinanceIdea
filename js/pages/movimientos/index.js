/* Orquesta la pantalla de Movimientos: carga datos, mantiene el estado de
   filtros y paginado, y conecta eventos. No pinta (vista.js) ni calcula
   dinero (calc/). */

import { pintarMovimientos } from './vista.js';
import { crearHistorial } from './historial.js';
import { filtrosVacios, cuantosActivos, aplicar, abrirSheetFiltros } from './filtros.js';
import { abrirRegistro, eliminarMovimiento } from '../../movimientos/registrar.js';
import { conectarDeslizar, cerrarDeslizada } from '../../ui/deslizar.js';
import { ordenarPorFecha, direccionOpuesta } from '../../movimientos/orden.js';
import { abrirPagoRecibo } from '../negocio/registrar.js';
import { totalesDelMes } from '../../calc/saldos.js';
import { hoyISO } from '../../calc/fechas.js';
import { indiceDeNombres as nombresDeCategorias } from '../../calc/categorias.js';
import { ambitoGuardado, guardarAmbito } from '../../ui/ambito.js';
import { avisoError } from '../../ui/toast.js';

const POR_PAGINA = 50;
const CLAVE_ORDEN = 'finanzas.orden-movimientos';
const CLAVE_PROGRAMADOS = 'finanzas.ver-programados';

/* Fuera de montarMovimientos para que sobreviva a los repintados. */
let verProgramados = localStorage.getItem(CLAVE_PROGRAMADOS) === '1';

/** { id: nombre } de cuentas, tarjetas, categorías y clientes, para pintar las filas. */
function indiceDeNombres({ cuentas, tarjetas, categorias, clientes }) {
  const mapa = {};
  [...cuentas, ...tarjetas, ...clientes].forEach((x) => { mapa[x.id] = x.nombre; });
  return { ...mapa, ...nombresDeCategorias(categorias) };
}

/** { idDeCategoria: icono } — la fila muestra el icono de su categoría. */
function indiceDeIconos({ categorias }) {
  const mapa = {};
  categorias.forEach((c) => { mapa[c.id] = c.icono; });
  return mapa;
}

/* El estado de la pantalla (`s`) vive en un objeto y no en variables de una
   función grande: así cada paso es una función corta que lo recibe. */
function estadoInicial(contenedor, contexto) {
  return {
    contenedor, contexto,
    filtros: { ...filtrosVacios(), ambito: ambitoGuardado() },
    orden: localStorage.getItem(CLAVE_ORDEN) === 'asc' ? 'asc' : 'desc',
    datos: { cuentas: [], tarjetas: [], categorias: [], clientes: [] },
    delMes: [], programados: [], pagina: 1,
    historial: crearHistorial(contexto.movimientos, POR_PAGINA),
  };
}

async function cargarCatalogos(s) {
  const { cuentas, tarjetas, categorias } = s.contexto;
  const [c, t, k, l] = await Promise.all([
    cuentas.listarActivas(), tarjetas.listarActivas(), categorias.listarActivas(),
    /* Para el filtro por cliente. Sin negocio, o si fallan, no hay filtro. */
    s.contexto.perfil?.negocio ? s.contexto.clientes.listar().catch(() => []) : [],
  ]);
  s.datos = { cuentas: c, tarjetas: t, categorias: k, clientes: l };
}

/** Un mes se filtra aquí; "Todos los meses" llega filtrado del servidor. */
function listaDelMes(s) {
  if (!s.filtros.mes) return s.historial.lista();
  const filtrados = ordenarPorFecha(aplicar(s.delMes, s.filtros, s.datos.categorias), s.orden);
  const visibles = filtrados.slice(0, s.pagina * POR_PAGINA);
  return { visibles, total: filtrados.length, hayMas: filtrados.length > visibles.length,
           totales: totalesDelMes(filtrados) };
}

function pintar(s) {
  const { datos, filtros } = s;
  pintarMovimientos(s.contenedor, {
    ...listaDelMes(s),
    nombres: indiceDeNombres(datos),
    iconos: indiceDeIconos(datos),
    mes: filtros.mes,
    activos: cuantosActivos(filtros),
    ambito: filtros.ambito,
    /* Los pendientes van del más cercano al más lejano, sin importar el
       orden que tenga la lista del mes: lo que sigue va primero. */
    programados: ordenarPorFecha(aplicar(s.programados, filtros, datos.categorias), 'asc'),
    verProgramados,
    negocio: Boolean(s.contexto.perfil?.negocio),
    orden: s.orden,
  });
  conectarDeslizar(s.contenedor);
}

/* Solo lo que YA pasó. Una cuota del 29 con fecha futura no es un
   movimiento del mes todavía: encabezaría la lista sin haber ocurrido y
   además inflaría el "salió" con dinero que sigue en la cuenta. Lo que falta
   por venir se ve en el Plan y dentro de su compra. */
async function recargar(s) {
  const { movimientos } = s.contexto;
  const [todos, futuros] = await Promise.all([
    s.filtros.mes ? movimientos.listarDelMes(s.filtros.mes)
      : s.historial.cargar(s.filtros, s.datos.categorias, s.orden).then(() => []),
    movimientos.listarFuturos(hoyISO()),
  ]);
  s.delMes = todos.filter((m) => m.fecha <= hoyISO());
  /* Las cuotas de una compra a meses se ven dentro de su compra: aquí serían
     decenas de filas tapando lo que de verdad viene. */
  s.programados = futuros.filter((m) => !m.compra_id);
  s.pagina = 1;
  pintar(s);
}

/** Una fila puede ser del mes, del historial o de los pendientes. */
const buscar = (s, id) => [...s.delMes, ...s.historial.filas, ...s.programados].find((m) => m.id === id);

/** Con un filtro nuevo: el mes se repinta; el historial se vuelve a pedir. */
async function refiltrar(s) {
  s.pagina = 1;
  if (!s.filtros.mes) await s.historial.cargar(s.filtros, s.datos.categorias, s.orden);
  pintar(s);
}

function abrirFiltros(s) {
  abrirSheetFiltros(s.filtros, s.datos, async (nuevos) => {
    const cambioMes = nuevos.mes !== s.filtros.mes;
    s.filtros = nuevos;
    await (cambioMes ? recargar(s) : refiltrar(s));
  });
}

/** Lo que cambia cómo se ve la lista. Devuelve true si atendió el toque. */
async function alTocarVista(s, o) {
  if (o.hasAttribute('data-programados')) {
    verProgramados = !verProgramados;
    localStorage.setItem(CLAVE_PROGRAMADOS, verProgramados ? '1' : '0');
    pintar(s);
  } else if (o.hasAttribute('data-pastilla')) {
    /* La pastilla "Todo" vale "", así que se pregunta por el atributo. */
    s.filtros.ambito = o.dataset.pastilla;
    /* El cliente solo filtra dentro de Negocio: fuera, se suelta. */
    if (s.filtros.ambito !== 'negocio') s.filtros.cliente = '';
    guardarAmbito(s.filtros.ambito);
    await refiltrar(s);
  } else if (o.id === 'btn-mas') {
    if (s.filtros.mes) s.pagina += 1;
    else await s.historial.cargar(s.filtros, s.datos.categorias, s.orden, { mas: true });
    pintar(s);
  } else if (o.id === 'btn-orden') {
    s.orden = direccionOpuesta(s.orden);
    localStorage.setItem(CLAVE_ORDEN, s.orden);
    await refiltrar(s);
  } else if (o.id === 'btn-filtros' || o.id === 'btn-mes') {
    abrirFiltros(s);
  } else return false;
  return true;
}

/** Lo que abre o borra un movimiento. */
async function alTocarFila(s, o) {
  const { contexto } = s;
  const despues = () => recargar(s);
  if (o.dataset.borrar) {
    cerrarDeslizada();
    await eliminarMovimiento(contexto, buscar(s, o.dataset.borrar), despues);
  } else if (o.dataset.operacion) {
    const pago = await contexto.pagos.obtener(o.dataset.operacion);
    if (pago) await abrirPagoRecibo(contexto, pago, s.datos, despues);
  } else {
    await abrirRegistro(contexto, buscar(s, o.dataset.editar), despues, s.datos);
  }
}

const SELECTOR = '[data-editar], [data-borrar], [data-operacion], [data-pastilla], [data-programados],'
  + ' #btn-filtros, #btn-mes, #btn-mas, #btn-orden';

export async function montarMovimientos(contenedor, contexto) {
  const s = estadoInicial(contenedor, contexto);
  contenedor.addEventListener('click', async (evento) => {
    const o = evento.target.closest(SELECTOR);
    if (!o) return;
    try {
      if (!await alTocarVista(s, o)) await alTocarFila(s, o);
    } catch (e) { avisoError(e); }
  });

  contenedor.innerHTML = '<p class="tenue">Cargando…</p>';
  await cargarCatalogos(s);
  await recargar(s);
}
