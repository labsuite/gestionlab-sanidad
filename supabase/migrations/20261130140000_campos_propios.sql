-- Campos propios del centro (PFFP, 2026-11-30)
--
-- Cada centro puede AÑADIR campos a sus equipos, su material y sus ubicaciones, sin
-- tocar código ni la estructura de la base: la definición va en `campos_propios` y los
-- valores, en una columna `extra` (jsonb) de cada tabla. Así un campo nuevo nunca es un
-- cambio de esquema, y las actualizaciones no chocan con lo que haya añadido cada centro.
--
-- Solo AÑADE: una tabla vacía y una columna con valor por defecto '{}' en tres tablas.
-- Mientras no haya campos propios, la app funciona exactamente igual que hoy.
--
-- Acceso a `campos_propios`: lee cualquier sesión (los formularios necesitan saber qué
-- pintar); escribe solo el servidor (Edge Function gestionar-configuracion, Administrador).
-- `extra` se escribe con el resto de la ficha (gestionar-equipo, gestionar-material,
-- gestionar-ubicacion), con los mismos permisos que ya tiene cada una. anon, nada.

create table if not exists public.campos_propios (
  entidad        text        not null check (entidad in ('equipo', 'material', 'ubicacion')),
  campo_id       text        not null check (campo_id ~ '^[a-z][a-z0-9_]{0,39}$'),
  etiqueta       text        not null check (char_length(etiqueta) between 1 and 60),
  tipo           text        not null check (tipo in ('texto', 'numero', 'fecha', 'booleano', 'lista')),
  opciones       jsonb       check (opciones is null or jsonb_typeof(opciones) = 'array'),
  orden          integer     not null default 0,
  actualizado_en timestamptz not null default now(),
  primary key (entidad, campo_id)
);

alter table public.campos_propios enable row level security;

revoke all on table public.campos_propios from anon, authenticated;
grant select on table public.campos_propios to authenticated;
grant all on table public.campos_propios to service_role;

drop policy if exists campos_propios_leer on public.campos_propios;
create policy campos_propios_leer on public.campos_propios
  for select to authenticated
  using (true);

-- Valores de los campos propios: { "<campo_id>": valor, ... }
alter table public.equipos     add column if not exists extra jsonb not null default '{}'::jsonb;
alter table public.material    add column if not exists extra jsonb not null default '{}'::jsonb;
alter table public.ubicaciones add column if not exists extra jsonb not null default '{}'::jsonb;
