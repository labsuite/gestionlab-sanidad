-- laboratorios.zonas · las zonas de cada laboratorio, definidas en su ficha (2026-12-07)
--
-- Hasta ahora la «zona» de un sitio era solo el primer tramo de su localización
-- (`ubicaciones.zona`, «Isla central · 2ª balda» → «Isla central»), escrito a mano sitio
-- a sitio: salían zonas sueltas o repetidas con otro nombre. Desde esta migración cada
-- laboratorio lleva en su ficha la lista de sus zonas, en el orden en que se recorren:
--   · zonas — [{"nombre": "Isla central", "descripcion": "La mesa grande del medio"}, ...]
-- El sitio sigue guardando la zona como primer tramo de `ubicaciones.zona` (no hay
-- columna nueva en `ubicaciones`): en su ficha se elige la zona de un desplegable con las
-- de su laboratorio y se escribe aparte la posición. Renombrar una zona en la ficha del
-- laboratorio reescribe ese primer tramo en sus sitios; ponerle el nombre de otra las
-- junta (gestionar-ubicacion → guardar_laboratorio).
--
-- Acceso: el de la tabla (lee cualquier sesión, escribe solo el servidor).
-- Necesita `laboratorios` (20261206120000_laboratorios).

alter table public.laboratorios
  add column if not exists zonas jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'laboratorios_zonas_es_lista') then
    alter table public.laboratorios
      add constraint laboratorios_zonas_es_lista check (jsonb_typeof(zonas) = 'array');
  end if;
end $$;

comment on column public.laboratorios.zonas is
  'Zonas del laboratorio en orden: [{nombre, descripcion}]. Primer tramo de ubicaciones.zona.';

-- Cada laboratorio empieza con las zonas que ya usan sus sitios, en el orden de sus
-- códigos. Solo los que aún no tienen ninguna (volver a aplicarla no pisa nada).
update public.laboratorios l
   set zonas = z.lista
  from (
    select laboratorio_aula,
           jsonb_agg(jsonb_build_object('nombre', zona, 'descripcion', '') order by primero) as lista
      from (
        select laboratorio_aula, btrim(split_part(zona, ' · ', 1)) as zona, min(id_ubicacion) as primero
          from public.ubicaciones
         where laboratorio_aula is not null and btrim(split_part(coalesce(zona, ''), ' · ', 1)) <> ''
         group by laboratorio_aula, btrim(split_part(zona, ' · ', 1))
      ) s
     group by laboratorio_aula
  ) z
 where z.laboratorio_aula = l.nombre
   and l.zonas = '[]'::jsonb;
