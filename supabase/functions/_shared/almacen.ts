// ============================================================
// EL ALMACÉN (zona común) — una sola regla para todo el servidor (2026-12-03)
// ============================================================
// Qué laboratorio es el almacén lo marca Gestión en Ubicaciones (interruptor
// «🏬 Almacén» en la cabecera de cada laboratorio): cada sitio de ese
// laboratorio lleva `extra.sistema_almacen = true`. No es una columna: va en
// el `extra` de los campos propios, con el prefijo `sistema_` reservado (ver
// crear_campo_propio en gestionar-configuracion), así que no hubo migración.
//
// Mientras no haya NINGÚN sitio marcado, vale la regla de antes (código «…-ZC…»
// o las palabras «zona común» / «almacén» en el catálogo), para que nada cambie
// hasta que se marque. Espejo en el cliente: esZonaComun() en js/config.js.

export const MARCA_ALMACEN = "sistema_almacen";
const RE_ZC = /(^|[-\s])ZC([-\s.]|$)/i;

/** ¿Hay algún sitio marcado como almacén? (si no, se usa la regla de antes) */
export async function hayAlmacenMarcado(supabaseAdmin: any): Promise<boolean> {
  const { count } = await supabaseAdmin.from("ubicaciones")
    .select("id_ubicacion", { count: "exact", head: true }).eq(`extra->>${MARCA_ALMACEN}`, "true");
  return (count ?? 0) > 0;
}

/** ¿Este sitio (id de ubicación) es del almacén? */
export async function esUbicacionAlmacen(supabaseAdmin: any, idUbicacion: string | null | undefined): Promise<boolean> {
  const id = String(idUbicacion || "").trim();
  if (!id) return false;
  const [{ data: ub }, marcado] = await Promise.all([
    // select('*'): sin la columna `extra` (base sin la migración) pedirla por nombre
    // hace fallar la lectura entera y se perdía la regla de antes.
    supabaseAdmin.from("ubicaciones").select("*")
      .eq("id_ubicacion", id).maybeSingle(),
    hayAlmacenMarcado(supabaseAdmin),
  ]);
  if (marcado) return ub?.extra?.[MARCA_ALMACEN] === true;
  if (RE_ZC.test(id)) return true;
  const texto = [ub?.laboratorio_aula, ub?.zona, ub?.subzona, ub?.descripcion_completa].join(" ").toLowerCase();
  return /(común|comun|almacén|almacen)/.test(texto);
}

/**
 * Lo mismo para un texto de ubicación que puede no ser un ID del catálogo
 * (equipos.ubicacion guarda a veces «Lab 205» o «205-ZC»).
 */
export async function esTextoUbicacionAlmacen(supabaseAdmin: any, texto: string | null | undefined): Promise<boolean> {
  const t = String(texto || "").trim();
  if (!t) return false;
  const { data: ub } = await supabaseAdmin.from("ubicaciones").select("id_ubicacion").eq("id_ubicacion", t).maybeSingle();
  if (ub) return esUbicacionAlmacen(supabaseAdmin, t);
  if (await hayAlmacenMarcado(supabaseAdmin)) return false;
  return RE_ZC.test(t) || /zona com[uú]n/i.test(t);
}
