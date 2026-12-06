// Módulo Ubicaciones — mismo patrón que gestionar-proveedor. Solo Admin/Gestor.
// A diferencia de Proveedores, el ID_Ubicacion lo escribe la persona a mano
// (no se genera solo) y puede cambiarlo al editar — por eso "actualizar"
// necesita id_original (la fila que se edita) además de id_ubicacion (el
// valor nuevo, que puede ser el mismo o uno corregido). Ese ID es la clave
// primaria: renombrarlo solo funciona porque las claves ajenas que apuntan
// aquí están en ON UPDATE CASCADE (scripts/migrar_fk_ubicacion_cascade.py) y
// porque al final de "actualizar" se repasan a mano las columnas de texto
// sin FK. Al añadir una tabla nueva que guarde el ID de una ubicación,
// darle la FK con on update cascade en vez de un text suelto.
// "eliminar" solo borra de verdad una ubicación que no usa nadie; si hay
// equipos o lotes dentro devuelve el recuento y el cliente ofrece
// "cambiar_estado" (activa=false), que la retira de los selectores sin
// romper lo que ya apunta a ella.
import { requireAdminOrGestor, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";
//
// LABORATORIOS (2026-12-06, tabla `laboratorios`, migración 20261206120000): cada
// laboratorio tiene ficha propia — nombre, descripción, si es el almacén y qué
// módulos (ciclo + módulo) se imparten en él. "guardar_laboratorio" crea o edita
// (renombrar arrastra sus sitios por la FK en cascada) y "eliminar_laboratorio"
// solo borra uno sin sitios.
import { leerExtra } from "../_shared/campos_propios.ts";

const limpio = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

// ¿El error es que la tabla `laboratorios` no existe (base sin la migración)?
const sinTablaLaboratorios = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /laboratorios/.test(e.message || "") && /exist|schema cache/i.test(e.message || ""));
const MSG_SIN_TABLA = "La base de datos aún no tiene laboratorios con ficha propia: falta aplicar la migración 20261206120000_laboratorios.";

// Módulos que se imparten en el laboratorio: [{ciclo, modulo}], sin repetidos.
function leerModulosLab(v: unknown): { ciclo: string; modulo: string }[] | { error: string } {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return { error: "modulos debe ser una lista" };
  if (v.length > 300) return { error: "Demasiados módulos" };
  const vistos = new Set<string>();
  const out: { ciclo: string; modulo: string }[] = [];
  for (const x of v) {
    const ciclo = limpio((x as Record<string, unknown>)?.ciclo).slice(0, 120);
    const modulo = limpio((x as Record<string, unknown>)?.modulo).slice(0, 120);
    if (!modulo) continue;
    const k = ciclo + "|" + modulo;
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push({ ciclo, modulo });
  }
  return out;
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonError("Método no permitido", 405);

  const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
  if (authError) return authError;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError("Cuerpo inválido (se esperaba JSON)", 400);
  }

  const accion = String(body.accion || "");
  const idUbicacion = String(body.id_ubicacion || "").trim();
  const laboratorioAula = String(body.laboratorio_aula || "").trim();

  const ACCIONES = ["crear", "actualizar", "eliminar", "cambiar_estado", "guardar_laboratorio", "eliminar_laboratorio"];
  if (!ACCIONES.includes(accion)) {
    return jsonError(`accion debe ser una de: ${ACCIONES.join(", ")}`, 400);
  }

  // ----------------------------------------------------------
  // ELIMINAR — nunca a ciegas. Una ubicación la referencian equipos, lotes de
  // material y el catalogo legacy de material; `material_ubicaciones` ademas la
  // exige NOT NULL, así que un DELETE con lotes dentro revienta con un 23503
  // ilegible. Se cuenta primero y, si hay algo colgando, se devuelve 200 con el
  // detalle (mismo patrón que el bloqueo de IA en residuos: 200 para que
  // callEdgeFunction no lo convierta en throw y el cliente pueda ofrecer
  // desactivarla en su lugar).
  // ----------------------------------------------------------
  if (accion === "eliminar") {
    if (!idUbicacion) return jsonError("Falta id_ubicacion", 400);

    const cuenta = async (tabla: string, campo: string) => {
      const { count, error } = await supabaseAdmin.from(tabla)
        .select("*", { count: "exact", head: true }).eq(campo, idUbicacion);
      if (error) throw new Error(`${tabla}: ${error.message}`);
      return count ?? 0;
    };

    let enUso;
    try {
      enUso = {
        equipos: await cuenta("equipos", "ubicacion"),
        lotes: await cuenta("material_ubicaciones", "id_ubicacion"),
        material: await cuenta("material", "ubicacion"),
      };
    } catch (e) {
      return jsonError(`No se pudo comprobar si la ubicación está en uso: ${e.message}`, 400);
    }

    const total = enUso.equipos + enUso.lotes + enUso.material;
    if (total > 0) return jsonOk({ eliminada: false, en_uso: enUso });

    const { error } = await supabaseAdmin.from("ubicaciones")
      .delete().eq("id_ubicacion", idUbicacion);
    if (error) {
      if (error.code === "23503") {
        return jsonOk({ eliminada: false, en_uso: { ...enUso, otros: 1 } });
      }
      return jsonError(`No se pudo eliminar: ${error.message}`, 400);
    }
    return jsonOk({ eliminada: true });
  }

  // ----------------------------------------------------------
  // CAMBIAR_ESTADO — la salida digna de una ubicación que ya no se usa pero
  // que sigue nombrada en equipos o lotes: deja de aparecer en los selectores
  // sin romper nada de lo que ya apunta a ella.
  // ----------------------------------------------------------
  if (accion === "cambiar_estado") {
    if (!idUbicacion) return jsonError("Falta id_ubicacion", 400);
    const activa = body.activa === true;
    const { data, error } = await supabaseAdmin.from("ubicaciones")
      .update({ activa }).eq("id_ubicacion", idUbicacion).select().single();
    if (error) return jsonError(`No se pudo cambiar el estado: ${error.message}`, 400);
    if (!data) return jsonError(`No se encontró la ubicación "${idUbicacion}"`, 404);
    return jsonOk({ ubicacion: data });
  }

  // ----------------------------------------------------------
  // GUARDAR_LABORATORIO — crear (sin nombre_original) o editar la ficha de un
  // laboratorio. Renombrar arrastra `ubicaciones.laboratorio_aula` sola (FK
  // ON UPDATE CASCADE).
  // ----------------------------------------------------------
  if (accion === "guardar_laboratorio") {
    const nombre = limpio(body.nombre);
    const original = limpio(body.nombre_original);
    if (!nombre || nombre.length > 60) return jsonError("El nombre del laboratorio es obligatorio (60 caracteres como mucho)", 400);
    const descripcion = limpio(body.descripcion).slice(0, 500) || null;
    const modulos = leerModulosLab(body.modulos);
    if ("error" in modulos) return jsonError(modulos.error, 400);
    const datos = { nombre, descripcion, es_almacen: body.es_almacen === true, modulos, actualizado_en: new Date().toISOString() };

    if (!original) {
      const { data, error } = await supabaseAdmin.from("laboratorios").insert(datos).select().single();
      if (error) {
        if (sinTablaLaboratorios(error)) return jsonError(MSG_SIN_TABLA, 409);
        if (error.code === "23505") return jsonError(`Ya hay un laboratorio «${nombre}»`, 409);
        return jsonError(`No se pudo crear: ${error.message}`, 400);
      }
      return jsonOk({ laboratorio: data });
    }
    const { data, error } = await supabaseAdmin.from("laboratorios").update(datos).eq("nombre", original).select().maybeSingle();
    if (error) {
      if (sinTablaLaboratorios(error)) return jsonError(MSG_SIN_TABLA, 409);
      if (error.code === "23505") return jsonError(`Ya hay otro laboratorio «${nombre}»`, 409);
      return jsonError(`No se pudo guardar: ${error.message}`, 400);
    }
    if (!data) return jsonError(`No se encontró el laboratorio «${original}»`, 404);
    return jsonOk({ laboratorio: data, renombrado: original !== nombre });
  }

  // ----------------------------------------------------------
  // ELIMINAR_LABORATORIO — solo uno sin sitios (la FK tampoco lo dejaría).
  // ----------------------------------------------------------
  if (accion === "eliminar_laboratorio") {
    const nombre = limpio(body.nombre);
    if (!nombre) return jsonError("Falta el nombre del laboratorio", 400);
    const { count } = await supabaseAdmin.from("ubicaciones")
      .select("id_ubicacion", { count: "exact", head: true }).eq("laboratorio_aula", nombre);
    if (count) return jsonError(`«${nombre}» tiene ${count} sitio(s). Pásalos a otro laboratorio o bórralos antes.`, 409);
    const { error } = await supabaseAdmin.from("laboratorios").delete().eq("nombre", nombre);
    if (error) {
      if (sinTablaLaboratorios(error)) return jsonError(MSG_SIN_TABLA, 409);
      return jsonError(`No se pudo borrar: ${error.message}`, 400);
    }
    return jsonOk({ eliminado: true });
  }

  if (!idUbicacion || !laboratorioAula) {
    return jsonError("id_ubicacion y laboratorio_aula son obligatorios", 400);
  }

  // Campos propios del centro: solo si vienen (ver _shared/campos_propios.ts)
  const extra = leerExtra(body.extra);
  if (extra && "error" in extra) return jsonError(extra.error, 400);
  const datos = {
    ...(extra ? { extra: extra.valor } : {}),
    id_ubicacion: idUbicacion,
    laboratorio_aula: laboratorioAula,
    zona: body.zona ? String(body.zona) : null,
    subzona: body.subzona ? String(body.subzona) : null,
    descripcion_completa: body.descripcion_completa ? String(body.descripcion_completa) : null,
  };

  if (accion === "crear") {
    const { data, error } = await supabaseAdmin.from("ubicaciones")
      .insert({ ...datos, activa: true }).select().single();
    if (error) {
      if (error.code === "23505") return jsonError(`Ya existe una ubicación con el ID "${idUbicacion}"`, 409);
      if (error.code === "23503") return jsonError(`No existe el laboratorio «${laboratorioAula}»: créalo antes con «+ Nuevo laboratorio»`, 409);
      return jsonError(`No se pudo crear: ${error.message}`, 400);
    }
    return jsonOk({ ubicacion: data });
  }

  // actualizar
  const idOriginal = String(body.id_original || "").trim();
  if (!idOriginal) return jsonError("Falta id_original para actualizar", 400);

  const { data, error } = await supabaseAdmin.from("ubicaciones")
    .update(datos).eq("id_ubicacion", idOriginal).select().single();
  if (error) {
    if (error.code === "23505") return jsonError(`Ya existe una ubicación con el ID "${idUbicacion}"`, 409);
    if (error.code === "23503") return jsonError(`No existe el laboratorio «${laboratorioAula}»: créalo antes con «+ Nuevo laboratorio»`, 409);
    return jsonError(`No se pudo actualizar: ${error.message}`, 400);
  }
  if (!data) return jsonError(`No se encontró la ubicación "${idOriginal}"`, 404);

  // ----------------------------------------------------------
  // RENOMBRAR — el ID es la clave primaria, así que cambiarlo arrastra por
  // clave ajena en cascada lo que sí la tiene (`material_ubicaciones`,
  // `propuestas_material`, `propuestas_ubicacion_equipo`). Pero `equipos.ubicacion`
  // y `material.ubicacion` guardan el ID como TEXTO suelto, sin FK (ver el
  // comentario de schema.sql: datos pendientes de limpiar) — si no se repasan
  // aquí, el equipo se queda nombrando una ubicación que ya no existe y
  // desaparece de su laboratorio sin que nadie lo toque. Coincidencia exacta:
  // los campos que aún llevan texto libre tipo "Lab 205" no se tocan.
  // ----------------------------------------------------------
  const renombrada = { equipos: 0, material: 0 };
  if (idUbicacion !== idOriginal) {
    const arrastrar = async (tabla: string, campo: string) => {
      const { data: filas, error: errUp } = await supabaseAdmin.from(tabla)
        .update({ [campo]: idUbicacion }).eq(campo, idOriginal).select(campo);
      if (errUp) throw new Error(`${tabla}: ${errUp.message}`);
      return filas?.length ?? 0;
    };
    try {
      renombrada.equipos  = await arrastrar("equipos", "ubicacion");
      renombrada.material = await arrastrar("material", "ubicacion");
    } catch (e) {
      return jsonError(
        `La ubicación se renombró a "${idUbicacion}", pero no se pudieron actualizar ` +
        `las referencias: ${e.message}. Recarga y revisa los equipos de esa zona.`, 400);
    }
  }

  return jsonOk({ ubicacion: data, id_original: idOriginal, renombrada });
});
