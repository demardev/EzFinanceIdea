-- ============================================================================
--  Lotes de arreglos que aplicó el asistente de tarjetas, para poder
--  deshacerlos después de cerrar la hoja. Idempotente.
--
--  `reversas` es la lista de pasos para volver atrás, como datos (no código):
--    { op: 'eliminar_mov', id }                    un movimiento que se agregó
--    { op: 'actualizar_mov', id, cambios }         un monto o una fecha que se cambió
--    { op: 'eliminar_compra', id }                 una compra a cuotas o un traslado nuevos
--    { op: 'restaurar_cuotas', compra_id, compra, cuotas }   cuotas que se movieron
--    { op: 'actualizar_tarjeta', id, cambios }     la tarjeta que se empezó con un estado de cuenta
--  Se ejecutan del último al primero (js/pages/tarjetas/arreglos.js) y el lote se borra.
-- ============================================================================

create table if not exists asistente_cambios (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tarjeta_id  uuid not null references tarjetas(id) on delete cascade,
  creado      timestamptz not null default now(),
  descripcion text not null,
  reversas    jsonb not null check (jsonb_typeof(reversas) = 'array')
);
create index if not exists idx_asistente_cambios on asistente_cambios (user_id, tarjeta_id, creado desc);

alter table asistente_cambios enable row level security;
drop policy if exists asistente_cambios_propios on asistente_cambios;
create policy asistente_cambios_propios on asistente_cambios
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, delete on asistente_cambios to authenticated;
