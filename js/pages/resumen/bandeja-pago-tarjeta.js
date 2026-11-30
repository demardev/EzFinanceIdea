/* Por confirmar: un aviso que en realidad es un pago a una tarjeta. Se elige la
   tarjeta (sugerida por la cuenta y el monto, calc/pago-tarjeta-bandeja.js) y
   se abre el mismo formulario de "Pagar" de Tarjetas, con monto, fecha y
   cuenta del aviso. Al registrarlo sale de la bandeja. */

import { abrirSheet } from '../../ui/sheet.js';
import { escapar } from '../../ui/texto.js';
import { textoMonto } from '../../ui/privacidad.js';
import { aviso } from '../../ui/toast.js';
import { cuentaDelBorrador, tarjetasParaPago } from '../../calc/pago-tarjeta-bandeja.js';
import { calcularTodo } from '../tarjetas/calculos.js';
import { abrirSheetPago } from '../tarjetas/pagar.js';

async function cargarDatos({ tarjetas, cuentas, categorias, movimientos, compras }) {
  const [tjs, cts, cats, movs, cps] = await Promise.all([
    tarjetas.listarActivas(), cuentas.listarActivas(), categorias.listarActivas(),
    movimientos.listarDeTarjetas(), compras.listar(),
  ]);
  const conDeudas = tjs.map((tarjeta) => ({ tarjeta, deuda: calcularTodo(tarjeta, movs, cps).deuda }));
  return { conDeudas, datos: { cuentas: cts, categorias: cats } };
}

function filaTarjeta({ tarjeta, deuda, sugerida }, i) {
  return `
    <button class="btn btn-bloque fila-entre" type="button" data-tarjeta-pago="${i}"
            style="justify-content:space-between;text-align:left">
      <span class="crece truncar">
        <span style="font-weight:600">${escapar(tarjeta.nombre)}</span>
        ${sugerida ? '<span class="badge badge-pos" style="margin-left:6px">Sugerida</span>' : ''}
        <br><span class="tenue" style="font-size:12.5px">
          Saldo al corte ${textoMonto(deuda.aPagarAhora)} · debes ${textoMonto(deuda.deudaTotal)}</span>
      </span>
    </button>`;
}

function elegirTarjeta(opciones, monto, alElegir) {
  const { hoja, cerrar } = abrirSheet({
    titulo: '¿A qué tarjeta fue el pago?',
    cuerpo: `
      <p class="tenue" style="font-size:13px;margin-bottom:10px">
        Pago de ${textoMonto(monto)}. Cuenta como abono a la tarjeta y sale de la cuenta.</p>
      <div class="pila-sm">${opciones.map(filaTarjeta).join('')}</div>`,
  });
  hoja.querySelectorAll('[data-tarjeta-pago]').forEach((boton) => {
    boton.addEventListener('click', () => {
      cerrar();
      alElegir(opciones[Number(boton.dataset.tarjetaPago)]);
    });
  });
}

export async function abrirComoPagoDeTarjeta(contexto, entrada, borrador, alCambiar) {
  const { conDeudas, datos } = await cargarDatos(contexto);
  if (!conDeudas.length) throw new Error('No tienes tarjetas de crédito activas.');
  const cuentaId = cuentaDelBorrador(borrador);
  const opciones = tarjetasParaPago(conDeudas, { cuentaId, monto: borrador.monto });
  elegirTarjeta(opciones, borrador.monto, ({ tarjeta, deuda }) => {
    const valores = { monto: borrador.monto, fecha: borrador.fecha, cuenta_id: cuentaId };
    abrirSheetPago(tarjeta, deuda, datos, async (fila) => {
      await contexto.movimientos.crear(fila);
      for (const parte of entrada.partes ?? [entrada]) await contexto.bandeja.eliminar(parte.id);
      aviso('Pago registrado.');
      await alCambiar();
    }, valores);
  });
}
