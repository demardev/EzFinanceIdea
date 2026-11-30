/* Comparar un estado de cuenta (ya leído y comprobado) con los movimientos de
   la app: qué falta, qué sobra y qué está distinto en ese corte, y cuánto de
   la diferencia de saldo explica cada cosa. Función PURA: sin red, sin DOM.
   Las reglas de emparejado están en calc/emparejar-reglas.js.

   El saldo de la app se calcula "como el banco": las compras que pasaste a
   minicuotas cuentan como cargo el día que las hiciste y salen con un crédito
   el día del traslado, y las cuotas cuentan el día que se cobran.

   `sobran` son movimientos del corte que el banco no trae; si son de los
   últimos días van aparte, en `delSiguiente`: suelen estar bien.

   Cada diferencia trae `efecto`: cuánto mueve el saldo de la app frente al del
   banco. arrastre + la suma de los efectos = diferencia, siempre; lo que no
   cuadre de esa suma es `sinExplicar` (debería ser 0). */

import { sumar, redondear } from './dinero.js';
import { partes, sumarDias, hoyISO } from './fechas.js';
import { calcularCiclo } from './ciclo-tarjeta.js';
import { conSaldoInicial } from './saldo-inicial-tarjeta.js';
import { sinCuotasYaPagadas } from './cuotas.js';
import { partidasDelBanco, partidaDeLaApp, creditosDeTraslados,
         emparejarPartidas } from './emparejar-reglas.js';

const conSigno = (p) => (p.sentido === 'cargo' ? p.monto : -p.monto);

/** Lo que pesa en la deuda de la tarjeta, como partidas (sin las cuotas que ya venían pagadas). */
function partidasDeLaTarjeta(tarjeta, movimientos, compras) {
  const suyos = movimientos.filter(
    (m) => m.tarjeta_id === tarjeta.id || m.tarjeta_destino_id === tarjeta.id);
  return [
    ...conSaldoInicial(sinCuotasYaPagadas(suyos, compras), tarjeta).map(partidaDeLaApp).filter(Boolean),
    ...creditosDeTraslados(suyos, compras),
  ];
}

/** Lo que la app dice que se debía ese día, contado como el banco. */
const saldoAl = (partidas, fecha) => sumar(...partidas.filter((p) => p.fecha <= fecha).map(conSigno));

/**
 * Estado de cuenta: del corte anterior (con su mismo día de corte) al suyo.
 * Movimientos recientes: del último corte de la tarjeta a hoy.
 */
function periodoDe(lectura, tarjeta, hoy) {
  if (lectura.tipo === 'recientes') {
    const desde = lectura.fecha_corte
      ?? calcularCiclo(tarjeta.dia_corte, tarjeta.dia_limite_pago ?? 1, hoy).fechaUltimoCorte;
    return { desde, hasta: hoy };
  }
  const hasta = lectura.fecha_corte;
  const { fechaCorteAnterior } = calcularCiclo(partes(hasta).dia, 1, hasta);
  return { desde: fechaCorteAnterior, hasta };
}

const DIAS_ALREDEDOR = 5;   // de la app solo se miran partidas cerca del periodo
const DIAS_AL_FINAL = 3;    // lo de estos últimos días el banco puede aplicarlo en el siguiente

/* Una compra de los últimos días del corte anterior que el banco trae en este
   documento: el banco la aplicó después del corte. Cuenta aquí, no como arrastre. */
const esTraida = (par, periodo) => Boolean(par.app && par.linea && !par.motivo
  && !par.app.movimiento.compra_id && !par.app.deTraslado
  && par.app.fecha <= periodo.desde && par.app.fecha > sumarDias(periodo.desde, -DIAS_AL_FINAL));

/** Cuánto mueve cada cosa el saldo de la app frente al del banco, en este corte. */
function efectoDe(par, periodo) {
  /* En un grupo (una partida = varias del otro lado), la que se repite cuenta una vez. */
  const enPeriodo = par.app && par.resto !== 'app' && (esTraida(par, periodo)
    || (par.app.fecha > periodo.desde && par.app.fecha <= periodo.hasta));
  const deLaApp = enPeriodo ? conSigno(par.app) : 0;
  const delBanco = par.linea && par.resto !== 'linea' ? conSigno(par.linea) : 0;
  return redondear(deLaApp - delBanco);
}

/* Lo de los últimos días del corte que el banco no trae casi siempre está bien:
   el banco lo aplicó uno o dos días después y sale en el siguiente documento.
   Las cuotas no: el banco las cobra en su fecha. */
function clasificarSueltas(libres, periodo) {
  const sueltas = libres.filter((a) => a.fecha > periodo.desde && a.fecha <= periodo.hasta)
    .map((app) => ({ linea: null, movimiento: app.movimiento, deTraslado: Boolean(app.deTraslado),
                     efecto: efectoDe({ app }, periodo) }));
  const ultimosDias = sumarDias(periodo.hasta, -DIAS_AL_FINAL);
  const esDelSiguiente = (s) => s.movimiento.fecha > ultimosDias && !s.movimiento.compra_id
    && !s.deTraslado && !s.movimiento.saldoInicial;
  return { sueltas, delSiguiente: sueltas.filter(esDelSiguiente),
           sobran: sueltas.filter((s) => !esDelSiguiente(s)) };
}

/** Lo que la app ya no cuadraba al inicio, sin lo que el banco aplicó después del corte. */
function arrastreDe(todas, pares, periodo, lectura) {
  const traidas = pares.filter((p) => p.resto !== 'app' && esTraida(p, periodo));
  return redondear(saldoAl(todas, periodo.desde) - sumar(...traidas.map((p) => conSigno(p.app)))
    - lectura.saldo_anterior) || 0;   // || 0: sin "−0" en pantalla
}

/**
 * @param lectura    de normalizarLectura() (calc/estado-cuenta.js)
 * @param movimientos todos los de la app (se filtran los de la tarjeta)
 * @param compras    las compras a cuotas, para las ya pagadas y los traslados
 */
export function emparejarEstado({ lectura, tarjeta, movimientos, compras, hoy = hoyISO() }) {
  const periodo = periodoDe(lectura, tarjeta, hoy);
  const todas = partidasDeLaTarjeta(tarjeta, movimientos, compras);
  const desdeVentana = calcularCiclo(partes(periodo.desde).dia, 1, periodo.desde).fechaCorteAnterior;
  const cerca = todas.filter((p) => p.fecha > desdeVentana
    && p.fecha <= sumarDias(periodo.hasta, DIAS_ALREDEDOR));
  const { pares, lineas, libres } = emparejarPartidas(partidasDelBanco(lectura), cerca, periodo);

  const conEfecto = (par) => ({ linea: par.linea, movimiento: par.app?.movimiento ?? null,
    motivo: par.motivo, deTraslado: Boolean(par.app?.deTraslado), agrupado: Boolean(par.resto)
      || pares.some((o) => o !== par && o.resto && (o.app === par.app || o.linea === par.linea)),
    efecto: efectoDe(par, periodo) });
  const emparejados = pares.filter((p) => !p.motivo).map(conEfecto);
  const distintos = pares.filter((p) => p.motivo).map(conEfecto);
  const faltan = lineas.map((linea) => ({ linea, movimiento: null, efecto: efectoDe({ linea }, periodo) }));
  const { sueltas, delSiguiente, sobran } = clasificarSueltas(libres, periodo);

  const saldoApp = saldoAl(todas, periodo.hasta);
  const diferencia = redondear(saldoApp - lectura.saldo_al_corte);
  const arrastre = arrastreDe(todas, pares, periodo, lectura);
  const explicado = sumar(arrastre, ...[...emparejados, ...distintos, ...faltan, ...sueltas]
    .map((x) => x.efecto));
  return { tipo: lectura.tipo ?? 'estado', periodo, emparejados, distintos, faltan, sobran, delSiguiente, saldoApp,
           saldoBanco: lectura.saldo_al_corte, diferencia, arrastre,
           totalSobran: sumar(...sobran.map((x) => x.efecto)),
           totalDelSiguiente: sumar(...delSiguiente.map((x) => x.efecto)),
           sinExplicar: redondear(diferencia - explicado) };
}
