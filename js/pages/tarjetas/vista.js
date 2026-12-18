/* La lista de tarjetas: lo que debes en todas y una pila de plásticos, como la
   Wallet de iOS. La abierta muestra lo que pide el corte y la línea del ciclo;
   las demás solo asoman su franja. Recibe los cálculos ya hechos: aquí no se
   suma ni se resta nada. */

import { icono } from '../../iconos/render.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { formatearFecha } from '../../calc/fechas.js';
import { plastico, bloquePago } from './plastico.js';

/** Lo que debes en todas y cuál es el pago que viene. */
export function resumenTarjetas({ deudaTotal, proximoPago }) {
  const pie = proximoPago
    ? `El próximo pago es <strong class="monto">${textoMonto(proximoPago.monto)}</strong>
       de ${escapar(proximoPago.nombre)}, el ${formatearFecha(proximoPago.fecha)}`
    : 'Ningún corte tiene saldo pendiente';
  return `
    <div class="tarjetas-resumen">
      <p class="tenue">Debes en tus tarjetas</p>
      <p class="tarjetas-total monto">${textoMonto(deudaTotal)}</p>
      <p class="tenue tarjetas-pie">${pie}</p>
    </div>`;
}

function cifra(etiqueta, monto) {
  return `<span>${etiqueta}<b class="monto">${textoMonto(monto)}</b></span>`;
}

export function cardTarjeta(t, d, c, abierta = false) {
  return `
    <section class="tarjeta ${abierta ? 'abierta' : ''}" data-tarjeta="${t.id}">
      ${plastico(t, d, { elegible: true, abierta })}
      <div class="tarjeta-info"><div class="tarjeta-info-dentro">
      ${bloquePago(t, d, c)}
      <div class="tarjeta-cifras">
        ${cifra('Ciclo abierto', d.nuevoCiclo)}
        ${d.comprometido > 0 ? cifra('Apartado en cuotas', d.comprometido) : ''}
      </div>
      <div class="tarjeta-enlaces">
        <button type="button" data-cuotas="${t.id}">${icono('plus', 16)} Compra a cuotas</button>
        <button type="button" data-detalle="${t.id}">Ver detalle ${icono('derecha', 14)}</button>
      </div>
      </div></div>
    </section>`;
}

/** Despliega una tarjeta (o pliega la abierta) sin repintar: así se anima. */
export function alternarTarjeta(contenedor, id) {
  contenedor.querySelectorAll('.tarjeta').forEach((s) => {
    const abrir = s.dataset.tarjeta === id && !s.classList.contains('abierta');
    if (s.dataset.tarjeta !== id && !s.classList.contains('abierta')) return;
    s.classList.toggle('abierta', abrir);
    s.querySelector('[data-elegir]')?.setAttribute('aria-expanded', String(abrir));
    /* Cuando termina de abrirse, que quede a la vista sin saltos. */
    if (abrir) setTimeout(() => s.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 480);
  });
}
