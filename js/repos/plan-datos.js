/* Lo que necesita el plan, cargado de los repos. Lo usan la pantalla Plan y
   la Edge Function `avisar`: los dos ven exactamente los mismos datos. */

import { saldosPorCuenta } from '../calc/saldos.js';
import { ADELANTO } from '../calc/plan/registrado.js';
import { sumarDias } from '../calc/fechas.js';

/** @param repos { planItems, cuentas, tarjetas, movimientos, compras } */
export async function cargarDatosDelPlan({ planItems, cuentas, tarjetas, movimientos, compras }, hoy) {
  const [items, cts, tjs, totales, deTarjetas, futuros, recientes, cmps] = await Promise.all([
    planItems.listarActivos(), cuentas.listarActivas(), tarjetas.listarActivas(),
    movimientos.totalesPorCuenta(hoy),   // el saldo de hoy, ya sumado
    movimientos.listarDeTarjetas(hoy),   // lo que proyecta cada tarjeta
    movimientos.listarFuturos(hoy),      // los pendientes sueltos
    movimientos.listarEntre(sumarDias(hoy, -ADELANTO), hoy),  // lo que ya llegó
    compras.listar(),
  ]);
  /* Una cuota futura está en las dos listas: si no se deduplica, el plan la
     cobraría dos veces. */
  const porId = new Map([...deTarjetas, ...futuros].map((m) => [m.id, m]));
  return {
    datos: {
      planItems: items, tarjetas: tjs, compras: cmps, cuentas: cts,
      movimientos: [...porId.values()],
      /* Para no agendar otra vez un sueldo o una renta ya registrados. */
      registrados: [...recientes, ...futuros],
    },
    saldos: saldosPorCuenta(cts, totales, hoy),
  };
}
