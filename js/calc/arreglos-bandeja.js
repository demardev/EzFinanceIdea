/* Lo que el banco trae y la app no tiene, pero está en "Por confirmar"
   (calc/bandeja.js). Función PURA: sin red, sin DOM. La usa
   calc/arreglos-estado.js.

   Si una compra que falta está en Por confirmar —mismo monto, ±3 días, de esta
   tarjeta o sin tarjeta sabida— se propone confirmarla con su comercio y su
   categoría, en vez de crear otra igual que luego habría que descartar. */

import { diasEntre } from './fechas.js';

const TOLERANCIA_DIAS = 3;
const centavos = (n) => Math.round(Number(n) * 100);
const NOTA = 'Confirmado por el asistente desde Por confirmar';

/** ¿Este pendiente de Por confirmar es de esta tarjeta (o de ninguna sabida)? */
const deLaTarjeta = ({ borrador }, tarjeta) => borrador.tipo === 'egreso'
  && (!borrador.origen || borrador.origen === `tarjeta:${tarjeta.id}`);

/**
 * @param porConfirmar [{ ids, borrador }] — borrador de calc/bandeja.js
 * @param usados       Set de ids ya propuestos (un pendiente se usa una vez)
 * @returns el arreglo, o null si no hay uno que le corresponda
 */
export function confirmarDeBandeja(linea, porConfirmar, tarjeta, usados) {
  if (linea.sentido !== 'cargo' || !linea.fecha) return null;
  const pendiente = porConfirmar.find((p) => deLaTarjeta(p, tarjeta) && !p.ids.some((id) => usados.has(id))
    && centavos(p.borrador.monto) === centavos(linea.monto) && p.borrador.fecha
    && Math.abs(diasEntre(linea.fecha, p.borrador.fecha)) <= TOLERANCIA_DIAS);
  if (!pendiente) return null;
  pendiente.ids.forEach((id) => usados.add(id));
  const { borrador } = pendiente;
  const fila = {
    tipo: 'egreso', monto: Number(borrador.monto), fecha: borrador.fecha,
    descripcion: borrador.descripcion || linea.concepto, categoria_id: borrador.categoria_id || null,
    tarjeta_id: tarjeta.id, cuenta_id: null, cuenta_destino_id: null, tarjeta_destino_id: null, nota: NOTA,
  };
  return { tipo: 'confirmar_bandeja', nombre: fila.descripcion, fila, linea, bandejaIds: pendiente.ids };
}

/** Lo de esta tarjeta en Por confirmar que no se usó: el banco todavía no lo trae (en proceso). */
export function porConfirmarSinBanco(porConfirmar, usados, tarjeta) {
  const ya = new Set(usados);
  return porConfirmar.filter((p) => p.borrador.origen === `tarjeta:${tarjeta.id}`
    && p.borrador.tipo === 'egreso' && !p.ids.some((id) => ya.has(id)));
}
