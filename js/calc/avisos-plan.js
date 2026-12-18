/* Lo que la agenda del Plan pone en las notificaciones. Función PURA: sin red,
   sin DOM; la corre la Edge Function `avisar`.

   Solo conceptos: nunca montos (la notificación se ve con el teléfono
   bloqueado) ni la fecha del ingreso. Y cuando algo no se cubre se dice con
   calma: un aviso que regaña es un aviso que la gente deja de abrir. */

import { formatearFecha, sumarDias } from './fechas.js';

const VISIBLES = 3;   // con más de 4 nombres: los 3 primeros y "N más"

function lista(nombres) {
  const n = nombres.length > VISIBLES + 1
    ? [...nombres.slice(0, VISIBLES), `${nombres.length - VISIBLES} más`] : nombres;
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0];
}

const eventosDelDia = (agenda, fecha) =>
  agenda.meses.flatMap((m) => m.dias).find((d) => d.fecha === fecha)?.eventos ?? [];

const deTipo = (eventos, tipo) => eventos.filter((e) => e.tipo === tipo);

/* Tras "pagas", el "Pago" de "Pago NIU CREDITO" sobra. */
const sinPago = (nombre) => nombre.replace(/^pago\s+(?=\S)/i, '');

/* "pagas A y B con el Salario; C con lo que tienes; D todavía está por cubrir" */
function frasePagos(salidas) {
  const grupos = new Map();
  salidas.filter((e) => !e.falta).forEach((e) => {
    const de = e.con.esHoy ? 'con lo que tienes' : `con el ${e.con.nombre}`;
    grupos.set(de, [...(grupos.get(de) ?? []), sinPago(e.nombre)]);
  });
  const partes = [...grupos].map(([de, nombres]) => `${lista(nombres)} ${de}`);
  if (partes.length) partes[0] = `pagas ${partes[0]}`;
  const faltan = salidas.filter((e) => e.falta).map((e) => e.nombre);
  if (faltan.length) {
    partes.push(`${lista(faltan)} todavía ${faltan.length > 1 ? 'están' : 'está'} por cubrir`);
  }
  return partes;
}

const nombreDe = (nombres, id) => nombres?.[id] ?? 'otra cuenta';
const mover = (e, nombres) => `Pasa dinero de ${nombreDe(nombres, e.desde)} a ${nombreDe(nombres, e.hacia)}`;

export const urlDelDia = (fecha) => `./#/plan/${fecha}`;

/** "Mañana: entra Salario; pagas Claude y Youtube con el Salario; corte de BAC." */
export function lineaMananaDelPlan(agenda, hoy, cortes = []) {
  const eventos = eventosDelDia(agenda, sumarDias(hoy, 1));
  const entra = deTipo(eventos, 'entra').map((e) => e.nombre);
  const partes = [
    ...(entra.length ? [`entra ${lista(entra)}`] : []),
    ...frasePagos(deTipo(eventos, 'sale')),
    ...cortes.map((c) => `corte de ${c}`),
  ];
  return partes.length ? `Mañana: ${partes.join('; ')}.` : null;
}

/** Lo que hay que pasar entre cuentas para mañana o pasado mañana. */
export function lineaPorMover(agenda, hoy, nombres) {
  const manana = sumarDias(hoy, 1);
  const frases = [manana, sumarDias(hoy, 2)].flatMap((fecha) =>
    deTipo(eventosDelDia(agenda, fecha), 'mover').map((e) => `${mover(e, nombres)} `
      + (fecha === manana ? 'antes de los pagos de mañana.' : `antes del ${formatearFecha(fecha)}.`)));
  return frases.length ? frases.join(' ') : null;
}

const CAMBIO = {
  'no-alcanza': 'Tu plan cambió: hay un pago por cubrir. Échale un ojo cuando puedas.',
  justo: 'Tu plan quedó justo. Échale un ojo cuando puedas.',
  alcanza: 'Tu plan ya cubre todo.',
};
const ORDEN = { alcanza: 0, justo: 1, 'no-alcanza': 2 };

/** Solo cuando el veredicto cambió desde el último aviso; nunca a diario. */
export function lineaCambioDeNivel(anterior, actual) {
  if (!(anterior in ORDEN) || !(actual in ORDEN) || anterior === actual) return null;
  /* De "no alcanza" a "justo" también es buena noticia: ya cubre todo. */
  if (ORDEN[actual] < ORDEN[anterior] && actual === 'justo') return CAMBIO.alcanza;
  return CAMBIO[actual];
}

/** El aviso de la mañana: solo los días en que la agenda tiene algo. */
export function avisoDeHoy(agenda, hoy, nombres) {
  const eventos = eventosDelDia(agenda, hoy);
  if (!eventos.length) return null;
  const todas = agenda.meses.flatMap((m) => m.dias.flatMap((d) => deTipo(d.eventos, 'sale')));
  const lineas = [
    ...deTipo(eventos, 'entra').map((e) => {
      const salen = todas.filter((s) => s.con.nombre === e.nombre && s.con.fecha === e.fecha);
      if (!salen.length) return `Entra ${e.nombre}.`;
      return `Entra ${e.nombre}: de ahí ${salen.length > 1 ? 'salen' : 'sale'} `
        + `${lista(salen.map((s) => s.nombre))}.`;
    }),
    ...deTipo(eventos, 'mover').map((e) => `${mover(e, nombres)} antes de pagar.`),
  ];
  const pagos = frasePagos(deTipo(eventos, 'sale')).join('; ');
  if (pagos) lineas.push(`${pagos.charAt(0).toUpperCase()}${pagos.slice(1)}.`);
  return { titulo: 'Hoy', cuerpo: lineas.join('\n'), url: urlDelDia(hoy), etiqueta: 'plan-hoy' };
}
