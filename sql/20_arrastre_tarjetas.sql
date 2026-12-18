-- Las tarjetas sin bajar todo su historial (ver js/calc/arrastre-tarjetas.js).
-- Lo suelto (sin compra a cuotas) anterior a `desde` que toca una tarjeta,
-- sumado por tipo y tarjetas: unas pocas filas aunque haya miles. La app las
-- mete como movimientos viejos y la cascada de pagos da la misma deuda.
-- Es la misma regla que agruparAnteriores() en JS, que es la que se prueba.

create or replace function arrastre_de_tarjetas(desde date)
returns table (tipo tipo_mov, tarjeta_id uuid, tarjeta_destino_id uuid, monto numeric)
language sql stable security invoker as $$
  select m.tipo, m.tarjeta_id, m.tarjeta_destino_id, sum(m.monto)
  from movimientos m
  where m.user_id = auth.uid() and m.fecha < desde and m.compra_id is null
    and (m.tarjeta_id is not null or m.tarjeta_destino_id is not null)
  group by m.tipo, m.tarjeta_id, m.tarjeta_destino_id;
$$;

grant execute on function arrastre_de_tarjetas(date) to authenticated;

-- Lo que la app sí baja fila por fila: lo reciente y las cuotas.
create index if not exists idx_mov_tarjeta_destino on movimientos (tarjeta_destino_id, fecha);
