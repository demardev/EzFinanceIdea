/* Estado de los filtros y el sheet para editarlos. Los filtros distintos del
   mes se aplican en memoria sobre las filas del mes (a escala personal son
   decenas, y así la búsqueda responde mientras se escribe). */

import { abrirSheet } from '../../ui/sheet.js';
import { campoTexto, campoSelect, datosDe } from '../../ui/campos.js';
import { mesDe, hoyISO, sumarMeses, nombreDelMes } from '../../calc/fechas.js';
import { TIPOS, CLAVES_TIPO } from '../../movimientos/tipos.js';
import { esDelAmbito } from '../../ui/ambito.js';
import { escapar } from '../../ui/texto.js';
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

/** Doce meses hacia atrás desde el actual, más el que esté seleccionado. */
function mesesOfrecidos(actual) {
  const hoy = mesDe(hoyISO());
  const lista = [];
  for (let i = 0; i < 12; i++) lista.push(mesDe(sumarMeses(`${hoy}-01`, -i)));
  if (!lista.includes(actual)) lista.unshift(actual);
  return lista.map((m) => [m, nombreDelMes(m)]);
}

/* Si el tipo está en "Todos" se ofrecen todas las categorías; si hay un tipo
   elegido, solo las de ese tipo. Una categoría pertenece a un solo tipo, así
   que ofrecer las demás sería ofrecer un filtro que nunca da resultados. */
function opcionesCategoria(categorias, tipo) {
  return [['', 'Todas'], ...opcionesPrincipales(categorias, tipo)];
}

function opcionesSub(categorias, categoria) {
  return [['', 'Todas'], ...opcionesSubcategorias(categoria, categorias)];
}

/* La subcategoría solo aparece con una categoría elegida que tenga subs. */
function campoSubcategoria(filtros, categorias) {
  const opciones = opcionesSub(categorias, filtros.categoria);
  return `<div data-sub ${opciones.length > 1 ? '' : 'hidden'}>
    ${campoSelect({ nombre: 'subcategoria', etiqueta: 'Subcategoría', valor: filtros.subcategoria,
                    opciones })}</div>`;
}

/** Cambia las opciones de un select, conservando la elegida si sigue valiendo. */
function repintarSelect(select, opciones) {
  const elegida = select.value;
  select.innerHTML = opciones
    .map(([v, t]) => `<option value="${escapar(v)}">${escapar(t)}</option>`).join('');
  select.value = opciones.some(([v]) => v === elegida) ? elegida : '';
}

/** Tipo → categorías de ese tipo → subcategorías de esa categoría. */
function encadenarTipoYCategoria(hoja, categorias) {
  const selTipo = hoja.querySelector('[name="tipo"]');
  const selCategoria = hoja.querySelector('[name="categoria"]');
  const selSub = hoja.querySelector('[name="subcategoria"]');
  const alCambiarCategoria = () => {
    const opciones = opcionesSub(categorias, selCategoria.value);
    repintarSelect(selSub, opciones);
    hoja.querySelector('[data-sub]').hidden = opciones.length < 2;
  };
  selTipo.addEventListener('change', () => {
    repintarSelect(selCategoria, opcionesCategoria(categorias, selTipo.value));
    alCambiarCategoria();
  });
  selCategoria.addEventListener('change', alCambiarCategoria);
}

/* Solo con el ámbito Negocio: los clientes no existen fuera de él. Van
   también los archivados, porque sus movimientos viejos siguen ahí. */
function campoCliente(filtros, clientes = []) {
  if (filtros.ambito !== 'negocio' || !clientes.length) return '';
  const opciones = clientes.map((c) => [c.id, c.archivado ? `${c.nombre} (archivado)` : c.nombre]);
  return campoSelect({ nombre: 'cliente', etiqueta: 'Cliente', valor: filtros.cliente,
                       opciones: [['', 'Todos'], ...opciones] });
}

function campos(filtros, datos) {
  const cuentasYTarjetas = [
    ...datos.cuentas.map((c) => [c.id, c.nombre]),
    ...datos.tarjetas.map((t) => [t.id, `${t.nombre} (tarjeta)`]),
  ];
  return `
      <form id="form-filtros">
        ${campoSelect({ nombre: 'mes', etiqueta: 'Mes', valor: filtros.mes,
                        opciones: mesesOfrecidos(filtros.mes) })}
        ${campoSelect({ nombre: 'tipo', etiqueta: 'Tipo', valor: filtros.tipo,
                        opciones: [['', 'Todos'], ...CLAVES_TIPO.map((k) => [k, TIPOS[k].etiqueta])] })}
        ${campoSelect({ nombre: 'cuenta', etiqueta: 'Cuenta o tarjeta', valor: filtros.cuenta,
                        opciones: [['', 'Todas'], ...cuentasYTarjetas] })}
        ${campoSelect({ nombre: 'categoria', etiqueta: 'Categoría', valor: filtros.categoria,
                        opciones: opcionesCategoria(datos.categorias, filtros.tipo) })}
        ${campoSubcategoria(filtros, datos.categorias)}
        ${campoCliente(filtros, datos.clientes)}
        ${campoTexto({ nombre: 'texto', etiqueta: 'Buscar', valor: filtros.texto, requerido: false,
                       ayuda: 'En la descripción, el comercio y la nota.' })}
        <div class="pila-sm" style="margin-top:16px">
          <button class="btn btn-primario btn-bloque" type="submit">Aplicar</button>
          <button class="btn btn-bloque" type="button" id="btn-limpiar">Limpiar filtros</button>
        </div>
      </form>`;
}

export function abrirSheetFiltros(filtros, datos, alAplicar) {
  const { hoja, cerrar } = abrirSheet({
    titulo: 'Filtros',
    cuerpo: campos(filtros, datos),
  });

  encadenarTipoYCategoria(hoja, datos.categorias);

  const form = hoja.querySelector('#form-filtros');
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    alAplicar({ ...filtrosVacios(), ambito: filtros.ambito, ...datosDe(form) });
    cerrar();
  });
  hoja.querySelector('#btn-limpiar').addEventListener('click', () => {
    alAplicar({ ...filtrosVacios(), mes: filtros.mes, ambito: filtros.ambito });
    cerrar();
  });
}
