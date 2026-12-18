/* Cómo se ve el sheet de filtros. Lo que se elige tocando (tipo, categoría,
   subcategoría) va en botones y no en listas: se ve todo de un vistazo.
   Mes y cuenta siguen en listas porque son muchos y casi no se cambian. */

import { campoTexto, campoSelect } from '../../ui/campos.js';
import { escapar } from '../../ui/texto.js';
import { mesDe, hoyISO, sumarMeses, nombreDelMes } from '../../calc/fechas.js';
import { TIPOS, CLAVES_TIPO } from '../../movimientos/tipos.js';
import { opcionesPrincipales, opcionesSubcategorias } from '../../calc/categorias.js';

/** Todos los meses, y doce hacia atrás desde el actual más el que esté
    seleccionado. El mes vacío ('') es "todos". */
function mesesOfrecidos(actual) {
  const hoy = mesDe(hoyISO());
  const lista = [];
  for (let i = 0; i < 12; i++) lista.push(mesDe(sumarMeses(`${hoy}-01`, -i)));
  if (actual && !lista.includes(actual)) lista.unshift(actual);
  return [['', 'Todos los meses'], ...lista.map((m) => [m, nombreDelMes(m)])];
}

function botones(grupo, opciones, valor, clase) {
  return opciones.map(([v, t]) => `
    <button type="button" class="${clase} ${v === valor ? 'activa' : ''}"
            data-grupo="${grupo}" data-elegir="${escapar(v)}">${escapar(t)}</button>`).join('');
}

function bloqueTipo(tipo) {
  const opciones = [['', 'Todos'], ...CLAVES_TIPO.map((k) => [k, TIPOS[k].etiqueta])];
  return `<div class="pastillas pastillas-sm filtros-tipo">${botones('tipo', opciones, tipo, 'pastilla')}</div>`;
}

/* La subcategoría solo aparece con una categoría elegida que tenga subs. */
function bloqueSub(estado, categorias) {
  const subs = opcionesSubcategorias(estado.categoria, categorias);
  if (!subs.length) return '';
  const madre = categorias.find((c) => c.id === estado.categoria);
  return `<div class="filtro-sub">
    <span class="filtro-titulo">Dentro de ${escapar(madre.nombre)}</span>
    <div class="chips">${botones('subcategoria', [['', 'Todas'], ...subs], estado.subcategoria, 'chip')}</div>
  </div>`;
}

/** Lo que se repinta al tocar: tipo, categorías de ese tipo y sus subs. */
export function elegibles(estado, categorias) {
  const principales = [['', 'Todas'], ...opcionesPrincipales(categorias, estado.tipo)];
  return `
    ${bloqueTipo(estado.tipo)}
    <span class="filtro-titulo">Categoría</span>
    <div class="chips">${botones('categoria', principales, estado.categoria, 'chip')}</div>
    ${bloqueSub(estado, categorias)}`;
}

/* Solo con el ámbito Negocio: los clientes no existen fuera de él. Van
   también los archivados, porque sus movimientos viejos siguen ahí. */
function campoCliente(filtros, clientes = []) {
  if (filtros.ambito !== 'negocio' || !clientes.length) return '';
  const opciones = clientes.map((c) => [c.id, c.archivado ? `${c.nombre} (archivado)` : c.nombre]);
  return campoSelect({ nombre: 'cliente', etiqueta: 'Cliente', valor: filtros.cliente,
                       opciones: [['', 'Todos'], ...opciones] });
}

export function camposFiltros(filtros, datos, estado) {
  const cuentasYTarjetas = [
    ...datos.cuentas.map((c) => [c.id, c.nombre]),
    ...datos.tarjetas.map((t) => [t.id, `${t.nombre} (tarjeta)`]),
  ];
  return `
    <form id="form-filtros" class="form-filtros">
      ${campoTexto({ nombre: 'texto', etiqueta: 'Buscar', valor: filtros.texto, requerido: false })}
      <div class="filtros-fila">
        ${campoSelect({ nombre: 'mes', etiqueta: 'Mes', valor: filtros.mes,
                        opciones: mesesOfrecidos(filtros.mes) })}
        ${campoSelect({ nombre: 'cuenta', etiqueta: 'Cuenta o tarjeta', valor: filtros.cuenta,
                        opciones: [['', 'Todas'], ...cuentasYTarjetas] })}
      </div>
      ${campoCliente(filtros, datos.clientes)}
      <div data-elegibles>${elegibles(estado, datos.categorias)}</div>
      <div class="filtros-acciones">
        <button class="btn" type="button" id="btn-limpiar">Limpiar</button>
        <button class="btn btn-primario" type="submit">Aplicar</button>
      </div>
    </form>`;
}
