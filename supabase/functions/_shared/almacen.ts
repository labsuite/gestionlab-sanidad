// ============================================================
// EL ALMACÉN (zona común) — una sola regla para todo el servidor
// ============================================================
// Desde 2026-12-06 los laboratorios tienen ficha propia (tabla `laboratorios`,
// migración 20261206120000): el almacén es el laboratorio con `es_almacen`, y un
// sitio es del almacén si su `laboratorio_aula` es ese laboratorio. Se marca en
// Ubicaciones, en la ficha del laboratorio (gestionar-ubicacion → guardar_laboratorio).
//
// Sin la tabla (instalación que aún no tiene la migración) vale la regla de antes
// (código «…-ZC…» o las palabras «zona común» / «almacén» en el sitio), para que nada
// cambie hasta actualizar la base. Espejo en el cliente: esZonaComun() en js/config.js.

const RE_ZC = /(^|[-\s])ZC([-\s.]|$)/i;

/** Nombres de los laboratorios marcados como almacén, o null si no existe la tabla. */
async function laboratoriosAlmacen(supabaseAdmin: any): Promise<Set<string> | null> {
  const { data, error } = await supabaseAdmin.from("laboratorios").select("nombre").eq("es_almacen", true);
  if (error) return null;
  return new Set((data || []).map((r: { nombre: string }) => r.nombre));
}

/** ¿Este sitio (id de ubicación) es del almacén? */
export async function esUbicacionAlmacen(supabaseAdmin: any, idUbicacion: string | null | undefined): Promise<boolean> {
  const id = String(idUbicacion || "").trim();
  if (!id) return false;
  const [{ data: ub }, labs] = await Promise.all([
    supabaseAdmin.from("ubicaciones").select("*").eq("id_ubicacion", id).maybeSingle(),
    laboratoriosAlmacen(supabaseAdmin),
  ]);
  if (labs) return !!ub && labs.has(ub.laboratorio_aula);
  // Regla de antes (sin tabla de laboratorios)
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
  if (await laboratoriosAlmacen(supabaseAdmin)) return false;
  return RE_ZC.test(t) || /zona com[uú]n/i.test(t);
}

/**
 * La misma regla, para muchos sitios a la vez (la búsqueda de material de la puerta de
 * Trebello): lee una sola vez los laboratorios del almacén y devuelve una función que
 * decide con la fila del sitio ya leída (`ubicaciones`, con `select("*")`).
 */
export async function reglaAlmacen(supabaseAdmin: any): Promise<(ub: any, idUbicacion: string) => boolean> {
  const labs = await laboratoriosAlmacen(supabaseAdmin);
  return (ub: any, idUbicacion: string) => {
    if (labs) return !!ub && labs.has(ub.laboratorio_aula);
    if (RE_ZC.test(String(idUbicacion || ""))) return true;
    const texto = [ub?.laboratorio_aula, ub?.zona, ub?.subzona, ub?.descripcion_completa].join(" ").toLowerCase();
    return /(común|comun|almacén|almacen)/.test(texto);
  };
}
