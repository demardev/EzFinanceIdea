/* Orquesta el planificador: carga datos, corre el cálculo en dos escenarios
   y le pasa el resultado a la vista. Aquí no se hace aritmética. */

import { pintarPlan } from './vista.js';
import { alternarSobre } from './sobres.js';
import { hayGastosVariables, ingresosSinFecha, variablesEnEfectivo } from '../../calc/plan/linea-tiempo.js';
import { planCompleto, nombresDelPlan } from '../../calc/plan/correr.js';
import { cargarDatosDelPlan } from '../../repos/plan-datos.js';
import { agendaDelPlan, moverPorFecha, totalesDelPlan } from '../../calc/plan/agenda.js';
import { conectarPastillas } from '../../ui/pastillas.js';
import { hoyISO, mesDe, rangoDelMes, sumarMeses, sumarDias } from '../../calc/fechas.js';
import { avisoError } from '../../ui/toast.js';
import { registrarMovimientoSugerido } from './mover.js';

/* Abierto/cerrado por tabla: agregar un horizonte es agregar una entrada. */
const HORIZONTES = {
  mes:  { etiqueta: 'Este mes', hasta: (hoy) => rangoDelMes(mesDe(hoy)).hasta },
  d30:  { etiqueta: '30 días',  hasta: (hoy) => sumarDias(hoy, 30) },
  d60:  { etiqueta: '60 días',  hasta: (hoy) => sumarDias(hoy, 60) },
  m3:   { etiqueta: '3 meses',          hasta: (hoy) => sumarMeses(hoy, 3) },
};

const CLAVE_HORIZONTE = 'finanzas.horizonte';

function pintarConDatos(contenedor, { datos, saldos, horizonte, pestana }) {
  const hoy = hoyISO();
  const hasta = HORIZONTES[horizonte].hasta(hoy);
  const { base, v } = planCompleto(datos, saldos, hoy, hasta);

  pintarPlan(contenedor, {
    v,
    base,
    nombres: nombresDelPlan(datos),
    agenda: agendaDelPlan(base),
    totales: totalesDelPlan(base),
    mover: moverPorFecha(base.transferencias),
    horizonte,
    pestana,
    hasta,
    sinVariables: !hayGastosVariables(datos.planItems),
    sinFecha: ingresosSinFecha(datos.planItems),
    nombresColchon: variablesEnEfectivo(datos.planItems),
    horizontes: Object.entries(HORIZONTES).map(([k, h]) => [k, h.etiqueta]),
  });
}

/* Se engancha una sola vez: el contenedor es nuevo en cada navegación y los
   listeners delegados sobreviven a los repintados. */
function conectar(contenedor, estado, repintar, contexto) {
  const recargar = async () => {
    Object.assign(estado, await cargarDatosDelPlan(contexto, hoyISO()));
    repintar();
  };
  contenedor.addEventListener('click', (evento) => {
    const pestana = evento.target.closest('[data-pestana]');
    if (pestana) { estado.pestana = pestana.dataset.pestana; repintar(); return; }
    const mover = evento.target.closest('[data-registrar-mover]');
    if (mover) { registrarMovimientoSugerido(mover, contexto, recargar).catch(avisoError); return; }
    const boton = evento.target.closest('[data-sobre]');
    if (!boton) return;
    alternarSobre(boton.dataset.sobre, boton.dataset.abierto === '1');
    repintar();
  });

  conectarPastillas(contenedor, (valor) => {
    estado.horizonte = valor;
    localStorage.setItem(CLAVE_HORIZONTE, estado.horizonte);
    repintar();
  });
}

/* #/plan/2026-12-28 (la liga de una notificación): la agenda abre en ese día.
   Si el horizonte elegido no llega, se usa el primero que sí, sin guardarlo. */
function horizonteQueLlega(actual, dia, hoy) {
  if (dia <= HORIZONTES[actual].hasta(hoy)) return actual;
  return Object.keys(HORIZONTES).find((k) => dia <= HORIZONTES[k].hasta(hoy)) ?? actual;
}

function marcarDia(contenedor, dia) {
  const fila = contenedor.querySelector(`[data-dia="${dia}"]`);
  if (!fila) return;
  fila.classList.add('dia-marcado');
  fila.scrollIntoView({ block: 'center' });
}

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export async function montarPlan(contenedor, contexto, ruta = {}) {
  const estado = { horizonte: localStorage.getItem(CLAVE_HORIZONTE) || 'mes', pestana: 'agenda',
                   datos: null, saldos: {} };
  const repintar = () => pintarConDatos(contenedor, estado);
  conectar(contenedor, estado, repintar, contexto);

  contenedor.innerHTML = '<p class="tenue">Calculando…</p>';
  try {
    Object.assign(estado, await cargarDatosDelPlan(contexto, hoyISO()));
    const dia = ES_FECHA.test(ruta.sub ?? '') ? ruta.sub : null;
    if (dia) estado.horizonte = horizonteQueLlega(estado.horizonte, dia, hoyISO());
    repintar();
    if (dia) marcarDia(contenedor, dia);
  } catch (e) {
    contenedor.innerHTML = '<p class="campo-error">No se pudo calcular el plan.</p>';
    avisoError(e);
  }
}
