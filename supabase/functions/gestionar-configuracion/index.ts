// Configuración de la instalación (PFFP, 2026-11-30).
//
// · estado — qué partes opcionales están encendidas en ESTE servidor (capas de la
//   instalación), para que la pantalla oculte lo que no funcionaría. Solo dice sí o no:
//   nunca devuelve el valor de un secreto. Cualquier sesión, porque la app lo necesita
//   para pintar los botones (p. ej., sin Gemini no hay consultorio de residuos).
// · guardar_modulo — encender, apagar o renombrar un módulo (tabla config_modulos).
//   Solo Administrador. Apagar solo OCULTA: no cambia ningún permiso del servidor.
// · guardar_campo / guardar_accion — ocultar o renombrar un campo (config_campos) y
//   ocultar un botón (config_acciones). Solo Administrador. Ocultar no es prohibir.
//   Los catálogos (qué identificadores existen) están en js/configuracion.js.
import { requireValidSession, requireAdmin, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";

const hay = (nombre: string) => String(Deno.env.get(nombre) || "").trim() !== "";

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonError("Método no permitido", 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError("Cuerpo inválido (se esperaba JSON)", 400);
  }
  const accion = String(body.accion || "");

  if (accion === "estado") {
    const { error: authError } = await requireValidSession(req);
    if (authError) return authError;
    return jsonOk({
      capas: {
        // Capa 1: contraseñas consultables de las cuentas de grupo
        grupos: hay("GRUPO_PASSWORD_KEY"),
        // Capa 2: IA (consultorio y comprobación de residuos, lectura de etiquetas y facturas)
        ia: hay("GEMINI_API_KEY"),
        // Capa 4: conexión con Trebello
        enviar_a_trebello: hay("TREBELLO_INGEST_URL") && hay("TREBELLO_INGEST_SECRET"),
        importar_profesorado: hay("SANIDAD_CMA_API_URL") && hay("SANIDAD_CMA_API_KEY"),
      },
    });
  }

  if (accion === "guardar_modulo") {
    const { error: authError, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;

    const idModulo = String(body.id_modulo || "").trim();
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(idModulo)) return jsonError("Identificador de módulo no válido", 400);
    const activo = body.activo !== false;
    const nombre = String(body.nombre ?? "").replace(/\s+/g, " ").trim();
    if (nombre.length > 40) return jsonError("El nombre puede tener como mucho 40 caracteres", 400);

    // Como viene de fábrica (encendido y con su nombre): sin fila. Así la tabla solo
    // guarda lo que el centro ha cambiado.
    if (activo && !nombre) {
      const { error } = await supabaseAdmin.from("config_modulos").delete().eq("id_modulo", idModulo);
      if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
      return jsonOk({ modulo: null });
    }
    const { data, error } = await supabaseAdmin.from("config_modulos")
      .upsert({ id_modulo: idModulo, activo, nombre: nombre || null, actualizado_en: new Date().toISOString() })
      .select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ modulo: data });
  }

  if (accion === "guardar_campo") {
    const { error: authError, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;

    const entidad = String(body.entidad || "").trim();
    const campoId = String(body.campo_id || "").trim();
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(entidad) || !/^[a-z][a-z0-9_]{1,59}$/.test(campoId)) {
      return jsonError("Identificador de campo no válido", 400);
    }
    const activo = body.activo !== false;
    const nombre = String(body.nombre ?? "").replace(/\s+/g, " ").trim();
    if (nombre.length > 60) return jsonError("El nombre puede tener como mucho 60 caracteres", 400);

    if (activo && !nombre) {
      const { error } = await supabaseAdmin.from("config_campos").delete().eq("entidad", entidad).eq("campo_id", campoId);
      if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
      return jsonOk({ campo: null });
    }
    const { data, error } = await supabaseAdmin.from("config_campos")
      .upsert({ entidad, campo_id: campoId, activo, nombre: nombre || null, actualizado_en: new Date().toISOString() })
      .select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ campo: data });
  }

  // Ocultar un botón NO lo prohíbe: el servidor sigue aceptando esa acción.
  if (accion === "guardar_accion") {
    const { error: authError, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;

    const idAccion = String(body.id_accion || "").trim();
    if (!/^[a-z][a-z0-9_-]{1,39}\.[a-z][a-z0-9_-]{1,39}$/.test(idAccion)) return jsonError("Identificador de botón no válido", 400);
    const visible = body.visible !== false;

    if (visible) {
      const { error } = await supabaseAdmin.from("config_acciones").delete().eq("id_accion", idAccion);
      if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
      return jsonOk({ accion: null });
    }
    const { data, error } = await supabaseAdmin.from("config_acciones")
      .upsert({ id_accion: idAccion, visible: false, actualizado_en: new Date().toISOString() })
      .select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ accion: data });
  }

  // ── Campos propios del centro (tabla campos_propios; valores en `extra` de cada ficha) ──
  if (accion === "crear_campo_propio" || accion === "actualizar_campo_propio" || accion === "eliminar_campo_propio") {
    const { error: authError, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;

    const entidad = String(body.entidad || "").trim();
    if (!["equipo", "material", "ubicacion"].includes(entidad)) return jsonError("Ficha no válida", 400);

    // Quitar la definición NO borra los valores ya escritos: se quedan en `extra`, sin
    // verse, y vuelven si se crea otra vez un campo con el mismo identificador.
    if (accion === "eliminar_campo_propio") {
      const campoId = String(body.campo_id || "").trim();
      const { error } = await supabaseAdmin.from("campos_propios").delete().eq("entidad", entidad).eq("campo_id", campoId);
      if (error) return jsonError(`No se pudo quitar: ${error.message}`, 400);
      return jsonOk({ ok: true });
    }

    const etiqueta = String(body.etiqueta ?? "").replace(/\s+/g, " ").trim();
    if (!etiqueta || etiqueta.length > 60) return jsonError("El nombre del campo es obligatorio (como mucho 60 caracteres)", 400);
    const tipo = String(body.tipo || "").trim();
    if (!["texto", "numero", "fecha", "booleano", "lista"].includes(tipo)) return jsonError("Tipo de campo no válido", 400);
    let opciones: string[] | null = null;
    if (tipo === "lista") {
      opciones = (Array.isArray(body.opciones) ? body.opciones : [])
        .map((o) => String(o ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
      opciones = [...new Set(opciones)];
      if (!opciones.length) return jsonError("Una lista necesita al menos una opción", 400);
      if (opciones.length > 50 || opciones.some((o) => o.length > 60)) return jsonError("Demasiadas opciones, o alguna muy larga", 400);
    }
    const orden = Number.isFinite(Number(body.orden)) ? Math.round(Number(body.orden)) : 0;

    if (accion === "actualizar_campo_propio") {
      // El identificador y el tipo no cambian: los valores guardados dependen de ellos.
      const campoId = String(body.campo_id || "").trim();
      const { data: previo } = await supabaseAdmin.from("campos_propios").select("tipo")
        .eq("entidad", entidad).eq("campo_id", campoId).maybeSingle();
      if (!previo) return jsonError("Ese campo ya no existe", 404);
      if (previo.tipo !== tipo) return jsonError("El tipo de un campo no se puede cambiar: crea uno nuevo", 400);
      const { data, error } = await supabaseAdmin.from("campos_propios")
        .update({ etiqueta, opciones, orden, actualizado_en: new Date().toISOString() })
        .eq("entidad", entidad).eq("campo_id", campoId).select().single();
      if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
      return jsonOk({ campo_propio: data });
    }

    // crear: el identificador sale del nombre y ya no cambia aunque se renombre
    const base = etiqueta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 36) || "campo";
    // «sistema_…» está reservado para marcas de la app en `extra` (p. ej. sistema_almacen).
    const raiz = /^[a-z]/.test(base) && !base.startsWith("sistema_") ? base : "c_" + base.slice(0, 34);
    const { data: existentes } = await supabaseAdmin.from("campos_propios").select("campo_id").eq("entidad", entidad);
    const usados = new Set((existentes || []).map((c: { campo_id: string }) => c.campo_id));
    let campoId = raiz, n = 2;
    while (usados.has(campoId)) campoId = `${raiz}_${n++}`;
    const { data, error } = await supabaseAdmin.from("campos_propios")
      .insert({ entidad, campo_id: campoId, etiqueta, tipo, opciones, orden }).select().single();
    if (error) return jsonError(`No se pudo crear: ${error.message}`, 400);
    return jsonOk({ campo_propio: data });
  }

  return jsonError(`Acción no reconocida: ${accion}`, 400);
});
