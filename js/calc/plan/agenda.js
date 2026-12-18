/* El plan como agenda: por mes y por día, qué entra, qué hay que mover entre
   cuentas y qué sale (y con qué ingreso se paga), con el saldo al cerrar el
   día. Función PURA: sin red, sin DOM. Recibe el resultado de asignar(). */

import { sumar } from '../dinero.js';

const ORDEN = { entra: 0, mover: 1, sale: 2 };

/** Lo que entra en el horizonte (sin el saldo de hoy) y lo que sale. */
export function totalesDelPlan(base) {
  return {
    entra: sumar(...base.sobres.filter((s) => !s.esHoy).map((s) => s.monto)),
    sale: sumar(...base.sobres.flatMap((s) => s.asignaciones.map((a) => a.monto))),
  };
}

/** Las transferencias sugeridas, sumadas por fecha y par de cuentas. */
export function moverPorFecha(transferencias) {
  const juntas = new Map();
  transferencias.forEach((t) => {
    const clave = `${t.antesDe}|${t.desde}|${t.hacia}`;
    const previa = juntas.get(clave);
    juntas.set(clave, previa ? { ...previa, monto: sumar(previa.monto, t.monto) } : { ...t });
  });
  return [...juntas.values()].sort((a, b) => a.antesDe.localeCompare(b.antesDe));
}

function eventosDe(base) {
  const faltaDe = (a) => base.faltantes.find((f) => f.nombre === a.nombre && f.fecha === a.fecha)?.monto;
  return [
    ...base.sobres.filter((s) => !s.esHoy)
      .map((s) => ({ tipo: 'entra', fecha: s.fecha, nombre: s.nombre, monto: s.monto })),
    ...moverPorFecha(base.transferencias)
      .map((t) => ({ tipo: 'mover', fecha: t.antesDe, monto: t.monto, desde: t.desde, hacia: t.hacia })),
    ...base.sobres.flatMap((s) => s.asignaciones.map((a) => ({
      tipo: 'sale', fecha: a.fecha, nombre: a.nombre, monto: a.monto, origen: a.origen,
      falta: faltaDe(a), con: { nombre: s.nombre, fecha: s.fecha, esHoy: Boolean(s.esHoy) },
    }))),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN[a.tipo] - ORDEN[b.tipo]);
}

function mesNuevo(mes) {
  return { mes, entra: 0, sale: 0, dias: [] };
}

/** { hoy: {fecha, saldo}, meses: [{mes, entra, sale, dias: [{fecha, saldo, eventos}]}] } */
export function agendaDelPlan(base) {
  const saldoDe = new Map(base.serie.map((p) => [p.fecha, p.total]));
  const meses = [];
  eventosDe(base).forEach((e) => {
    let mes = meses.at(-1);
    if (mes?.mes !== e.fecha.slice(0, 7)) meses.push(mes = mesNuevo(e.fecha.slice(0, 7)));
    let dia = mes.dias.at(-1);
    if (dia?.fecha !== e.fecha) mes.dias.push(dia = { fecha: e.fecha, saldo: saldoDe.get(e.fecha), eventos: [] });
    dia.eventos.push(e);
    if (e.tipo === 'entra') mes.entra = sumar(mes.entra, e.monto);
    if (e.tipo === 'sale') mes.sale = sumar(mes.sale, e.monto);
  });
  const hoy = base.sobres.find((s) => s.esHoy);
  return { hoy: { fecha: base.serie[0]?.fecha, saldo: hoy?.monto ?? 0 }, meses };
}
