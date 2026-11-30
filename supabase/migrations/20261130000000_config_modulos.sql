-- config_modulos · encender, apagar y renombrar módulos (PFFP, 2026-11-30)
--
-- Solo AÑADE una tabla nueva y vacía. No toca ninguna tabla ni regla que ya exista.
-- Mientras no tenga filas, la app funciona exactamente igual que hoy: todos los
-- módulos encendidos y con sus nombres de siempre.
--
-- Una fila por módulo que el centro ha cambiado. `id_modulo` es siempre un
-- identificador fijo del catálogo del código (js/modulos.js: 'reservas',
-- 'congelados'…), nunca el nombre visible.
--
-- Acceso: lee cualquier sesión (el menú necesita saber qué ocultar). Escribe solo el
-- servidor (Edge Function gestionar-configuracion, que exige Administrador). anon, nada.
-- La configuración OCULTA; los permisos de cada módulo siguen igual en el servidor.

create table if not exists public.config_modulos (
  id_modulo      text        primary key check (id_modulo ~ '^[a-z][a-z0-9-]{1,39}$'),
  activo         boolean     not null default true,
  nombre         text        check (nombre is null or char_length(nombre) between 1 and 40),
  actualizado_en timestamptz not null default now()
);

alter table public.config_modulos enable row level security;

revoke all on table public.config_modulos from anon, authenticated;
grant select on table public.config_modulos to authenticated;
grant all on table public.config_modulos to service_role;

drop policy if exists config_modulos_leer on public.config_modulos;
create policy config_modulos_leer on public.config_modulos
  for select to authenticated
  using (true);
