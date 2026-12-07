// ============================================================
// PUERTA PEQUEÑA para las otras apps del departamento (BioDesk, Trebello)
// ============================================================
// Propuesta 4 del plan PFFP (aceptada el 28/11/2026): toda lectura entre apps pasa
// por una función del servidor con su propio secreto. Nunca con la clave pública,
// nunca abriendo tablas a `anon`, y nunca dando a otra app la clave de servidor.
// Ver docs/puerta-apps.md.
//
// - Cada app tiene SU secreto (secretos de las Edge Functions, en el panel de Supabase):
//     PUERTA_BIODESK_KEY   → BioDesk
//     PUERTA_TREBELLO_KEY  → Trebello
//   Si falta el de una app, esa app no entra (los demás siguen). Se manda en la cabecera
//   `x-api-key`. Cambiar uno solo afecta a su app.
// - Cada app solo puede pedir lo suyo (ACCIONES). Lo que devuelve cada acción es lo
//   mínimo que usa esa app: nada de responsables, observaciones ni datos de personas.
// - `registrar_consumo` no escribe en las tablas a mano: pasa por _shared/consumo.ts,
//   las mismas normas de gasto que el 📦 de la app (decisión 8 del plan).
//
// verify_jwt = false en supabase/config.toml: el secreto no es un JWT, así que la pasarela
// no puede comprobarlo. Lo comprueba esta función, antes de leer nada.
// Sin cabeceras CORS a propósito: la llaman los servidores de las otras apps, no un navegador.
import { adminClient, nombreCorto } from "../_shared/auth.ts";
import { apuntarConsumo, MSG_DESDE_ALMACEN, MSG_REUTILIZABLE } from "../_shared/consumo.ts";
import { reglaAlmacen } from "../_shared/almacen.ts";

const APPS: Record<string, { secreto: string; acciones: string[] }> = {
  biodesk: { secreto: "PUERTA_BIODESK_KEY", acciones: ["equipos_laboratorio"] },
  trebello: { secreto: "PUERTA_TREBELLO_KEY", acciones: ["buscar_material", "registrar_consumo", "proveedores"] },
};
const LARGO_MINIMO_SECRETO = 32;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
const error = (mensaje: string, status: number) => json({ error: mensaje }, status);

async function sha256(texto: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
}

/** Qué app llama, según su secreto, o null. Compara resúmenes en tiempo constante. */
async function appQueLlama(clave: string): Promise<string | null> {
  if (!clave) return null;
  const recibido = await sha256(clave);
  let encontrada: string | null = null;
  for (const [app, { secreto }] of Object.entries(APPS)) {
    const valor = String(Deno.env.get(secreto) || "").trim();
    if (valor.length < LARGO_MINIMO_SECRETO) continue;   // app sin configurar: no entra
    const esperado = await sha256(valor);
    let dif = 0;
    for (let i = 0; i < esperado.length; i++) dif |= esperado[i] ^ recibido[i];
    if (dif === 0) encontrada = app;
  }
  return encontrada;
}

/** Sin tildes, mayúsculas ni espacios sobrantes. */
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Código de tres cifras de un laboratorio («205», «Lab 205», «205 - Zona común», «205-1.2»). */
function codigoLab(s: unknown): string | null {
  const t = String(s ?? "");
  return (/\b(\d{3})\b/.exec(t) || /(\d{3})/.exec(t))?.[1] || null;
}

// ── BioDesk ─────────────────────────────────────────────────────────────────

/**
 * Equipos de un laboratorio, para la cola del alumnado («Llamar → Equipo»).
 * Mismo criterio que _detectarLabEquipo() de js/mantenimiento.js: el laboratorio del
 * equipo es el de su sitio (`ubicaciones.laboratorio_aula`) o, si su ubicación es texto
 * («Lab 205»), lo que diga ese texto. La zona común del 205 cuenta como 205: lo que hay
 * allí lo usan las clases del 205. Los dados de baja no salen.
 */
async function equiposLaboratorio(supabaseAdmin: any, body: Record<string, unknown>) {
  const pedido = String(body.laboratorio || "").trim();
  if (!pedido) return error("Falta «laboratorio» (por ejemplo, \"205\")", 400);
  const [eqRes, ubRes] = await Promise.all([
    supabaseAdmin.from("equipos").select("id_activo, tipo_equipo, marca, modelo, ubicacion, estado_operativo"),
    supabaseAdmin.from("ubicaciones").select("id_ubicacion, laboratorio_aula"),
  ]);
  if (eqRes.error || ubRes.error) return error("No se pudieron leer los equipos", 500);
  const labDeSitio = new Map((ubRes.data || []).map((u: any) => [u.id_ubicacion, u.laboratorio_aula]));
  const codigoPedido = codigoLab(pedido);
  const esDelLab = (e: any) => {
    const lab = labDeSitio.get(e.ubicacion) || e.ubicacion || "";
    return codigoPedido ? codigoLab(lab) === codigoPedido : norm(lab) === norm(pedido);
  };
  const equipos = (eqRes.data || [])
    .filter((e: any) => norm(e.estado_operativo) !== "dado de baja" && esDelLab(e))
    .map((e: any) => ({ id: e.id_activo, tipo_equipo: e.tipo_equipo || "", marca: e.marca || "", modelo: e.modelo || "" }))
    .sort((a: any, b: any) =>
      `${a.tipo_equipo} ${a.marca} ${a.modelo}`.localeCompare(`${b.tipo_equipo} ${b.marca} ${b.modelo}`, "es") ||
      String(a.id).localeCompare(String(b.id), "es", { numeric: true }));
  return json({ equipos });
}

// ── Trebello ────────────────────────────────────────────────────────────────

/** Proveedores para el catálogo de Trebello: las mismas columnas que leía antes del 23/11. */
async function proveedores(supabaseAdmin: any) {
  const { data, error: err } = await supabaseAdmin.from("proveedores")
    .select("id_proveedor, nombre_proveedor, tipo_proveedor, persona_contacto, email_contacto, telefono, web, observaciones, activo")
    .order("nombre_proveedor");
  if (err) return error("No se pudieron leer los proveedores", 500);
  return json({ proveedores: data || [] });
}

/**
 * Buscador del módulo de preparación de material de Trebello: hasta 20 materiales cuyo
 * nombre contiene todas las palabras buscadas, cada uno con sus botes (dónde está y cuánto
 * hay, y si se puede apuntar gasto desde allí) y su precio medio.
 * Precio medio: como getHistoricoMaterial() de js/contabilidad.js, sin proveedor y SIN IVA
 * (la app de GestionLab lo enseña con el 21 % sumado).
 */
async function buscarMaterial(supabaseAdmin: any, body: Record<string, unknown>) {
  const palabras = norm(body.q).split(/\s+/).filter(Boolean);
  if (norm(body.q).length < 2) return json({ materiales: [] });

  const { data: mats, error: errMat } = await supabaseAdmin.from("material")
    .select("id_material, nombre, categoria, unidad, stock_actual, ubicacion, reutilizable, material_comun");
  if (errMat) return error("No se pudo leer el material", 500);
  const q = norm(body.q);
  const encontrados = (mats || [])
    .filter((m: any) => { const n = norm(m.nombre); return palabras.every((p) => n.includes(p)); })
    .sort((a: any, b: any) =>
      Number(norm(b.nombre).startsWith(q)) - Number(norm(a.nombre).startsWith(q)) ||
      String(a.nombre).localeCompare(String(b.nombre), "es"))
    .slice(0, 20);
  if (!encontrados.length) return json({ materiales: [] });

  const ids = encontrados.map((m: any) => m.id_material);
  const [lotRes, ubRes, precRes, esAlmacen] = await Promise.all([
    supabaseAdmin.from("material_ubicaciones").select("id, id_material, id_ubicacion, stock_local, unidad_lote, id_lote_padre").in("id_material", ids),
    supabaseAdmin.from("ubicaciones").select("*"),
    supabaseAdmin.from("historico_precio").select("id_material, nombre_material, precio_unitario"),
    reglaAlmacen(supabaseAdmin),
  ]);
  if (lotRes.error || ubRes.error || precRes.error) return error("No se pudo leer el material", 500);
  const sitios = new Map((ubRes.data || []).map((u: any) => [u.id_ubicacion, u]));
  const nfc = (s: unknown) => String(s ?? "").normalize("NFC").trim().toLowerCase();

  const materiales = encontrados.map((m: any) => {
    const botes = (lotRes.data || []).filter((l: any) => l.id_material === m.id_material);
    // Material «legacy», sin botes: su stock está en el propio material y su sitio en `ubicacion`.
    const filas = botes.length
      ? botes.map((l: any) => ({ lote_id: l.id, id_ubicacion: l.id_ubicacion, stock: Number(l.stock_local) || 0, unidad: l.unidad_lote || m.unidad || "", es_alicuota: !!l.id_lote_padre }))
      : (m.ubicacion ? [{ lote_id: null, id_ubicacion: m.ubicacion, stock: Number(m.stock_actual) || 0, unidad: m.unidad || "", es_alicuota: false }] : []);
    const ubicaciones = filas.map((f: any) => {
      const ub: any = sitios.get(f.id_ubicacion);
      const motivo = m.reutilizable === true ? MSG_REUTILIZABLE
        : (m.material_comun !== true && esAlmacen(ub, f.id_ubicacion)) ? MSG_DESDE_ALMACEN : null;
      return {
        ...f,
        sitio: ub?.descripcion_completa || f.id_ubicacion,
        laboratorio: ub?.laboratorio_aula || "",
        se_puede_gastar: !motivo,
        ...(motivo ? { motivo_sin_gasto: motivo } : {}),
      };
    });
    let hist = (precRes.data || []).filter((h: any) => h.id_material === m.id_material);
    if (!hist.length) hist = (precRes.data || []).filter((h: any) => nfc(h.nombre_material) === nfc(m.nombre));
    const precios = hist.map((h: any) => parseFloat(h.precio_unitario) || 0).filter((p: number) => p > 0);
    const media = precios.length ? precios.reduce((s: number, p: number) => s + p, 0) / precios.length : 0;
    return {
      id_material: m.id_material,
      nombre: m.nombre,
      categoria: m.categoria || "",
      unidad: m.unidad || "",
      stock_total: Number(m.stock_actual) || 0,
      reutilizable: m.reutilizable === true,
      ubicaciones,
      precio_medio: Math.round(media * 10000) / 10000,
      num_precios: precios.length,
    };
  });
  return json({ materiales });
}

/**
 * Apuntar en GestionLab el gasto de lo que se recoge desde Trebello. Pasa por las mismas
 * normas que el 📦 de la app (_shared/consumo.ts). `referencia` es el id de la petición en
 * Trebello: con ella el movimiento lleva un ID fijo, así que si Trebello repite la llamada
 * (un reintento, un doble clic) no se descuenta dos veces. Por eso, una petición apunta
 * como mucho un consumo por material y bote: si son dos envases, cantidad 2.
 */
async function registrarConsumo(supabaseAdmin: any, body: Record<string, unknown>) {
  const idMaterial = String(body.id_material || "").trim();
  const referencia = String(body.referencia || "").trim();
  const loteId = String(body.lote_id || "").trim() || null;
  if (!idMaterial) return error("Falta «id_material»", 400);
  if (!referencia || referencia.length > 100) return error("Falta «referencia» (el id de la petición en Trebello)", 400);

  const huella = Array.from(await sha256(`${referencia}|${idMaterial}|${loteId || ""}`))
    .slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  const idMovimiento = `MOVTRB${huella}`;
  const { data: yaEsta } = await supabaseAdmin.from("movimientos").select("id_movimiento, cantidad").eq("id_movimiento", idMovimiento).maybeSingle();
  if (yaEsta) return json({ ok: true, ya_registrado: true, id_movimiento: idMovimiento });

  const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
  if (!mat) return error(`No se encontró el material "${idMaterial}"`, 404);

  // El profesorado figura con nombre y primer apellido (nombreCorto); si no viene, «Trebello».
  const docente = String(body.docente || "").trim().slice(0, 80);
  const obs = String(body.observaciones || "").trim().slice(0, 300);
  const r = await apuntarConsumo(supabaseAdmin, {
    mat,
    loteId,
    cantidad: Number(body.cantidad),
    autor: docente ? `Trebello · ${nombreCorto(docente)}` : "Trebello",
    motivo: "Preparación de material (Trebello)",
    observaciones: `Petición ${referencia}` + (obs ? ` · ${obs}` : ""),
    idMovimiento,
  });
  if ("error" in r) return error(r.error, r.status);
  return json({
    ok: true,
    id_movimiento: idMovimiento,
    stock_total: Number(r.material?.stock_actual) || 0,
    ...(r.lote ? { lote: { lote_id: r.lote.id, stock: Number(r.lote.stock_local) || 0 } } : {}),
  });
}

// ── Entrada ─────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method !== "POST") return error("Método no permitido", 405);

  const app = await appQueLlama(String(req.headers.get("x-api-key") || "").trim());
  if (!app) return error("No autorizado", 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return error("Cuerpo inválido (se esperaba JSON)", 400);
  }
  const accion = String(body.accion || "");
  if (!APPS[app].acciones.includes(accion)) return error(`Acción no permitida para ${app}: «${accion}»`, 403);
  console.log(`puerta-apps: ${app} → ${accion}`);   // nunca la clave ni el cuerpo

  try {
    const supabaseAdmin = adminClient();
    if (accion === "equipos_laboratorio") return await equiposLaboratorio(supabaseAdmin, body);
    if (accion === "proveedores") return await proveedores(supabaseAdmin);
    if (accion === "buscar_material") return await buscarMaterial(supabaseAdmin, body);
    if (accion === "registrar_consumo") return await registrarConsumo(supabaseAdmin, body);
    return error("Acción desconocida", 400);
  } catch (e) {
    console.error(`puerta-apps: ${app} → ${accion} falló`, (e as Error)?.message);
    return error("Error interno de GestionLab", 500);
  }
});
