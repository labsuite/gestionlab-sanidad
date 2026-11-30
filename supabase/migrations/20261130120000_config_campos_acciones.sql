-- config_campos y config_acciones · ocultar y renombrar campos, ocultar botones (PFFP, 2026-11-30)
--
-- Solo AÑADE dos tablas nuevas y vacías. No toca ninguna tabla ni regla que ya exista.
-- Mientras no tengan filas, la app funciona exactamente igual que hoy: todos los campos
-- y botones a la vista y con sus nombres de siempre.
--
-- Una fila por campo o botón que el centro ha cambiado. Los identificadores son siempre
-- los fijos del catálogo del código (js/configuracion.js: CAMPOS_APP, ACCIONES_APP),
-- nunca el nombre visible.
--
-- Acceso: lee cualquier sesión (las pantallas necesitan saber qué ocultar). Escribe solo
-- el servidor (Edge Function gestionar-configuracion, que exige Administrador). anon, nada.
-- ⚠ Ocultar NO es prohibir: un botón oculto sigue permitido por el servidor, y un campo
-- oculto conserva su valor. Lo que haya que impedir es un permiso, no una configuración.

create table if not exists public.config_campos (
  entidad        text        not null check (entidad ~ '^[a-z][a-z0-9_]{1,39}$'),
  campo_id       text        not null check (campo_id ~ '^[a-z][a-z0-9_]{1,59}$'),
  activo         boolean     not null default true,
  nombre         text        check (nombre is null or char_length(nombre) between 1 and 60),
  actualizado_en timestamptz not null default now(),
  primary key (entidad, campo_id)
);

create table if not exists public.config_acciones (
  id_accion      text        primary key check (id_accion ~ '^[a-z][a-z0-9_-]{1,39}\.[a-z][a-z0-9_-]{1,39}$'),
  visible        boolean     not null default true,
  actualizado_en timestamptz not null default now()
);

alter table public.config_campos enable row level security;
alter table public.config_acciones enable row level security;

revoke all on table public.config_campos from anon, authenticated;
revoke all on table public.config_acciones from anon, authenticated;
grant select on table public.config_campos to authenticated;
grant select on table public.config_acciones to authenticated;
grant all on table public.config_campos to service_role;
grant all on table public.config_acciones to service_role;

drop policy if exists config_campos_leer on public.config_campos;
create policy config_campos_leer on public.config_campos
  for select to authenticated
  using (true);

drop policy if exists config_acciones_leer on public.config_acciones;
create policy config_acciones_leer on public.config_acciones
  for select to authenticated
  using (true);
