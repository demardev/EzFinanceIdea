/* Estado de los filtros y el sheet para editarlos. Los filtros distintos del
   mes se aplican en memoria sobre las filas del mes (a escala personal son
   decenas, y así la búsqueda responde mientras se escribe). */

import { abrirSheet } from '../../ui/sheet.js';
import { datosDe } from '../../ui/campos.js';
import { mesDe, hoyISO } from '../../calc/fechas.js';
import { esDelAmbito } from '../../ui/ambito.js';
import { camposFiltros, elegibles } from './filtros-vista.js';
import { opcionesPrincipales, opcionesSubcategorias, familiaDe } from '../../calc/categorias.js';

export function filtrosVacios() {
  return { mes: mesDe(hoyISO()), tipo: '', cuenta: '', categoria: '', subcategoria: '',
           cliente: '', texto: '', ambito: '' };
}

/* El ámbito no se cuenta: no está en este sheet sino en las pastillas de la
   pantalla, donde se ve solo cuál está elegido. */
export function cuantosActivos(f) {
  return ['tipo', 'cuenta', 'categoria', 'cliente', 'texto'].filter((k) => f[k]).length;
}

function tocaCuenta(mov, id) {
  return [mov.cuenta_id, mov.cuenta_destino_id, mov.tarjeta_id, mov.tarjeta_destino_id]
    .includes(id);
}

function coincideTexto(mov, texto) {
  const aguja = texto.trim().toLowerCase();
  if (!aguja) return true;
  return [mov.descripcion, mov.comercio, mov.nota]
    .some((campo) => String(campo || '').toLowerCase().includes(aguja));
}

/** Con subcategoría, solo esa; con solo la categoría, ella y todas sus subs. */
function categoriasBuscadas(f, categorias) {
  if (f.subcategoria) return new Set([f.subcategoria]);
  return f.categoria ? familiaDe(f.categoria, categorias) : null;
}

/** Los mismos filtros, como los recibe filtrar_movimientos() en Postgres
    (sql/21). El texto va recortado y en minúsculas, como lo compara aplicar(). */
export function filtrosDelServidor(f, categorias = []) {
  return { tipo: f.tipo, ambito: f.ambito, cuenta: f.cuenta, cliente: f.cliente,
           categorias: [...(categoriasBuscadas(f, categorias) ?? [])],
           texto: f.texto.trim().toLowerCase() };
}

/** @param categorias para que filtrar por una categoría traiga sus subs */
export function aplicar(movimientos, f, categorias = []) {
  const familia = categoriasBuscadas(f, categorias);
  return movimientos.filter((m) =>
    esDelAmbito(m, f.ambito) &&
    (!f.tipo || m.tipo === f.tipo) &&
    (!f.cuenta || tocaCuenta(m, f.cuenta)) &&
    (!familia || familia.has(m.categoria_id)) &&
    (!f.cliente || m.cliente_id === f.cliente) &&
    coincideTexto(m, f.texto));
}

/** Tocar un tipo o una categoría deja fuera lo que ya no aplica: una
    categoría de otro tipo, o una subcategoría de otra categoría. */
function elegir(estado, grupo, valor, categorias) {
  estado[grupo] = valor;
  if (grupo === 'tipo' && !opcionesPrincipales(categorias, valor).some(([id]) => id === estado.categoria)) {
    estado.categoria = '';
  }
  if (grupo !== 'subcategoria') {
    const subs = opcionesSubcategorias(estado.categoria, categorias);
    if (!subs.some(([id]) => id === estado.subcategoria)) estado.subcategoria = '';
  }
}

export function abrirSheetFiltros(filtros, datos, alAplicar) {
  const estado = { tipo: filtros.tipo, categoria: filtros.categoria,
                   subcategoria: filtros.subcategoria };
  const { hoja, cerrar } = abrirSheet({ titulo: 'Filtros', cuerpo: camposFiltros(filtros, datos, estado) });

  const zona = hoja.querySelector('[data-elegibles]');
  zona.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-elegir]');
    if (!boton) return;
    elegir(estado, boton.dataset.grupo, boton.dataset.elegir, datos.categorias);
    zona.innerHTML = elegibles(estado, datos.categorias);
  });

  const form = hoja.querySelector('#form-filtros');
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    alAplicar({ ...filtrosVacios(), ambito: filtros.ambito, ...datosDe(form), ...estado });
    cerrar();
  });
  hoja.querySelector('#btn-limpiar').addEventListener('click', () => {
    alAplicar({ ...filtrosVacios(), mes: filtros.mes, ambito: filtros.ambito });
    cerrar();
  });
}
