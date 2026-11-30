-- Ciclos y módulos propios: lectura con sesión (propuesta 3 del PFFP, 2026-11-30)
--
-- Las tablas ciclos, modulos y modulo_ciclo existen desde la base limpia, con RLS y sin
-- ninguna regla, así que la app no las podía leer. Desde ahora, donde no hay Trebello, la
-- pestaña «Ciclos y módulos» de Usuarios las rellena y el resto de la app lee de ellas.
--
-- · Lee cualquier sesión (los ciclos y módulos salen en fichas, filtros y en la hoja de
--   pedido). anon, nada.
-- · Escribe solo el servidor (Edge Function gestionar-usuario, Admin/Gestor): se quitan a
--   `authenticated` los permisos de escritura que tenía por defecto y nadie usaba.
-- No toca ningún dato.

drop policy if exists ciclos_leer on public.ciclos;
create policy ciclos_leer on public.ciclos for select to authenticated using (true);

drop policy if exists modulos_leer on public.modulos;
create policy modulos_leer on public.modulos for select to authenticated using (true);

drop policy if exists modulo_ciclo_leer on public.modulo_ciclo;
create policy modulo_ciclo_leer on public.modulo_ciclo for select to authenticated using (true);

revoke insert, update, delete, truncate, references, trigger on public.ciclos       from authenticated;
revoke insert, update, delete, truncate, references, trigger on public.modulos      from authenticated;
revoke insert, update, delete, truncate, references, trigger on public.modulo_ciclo from authenticated;
grant select on public.ciclos, public.modulos, public.modulo_ciclo to authenticated;
