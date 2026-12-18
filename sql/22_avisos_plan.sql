-- ============================================================================
--  Avisos del Plan: el aviso de la mañana (7 am) con lo que la agenda tiene
--  para hoy, y el estado del plan que se avisó la última vez, para decir un
--  cambio (alcanza → justo → no alcanza) una sola vez y no cada noche.
--  Requiere sql/09_avisos_programados.sql. Idempotente: se puede volver a correr.
-- ============================================================================

-- Sin políticas a propósito: solo la lee y la escribe la función `avisar`,
-- con la llave de servicio. La app no la necesita.
create table if not exists avisos_estado (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nivel_plan text,
  actualizado timestamptz not null default now()
);
alter table avisos_estado enable row level security;
revoke all on avisos_estado from anon, authenticated;

-- ------------------------------------------------------ aviso de la mañana --
-- pg_cron corre en UTC: las 13:00 UTC son las 7:00 am en la Ciudad de México.
-- La función solo le escribe a quien hoy tiene algo en la agenda.
select cron.schedule('avisos-plan-manana', '0 13 * * *',
  $$select public.pedir_aviso('{"accion": "manana"}'::jsonb)$$);
