-- material.contenido_envase / contenido_unidad · cuánto trae cada envase (2026-12-07)
--
-- Dato informativo de la ficha del material, para las cuentas: «cada envase trae 100 ud»,
-- «500 mL», «2,5 kg». Sirve para comparar precios por unidad suelta (presupuestos y lista
-- de compras del historial) cuando dos casas comerciales traen envases distintos (batas:
-- caja de 10 frente a bolsa de 100). NO es un bote ni una ubicación: dos bolsas con distinto
-- contenido en el mismo sitio siguen siendo el mismo bote. El contenido de cada compra sale
-- de su factura leída; este es el habitual, para cuando la factura no lo dice.
--   · contenido_envase — número (> 0) o null si no se sabe
--   · contenido_unidad — 'ud', 'mL', 'L', 'g', 'kg', 'mg'… (texto libre corto)
--
-- Acceso: el de la tabla (lee cualquier sesión, escribe solo el servidor: gestionar-material).

alter table public.material
  add column if not exists contenido_envase numeric,
  add column if not exists contenido_unidad text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'material_contenido_envase_positivo') then
    alter table public.material
      add constraint material_contenido_envase_positivo check (contenido_envase is null or contenido_envase > 0);
  end if;
end $$;

comment on column public.material.contenido_envase is
  'Cuánto trae cada envase (informativo, para comparar precios por unidad suelta). Null = no se sabe.';
comment on column public.material.contenido_unidad is
  'Unidad de contenido_envase: ud, mL, L, g, kg, mg…';
