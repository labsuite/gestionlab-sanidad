-- Quita material.contenido_envase / contenido_unidad (2026-12-07)
--
-- Se añadieron el mismo día (20261207150000_material_contenido_envase) como «cuánto trae cada
-- envase» del material. Paloma: no tiene sentido como dato del material, porque cada compra
-- puede traer un envase distinto (una vez cajas de 10, otra de 100). Lo que trae cada envase
-- es de cada compra y sale de su factura leída; el campo nunca llegó a tener datos.

alter table public.material drop constraint if exists material_contenido_envase_positivo;
alter table public.material
  drop column if exists contenido_envase,
  drop column if exists contenido_unidad;
