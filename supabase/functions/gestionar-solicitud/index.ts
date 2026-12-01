// Módulo Solicitudes de material — ver docs/modulo-pedidos.md.
// crearSolicitudes (crear/editar/cancelar) lo tiene Profesor además de
// Gestor/Admin (ver PERMISOS en js/ui.js); Alumno no ve la página
// 'solicitudes' en absoluto (no está en su `nav`), así que requireStaff basta
// para todo salvo "rechazar", reservado a quien gestiona pedidos
// (Admin/Gestor, `gestionarPedidos` en PERMISOS).
import { requireAdminOrGestor, requireStaff, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";
import { resolverIdMaterial } from "../_shared/material.ts";

function genId(prefix: string): string {
  return prefix + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase();
}

const TIPOS_SOLICITUD = ["Material", "No fungible", "Servicio"];
const strField = (v: unknown) => (v === "" || v === null || v === undefined) ? null : String(v);

/**
 * Suma `cant` al bote de `mat` en `idUbicacion` (o crea el bote) y deja un
 * movimiento de Entrada. Si el material es "legacy" (sin botes y con
 * stock_actual propio), antes materializa ese stock como bote en su ubicación,
 * o se perdería al recalcular el total como suma de botes — mismo criterio que
 * asegurarLoteLegacy en gestionar-propuesta-material. Devuelve un mensaje de
 * error o null.
 */
async function entradaStock(supabaseAdmin: any, mat: any, cant: number, idUbicacion: string, usuario: string, motivo: string): Promise<string | null> {
  const { data: lotesData } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", mat.id_material);
  let lotes = lotesData || [];
  const stockLegacy = Number(mat.stock_actual) || 0;
  if (!lotes.length && stockLegacy > 0) {
    if (!mat.ubicacion) {
      return `"${mat.nombre}" tiene ${stockLegacy} de stock pero ninguna ubicación asignada. ` +
        `Ponle su sitio desde el inventario antes, o se perdería ese stock.`;
    }
    const legacy = {
      id: genId("LU"), id_material: mat.id_material, id_ubicacion: mat.ubicacion,
      stock_local: stockLegacy, stock_minimo_local: Number(mat.stock_minimo) || 0,
      stock_optimo_local: Number(mat.stock_optimo) || 0,
    };
    const { error } = await supabaseAdmin.from("material_ubicaciones").insert(legacy);
    if (error) return `No se pudo preparar el material: ${error.message}`;
    lotes = [legacy];
  }
  const lote = lotes.find((l: any) => l.id_ubicacion === idUbicacion);
  if (lote) {
    lote.stock_local = (Number(lote.stock_local) || 0) + cant;
    await supabaseAdmin.from("material_ubicaciones").update({ stock_local: lote.stock_local }).eq("id", lote.id);
  } else {
    const nuevo = {
      id: genId("LU"), id_material: mat.id_material, id_ubicacion: idUbicacion,
      stock_local: cant, stock_minimo_local: 0, stock_optimo_local: 0,
    };
    const { error } = await supabaseAdmin.from("material_ubicaciones").insert(nuevo);
    if (error) return `No se pudo guardar el stock: ${error.message}`;
    lotes.push(nuevo);
  }
  const total = lotes.reduce((s: number, l: any) => s + (Number(l.stock_local) || 0), 0);
  await supabaseAdmin.from("material").update({ stock_actual: total }).eq("id_material", mat.id_material);
  await supabaseAdmin.from("movimientos").insert({
    id_movimiento: genId("MOV"), material: mat.nombre, id_material: mat.id_material,
    tipo: "Entrada", cantidad: cant, usuario, motivo,
  });
  return null;
}

// ── Solicitudes automáticas de lo que está bajo mínimo (2026-12-01) ──────────
// Lo pide la app al entrar quien gestiona pedidos. Por cada material bajo
// mínimo que no esté ya solicitado ni pedido, crea una solicitud Pendiente con
// lo que falta hasta el óptimo. Mismo criterio que stockBajoMinimo() de
// js/config.js: el stock se agrupa por unidad (bote madre y alícuotas son
// formatos distintos) y cada formato se compara con su propio mínimo. Solo se
// pide el formato con la unidad del material: si lo que está bajo mínimo son
// alícuotas (goteros), no hay que comprar, sino preparar más.
export const SOLICITANTE_AUTO = "Automática · stock bajo mínimo";
const ESTADOS_SOL_ACTIVOS = ["Pendiente", "Añadida a pedido", "En espera de recepción"];

function formatoAPedir(mat: any, lotes: any[]) {
  const unidadMat = (mat.unidad || "").trim();
  const g = { stock: 0, minimo: 0, optimo: 0 };
  if (!lotes.length) {
    g.stock = Number(mat.stock_actual) || 0; g.minimo = Number(mat.stock_minimo) || 0; g.optimo = Number(mat.stock_optimo) || 0;
  } else {
    for (const l of lotes) {
      if ((l.unidad_lote || mat.unidad || "").trim() !== unidadMat) continue;
      g.stock += Number(l.stock_local) || 0;
      g.minimo += Number(l.stock_minimo_local) || 0;
      g.optimo += Number(l.stock_optimo_local) || 0;
    }
  }
  if (!(g.minimo > 0 && g.stock <= g.minimo)) return null;
  // Hasta el óptimo; sin óptimo por encima del mínimo, lo justo para superar el mínimo.
  const objetivo = g.optimo > g.minimo ? g.optimo : g.minimo + 1;
  return { ...g, objetivo, cantidad: Math.max(1, Math.ceil(objetivo - g.stock)), sinOptimo: !(g.optimo > g.minimo) };
}

// La tabla no guarda cuándo se rechazó o canceló una solicitud: en las
// automáticas se deja en observaciones, como el [Recibido:…] de los pedidos.
// [Descartada:…] = la descartó Gestión (rechazar, cancelar, «📦 Ya está
// pedido»): no vuelve hasta que ENTRE stock de ese material, porque lo normal
// es que ya esté pedido por otra vía y repedirlo dejaría demasiado stock.
// [Sobraba:…] = la canceló la app porque el material se recuperó: no bloquea.
async function marcarDescartada(supabaseAdmin: any, sol: any, marca = "Descartada", nota = "") {
  if (sol.solicitante !== SOLICITANTE_AUTO) return;
  const obs = `${sol.observaciones ? sol.observaciones + " " : ""}${nota ? nota + " " : ""}[${marca}:${new Date().toISOString()}]`;
  await supabaseAdmin.from("solicitudes").update({ observaciones: obs }).eq("id_solicitud", sol.id_solicitud);
}
const fechaDescartada = (s: any) => ((s.observaciones || "").match(/\[Descartada:([^\]]+)\]/) || [])[1] || "";

async function todas(supabaseAdmin: any, tabla: string, columnas: string) {
  const filas: any[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabaseAdmin.from(tabla).select(columnas).range(desde, desde + 999);
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
    filas.push(...(data || []));
    if (!data || data.length < 1000) return filas;
  }
}

async function sincronizarStockMinimo(supabaseAdmin: any) {
  try {
    const [materiales, lotes, solicitudes, lineas] = await Promise.all([
      todas(supabaseAdmin, "material", "id_material,nombre,unidad,stock_actual,stock_minimo,stock_optimo"),
      todas(supabaseAdmin, "material_ubicaciones", "id_material,unidad_lote,stock_local,stock_minimo_local,stock_optimo_local"),
      todas(supabaseAdmin, "solicitudes", "id_solicitud,material,id_material,estado,solicitante,fecha,observaciones"),
      todas(supabaseAdmin, "lineas_pedido", "material,id_material,estado_linea,pedido"),
    ]);
    const lotesDe: Record<string, any[]> = {};
    for (const l of lotes) (lotesDe[l.id_material] ||= []).push(l);
    const norm = (s: string) => (s || "").normalize("NFC").trim().toLowerCase();
    const esDe = (mat: any, x: any) => (x.id_material && x.id_material === mat.id_material) || norm(x.material) === norm(mat.nombre);

    const creadas: any[] = [];
    const canceladas: string[] = [];
    const nuevas: any[] = [];
    for (const mat of materiales) {
      const f = formatoAPedir(mat, lotesDe[mat.id_material] || []);
      const autoPendiente = solicitudes.filter((s: any) => esDe(mat, s) && s.solicitante === SOLICITANTE_AUTO && s.estado === "Pendiente");
      if (!f) {
        // Ya no está bajo mínimo (se ha recontado o ha llegado material): la
        // automática que aún no se ha llevado a un pedido sobra.
        canceladas.push(...autoPendiente.map((s: any) => s.id_solicitud));
        continue;
      }
      if (solicitudes.some((s: any) => esDe(mat, s) && ESTADOS_SOL_ACTIVOS.includes(s.estado))) continue;
      // Línea sin recibir en CUALQUIER pedido: también en uno «Archivado», que
      // es uno ya tramitado (Trebello o secretaría), no uno recibido.
      if (lineas.some((l: any) => esDe(mat, l) && l.estado_linea !== "Recibido")) continue;
      // Si Gestión descartó la automática, no se vuelve a crear hasta que entre
      // stock de ese material (movimiento «Entrada»: recepción, compra aparte…).
      const ultimaDescartada = solicitudes
        .filter((s: any) => esDe(mat, s) && s.solicitante === SOLICITANTE_AUTO && ["Rechazado", "Cancelado"].includes(s.estado))
        .map(fechaDescartada).filter(Boolean).sort().pop();
      if (ultimaDescartada) {
        const { data: mov } = await supabaseAdmin.from("movimientos").select("fecha")
          .eq("id_material", mat.id_material).eq("tipo", "Entrada").gt("fecha", ultimaDescartada).limit(1);
        if (!mov || !mov.length) continue;
      }
      const u = mat.unidad ? ` ${mat.unidad}` : "";
      nuevas.push({
        id_solicitud: genId("SOL"), material: mat.nombre, id_material: mat.id_material, tipo: "Material",
        cantidad_solicitada: f.cantidad, solicitante: SOLICITANTE_AUTO, estado: "Pendiente",
        motivo: `Stock bajo mínimo: quedan ${f.stock}${u} (mínimo ${f.minimo}` +
          (f.sinOptimo ? `; sin óptimo por encima del mínimo: se pide lo justo para superarlo)` : `, óptimo ${f.optimo})`),
      });
    }
    if (nuevas.length) {
      const { data, error } = await supabaseAdmin.from("solicitudes").insert(nuevas).select();
      if (error) return jsonError(`No se pudieron crear las solicitudes: ${error.message}`, 400);
      creadas.push(...(data || []));
    }
    for (const id of canceladas) {
      const { data } = await supabaseAdmin.from("solicitudes").update({ estado: "Cancelado" })
        .eq("id_solicitud", id).eq("estado", "Pendiente").select().maybeSingle();
      if (data) await marcarDescartada(supabaseAdmin, data, "Sobraba");
    }
    return jsonOk({ creadas, canceladas });
  } catch (e) {
    return jsonError((e as Error).message || "Error revisando el stock", 500);
  }
}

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

  if (accion === "rechazar") {
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    const idSolicitud = String(body.id_solicitud || "").trim();
    if (!idSolicitud) return jsonError("id_solicitud es obligatorio", 400);
    const { data, error } = await supabaseAdmin.from("solicitudes").update({ estado: "Rechazado" }).eq("id_solicitud", idSolicitud).select().single();
    if (error) return jsonError(`No se pudo rechazar: ${error.message}`, 400);
    if (data) await marcarDescartada(supabaseAdmin, data);
    if (!data) return jsonError(`No se encontró la solicitud "${idSolicitud}"`, 404);
    return jsonOk({ solicitud: data });
  }

  if (accion === "comprado_aparte") {
    // Lo pidieron por la app pero alguien lo compró por su cuenta (gamuzas en
    // el súper…): no pasa por ningún pedido. Se cierra la solicitud con estado
    // propio, para que quien la pidió no vea "Rechazado" ni "Recibido" de un
    // pedido que no existe. Importe y nota son opcionales; la entrada de stock
    // solo si el material está catalogado y se elige ubicación.
    const { error: authError, supabaseAdmin, user } = await requireAdminOrGestor(req);
    if (authError) return authError;
    const idSolicitud = String(body.id_solicitud || "").trim();
    if (!idSolicitud) return jsonError("id_solicitud es obligatorio", 400);
    const { data: sol } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).maybeSingle();
    if (!sol) return jsonError("Solicitud no encontrada", 404);
    if (sol.estado !== "Pendiente") {
      return jsonError("Solo se puede marcar como comprada aparte una solicitud Pendiente (si ya está en un pedido, quita antes la línea)", 400);
    }
    const importe = body.importe === "" || body.importe === null || body.importe === undefined ? null : Number(body.importe);
    if (importe !== null && (isNaN(importe) || importe < 0)) return jsonError("Importe no válido", 400);
    const fecha = String(body.fecha || "").trim() || new Date().toISOString().split("T")[0];

    const cantStock = Number(body.cantidad_stock) || 0;
    const idUbicacion = strField(body.id_ubicacion);
    let stock: { material: string; cantidad: number } | null = null;
    if (cantStock > 0) {
      if (!idUbicacion) return jsonError("Elige en qué ubicación se guarda", 400);
      const idMat = sol.id_material || await resolverIdMaterial(supabaseAdmin, sol.material);
      if (!idMat) return jsonError("Este material no está en el inventario: no se le puede dar entrada de stock", 400);
      const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMat).maybeSingle();
      if (!mat) return jsonError("Material no encontrado", 404);
      const problema = await entradaStock(supabaseAdmin, mat, cantStock, idUbicacion,
        String(user?.nombre || user?.email || "Usuario"), `Comprado aparte (${idSolicitud})`);
      if (problema) return jsonError(problema, 400);
      stock = { material: mat.nombre, cantidad: cantStock };
    }

    const { data, error } = await supabaseAdmin.from("solicitudes").update({
      estado: "Comprado aparte", compra_fecha: fecha, compra_importe: importe, compra_nota: strField(body.nota),
    }).eq("id_solicitud", idSolicitud).select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ solicitud: data, stock });
  }

  if (accion === "ya_pedido") {
    // Una automática de algo que ya está pedido por otra vía (Trebello, por
    // teléfono, en un pedido con otro nombre…): se cancela y no vuelve a salir
    // hasta que entre stock de ese material.
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    const idSolicitud = String(body.id_solicitud || "").trim();
    const { data: actual } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).maybeSingle();
    if (!actual) return jsonError(`No se encontró la solicitud "${idSolicitud}"`, 404);
    if (actual.solicitante !== SOLICITANTE_AUTO || actual.estado !== "Pendiente") return jsonError("Solo para solicitudes automáticas pendientes", 400);
    const { data, error } = await supabaseAdmin.from("solicitudes").update({ estado: "Cancelado" }).eq("id_solicitud", idSolicitud).select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    await marcarDescartada(supabaseAdmin, data, "Descartada", "Ya estaba pedido.");
    const { data: final } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).single();
    return jsonOk({ solicitud: final || data });
  }

  if (accion === "sincronizar_stock_minimo") {
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    return await sincronizarStockMinimo(supabaseAdmin);
  }

  const { error: authError, supabaseAdmin } = await requireStaff(req);
  if (authError) return authError;

  if (accion === "crear") {
    const material = String(body.material || "").trim();
    const cantidad = Number(body.cantidad_solicitada);
    if (!material) return jsonError("Indica el material", 400);
    if (!cantidad || cantidad <= 0) return jsonError("Indica la cantidad", 400);
    // Material (fungible) · No fungible · Servicio. Solo lo fungible se enlaza
    // con el catálogo de material: lo demás no entra en ese inventario.
    const tipo = TIPOS_SOLICITUD.includes(String(body.tipo)) ? String(body.tipo) : "Material";
    const datos = {
      id_solicitud: genId("SOL"), material, tipo,
      id_material: tipo === "Material" ? await resolverIdMaterial(supabaseAdmin, material) : null,
      cantidad_solicitada: cantidad,
      solicitante: String(body.solicitante || "Usuario"),
      motivo: strField(body.motivo), proveedor_requerido: strField(body.proveedor_requerido),
      estado: "Pendiente", observaciones: strField(body.observaciones),
    };
    const { data, error } = await supabaseAdmin.from("solicitudes").insert(datos).select().single();
    if (error) return jsonError(`No se pudo guardar la solicitud: ${error.message}`, 400);
    return jsonOk({ solicitud: data });
  }

  if (accion === "editar") {
    const idSolicitud = String(body.id_solicitud || "").trim();
    if (!idSolicitud) return jsonError("id_solicitud es obligatorio", 400);
    const { data: actual } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).maybeSingle();
    if (!actual) return jsonError("Solicitud no encontrada", 404);
    if (actual.estado !== "Pendiente") return jsonError("Esta solicitud no se puede editar", 400);
    const cantidad = Number(body.cantidad_solicitada);
    if (!cantidad || cantidad <= 0) return jsonError("Indica la cantidad", 400);
    const datos: Record<string, unknown> = {
      cantidad_solicitada: cantidad, motivo: strField(body.motivo),
      proveedor_requerido: strField(body.proveedor_requerido), observaciones: strField(body.observaciones),
    };
    if (body.material) datos.material = String(body.material).trim();
    if (TIPOS_SOLICITUD.includes(String(body.tipo))) {
      datos.tipo = String(body.tipo);
      if (datos.tipo !== "Material") datos.id_material = null;
    }
    const { data, error } = await supabaseAdmin.from("solicitudes").update(datos).eq("id_solicitud", idSolicitud).select().single();
    if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);
    return jsonOk({ solicitud: data });
  }

  if (accion === "cancelar") {
    const idSolicitud = String(body.id_solicitud || "").trim();
    if (!idSolicitud) return jsonError("id_solicitud es obligatorio", 400);
    const { data: actual } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).maybeSingle();
    if (!actual) return jsonError("Solicitud no encontrada", 404);
    if (actual.estado !== "Pendiente") return jsonError("Solo se pueden cancelar solicitudes Pendientes", 400);
    const { data, error } = await supabaseAdmin.from("solicitudes").update({ estado: "Cancelado" }).eq("id_solicitud", idSolicitud).select().single();
    if (data) await marcarDescartada(supabaseAdmin, data);
    if (error) return jsonError(`No se pudo cancelar: ${error.message}`, 400);
    return jsonOk({ solicitud: data });
  }

  if (accion === "snooze" || accion === "unsnooze") {
    const idSolicitud = String(body.id_solicitud || "").trim();
    if (!idSolicitud) return jsonError("id_solicitud es obligatorio", 400);
    const snoozeHasta = accion === "snooze" ? String(body.fecha || "").trim() : null;
    if (accion === "snooze" && !snoozeHasta) return jsonError("Indica una fecha", 400);
    const { data, error } = await supabaseAdmin.from("solicitudes").update({ snooze_hasta: snoozeHasta }).eq("id_solicitud", idSolicitud).select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ solicitud: data });
  }

  return jsonError("accion no reconocida", 400);
});
