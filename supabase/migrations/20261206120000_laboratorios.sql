-- laboratorios · los laboratorios tienen ficha propia (2026-12-06)
--
-- Hasta ahora un laboratorio era solo el texto `ubicaciones.laboratorio_aula` de cada
-- sitio: no se podía crear uno sin sitios, y la marca de almacén se guardaba sitio a
-- sitio (`extra.sistema_almacen`). Desde esta migración cada laboratorio es una fila
-- de `laboratorios`, con su ficha (Ubicaciones → «+ Nuevo laboratorio» o ✏️ en su
-- cabecera):
--   · nombre       — lo que llevan sus sitios en `ubicaciones.laboratorio_aula`
--   · descripcion  — texto libre
--   · es_almacen   — el almacén (zona común): de allí no se apunta gasto y es donde
--                    se propone guardar lo que llega (_shared/almacen.ts, esZonaComun)
--   · modulos      — qué se imparte allí: [{"ciclo": "...", "modulo": "..."}, ...].
--                    Ciclo y módulo, no solo el módulo: el mismo módulo de dos ciclos
--                    se puede impartir en laboratorios distintos. Es un dato propio
--                    del laboratorio; el «Lab. teoría / prácticas» de cada módulo
--                    (tabla modulos, o Trebello) no se toca.
--
-- `ubicaciones.laboratorio_aula` pasa a apuntar a `laboratorios.nombre` con
-- ON UPDATE CASCADE (renombrar un laboratorio arrastra sus sitios) y sin borrado en
-- cascada (un laboratorio con sitios no se puede borrar).
--
-- Acceso: lee cualquier sesión (los selectores de sitio lo necesitan). Escribe solo el
-- servidor (gestionar-ubicacion, Administrador o Gestor). anon, nada.
-- Necesita `ubicaciones.extra` (20261130140000_campos_propios).

create table if not exists public.laboratorios (
  nombre         text        primary key
                             check (char_length(nombre) between 1 and 60 and nombre = btrim(nombre)),
  descripcion    text        check (descripcion is null or char_length(descripcion) <= 500),
  es_almacen     boolean     not null default false,
  modulos        jsonb       not null default '[]'::jsonb check (jsonb_typeof(modulos) = 'array'),
  actualizado_en timestamptz not null default now()
);

alter table public.laboratorios enable row level security;

revoke all on table public.laboratorios from anon, authenticated;
grant select on table public.laboratorios to authenticated;
grant all on table public.laboratorios to service_role;

drop policy if exists laboratorios_leer on public.laboratorios;
create policy laboratorios_leer on public.laboratorios
  for select to authenticated
  using (true);

-- Los sitios con el laboratorio escrito con espacios de más, o vacío, se arreglan antes
-- de enlazarlos (la clave ajena exige el nombre exacto).
update public.ubicaciones set laboratorio_aula = btrim(laboratorio_aula)
  where laboratorio_aula is not null and laboratorio_aula <> btrim(laboratorio_aula);
update public.ubicaciones set laboratorio_aula = null
  where laboratorio_aula is not null and laboratorio_aula = '';

-- Un laboratorio por cada nombre que ya usan los sitios de esta instalación. El que
-- tenía sitios marcados como almacén (marca anterior, por sitio) queda como almacén.
insert into public.laboratorios (nombre, es_almacen)
select laboratorio_aula, bool_or(coalesce(extra ->> 'sistema_almacen', '') = 'true')
  from public.ubicaciones
 where laboratorio_aula is not null
 group by laboratorio_aula
on conflict (nombre) do nothing;

-- La marca por sitio ya no se usa: el almacén es una propiedad del laboratorio.
update public.ubicaciones set extra = extra - 'sistema_almacen'
  where extra ? 'sistema_almacen';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ubicaciones_laboratorio_aula_fkey') then
    alter table public.ubicaciones
      add constraint ubicaciones_laboratorio_aula_fkey foreign key (laboratorio_aula)
      references public.laboratorios (nombre) on update cascade;
  end if;
end $$;
