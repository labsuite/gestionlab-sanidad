-- EJEMPLO: la tabla del módulo propio «temperaturas». Desde docs/ no se aplica nunca.
-- Para usarlo: copiar a supabase/migrations/AAAAMMDDHHMMSS_local_temperaturas.sql
-- (fecha y hora de ese momento). Una vez aplicado, ese archivo NO se cambia ni se borra.

create table public.local_temperaturas (
  id             bigint generated always as identity primary key,
  equipo         text not null check (char_length(equipo) between 1 and 80),
  temperatura    numeric(5,1) not null check (temperatura between -200 and 200),
  fuera_de_rango boolean generated always as (temperatura < 0 or temperatura > 4) stored,
  autor          text not null,
  creado_en      timestamptz not null default now()
);

-- Quién lo anotó, decidido por la base y no por el navegador: del profesorado, el nombre sin
-- el último apellido; del alumnado, el nombre de su cuenta de grupo.
create function public.local_temperaturas_autor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u record; partes text[];
begin
  select nombre, email, rol::text as rol into u from public.users where id = auth.uid() and activo;
  if u.nombre is null then raise exception 'Sin cuenta activa' using errcode = '42501'; end if;
  if u.rol = 'Alumno' then
    new.autor := case when lower(u.email) like '%@gestionlab.%' then u.nombre else 'Alumnado' end;
  else
    partes := regexp_split_to_array(btrim(u.nombre), '\s+');
    new.autor := array_to_string(case when cardinality(partes) < 3 then partes else partes[1:cardinality(partes)-1] end, ' ');
  end if;
  new.creado_en := now();
  return new;
end $$;
create trigger local_temperaturas_autor before insert on public.local_temperaturas
  for each row execute function public.local_temperaturas_autor();

-- Reglas de acceso. Sin ellas, nadie ve la tabla.
alter table public.local_temperaturas enable row level security;
revoke all on table public.local_temperaturas from anon, authenticated;
grant select, delete on table public.local_temperaturas to authenticated;
grant insert (equipo, temperatura) on table public.local_temperaturas to authenticated;

create policy local_temperaturas_leer on public.local_temperaturas
  for select to authenticated using (public.rol_sesion() is not null);
create policy local_temperaturas_anadir on public.local_temperaturas
  for insert to authenticated with check (public.rol_sesion() is not null);
create policy local_temperaturas_borrar on public.local_temperaturas
  for delete to authenticated using (public.rol_sesion() in ('Gestor', 'Administrador'));
