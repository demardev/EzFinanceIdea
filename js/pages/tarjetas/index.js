/* Orquesta Tarjetas: lista con sus cálculos, detalle y eventos. Lo que se
   hace con una tarjeta vive en acciones.js. No calcula dinero (calc/) ni
   pinta (vista.js / detalle.js). */

import { cardTarjeta, resumenTarjetas, alternarTarjeta } from './vista.js';
import { pintarDetalle, alternarOrden, elegirTramo, elegirPestana,
         alternarCuotasDe } from './detalle.js';
import { abrirMenuTarjeta } from './menu.js';
import { calcularTodo, entradaDe } from './calculos.js';
import { accionesDeRegistro } from './registro.js';
import { editarTarjeta, abrirCompra, actuar } from './acciones.js';
import { fijosPorCargar } from '../../calc/fijos-tarjeta.js';
import { resumenDeTarjetas } from '../../calc/panorama-tarjetas.js';
import { nombreCompleto } from '../../calc/categorias.js';
import { avisoError } from '../../ui/toast.js';
import { icono } from '../../iconos/render.js';
import { estadoVacio } from '../../ui/lista.js';
import { conectarPastillas } from '../../ui/pastillas.js';
import { conectarDeslizarPila } from './pila-gestos.js';

/* La tarjeta abierta en la pila sobrevive a ir y volver del detalle. */
let abiertaRecordada;

function indices(categorias) {
  const nombres = {}; const iconos = {};
  categorias.forEach((c) => { nombres[c.id] = nombreCompleto(c, categorias); iconos[c.id] = c.icono; });
  return { nombres, iconos };
}

async function cargar(s) {
  const { tarjetas, cuentas, categorias, movimientos, compras, planItems } = s.contexto;
  const [t, c, k, m, p, f] = await Promise.all([
    tarjetas.listar(), cuentas.listarActivas(), categorias.listarActivas(),
    movimientos.listarDeTarjetas(), compras.listar(),   // solo lo que toca tarjetas
    planItems.listarActivos(),   // para marcar los gastos fijos en el detalle
  ]);
  s.datos = { tarjetas: t, cuentas: c, categorias: k, movimientos: m, compras: p, fijos: f };
}

function pintarLista(s) {
  const filas = s.datos.tarjetas.filter((t) => !t.archivada).map((tarjeta) => ({
    tarjeta, ...calcularTodo(tarjeta, s.datos.movimientos, s.datos.compras) }));
  const resumen = resumenDeTarjetas(filas);
  /* La primera vez se abre la que vence primero; después, la que dejaste. */
  if (s.abierta === undefined) {
    s.abierta = abiertaRecordada !== undefined ? abiertaRecordada
      : resumen.proximoPago?.id ?? filas[0]?.tarjeta.id ?? null;
  }
  s.contenedor.innerHTML = `
    <div class="tarjetas-lista">
      ${filas.length
        ? resumenTarjetas(resumen) + `<div class="tarjetas-pila">${filas.map((f) =>
            cardTarjeta(f.tarjeta, f.deuda, f.ciclo, f.tarjeta.id === s.abierta)).join('')}</div>`
        : estadoVacio({ iconoNombre: 'card', titulo: 'No tienes tarjetas.',
                        sub: 'Agrega la primera abajo.' })}
      <button class="tarjeta-nueva" id="btn-nueva" type="button">
        ${icono('plus', 16)} Nueva tarjeta
      </button>
    </div>`;
}

function pintar(s) {
  const { datos, pantalla } = s;
  const tarjeta = pantalla.sub ? datos.tarjetas.find((t) => t.id === pantalla.sub) : null;
  if (!tarjeta) { s.vista = null; pantalla.ponerCabecera('Tarjetas'); pintarLista(s); return; }
  pantalla.ponerCabecera(tarjeta.nombre, '#/tarjetas');
  const { ciclo, deuda, desglose, propios, deudores } =
    calcularTodo(tarjeta, datos.movimientos, datos.compras);
  pintarDetalle(s.contenedor, {
    tarjeta, ciclo, deuda, desglose, movimientos: propios,
    compras: datos.compras.filter((c) => c.tarjeta_id === tarjeta.id),
    todasLasCompras: datos.compras, fijos: datos.fijos,
    porRegistrar: fijosPorCargar(tarjeta, datos.fijos, deudores, ciclo),
    ...indices(datos.categorias),
  });
  /* Las animaciones de entrada corren al llegar a la tarjeta, no en cada repintado. */
  if (s.vista !== tarjeta.id) s.contenedor.querySelector('.tarjetas-detalle')?.classList.add('entrando');
  s.vista = tarjeta.id;
}

/** Abre una tarjeta de la pila; con alternar, tocar la abierta la pliega. */
function abrirEnPila(s, id, alternar = false) {
  if (!alternar && s.abierta === id) return;
  s.abierta = alternar && s.abierta === id ? null : id;
  abiertaRecordada = s.abierta;
  alternarTarjeta(s.contenedor, id);
}

const SELECTOR = '[data-pagar], [data-cuotas], [data-acciones], [data-detalle],'
  + ' [data-compra], [data-cuotas-de], [data-fijo], [data-pestana], [data-elegir],'
  + ' #btn-nueva, #btn-orden-tarjeta';

function alTocar(s, o) {
  const tarjetaDe = (id) => s.datos.tarjetas.find((t) => t.id === id);
  /* Lo que solo cambia cómo se ve la pantalla: se repinta y ya. */
  if (o.id === 'btn-orden-tarjeta') { alternarOrden(); return pintar(s); }
  if (o.dataset.cuotasDe) { alternarCuotasDe(o.dataset.cuotasDe); return pintar(s); }
  if (o.dataset.pestana) {
    elegirPestana(o.dataset.pestana); pintar(s);
    return s.contenedor.querySelector('.tarjetas-detalle')?.classList.add('pestana-nueva');
  }
  if (o.dataset.elegir) return abrirEnPila(s, o.dataset.elegir, true);
  if (o.dataset.acciones) {
    const tarjeta = tarjetaDe(o.dataset.acciones);
    const conAsistente = s.contexto.funciones?.includes('asistente_tarjetas') ?? false;
    return abrirMenuTarjeta(tarjeta, conAsistente, (accion) =>
      Promise.resolve().then(() => actuar(s, accion, tarjeta)).catch(avisoError));
  }
  if (o.dataset.pagar) return actuar(s, 'pagar', tarjetaDe(o.dataset.pagar));
  if (o.dataset.cuotas) return actuar(s, 'cuotas', tarjetaDe(o.dataset.cuotas));
  if (o.dataset.fijo) {
    /* El mismo cálculo que pintó la fila: así el índice apunta al mismo fijo. */
    const { tarjeta, ciclo, deudores } = entradaDe(s.datos, s.pantalla.sub);
    const pendientes = fijosPorCargar(tarjeta, s.datos.fijos, deudores, ciclo);
    return s.acciones.registrarFijo(pendientes[Number(o.dataset.fijo)].item);
  }
  if (o.id === 'btn-nueva') return editarTarjeta(s, {});
  if (o.dataset.detalle) { location.hash = `#/tarjetas/${o.dataset.detalle}`; return undefined; }
  const compra = s.datos.compras.find((c) => c.id === o.dataset.compra);
  return abrirCompra(s, tarjetaDe(compra.tarjeta_id), compra);
}

export async function montarTarjetas(contenedor, contexto, pantalla) {
  const s = { contenedor, contexto, pantalla,
              datos: { tarjetas: [], cuentas: [], categorias: [], movimientos: [], compras: [], fijos: [] } };
  s.recargar = async () => { await cargar(s); pintar(s); };
  s.acciones = accionesDeRegistro(contexto, () => s.datos, s.recargar);

  contenedor.addEventListener('click', async (evento) => {
    const o = evento.target.closest(SELECTOR);
    if (!o) return;
    try { await alTocar(s, o); } catch (e) { avisoError(e); }
  });
  conectarPastillas(contenedor, (valor) => { elegirTramo(valor); pintar(s); });
  conectarDeslizarPila(contenedor, (id) => abrirEnPila(s, id));

  contenedor.innerHTML = '<p class="tenue">Cargando…</p>';
  await s.recargar();
}
