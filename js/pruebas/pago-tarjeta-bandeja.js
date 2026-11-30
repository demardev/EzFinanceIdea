/* Pruebas de calc/pago-tarjeta-bandeja.js — escritas antes que la implementación.
   Un aviso de Por confirmar que en realidad es un pago a una tarjeta: cuándo
   se ofrece "Pago de tarjeta" y qué tarjeta se sugiere. Pasó el 29/nov: un
   débito de $109.21 en Cuscatlán que era pago de tarjeta. */

import { describir, igual, cierto } from './marco.js';
import { puedeSerPagoDeTarjeta, cuentaDelBorrador, tarjetasParaPago }
  from '../calc/pago-tarjeta-bandeja.js';

const aviso = { reconocido: true, sentido: 'sale' };
const egreso = (origen) => ({ tipo: 'egreso', monto: 109.21, fecha: '2026-11-29', origen });

describir('pago de tarjeta desde Por confirmar: cuándo se ofrece', (caso) => {
  caso('un aviso de dinero que sale de una cuenta, sí', () => {
    cierto(puedeSerPagoDeTarjeta({ aviso }, egreso('cuenta:cus')));
    cierto(puedeSerPagoDeTarjeta({ aviso }, egreso('')));   // aún no se sabe de qué cuenta
  });

  caso('una compra con tarjeta o con Apple Pay, no', () => {
    cierto(!puedeSerPagoDeTarjeta({ aviso }, egreso('tarjeta:niu')));
    cierto(!puedeSerPagoDeTarjeta({}, egreso('cuenta:cus')));
  });

  caso('si entra dinero, no', () => {
    cierto(!puedeSerPagoDeTarjeta({ aviso }, { ...egreso('cuenta:cus'), tipo: 'ingreso' }));
  });

  caso('la cuenta sale del origen del aviso', () => {
    igual(cuentaDelBorrador(egreso('cuenta:cus')), 'cus');
    igual(cuentaDelBorrador(egreso('')), '');
  });
});

describir('pago de tarjeta desde Por confirmar: qué tarjeta se sugiere', (caso) => {
  const tarjeta = (id, cuenta) => ({ id, nombre: id.toUpperCase(), cuenta_pago_id: cuenta });
  const deuda = (aPagarAhora, deudaTotal) => ({ aPagarAhora, deudaTotal });
  const conDeudas = [
    { tarjeta: tarjeta('bac', 'bac'), deuda: deuda(109.21, 457.28) },
    { tarjeta: tarjeta('niu', 'cus'), deuda: deuda(20, 300) },
    { tarjeta: tarjeta('tigo', 'cus'), deuda: deuda(109.21, 150) },
  ];
  const ids = (lista) => lista.map((t) => t.tarjeta.id);

  caso('primero las que se pagan desde esa cuenta, y entre ellas la del monto', () => {
    igual(ids(tarjetasParaPago(conDeudas, { cuentaId: 'cus', monto: 109.21 })), ['tigo', 'niu', 'bac']);
  });

  caso('también cuenta lo que se debe en total', () => {
    igual(ids(tarjetasParaPago(conDeudas, { cuentaId: 'cus', monto: 300 })), ['niu', 'tigo', 'bac']);
  });

  caso('sin cuenta sabida, solo por el monto', () => {
    igual(ids(tarjetasParaPago(conDeudas, { cuentaId: '', monto: 457.28 }))[0], 'bac');
  });

  caso('solo la primera va marcada como sugerida', () => {
    igual(tarjetasParaPago(conDeudas, { cuentaId: 'cus', monto: 109.21 }).map((t) => t.sugerida),
          [true, false, false]);
  });

  caso('no cambia la lista que recibe', () => {
    tarjetasParaPago(conDeudas, { cuentaId: 'cus', monto: 109.21 });
    igual(ids(conDeudas), ['bac', 'niu', 'tigo']);
  });
});
