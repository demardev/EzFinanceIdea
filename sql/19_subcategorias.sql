-- ============================================================================
--  Subcategorías. Idempotente.
--
--  Una subcategoría es una categoría con `padre_id`: "Restaurantes" dentro de
--  "Comida". Un movimiento apunta a la principal o a una sub, igual que hoy.
--  Reglas que cuida la base (la app solo las muestra):
--   - Un solo nivel: la madre no puede ser a su vez subcategoría, y una
--     categoría con subcategorías no puede volverse sub de otra.
--   - La sub es del mismo tipo de movimiento que su madre: lo toma de ella.
--     Si la madre cambia de tipo, sus subs cambian con ella.
--   - De tu propio usuario.
--   - Al borrar la madre se borran sus subs; sus movimientos se quedan sin
--     categoría (set null), como al borrar cualquier categoría.
-- ============================================================================

alter table categorias
  add column if not exists padre_id uuid references categorias(id) on delete cascade;

create index if not exists idx_categorias_padre on categorias (padre_id);

create or replace function categorias_revisar_padre() returns trigger
language plpgsql as $$
declare madre categorias%rowtype;
begin
  if new.padre_id is null then return new; end if;
  if new.padre_id = new.id then
    raise exception 'Una categoría no puede ir dentro de sí misma.';
  end if;
  select * into madre from categorias where id = new.padre_id;
  if not found or madre.user_id <> new.user_id then
    raise exception 'La categoría principal no existe.';
  end if;
  if madre.padre_id is not null then
    raise exception 'Una subcategoría no puede tener subcategorías.';
  end if;
  if exists (select 1 from categorias where padre_id = new.id) then
    raise exception 'Esta categoría tiene subcategorías: no puede ir dentro de otra.';
  end if;
  new.tipo := madre.tipo;
  return new;
end $$;

drop trigger if exists categorias_revisar_padre on categorias;
create trigger categorias_revisar_padre
  before insert or update of padre_id, tipo on categorias
  for each row execute function categorias_revisar_padre();

/* La madre cambia de tipo: sus subs la siguen. */
create or replace function categorias_tipo_a_subs() returns trigger
language plpgsql as $$
begin
  update categorias set tipo = new.tipo where padre_id = new.id and tipo <> new.tipo;
  return null;
end $$;

drop trigger if exists categorias_tipo_a_subs on categorias;
create trigger categorias_tipo_a_subs
  after update of tipo on categorias
  for each row when (old.tipo is distinct from new.tipo and new.padre_id is null)
  execute function categorias_tipo_a_subs();
