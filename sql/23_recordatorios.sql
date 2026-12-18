-- ============================================================================
--  Recordatorio del mediodía para registrar movimientos y completar el plan
--  (js/calc/recordatorios.js). Requiere sql/09_avisos_programados.sql.
--  No guarda nada: cada recordatorio sale solo en días contados. Idempotente.
-- ============================================================================

-- pg_cron corre en UTC: las 19:00 UTC son la 1:00 pm en la Ciudad de México.
select cron.schedule('avisos-recordatorio', '0 19 * * *',
  $$select public.pedir_aviso('{"accion": "recordatorio"}'::jsonb)$$);
