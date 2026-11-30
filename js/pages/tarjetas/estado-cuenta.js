/* Sheet "Leer estado de cuenta" (asistente de tarjetas, premium). Subes el
   PDF, una foto o el texto; la IA lo lee en la Edge Function y aquí se ve lo
   leído con su veredicto: ¿da el saldo al corte del banco? También sirven las
   capturas de "movimientos recientes" + "consulta de saldo", leídas juntas:
   revisan lo que pasó después del último corte; y la de "Financiamientos",
   que se compara con las compras a cuotas.

   Si cuadra, "Comparar con mis movimientos" dice qué falta, sobra o está
   distinto en ese corte y propone arreglos (comparar.js). Nada se guarda sin
   que lo confirmes (docs/asistente-tarjetas.md). */

import { abrirSheet } from '../../ui/sheet.js';
import { escapar } from '../../ui/texto.js';
import { revisarLectura, ordenDeLectura } from '../../calc/estado-cuenta.js';
import { compararFinanciamientos } from '../../calc/financiamientos.js';
import { hoyISO } from '../../calc/fechas.js';
import { pintarLectura } from './estado-cuenta-vista.js';
import { pintarLecturaFin, pintarComparacionFin } from './financiamientos-vista.js';
import { conectarComparar } from './comparar.js';

const ACEPTA = 'application/pdf,image/png,image/jpeg,image/webp,text/plain';
const MAX_BYTES = 7 * 1024 * 1024;
const MAX_ARCHIVOS = 6;
const MAX_JUNTOS = 5;

const CUERPO = `
  <p class="tenue" style="font-size:13px;margin:0 0 12px">
    Sube el estado de cuenta en PDF, una foto o el texto copiado (hasta ${MAX_ARCHIVOS} a la
    vez; cada uno cuenta como una lectura). La IA lo lee y la app comprueba que lo leído
    dé el saldo del banco.</p>
  <p class="tenue" style="font-size:12.5px;margin:0 0 12px">Para revisar lo que pasó después del
    último corte, sube las capturas de tus <strong>movimientos recientes</strong> y de la
    <strong>consulta de saldo</strong> (saldo al corte y saldo actual) y marca leerlas juntas. Para tus
    compras a cuotas, sube la de <strong>Financiamientos</strong>.</p>
  <label class="fila" style="gap:8px;margin:0 0 12px;font-size:13.5px">
    <input type="checkbox" data-estado-juntos> Son partes de un mismo documento: leerlas juntas
    (cuenta como una lectura)</label>
  <label class="btn btn-primario btn-bloque" style="position:relative">
    Elegir archivos
    <input type="file" accept="${ACEPTA}" multiple data-estado-archivo
           style="position:absolute;inset:0;opacity:0;cursor:pointer">
  </label>
  <div data-estado-resultado class="pila" style="margin-top:16px"></div>`;

/** El archivo en base64, sin el prefijo "data:…;base64,". */
function aBase64(archivo) {
  return new Promise((resolver, fallar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => fallar(new Error('No se pudo abrir el archivo.'));
    lector.readAsDataURL(archivo);
  });
}

const mensaje = (texto, clase = 'tenue') =>
  `<p class="${clase}" style="font-size:13px">${escapar(texto)}</p>`;

const tipoDe = (archivo) => archivo.type || 'text/plain';

/** Debajo de unos financiamientos que cuadran: compararlos con las compras a cuotas de ahora. */
function conectarFinanciamientos(bloque, lectura, { tarjeta, obtenerDatos }) {
  bloque.insertAdjacentHTML('beforeend', `
    <button type="button" class="btn btn-bloque" data-comparar-fin style="margin-top:12px">
      Comparar con mis compras a cuotas</button><div data-comparacion-fin class="pila" style="margin-top:12px"></div>`);
  const boton = bloque.querySelector('[data-comparar-fin]');
  boton.addEventListener('click', () => {
    const { compras, movimientos } = obtenerDatos();
    bloque.querySelector('[data-comparacion-fin]').innerHTML = pintarComparacionFin(
      compararFinanciamientos(lectura, { tarjeta, compras, movimientos, hoy: hoyISO() }));
    boton.remove();
  });
}

/** Uno: su propia lectura. Varios: partes de un mismo documento, una sola lectura. */
async function pedirLectura({ asistente }, archivos) {
  if (archivos.length === 1) return asistente.leerEstado(await aBase64(archivos[0]), tipoDe(archivos[0]));
  const partes = await Promise.all(archivos.map(async (a) => ({ archivo: await aBase64(a), tipo: tipoDe(a) })));
  return asistente.leerJuntos(partes);
}

/** Lee un documento (uno o varios archivos) y lo pinta en su propio bloque. */
async function leer(ctx, archivos, bloque) {
  if (archivos.reduce((n, a) => n + a.size, 0) > MAX_BYTES) {
    bloque.innerHTML = mensaje('Es muy grande (máximo 7 MB).', 'warn');
    return;
  }
  bloque.innerHTML = mensaje('Leyendo… puede tardar unos segundos.');
  try {
    const { lectura, quedan } = await pedirLectura(ctx.contexto, archivos);
    const revision = revisarLectura(lectura);
    bloque.parentElement.dataset.orden = ordenDeLectura(lectura);
    if (lectura.tipo === 'financiamientos') {
      bloque.innerHTML = pintarLecturaFin(lectura, revision, quedan);
      if (revision.cuadra) conectarFinanciamientos(bloque, lectura, ctx);
      return;
    }
    bloque.innerHTML = pintarLectura(lectura, revision, quedan);
    if (revision.cuadra) conectarComparar(bloque, lectura, ctx);
  } catch (e) {
    bloque.innerHTML = mensaje(e.message || 'No se pudo leer el estado de cuenta.', 'warn');
  }
}

/* Uno tras otro, no en paralelo: cada lectura descuenta cupo y así, si se
   acaba, los que faltan lo dicen en vez de fallar todos a la vez. */
async function leerVarios(ctx, documentos, resultado) {
  const bloques = documentos.map((archivos) => {
    const seccion = document.createElement('section');
    seccion.className = 'pila';
    const nombre = archivos.length === 1 ? archivos[0].name : `${archivos.length} archivos juntos`;
    seccion.innerHTML = `<p style="font-weight:550;margin:8px 0 0">${escapar(nombre)}</p><div></div>`;
    resultado.append(seccion);
    return seccion.lastElementChild;
  });
  for (let i = 0; i < documentos.length; i += 1) await leer(ctx, documentos[i], bloques[i]);
  if (documentos.length > 1) ordenar(resultado);
}

/* Varios documentos: del más viejo al más nuevo, porque arreglar uno cambia lo
   que se compara en el siguiente (calc/estado-cuenta.js → ordenDeLectura). */
function ordenar(resultado) {
  const secciones = [...resultado.querySelectorAll(':scope > section')];
  secciones.sort((a, b) => (a.dataset.orden ?? '9').localeCompare(b.dataset.orden ?? '9'))
    .forEach((s) => resultado.append(s));
  resultado.insertAdjacentHTML('afterbegin', mensaje('Están en orden, del más viejo al más nuevo: '
    + 'revísalos así. Si arreglas uno, los que tengas abiertos se vuelven a comparar solos.'));
}

/** Al aplicar arreglos en una comparación, las demás abiertas se recalculan con los datos nuevos. */
const recompararOtras = (resultado) => (origen) => resultado.querySelectorAll('[data-comparacion]')
  .forEach((el) => { if (el !== origen && el.recomparar && !el.querySelector('[data-deshacer]')) el.recomparar(); });

/** Cada archivo es un documento, o todos juntos son uno solo. */
function agrupar(archivos, juntos) {
  if (juntos && archivos.length > 1) return [archivos.slice(0, MAX_JUNTOS)];
  return archivos.slice(0, MAX_ARCHIVOS).map((a) => [a]);
}

/**
 * @param obtenerDatos () => { movimientos, compras, categorias } con los datos de ahora
 * @param alCambiar    () => Promise, para recargar después de aplicar arreglos
 */
export function abrirLecturaEstado(contexto, tarjeta, obtenerDatos, alCambiar) {
  const { hoja } = abrirSheet({ titulo: `Estado de cuenta · ${escapar(tarjeta.nombre)}`, cuerpo: CUERPO });
  const entrada = hoja.querySelector('[data-estado-archivo]');
  const resultado = hoja.querySelector('[data-estado-resultado]');
  const juntos = hoja.querySelector('[data-estado-juntos]');
  entrada.addEventListener('change', async () => {
    const archivos = [...entrada.files];
    if (!archivos.length) return;
    const tope = juntos.checked ? MAX_JUNTOS : MAX_ARCHIVOS;
    resultado.innerHTML = archivos.length > tope
      ? mensaje(`Son ${archivos.length} archivos: se leen los primeros ${tope}.`, 'warn') : '';
    entrada.disabled = true;
    await leerVarios({ contexto, tarjeta, obtenerDatos, alCambiar, alAplicar: recompararOtras(resultado) },
                     agrupar(archivos, juntos.checked), resultado);
    entrada.disabled = false;
    entrada.value = '';
  });
}
