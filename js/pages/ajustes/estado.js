/* La cabeza del menú de Ajustes: qué tan completo está lo que alimenta el plan
   (calc/plan/completo.js) y lo que cada fila dice a la derecha. Aquí no se
   suma dinero: el total sale de calc/saldos.js. */

import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { icono } from '../../iconos/render.js';
import { pasosDelPlan } from '../../calc/plan/completo.js';
import { patrimonioLiquido } from '../../calc/saldos.js';
import { hoyISO } from '../../calc/fechas.js';
import { estadoSoporte, suscripcionActual } from '../../push/dispositivo.js';

/* Sin service worker (o mientras arranca) `ready` no se resuelve nunca. */
const aTiempo = (promesa, ms) => Promise.race([promesa, new Promise((r) => setTimeout(r, ms, null))]);

const SIN_AVISOS = {
  bloqueado: 'Bloqueadas en los ajustes del teléfono',
  instalar: 'Instala la app para activarlas',
  'sin-soporte': 'No disponibles en este navegador',
};

async function estadoDeAvisos() {
  const soporte = estadoSoporte();
  if (soporte !== 'ok') return SIN_AVISOS[soporte];
  const actual = await aTiempo(suscripcionActual().catch(() => null), 1500);
  return actual ? 'Activadas en este teléfono' : 'Apagadas en este teléfono';
}

export async function cargarEstado(contexto) {
  const hoy = hoyISO();
  const [cuentas, planItems, categorias, totales, avisos] = await Promise.all([
    contexto.cuentas.listarActivas(), contexto.planItems.listar(),
    contexto.categorias.listarActivas(), contexto.movimientos.totalesPorCuenta(hoy), estadoDeAvisos(),
  ]);
  return {
    plan: pasosDelPlan({ cuentas, planItems }),
    total: patrimonioLiquido(cuentas, totales, hoy),
    cuantos: { cuentas: cuentas.length, categorias: categorias.filter((c) => !c.padre_id).length,
               plan: planItems.filter((i) => i.activo).length },
    avisos,
  };
}

function paso(p, total, primeroPendiente) {
  const detalle = p.clave === 'cuentas' && p.hecho ? `${p.detalle} · ${textoMonto(total)} hoy` : escapar(p.detalle);
  return `
    <div class="paso ${p.hecho ? 'hecho' : ''}">
      <span class="paso-marca">${p.hecho ? icono('check', 12) : ''}</span>
      <span class="crece"><span class="paso-titulo">${p.titulo}</span>
        <span class="paso-detalle truncar">${detalle}</span></span>
      ${p === primeroPendiente ? `<a class="btn btn-sm" href="${p.ruta}">Agregar</a>` : ''}
    </div>`;
}

/** La tarjeta "Tu plan, 3 de 4". Completo, se queda en una línea. */
export function tarjetaDelPlan({ plan, total }) {
  const { hechos, pasos } = plan;
  const completo = hechos === pasos.length;
  return `
    <section class="listo">
      <div class="listo-cabeza">
        <p><b>${completo ? 'Tu plan está completo' : `Tu plan, ${hechos} de ${pasos.length}`}</b>
          <span>Con esto te dice si te alcanza</span></p>
        <div class="segmentos">${pasos.map((p) => `<i class="${p.hecho ? 'on' : ''}"></i>`).join('')}</div>
      </div>
      ${completo ? '' : pasos.map((p) => paso(p, total, pasos.find((x) => !x.hecho))).join('')}
    </section>`;
}
