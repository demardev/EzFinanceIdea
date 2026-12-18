-- "Todos los meses" en Movimientos sin bajar el historial entero.
-- Los mismos filtros que aplicar() de js/pages/movimientos/filtros.js, pero en
-- Postgres: la lista se pide de 50 en 50 (PostgREST pone order/limit/offset
-- sobre la función) y los totales llegan agrupados. La regla del dinero
-- (qué cuenta en Entró y Salió) sigue en js/calc/saldos.js.
--
-- filtros: { tipo, ambito, cuenta, cliente, categorias: [uuid], texto }
--   texto ya viene recortado y en minúsculas, como lo compara la app.

create or replace function filtrar_movimientos(hasta date, filtros jsonb)
returns setof movimientos
language sql stable security invoker as $$
  select m.* from movimientos m
  where m.user_id = auth.uid() and m.fecha <= hasta
    and (coalesce(filtros->>'tipo', '') = '' or m.tipo::text = filtros->>'tipo')
    and (coalesce(filtros->>'ambito', '') = '' or m.ambito::text = filtros->>'ambito')
    and (coalesce(filtros->>'cliente', '') = '' or m.cliente_id::text = filtros->>'cliente')
    and (coalesce(filtros->>'cuenta', '') = ''
         or filtros->>'cuenta' in (m.cuenta_id::text, m.cuenta_destino_id::text,
                                   m.tarjeta_id::text, m.tarjeta_destino_id::text))
    and (coalesce(jsonb_array_length(filtros->'categorias'), 0) = 0
         or m.categoria_id::text in (select jsonb_array_elements_text(filtros->'categorias')))
    and (coalesce(filtros->>'texto', '') = ''
         or strpos(lower(coalesce(m.descripcion, '')), filtros->>'texto') > 0
         or strpos(lower(coalesce(m.comercio, '')), filtros->>'texto') > 0
         or strpos(lower(coalesce(m.nota, '')), filtros->>'texto') > 0);
$$;

grant execute on function filtrar_movimientos(date, jsonb) to authenticated;

-- Agrupado por lo que mira totalesDelMes(): el tipo y si es cuota de un
-- traslado a minicuotas. `cuantos` da el total de filas para "Cargar más".
create or replace function totales_filtrados(hasta date, filtros jsonb)
returns table (tipo tipo_mov, de_traslado boolean, de_compra boolean, es_cuota boolean,
               monto numeric, cuantos bigint)
language sql stable security invoker as $$
  select f.tipo, f.traslado_id is not null, f.compra_id is not null,
         coalesce(f.cuota_num, 0) > 0, sum(f.monto), count(*)
  from filtrar_movimientos(hasta, filtros) f
  group by 1, 2, 3, 4;
$$;

grant execute on function totales_filtrados(date, jsonb) to authenticated;
