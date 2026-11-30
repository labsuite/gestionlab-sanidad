// Configuración de la instalación (PFFP, 2026-11-30).
//
// · estado — qué partes opcionales están encendidas en ESTE servidor (capas de la
//   instalación), para que la pantalla oculte lo que no funcionaría. Solo dice sí o no:
//   nunca devuelve el valor de un secreto. Cualquier sesión, porque la app lo necesita
//   para pintar los botones (p. ej., sin Gemini no hay consultorio de residuos).
// · guardar_modulo — encender, apagar o renombrar un módulo (tabla config_modulos).
//   Solo Administrador. Apagar solo OCULTA: no cambia ningún permiso del servidor.
//   El catálogo de módulos (qué identificadores existen) está en js/modulos.js.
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

  return jsonError(`Acción no reconocida: ${accion}`, 400);
});
