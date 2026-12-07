-- historico_precio.unidades_por_envase · cuánto traía cada envase EN ESA COMPRA (2026-12-07)
--
-- Lo que trae un envase es de cada compra, no del material (una vez cajas de 10, otra de
-- 100): por eso va en la fila del histórico de precios, junto a su precio. Paloma: «toda
-- información verificada es información válida». Se guarda:
--   · al aprobar un presupuesto (lo que trae cada envase según el presupuesto, revisado);
--   · al corregirlo a mano, en la revisión del presupuesto («la vez anterior traía…») o en la
--     lista de compras del historial del material.
-- La fila se queda aunque la línea desaparezca en una versión siguiente del presupuesto: sigue
-- diciendo cómo estaba el mercado. Unidades sueltas por cada unidad de la línea (1 = la línea
-- ya contaba unidades sueltas); null = no se sabe (entonces se mira la factura leída).
--
-- Acceso: el de la tabla (lee cualquier sesión, escribe solo el servidor:
-- gestionar-linea-pedido).

alter table public.historico_precio
  add column if not exists unidades_por_envase numeric;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'historico_precio_unidades_por_envase_positivo') then
    alter table public.historico_precio
      add constraint historico_precio_unidades_por_envase_positivo check (unidades_por_envase is null or unidades_por_envase > 0);
  end if;
end $$;

comment on column public.historico_precio.unidades_por_envase is
  'Unidades sueltas en cada unidad de la línea, en esa compra (verificado). Null = no se sabe.';
