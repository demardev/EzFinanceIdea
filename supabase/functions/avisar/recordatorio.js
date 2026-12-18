/* El recordatorio del mediodía de un usuario (calc/recordatorios.js), con los
   repos de la app. Lo único propio de aquí es "cuándo registraste algo por
   última vez", que se mide por created_at y no por la fecha del movimiento. */

import { repoPlanItems } from '../../../js/repos/plan-items.js';
import { repoMovimientos } from '../../../js/repos/movimientos.js';
import { elegirRecordatorio } from '../../../js/calc/recordatorios.js';
import { ADELANTO, GRACIA } from '../../../js/calc/plan/registrado.js';
import { sumarDias } from '../../../js/calc/fechas.js';
import { clienteDeUsuario } from './servidor.js';
import { hoyEnMexico } from './resumen.js';

async function ultimoRegistro(cliente) {
  const [fila] = await cliente.seleccionar('movimientos',
    { select: 'created_at', order: 'created_at.desc', limit: '1' });
  return fila ? hoyEnMexico(new Date(fila.created_at)) : null;
}

/** @returns el mensaje, o null si hoy no toca ninguno */
export async function recordatorioDe(userId, hoy) {
  const cliente = clienteDeUsuario(userId);
  const ayer = sumarDias(hoy, -1);
  const [planItems, movimientos, ultimo] = await Promise.all([
    repoPlanItems(cliente).listarActivos(),
    /* Lo que puede cubrir un pago de ayer: unos días antes y unos después. */
    repoMovimientos(cliente).listarEntre(sumarDias(ayer, -ADELANTO), sumarDias(ayer, GRACIA)),
    ultimoRegistro(cliente),
  ]);
  return elegirRecordatorio({ hoy, ultimoRegistro: ultimo, planItems, movimientos });
}
