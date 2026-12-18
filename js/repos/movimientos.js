/* Repositorio de movimientos. Mismo contrato CRUD que los demás, más las
   consultas propias de esta entidad.

   Un mes se pide entero y se filtra en el cliente: son pocas filas y así la
   búsqueda responde mientras se escribe. Lo que crece sin límite (el
   historial, las tarjetas, los saldos) lo filtra o lo suma Postgres. */

import { crearRepo } from './base.js';
import { rangoDelMes, hoyISO } from '../calc/fechas.js';
import { inicioDeVentana, conArrastre } from '../calc/arrastre-tarjetas.js';

const TOCA_TARJETA = 'tarjeta_id.not.is.null,tarjeta_destino_id.not.is.null';

/* Las lecturas fila por fila: un mes, unos días, lo pendiente, una compra. */
function lecturas(base) {
  /** @param mes 'YYYY-MM' */
  function listarDelMes(mes, extra = {}) {
    const { desde, hasta } = rangoDelMes(mes);
    return base.listar({ fecha: [`gte.${desde}`, `lte.${hasta}`], ...extra });
  }

  /** Un rango corto de días, ambos incluidos. */
  function listarEntre(desde, hasta) {
    return base.listar({ fecha: [`gte.${desde}`, `lte.${hasta}`] });
  }

  /** Los últimos que YA ocurrieron. Se piden de más porque después se filtran
      por ámbito y la lista se quedaría corta. */
  function listarUltimos(hoy, cuantos = 20) {
    return base.listar({ fecha: `lte.${hoy}`, limit: String(cuantos) });
  }

  /** Los que todavía no ocurren: pendientes que se cargarán solos. */
  function listarFuturos(hoy) {
    return base.listar({ fecha: `gt.${hoy}`, order: 'fecha.asc' });
  }

  function listarDeCompra(compraId) {
    return base.listar({ compra_id: `eq.${compraId}`, order: 'cuota_num.asc' });
  }

  function ultimos(cuantos = 5) {
    return base.listar({ limit: String(cuantos) });
  }

  return { listarDelMes, listarEntre, listarUltimos, listarFuturos,
           listarDeCompra, ultimos };
}

/* Lo que Postgres filtra o suma para no bajar el historial entero. */
function sumasDelServidor(cliente, base) {
  /** Una página del historial, ya filtrada y ordenada por Postgres (sql/21). */
  function buscarEnHistorial(hasta, filtros, { orden = 'desc', desde = 0, cuantos = 50 } = {}) {
    const dir = orden === 'asc' ? 'asc' : 'desc';
    return cliente.rpc('filtrar_movimientos', { hasta, filtros }, {
      order: `fecha.${dir},created_at.${dir},id.${dir}`,
      limit: String(cuantos), offset: String(desde) });
  }

  /** Los totales de ese mismo filtro, agrupados (ver totalesDeGrupos). */
  function totalesDelHistorial(hasta, filtros) {
    return cliente.rpc('totales_filtrados', { hasta, filtros });
  }

  /* Saldos sin bajar el historial: Postgres suma por ruteo y devuelve unas
     pocas filas con forma de movimiento. La regla del dinero sigue en
     js/calc/saldos.js; aquí solo llega el total ya sumado. */
  async function totalesPorCuenta(hasta) {
    try {
      return await cliente.rpc('totales_de_movimientos', { hasta });
    } catch (error) {
      /* 404 = la función todavía no existe en esa base (falta correr el SQL).
         Mejor caer al camino viejo —bajarse el historial— que dejar la
         pantalla rota; en cuanto se corra el SQL deja de pasar. */
      if (error?.estado !== 404) throw error;
      return base.listar({ fecha: `lte.${hasta}` });
    }
  }

  /** Los que tocan una tarjeta: cargos y pagos, que es lo que necesitan la
      deuda, los ciclos y las cuotas. Fila por fila solo lo de los últimos
      seis meses y las cuotas; lo anterior llega sumado por Postgres (ver
      calc/arrastre-tarjetas.js), así pesa lo mismo con mil que con diez mil. */
  async function listarDeTarjetas(hoy = hoyISO()) {
    const desde = inicioDeVentana(hoy);
    const [filas, grupos] = await Promise.all([
      base.listar({ and: `(or(${TOCA_TARJETA}),or(fecha.gte.${desde},compra_id.not.is.null))` }),
      cliente.rpc('arrastre_de_tarjetas', { desde }).catch((error) => {
        /* 404 = falta correr sql/20: mejor bajar todo que dejar la pantalla rota. */
        if (error?.estado === 404) return null;
        throw error;
      }),
    ]);
    if (grupos === null) return base.listar({ or: `(${TOCA_TARJETA})` });
    return conArrastre(filas, grupos, desde);
  }

  return { buscarEnHistorial, totalesDelHistorial, totalesPorCuenta, listarDeTarjetas };
}

/* Escrituras en bloque y conteos (para avisar antes de borrar algo). */
function enBloque(cliente) {
  /** Las N cuotas de una compra se insertan de un viaje, no una por una. */
  function crearVarios(filas) {
    return cliente.insertar('movimientos', filas);
  }

  /* Borra las cuotas que aún no se cobran, con un filtro en vez de N borrados:
     `fecha > hoy` es exactamente la definición de "pendiente". */
  function eliminarPendientesDeCompra(compraId, hoy) {
    return cliente.eliminar('movimientos', { compra_id: `eq.${compraId}`, fecha: `gt.${hoy}` });
  }

  /* Al editar una operación se borran sus movimientos y se regeneran: son
     generados, nunca se editan uno por uno. */
  function eliminarPorPago(pagoId) {
    return cliente.eliminar('movimientos', { pago_id: `eq.${pagoId}` });
  }

  async function contar(filtros) {
    const filas = await cliente.seleccionar('movimientos', { ...filtros, select: 'id', order: 'id.asc' });
    return filas.length;
  }

  /** Al borrar la categoría estos movimientos se quedan sin ella (set null).
      @param ids una categoría o varias (la principal y sus subs) */
  function contarPorCategoria(ids) {
    return contar({ categoria_id: `in.(${[ids].flat().join(',')})` });
  }

  /** Al borrar la cuenta estos movimientos SE BORRAN (on delete cascade). */
  async function contarPorCuenta(id) {
    const [origen, destino] = await Promise.all([
      contar({ cuenta_id: `eq.${id}` }),
      contar({ cuenta_destino_id: `eq.${id}` }),
    ]);
    return origen + destino;
  }

  return { crearVarios, eliminarPendientesDeCompra, eliminarPorPago, contarPorCategoria, contarPorCuenta };
}

export function repoMovimientos(cliente) {
  /* Desempate por created_at: `fecha` no lleva hora, así que sin esto dos
   movimientos del mismo día llegarían en orden arbitrario. Y por id: lo que
   se inserta de un viaje (las cuotas) comparte created_at, y al leer por
   páginas un empate en el borde haría saltar o repetir una fila. */
  const base = crearRepo(cliente, 'movimientos', { orden: 'fecha.desc,created_at.desc,id.desc' });
  return { ...base, ...lecturas(base), ...sumasDelServidor(cliente, base),
           ...enBloque(cliente) };
}
