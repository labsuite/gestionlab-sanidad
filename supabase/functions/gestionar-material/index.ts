// Módulo Material (inventario de fungibles) + Material_Ubicaciones (lotes por
// ubicación). Ver docs/modulo-pedidos.md para el modelo de datos (botes
// madre/hija, ítems "legacy" sin lotes, etc.) — esta función reimplementa
// server-side toda la lógica que antes vivía en js/material.js.
//
// Roles (ver PERMISOS en js/ui.js):
// - editarMaterial (crear/actualizar catálogo, entrada, subdivision, eliminar_lote):
//   Admin/Gestor.
// - eliminarItems (eliminar material del catálogo): solo Administrador.
// - registrarConsumo (consumo, traslado, asegurar_lote_legacy): TODOS los
//   roles autenticados, incluido Alumno (botones 📦/🔀 sin gate en la fila).
// - revisión de inventario: cualquiera puede *proponerla* (revision_crear,
//   gated client-side por Puede_Revisar_Inventario, un flag de datos no de
//   rol); aplicarla/descartarla es Admin/Gestor/Profesor (requireStaff).
import { esUbicacionAlmacen } from "../_shared/almacen.ts";
import { requireAdminOrGestor, requireAdmin, requireStaff, requireValidSession, autorRegistro, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";
import { unidadValida, MSG_UNIDAD_NUMERICA } from "../_shared/material.ts";
import { leerExtra } from "../_shared/campos_propios.ts";

function genId(prefix: string): string {
  return prefix + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase();
}

const numField = (v: unknown) => (v === "" || v === null || v === undefined) ? null : Number(v);
const strField = (v: unknown) => (v === "" || v === null || v === undefined) ? null : String(v);

async function getLotes(supabaseAdmin: any, idMaterial: string) {
  const { data } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", idMaterial);
  return data || [];
}

async function stockTotal(supabaseAdmin: any, idMaterial: string, lotesYaCargados?: any[]) {
  const lotes = lotesYaCargados || await getLotes(supabaseAdmin, idMaterial);
  if (!lotes.length) return null; // null = usar Stock_Actual propio del material (ítem legacy)
  return lotes.reduce((s: number, l: any) => s + (Number(l.stock_local) || 0), 0);
}

async function sincronizarStockMaterial(supabaseAdmin: any, idMaterial: string) {
  const total = await stockTotal(supabaseAdmin, idMaterial);
  if (total === null) return; // legacy: el stock_actual ya se gestionó directamente
  await supabaseAdmin.from("material").update({ stock_actual: total }).eq("id_material", idMaterial);
}

// Al renombrar un material hay que arrastrar el nombre a las tablas que lo guardan
// como texto (movimientos, historico_precio, lineas_pedido, solicitudes). Desde la
// migración `migrar_id_material.py` esas filas llevan también `id_material`, que es
// el enlace de verdad: la columna de texto se mantiene solo para que los listados
// sigan mostrando el nombre actual, y para el material NO catalogado, que no tiene id.
async function propagarRenombrado(supabaseAdmin: any, idMaterial: string, nuevoNombre: string) {
  const destinos: [string, string][] = [
    ["movimientos", "material"],
    ["historico_precio", "nombre_material"],
    ["lineas_pedido", "material"],
    ["solicitudes", "material"],
  ];
  for (const [tabla, columna] of destinos) {
    await supabaseAdmin.from(tabla)
      .update({ [columna]: nuevoNombre })
      .eq("id_material", idMaterial);
  }
}

// Recibe la fila del material (no solo el nombre) para guardar también
// `id_material`: es lo que mantiene el historial enganchado si se renombra.
async function registrarMovimiento(supabaseAdmin: any, mat: any, tipo: string, cantidad: number, usuario: string, motivo: string, observaciones = "") {
  const datos = {
    id_movimiento: genId("MOV"), material: mat?.nombre || "", id_material: mat?.id_material || null,
    tipo, cantidad, usuario, motivo, observaciones,
  };
  // Devuelve la fila guardada: el consumo la manda al navegador para no tener que recargarlo todo
  const { data } = await supabaseAdmin.from("movimientos").insert(datos).select().maybeSingle();
  return data;
}

/**
 * ¿La ubicación es de un laboratorio de esta cuenta de grupo (usuarios.ubicaciones_asignadas,
 * p. ej. "203,205") o de la zona común? Misma regla que getUbicacionesAlumno() en js/config.js:
 * el laboratorio sale de «laboratorio_aula» del catálogo de ubicaciones (o del código).
 */
async function ubicacionAlAlcanceDeGrupo(supabaseAdmin: any, email: string, idUbicacion: string | null): Promise<boolean> {
  if (!idUbicacion) return false;
  const [{ data: ub }, { data: usu }] = await Promise.all([
    supabaseAdmin.from("ubicaciones").select("laboratorio_aula").eq("id_ubicacion", idUbicacion).maybeSingle(),
    supabaseAdmin.from("usuarios").select("ubicaciones_asignadas").ilike("email", email).maybeSingle(),
  ]);
  const aula = String(ub?.laboratorio_aula || "");
  if (await esUbicacionAlmacen(supabaseAdmin, idUbicacion)) return true;   // el almacén (_shared/almacen.ts)
  const lab = (aula.match(/(\d{3})/) || String(idUbicacion).match(/(\d{3})/) || [])[1];
  const labs = String(usu?.ubicaciones_asignadas || "").split(",")
    .map((x: string) => (x.trim().match(/(\d{3})/) || [])[1]).filter(Boolean);
  return !!lab && labs.includes(lab);
}

/**
 * ¿La ubicación es de la zona común (205-ZC), que es un almacén? Mismo criterio que
 * esZonaComun() de js/config.js: el código o las palabras del catálogo de ubicaciones.
 */
async function esUbicacionZonaComun(supabaseAdmin: any, idUbicacion: string | null): Promise<boolean> {
  // Desde 2026-12-03, el laboratorio marcado como almacén en Ubicaciones (_shared/almacen.ts).
  return esUbicacionAlmacen(supabaseAdmin, idUbicacion);
}

const MSG_DESDE_ALMACEN = "La zona común es un almacén: desde allí no se apunta gasto. " +
  "Lleva antes el envase al laboratorio donde trabajas (🔀 Trasladar) y apúntalo allí al abrirlo.";
const MSG_ALMACEN_A_ALMACEN = "Desde la zona común (el almacén) solo se puede llevar a un laboratorio";
const MSG_SITIO_AJENO = "Ese sitio es de otro laboratorio: solo puedes corregir el stock de la zona común " +
  "y de tus laboratorios. Si hay que cambiar algo de otro laboratorio, pídeselo a Gestión.";
const MSG_REUTILIZABLE = "Es material reutilizable: no se gasta, así que no se apunta consumo. " +
  "Si se rompe o se pierde, avisa al profesorado.";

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

  // ── acciones abiertas a cualquier sesión válida (Alumno incluido) ──
  // Cuentas de grupo (2026-11-23): el consumo y el recuento, solo en ubicaciones de sus
  // laboratorios y de la zona común; el recuento, además, solo si el grupo tiene marcada
  // «Puede revisar inventario». Antes solo lo comprobaba la pantalla.
  if (accion === "consumo" || accion === "traslado" || accion === "asegurar_lote_legacy" || accion === "revision_crear") {
    const { error: authError, email, supabaseAdmin } = await requireValidSession(req);
    if (authError) return authError;
    // Consumo, traslado y recuento de inventario los puede hacer el alumnado:
    // el servidor decide la firma según el rol y nunca guarda su nombre
    // (RGPD, ver docs/proteccion-datos.md).
    const idMaterial = String(body.id_material || "").trim();
    if (!idMaterial) return jsonError("id_material es obligatorio", 400);
    // Firma, rol y material a la vez: son independientes y cada consulta es un viaje a la base
    // de datos. autorRegistro ya devuelve el rol (antes se volvía a preguntar con identificarUsuario).
    const [{ autor: usuarioNombre, rol: rolSesion }, { data: mat }] = await Promise.all([
      autorRegistro(supabaseAdmin, email, body.usuario),
      supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle(),
    ]);
    const esGrupo = rolSesion === "Alumno";
    if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);

    if (accion === "asegurar_lote_legacy") {
      const lotes = await getLotes(supabaseAdmin, idMaterial);
      if (lotes.length) return jsonOk({ lote: lotes[0] });
      if (!mat.ubicacion) return jsonError("Este ítem no tiene ubicación asignada todavía", 400);
      const nuevo = {
        id: genId("LU"), id_material: idMaterial, id_ubicacion: mat.ubicacion,
        stock_local: mat.stock_actual || 0, stock_minimo_local: mat.stock_minimo || 0,
        stock_optimo_local: mat.stock_optimo || 0, unidad_lote: null,
      };
      const { data, error } = await supabaseAdmin.from("material_ubicaciones").insert(nuevo).select().single();
      if (error) return jsonError(`No se pudo preparar el ítem: ${error.message}`, 400);
      return jsonOk({ lote: data });
    }

    if (accion === "consumo") {
      const cantidad = Number(body.cantidad);
      if (!cantidad || cantidad <= 0) return jsonError("Introduce una cantidad válida", 400);
      // Decisión de Paloma (2026-11-24): el material reutilizable no se gasta.
      if (mat.reutilizable === true) return jsonError(MSG_REUTILIZABLE, 400);
      const loteId = strField(body.lote_id);
      const lotes = await getLotes(supabaseAdmin, idMaterial);
      let loteElegido = loteId ? lotes.find((l: any) => l.id === loteId) : null;
      if (lotes.length > 0 && !loteElegido) return jsonError("Selecciona una ubicación", 400);
      // Norma de Paloma (2026-11-23): la zona común es un almacén. Lo que hay allí se lleva al
      // laboratorio donde se trabaja y el gasto se apunta allí, al abrir el envase. Para todos
      // los roles: desde la zona común solo se traslada. Excepción (2026-11-25): el material
      // marcado como común del departamento (material_comun) sí se gasta desde allí, porque de
      // la zona común se lo llevan otros ciclos. Espejo: gastoBloqueadoEnAlmacen() en js/config.js.
      const ubicacionGasto = loteElegido ? loteElegido.id_ubicacion : mat.ubicacion;
      // Las dos comprobaciones de sitio a la vez (antes, una detrás de otra)
      const [enAlmacen, alAlcance] = await Promise.all([
        mat.material_comun === true ? false : esUbicacionZonaComun(supabaseAdmin, ubicacionGasto),
        esGrupo ? ubicacionAlAlcanceDeGrupo(supabaseAdmin, email, ubicacionGasto) : true,
      ]);
      if (enAlmacen) return jsonError(MSG_DESDE_ALMACEN, 400);
      if (!alAlcance) return jsonError("Este material no está en los laboratorios de tu grupo", 403);

      // Movimiento y stock a la vez. Con botes, el total del material es la suma de los botes
      // ya leídos con el nuevo valor de este (lo mismo que sincronizarStockMaterial, sin volver
      // a leerlos). Se devuelve todo lo que cambia para que el navegador no recargue la app entera.
      let nuevoLocal = 0;
      let nuevoStock: number;
      if (loteElegido) {
        nuevoLocal = Math.max(0, (Number(loteElegido.stock_local) || 0) - cantidad);
        nuevoStock = lotes.reduce((s: number, l: any) => s + (l.id === loteElegido.id ? nuevoLocal : (Number(l.stock_local) || 0)), 0);
      } else {
        nuevoStock = Math.max(0, (Number(mat.stock_actual) || 0) - cantidad);
      }
      const [movimiento, loteRes, matRes] = await Promise.all([
        registrarMovimiento(supabaseAdmin, mat, "Salida", cantidad, usuarioNombre, String(body.motivo || "Consumo"), String(body.observaciones || "")),
        loteElegido
          ? supabaseAdmin.from("material_ubicaciones").update({ stock_local: nuevoLocal }).eq("id", loteElegido.id).select().maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabaseAdmin.from("material").update({ stock_actual: nuevoStock }).eq("id_material", idMaterial).select().maybeSingle(),
      ]);
      if (loteRes.error || matRes.error) {
        return jsonError(`No se pudo apuntar el gasto: ${(loteRes.error || matRes.error).message}`, 500);
      }
      return jsonOk({ material: matRes.data || { ...mat, stock_actual: nuevoStock }, lote: loteRes.data, movimiento });
    }

    if (accion === "traslado") {
      const loteOrigenId = String(body.lote_origen_id || "").trim();
      const cantidad = Number(body.cantidad);
      if (!loteOrigenId) return jsonError("lote_origen_id es obligatorio", 400);
      if (!cantidad || cantidad <= 0) return jsonError("Indica una cantidad válida", 400);
      const { data: loteOrigen } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id", loteOrigenId).maybeSingle();
      if (!loteOrigen) return jsonError("Bote de origen no encontrado", 404);
      // Decisión de Paloma (2026-12-01): el profesorado y los grupos solo SACAN material de
      // la zona común (el almacén) o de sus propios laboratorios (usuarios.ubicaciones_asignadas).
      // Dejarlo en otro laboratorio sí; llevárselo de uno ajeno, no: eso lo decide Gestión.
      // Espejo en la pantalla: puedoSacarDe() en js/config.js.
      if ((rolSesion === "Profesor" || rolSesion === "Alumno") &&
          !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, email, loteOrigen.id_ubicacion))) {
        return jsonError("Solo puedes sacar material de la zona común o de tus laboratorios. Si hace falta algo de otro laboratorio, pídeselo a Gestión.", 403);
      }
      const stockOrigen = Number(loteOrigen.stock_local) || 0;
      if (cantidad > stockOrigen) return jsonError(`Stock insuficiente en origen (${stockOrigen})`, 400);
      const loteDestinoId = strField(body.lote_destino_id);
      const idDestinoUbicacion = String(body.id_destino_ubicacion || "").trim();
      if (!loteDestinoId && !idDestinoUbicacion) return jsonError("Selecciona el destino", 400);
      if (!loteDestinoId && idDestinoUbicacion === loteOrigen.id_ubicacion) return jsonError("El destino es el mismo sitio que el origen", 400);
      // De la zona común (el almacén), solo a un laboratorio. Antes solo lo comprobaba la pantalla.
      if (await esUbicacionZonaComun(supabaseAdmin, loteOrigen.id_ubicacion)) {
        const idUbicDestino = loteDestinoId
          ? (await supabaseAdmin.from("material_ubicaciones").select("id_ubicacion").eq("id", loteDestinoId).maybeSingle()).data?.id_ubicacion
          : idDestinoUbicacion;
        if (await esUbicacionZonaComun(supabaseAdmin, idUbicDestino)) return jsonError(MSG_ALMACEN_A_ALMACEN, 400);
      }

      // Una alícuota (bote hija) llevada a otro sitio sigue siendo alícuota de su
      // madre: entera, se mueve el propio bote; una parte, se reparte en otra hija.
      // No se funde con lo que haya en el destino (eso es "devolver a la madre").
      if (loteOrigen.id_lote_padre && !loteDestinoId) {
        if (cantidad === stockOrigen) {
          await supabaseAdmin.from("material_ubicaciones").update({ id_ubicacion: idDestinoUbicacion }).eq("id", loteOrigenId);
        } else {
          await supabaseAdmin.from("material_ubicaciones").update({ stock_local: stockOrigen - cantidad }).eq("id", loteOrigenId);
          await supabaseAdmin.from("material_ubicaciones").insert({
            id: genId("LU"), id_material: idMaterial, id_ubicacion: idDestinoUbicacion, stock_local: cantidad,
            stock_minimo_local: 0, stock_optimo_local: 0, id_lote_padre: loteOrigen.id_lote_padre, unidad_lote: loteOrigen.unidad_lote,
          });
        }
        await registrarMovimiento(supabaseAdmin, mat, "Traslado", cantidad, usuarioNombre, String(body.motivo || "Traslado de alícuota"));
        return jsonOk({ lotes: await getLotes(supabaseAdmin, idMaterial) });
      }

      await supabaseAdmin.from("material_ubicaciones").update({ stock_local: stockOrigen - cantidad }).eq("id", loteOrigenId);

      // Por ubicación se suma al bote "normal" de ese sitio, nunca a una alícuota que viva ahí
      let loteDestino = loteDestinoId
        ? (await supabaseAdmin.from("material_ubicaciones").select("*").eq("id", loteDestinoId).maybeSingle()).data
        : (await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", idMaterial).eq("id_ubicacion", idDestinoUbicacion).is("id_lote_padre", null).limit(1).maybeSingle()).data;
      if (loteDestino) {
        const nuevoStockDest = (Number(loteDestino.stock_local) || 0) + cantidad;
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: nuevoStockDest }).eq("id", loteDestino.id);
      } else {
        const nuevo = { id: genId("LU"), id_material: idMaterial, id_ubicacion: idDestinoUbicacion, stock_local: cantidad, stock_minimo_local: 0, stock_optimo_local: 0 };
        await supabaseAdmin.from("material_ubicaciones").insert(nuevo);
      }
      await registrarMovimiento(supabaseAdmin, mat, "Traslado", cantidad, usuarioNombre, String(body.motivo || "Traslado"));
      const lotesFinal = await getLotes(supabaseAdmin, idMaterial);
      return jsonOk({ lotes: lotesFinal });
    }

    if (accion === "revision_crear") {
      if (esGrupo) {
        const { data: ficha } = await supabaseAdmin.from("usuarios").select("puede_revisar_inventario").ilike("email", email).maybeSingle();
        if (!ficha?.puede_revisar_inventario) {
          return jsonError("Tu grupo no tiene permiso para contar stock: pídeselo al profesorado", 403);
        }
      }
      const stockReal = Number(body.stock_real);
      if (body.stock_real === "" || body.stock_real === undefined || isNaN(stockReal) || stockReal < 0) {
        return jsonError("Introduce la cantidad real que has contado", 400);
      }
      // El recuento es de UNA ubicación: lo que hay en ese armario, no el total del
      // material. Con lote_id se cuenta un bote ya fichado; con solo id_ubicacion,
      // en ese sitio no constaba nada (o es el sitio de un ítem legacy sin botes).
      const lotes = await getLotes(supabaseAdmin, idMaterial);
      const loteId = strField(body.lote_id);
      let idUbicacion = strField(body.id_ubicacion);
      let stockAppFinal: number;
      if (loteId) {
        const lote = lotes.find((l: any) => l.id === loteId);
        if (!lote) return jsonError("Ese bote ya no existe. Recarga la página y vuelve a elegir la ubicación.", 400);
        idUbicacion = lote.id_ubicacion;
        if (esGrupo && !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, email, idUbicacion))) {
          return jsonError("Ese bote no está en los laboratorios de tu grupo ni en la zona común", 403);
        }
        stockAppFinal = Number(lote.stock_local) || 0;
      } else if (idUbicacion) {
        if (esGrupo && !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, email, idUbicacion))) {
          return jsonError("Esa ubicación no es de los laboratorios de tu grupo ni de la zona común", 403);
        }
        const enEseSitio = lotes.filter((l: any) => l.id_ubicacion === idUbicacion);
        if (enEseSitio.length) return jsonError("En esa ubicación ya hay un bote fichado: elígelo en la lista.", 400);
        stockAppFinal = (!lotes.length && mat.ubicacion === idUbicacion) ? (Number(mat.stock_actual) || 0) : 0;
      } else {
        return jsonError("Indica en qué ubicación has contado", 400);
      }
      const diferencia = stockReal - stockAppFinal;
      const datos = {
        id_revision: genId("REV"), id_material: idMaterial, nombre_material: mat.nombre,
        stock_app: stockAppFinal, stock_real: stockReal, diferencia,
        usuario: usuarioNombre, observaciones: String(body.observaciones || ""),
        id_lote: loteId, id_ubicacion: idUbicacion,
      };
      const { data, error } = await supabaseAdmin.from("revisiones_inventario").insert(datos).select().single();
      if (error) return jsonError(`No se pudo enviar la revisión: ${error.message}`, 400);
      return jsonOk({ revision: data });
    }
  }

  // ── traslado de varios materiales de un armario a otro (NFC) ──
  // Igual que "traslado": lo puede hacer cualquier sesión, alumnado incluido
  // (llevar material de la zona común a su sitio). Firma según el rol. De la zona
  // común, solo a un laboratorio (lo comprueba también el servidor desde 2026-11-23).
  if (accion === "transferencia_masiva") {
    const { error: authError, email, supabaseAdmin } = await requireValidSession(req);
    if (authError) return authError;
    const { autor: usuarioNombre, rol: rolSesion } = await autorRegistro(supabaseAdmin, email, body.usuario);
    const idOrigen = String(body.id_origen_ubicacion || "").trim();
    const idDestino = String(body.id_destino_ubicacion || "").trim();
    const items = Array.isArray(body.items) ? body.items as Record<string, unknown>[] : [];
    if (!idOrigen || !idDestino) return jsonError("Origen y destino son obligatorios", 400);
    // Misma regla que «traslado» (2026-12-01): Profesor y Alumno solo sacan material de la
    // zona común o de sus laboratorios. Aquí entra el «¿Qué te llevas?» de la etiqueta del armario.
    if ((rolSesion === "Profesor" || rolSesion === "Alumno") &&
        !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, email, idOrigen))) {
      return jsonError("Solo puedes sacar material de la zona común o de tus laboratorios. Si hace falta algo de otro laboratorio, pídeselo a Gestión.", 403);
    }
    if (idOrigen === idDestino) return jsonError("El destino es el mismo sitio que el origen", 400);
    if (!items.length) return jsonError("Introduce la cantidad de al menos un material", 400);
    if (await esUbicacionZonaComun(supabaseAdmin, idOrigen) && await esUbicacionZonaComun(supabaseAdmin, idDestino)) {
      return jsonError(MSG_ALMACEN_A_ALMACEN, 400);
    }
    // Se comprueba todo antes de mover nada: si un material no tiene bastante, no
    // se queda el traslado a medias con los anteriores ya movidos.
    for (const item of items) {
      const idMaterial = String(item.id_material || "");
      const cant = Number(item.cantidad) || 0;
      if (!idMaterial || cant <= 0) continue;
      const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
      if (!mat) continue;
      let disponible = Number(mat.stock_actual) || 0;
      if (item.es_lote) {
        const { data: lo } = await supabaseAdmin.from("material_ubicaciones").select("stock_local").eq("id_material", idMaterial).eq("id_ubicacion", idOrigen).maybeSingle();
        disponible = Number(lo?.stock_local) || 0;
      }
      if (cant > disponible) return jsonError(`${mat.nombre}: solo quedan ${disponible} en origen. No se ha trasladado nada.`, 400);
    }
    let procesados = 0;
    for (const item of items) {
      const idMaterial = String(item.id_material || "");
      const cant = Number(item.cantidad) || 0;
      if (!idMaterial || cant <= 0) continue;
      const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
      if (!mat) continue;
      if (item.es_lote) {
        const { data: loteOrigen } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", idMaterial).eq("id_ubicacion", idOrigen).maybeSingle();
        if (!loteOrigen) continue;
        const stockOrigen = Number(loteOrigen.stock_local) || 0;
        if (cant > stockOrigen) return jsonError(`${mat.nombre}: solo quedan ${stockOrigen} en origen`, 400);
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: stockOrigen - cant }).eq("id", loteOrigen.id);
      } else {
        const stockLegacy = Number(mat.stock_actual) || 0;
        if (cant > stockLegacy) return jsonError(`${mat.nombre}: solo quedan ${stockLegacy} en origen`, 400);
        await supabaseAdmin.from("material").update({ stock_actual: 0 }).eq("id_material", idMaterial);
        const restante = stockLegacy - cant;
        if (restante > 0) {
          await supabaseAdmin.from("material_ubicaciones").insert({ id: genId("LU"), id_material: idMaterial, id_ubicacion: idOrigen, stock_local: restante, stock_minimo_local: 0, stock_optimo_local: 0 });
        }
      }
      const { data: loteDestino } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", idMaterial).eq("id_ubicacion", idDestino).maybeSingle();
      if (loteDestino) {
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: (Number(loteDestino.stock_local) || 0) + cant }).eq("id", loteDestino.id);
      } else {
        await supabaseAdmin.from("material_ubicaciones").insert({ id: genId("LU"), id_material: idMaterial, id_ubicacion: idDestino, stock_local: cant, stock_minimo_local: 0, stock_optimo_local: 0 });
      }
      await sincronizarStockMaterial(supabaseAdmin, idMaterial);
      await registrarMovimiento(supabaseAdmin, mat, "Traslado", cant, usuarioNombre, `NFC · De: ${idOrigen} → ${idDestino}`);
      procesados++;
    }
    return jsonOk({ procesados });
  }

  // ── acciones de Admin/Gestor ──
  // Corregir dónde está un bote (2026-11-21), desde la sección Ubicaciones: algo
  // se inventarió en el sitio equivocado. No es un movimiento de stock (el total
  // no cambia), así que a diferencia de "traslado":
  //  - si se mueve el bote ENTERO no deja un bote vacío en el sitio de origen:
  //    el propio bote cambia de sitio, o se funde con el que ya hubiera en el
  //    destino (misma unidad, ninguno es alícuota) y el de origen desaparece;
  //  - no aplica la regla "de zona común solo a un laboratorio" (eso es del
  //    reparto de suministros, no de arreglar un error de inventario).
  // Con cantidad menor que la del bote se separa esa parte al destino.
  // Material "legacy" (sin botes): se cambia material.ubicacion.
  // Inventariar desde la sección Ubicaciones (2026-11-21): "en este sitio hay N
  // de este material". Es un recuento, no una compra: si ya había un bote de ese
  // material (misma unidad) en el sitio, lo contado SUSTITUYE a su stock (mismo
  // criterio que Inventariar → "ya existía", ver CLAUDE.md); si no, se crea el
  // bote. Un material "legacy" (sin botes, con stock en la ficha) se materializa
  // antes como bote en su sitio, o sincronizarStockMaterial borraría ese stock.
  // Desde 2026-12-03 también el profesorado, pero solo en la zona común y en sus laboratorios
  // (misma regla que «traslado»: nadie toca el stock de laboratorios ajenos; Gestión, todos).
  if (accion === "anadir_en_ubicacion") {
    const { error: authError, supabaseAdmin, user } = await requireStaff(req);
    if (authError) return authError;
    const { autor: usuario } = await autorRegistro(supabaseAdmin, user?.email || "", body.usuario);
    const idMaterial = String(body.id_material || "").trim();
    const idUbic = String(body.id_ubicacion || "").trim();
    const cantidad = Number(body.cantidad);
    if (!idMaterial || !idUbic) return jsonError("id_material e id_ubicacion son obligatorios", 400);
    if (!(cantidad >= 0)) return jsonError("Indica cuánto hay", 400);
    const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
    if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
    const { data: ub } = await supabaseAdmin.from("ubicaciones").select("id_ubicacion").eq("id_ubicacion", idUbic).maybeSingle();
    if (!ub) return jsonError(`No existe la ubicación "${idUbic}"`, 404);
    if (user?.rol === "Profesor" && !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, user.email, idUbic))) {
      return jsonError(MSG_SITIO_AJENO, 403);
    }
    const unidadPedida = String(body.unidad || "").trim();
    const unidadLote = unidadPedida && unidadPedida !== (mat.unidad || "") ? unidadPedida : null;

    let lotes = await getLotes(supabaseAdmin, idMaterial);
    if (!lotes.length && mat.ubicacion && (Number(mat.stock_actual) || 0) > 0) {
      await supabaseAdmin.from("material_ubicaciones").insert({
        id: genId("LU"), id_material: idMaterial, id_ubicacion: mat.ubicacion,
        stock_local: mat.stock_actual || 0, stock_minimo_local: mat.stock_minimo || 0,
        stock_optimo_local: mat.stock_optimo || 0, unidad_lote: null,
      });
      lotes = await getLotes(supabaseAdmin, idMaterial);
    }
    const unidadDe = (l: any) => l.unidad_lote || mat.unidad || "";
    const existente = lotes.find((l: any) => l.id_ubicacion === idUbic && !l.id_lote_padre && unidadDe(l) === (unidadLote || mat.unidad || ""));
    if (existente) {
      const antes = Number(existente.stock_local) || 0;
      await supabaseAdmin.from("material_ubicaciones").update({ stock_local: cantidad }).eq("id", existente.id);
      if (cantidad !== antes) await registrarMovimiento(supabaseAdmin, mat, "Ajuste", cantidad - antes, usuario, `Inventario en ${idUbic}: había ${antes}, se cuentan ${cantidad}`);
    } else {
      await supabaseAdmin.from("material_ubicaciones").insert({
        id: genId("LU"), id_material: idMaterial, id_ubicacion: idUbic, stock_local: cantidad,
        stock_minimo_local: 0, stock_optimo_local: 0, unidad_lote: unidadLote,
      });
      if (cantidad > 0) await registrarMovimiento(supabaseAdmin, mat, "Ajuste", cantidad, usuario, `Inventario en ${idUbic}`);
    }
    if (!mat.ubicacion) await supabaseAdmin.from("material").update({ ubicacion: idUbic }).eq("id_material", idMaterial);
    await sincronizarStockMaterial(supabaseAdmin, idMaterial);
    return jsonOk({ sustituido: !!existente, antes: existente ? Number(existente.stock_local) || 0 : null });
  }

  // Profesorado (2026-12-03): solo mueve lo que está en la zona común o en sus laboratorios
  // (el origen); el destino puede ser cualquiera, porque es corregir dónde está de verdad.
  if (accion === "corregir_ubicacion") {
    const { error: authError, supabaseAdmin, user } = await requireStaff(req);
    if (authError) return authError;
    const esProfesor = user?.rol === "Profesor";
    const { autor: usuario } = await autorRegistro(supabaseAdmin, user?.email || "", body.usuario);
    const idMaterial = String(body.id_material || "").trim();
    const destino = String(body.id_destino_ubicacion || "").trim();
    if (!idMaterial || !destino) return jsonError("id_material e id_destino_ubicacion son obligatorios", 400);
    const { data: ubDest } = await supabaseAdmin.from("ubicaciones").select("id_ubicacion").eq("id_ubicacion", destino).maybeSingle();
    if (!ubDest) return jsonError(`No existe la ubicación "${destino}"`, 404);
    const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
    if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
    const lotes = await getLotes(supabaseAdmin, idMaterial);
    const loteId = strField(body.lote_id);

    if (!loteId) {
      if (lotes.length) return jsonError("Indica qué bote se mueve", 400);
      if (mat.ubicacion === destino) return jsonError("Ya está en ese sitio", 400);
      if (esProfesor && !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, user.email, mat.ubicacion))) {
        return jsonError(MSG_SITIO_AJENO, 403);
      }
      await supabaseAdmin.from("material").update({ ubicacion: destino }).eq("id_material", idMaterial);
      await registrarMovimiento(supabaseAdmin, mat, "Traslado", Number(mat.stock_actual) || 0, usuario, `Corrección de ubicación: ${mat.ubicacion || "—"} → ${destino}`);
      return jsonOk({ ok: true });
    }

    const lote = lotes.find((l: any) => l.id === loteId);
    if (!lote) return jsonError("Ese bote ya no existe. Recarga la página.", 404);
    const origen = lote.id_ubicacion;
    if (origen === destino) return jsonError("Ya está en ese sitio", 400);
    if (esProfesor && !(await ubicacionAlAlcanceDeGrupo(supabaseAdmin, user.email, origen))) {
      return jsonError(MSG_SITIO_AJENO, 403);
    }
    const stock = Number(lote.stock_local) || 0;
    const cant = body.cantidad === undefined || body.cantidad === "" ? stock : Number(body.cantidad);
    if (!(cant >= 0) || cant > stock) return jsonError(`Cantidad no válida (en ese bote hay ${stock})`, 400);
    const entero = cant >= stock;
    const unidad = (l: any) => l.unidad_lote || mat.unidad || "";
    // Bote del destino con el que se puede fundir: normal, misma unidad.
    const fundible = !lote.id_lote_padre
      ? lotes.find((l: any) => l.id !== lote.id && l.id_ubicacion === destino && !l.id_lote_padre && unidad(l) === unidad(lote))
      : null;

    if (entero) {
      if (fundible) {
        await supabaseAdmin.from("material_ubicaciones").update({
          stock_local: (Number(fundible.stock_local) || 0) + stock,
          stock_minimo_local: (Number(fundible.stock_minimo_local) || 0) + (Number(lote.stock_minimo_local) || 0),
          stock_optimo_local: (Number(fundible.stock_optimo_local) || 0) + (Number(lote.stock_optimo_local) || 0),
        }).eq("id", fundible.id);
        // Sus alícuotas pasan a colgar del bote con el que se ha fundido.
        await supabaseAdmin.from("material_ubicaciones").update({ id_lote_padre: fundible.id }).eq("id_lote_padre", lote.id);
        await supabaseAdmin.from("material_ubicaciones").delete().eq("id", lote.id);
      } else {
        await supabaseAdmin.from("material_ubicaciones").update({ id_ubicacion: destino }).eq("id", lote.id);
      }
      // La ubicación "principal" de la ficha sigue al material si se ha quedado sin nada allí.
      if (mat.ubicacion === origen && !lotes.some((l: any) => l.id !== lote.id && l.id_ubicacion === origen)) {
        await supabaseAdmin.from("material").update({ ubicacion: destino }).eq("id_material", idMaterial);
      }
    } else {
      if (cant <= 0) return jsonError("Indica cuánto se mueve", 400);
      await supabaseAdmin.from("material_ubicaciones").update({ stock_local: stock - cant }).eq("id", lote.id);
      if (fundible) {
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: (Number(fundible.stock_local) || 0) + cant }).eq("id", fundible.id);
      } else {
        await supabaseAdmin.from("material_ubicaciones").insert({
          id: genId("LU"), id_material: idMaterial, id_ubicacion: destino, stock_local: cant,
          stock_minimo_local: 0, stock_optimo_local: 0, unidad_lote: lote.unidad_lote, id_lote_padre: lote.id_lote_padre || null,
        });
      }
    }
    await sincronizarStockMaterial(supabaseAdmin, idMaterial);
    await registrarMovimiento(supabaseAdmin, mat, "Traslado", cant, usuario, `Corrección de ubicación: ${origen} → ${destino}`);
    return jsonOk({ lotes: await getLotes(supabaseAdmin, idMaterial) });
  }

  if (accion === "crear" || accion === "actualizar" || accion === "entrada" || accion === "subdivision" || accion === "eliminar_lote") {
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;

    if (accion === "crear" || accion === "actualizar") {
      const idMaterial = String(body.id_material || "").trim();
      const nombre = String(body.nombre || "").trim();
      const categoria = String(body.categoria || "").trim();
      const unidad = String(body.unidad || "").trim();
      if (!idMaterial) return jsonError("id_material es obligatorio", 400);
      if (!nombre || !categoria || !unidad) return jsonError("Nombre, categoría y unidad son obligatorios", 400);
      if (!unidadValida(unidad)) return jsonError(MSG_UNIDAD_NUMERICA, 400);
      const lotesIn = Array.isArray(body.lotes) ? body.lotes as Record<string, unknown>[] : [];
      if (lotesIn.some((l) => strField(l.unidad_lote) && !unidadValida(l.unidad_lote))) {
        return jsonError(`Bote: ${MSG_UNIDAD_NUMERICA}`, 400);
      }

      // Campos propios del centro: solo si vienen (ver _shared/campos_propios.ts)
      const extra = leerExtra(body.extra);
      if (extra && "error" in extra) return jsonError(extra.error, 400);
      const datos = {
        ...(extra ? { extra: extra.valor } : {}),
        nombre, categoria, unidad,
        unidades_extra: strField(body.unidades_extra),
        referencia_proveedor: strField(body.referencia_proveedor),
        proveedor: strField(body.proveedor),
        ubicacion: strField(body.ubicacion),
        stock_actual: numField(body.stock_actual) || 0,
        stock_minimo: numField(body.stock_minimo) || 0,
        stock_optimo: numField(body.stock_optimo) || 0,
        observaciones: strField(body.observaciones),
        gestion_automatica: body.gestion_automatica === true || body.gestion_automatica === "TRUE",
        // Solo si llega: otros sitios llaman a "actualizar" sin conocer el
        // campo y no deben desmarcar un material común sin querer.
        ...(body.material_comun !== undefined
          ? { material_comun: body.material_comun === true || body.material_comun === "TRUE" }
          : {}),
        // Cuánto trae cada envase (informativo, para comparar precios; 2026-12-07).
        // Solo si llega: los demás sitios que llaman a "actualizar" no lo borran.
        ...(body.contenido_envase !== undefined
          ? {
            contenido_envase: numField(body.contenido_envase) && numField(body.contenido_envase)! > 0 ? numField(body.contenido_envase) : null,
            contenido_unidad: numField(body.contenido_envase) ? (strField(body.contenido_unidad)?.trim().slice(0, 20) || "ud") : null,
          }
          : {}),
        // Igual: solo si llega, para no desmarcar sin querer un material reutilizable.
        ...(body.reutilizable !== undefined
          ? { reutilizable: body.reutilizable === true || body.reutilizable === "TRUE" }
          : {}),
      };

      let matFinal;
      if (accion === "crear") {
        const { data, error } = await supabaseAdmin.from("material").insert({ id_material: idMaterial, ...datos }).select().single();
        if (error) {
          if (error.code === "23505") return jsonError(`Ya existe un material con el ID "${idMaterial}"`, 409);
          return jsonError(`No se pudo crear: ${error.message}`, 400);
        }
        matFinal = data;
      } else {
        const { data: previo } = await supabaseAdmin.from("material")
          .select("nombre").eq("id_material", idMaterial).maybeSingle();
        const { data, error } = await supabaseAdmin.from("material").update(datos).eq("id_material", idMaterial).select().single();
        if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);
        if (!data) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
        if (previo && previo.nombre !== nombre) {
          await propagarRenombrado(supabaseAdmin, idMaterial, nombre);
        }
        matFinal = data;
      }

      // Lotes: cada item con `id` se actualiza, sin `id` se crea.
      const lotesInput = Array.isArray(body.lotes) ? body.lotes as Record<string, unknown>[] : [];
      const lotesFinal = [];
      for (const l of lotesInput) {
        const loteId = strField(l.id);
        if (loteId) {
          const { data, error } = await supabaseAdmin.from("material_ubicaciones").update({
            stock_local: numField(l.stock_local) || 0,
            stock_minimo_local: numField(l.stock_minimo_local) || 0,
            stock_optimo_local: numField(l.stock_optimo_local) || 0,
            unidad_lote: strField(l.unidad_lote),
            requiere_esteril: l.requiere_esteril === true,
          }).eq("id", loteId).select().single();
          if (error) return jsonError(`No se pudo actualizar un lote: ${error.message}`, 400);
          lotesFinal.push(data);
        } else {
          const nuevo = {
            id: genId("LU"), id_material: idMaterial, id_ubicacion: String(l.id_ubicacion || ""),
            stock_local: numField(l.stock_local) || 0, stock_minimo_local: numField(l.stock_minimo_local) || 0,
            stock_optimo_local: numField(l.stock_optimo_local) || 0, unidad_lote: strField(l.unidad_lote),
            requiere_esteril: l.requiere_esteril === true,
          };
          const { data, error } = await supabaseAdmin.from("material_ubicaciones").insert(nuevo).select().single();
          if (error) return jsonError(`No se pudo crear un lote: ${error.message}`, 400);
          lotesFinal.push(data);
        }
      }
      if (lotesFinal.length) {
        await sincronizarStockMaterial(supabaseAdmin, idMaterial);
        const { data: matSync } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).single();
        matFinal = matSync;
      }
      return jsonOk({ material: matFinal, lotes: lotesFinal });
    }

    if (accion === "entrada") {
      const idMaterial = String(body.id_material || "").trim();
      const cantidad = Number(body.cantidad);
      if (!idMaterial) return jsonError("id_material es obligatorio", 400);
      if (!cantidad || cantidad <= 0) return jsonError("Introduce una cantidad válida", 400);
      const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
      if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
      const loteId = strField(body.lote_id);
      await registrarMovimiento(supabaseAdmin, mat, "Entrada", cantidad, String(body.usuario || "Usuario"), String(body.motivo || "Entrada"), String(body.observaciones || ""));
      if (loteId) {
        const { data: lote } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id", loteId).maybeSingle();
        if (!lote) return jsonError("Lote no encontrado", 404);
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: (Number(lote.stock_local) || 0) + cantidad }).eq("id", loteId);
        await sincronizarStockMaterial(supabaseAdmin, idMaterial);
      } else {
        await supabaseAdmin.from("material").update({ stock_actual: (Number(mat.stock_actual) || 0) + cantidad }).eq("id_material", idMaterial);
      }
      const { data: matFinal } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).single();
      return jsonOk({ material: matFinal });
    }

    if (accion === "subdivision") {
      const idMaterial = String(body.id_material || "").trim();
      const loteOrigenId = String(body.lote_origen_id || "").trim();
      const destinos = Array.isArray(body.destinos) ? body.destinos as Record<string, unknown>[] : [];
      if (!idMaterial || !loteOrigenId) return jsonError("id_material y lote_origen_id son obligatorios", 400);
      const validos = destinos.filter(f => f.id_ubicacion && Number(f.cantidad) > 0);
      if (!validos.length) return jsonError("Añade al menos un destino con cantidad", 400);
      const { data: loteOrigen } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id", loteOrigenId).maybeSingle();
      if (!loteOrigen) return jsonError("Bote de origen no encontrado", 404);
      const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
      if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
      const stockOrigen = Number(loteOrigen.stock_local) || 0;
      const totalRepartido = validos.reduce((s, f) => s + Number(f.cantidad), 0);
      // Lo que se resta del bote madre lo fija quien subdivide (al alicuotar "1 bote → 10 goteros"
      // las cantidades de los botes de uso no son comparables con el stock de la madre). Si no
      // llega el campo (llamadas antiguas), se cae al comportamiento previo: restar el total.
      const descontarMadreRaw = body.descontar_madre;
      const descontarMadre = descontarMadreRaw === undefined || descontarMadreRaw === null || descontarMadreRaw === ""
        ? totalRepartido
        : Number(descontarMadreRaw);
      if (!Number.isFinite(descontarMadre) || descontarMadre < 0) return jsonError("descontar_madre debe ser un número ≥ 0", 400);
      if (descontarMadre > stockOrigen) return jsonError(`No puedes descontar más de lo que hay en el bote madre (${stockOrigen})`, 400);

      // Bloqueo optimista: la condición eq("stock_local", stockOrigen) hace que la escritura
      // solo tenga efecto si nadie más ha tocado el bote madre desde que lo leímos arriba. Sin
      // esto, dos subdivisiones simultáneas del mismo bote podrían leer el mismo stock, pasar
      // ambas la validación, y la segunda escritura pisaría a la primera (double-spend).
      const { data: loteActualizado, error: updateError } = await supabaseAdmin
        .from("material_ubicaciones")
        .update({ stock_local: stockOrigen - descontarMadre })
        .eq("id", loteOrigenId)
        .eq("stock_local", loteOrigen.stock_local)
        .select()
        .maybeSingle();
      if (updateError) return jsonError(`No se pudo actualizar el bote madre: ${updateError.message}`, 400);
      if (!loteActualizado) return jsonError("El stock del bote madre cambió mientras se procesaba la subdivisión — vuelve a intentarlo", 409);

      const creados = [];
      for (const f of validos) {
        const cant = Number(f.cantidad);
        const nuevo = {
          id: genId("LU"), id_material: idMaterial, id_ubicacion: String(f.id_ubicacion),
          stock_local: cant, stock_minimo_local: numField(f.stock_min) || 0, stock_optimo_local: numField(f.stock_opt) || 0,
          id_lote_padre: loteOrigenId, unidad_lote: strField(f.unidad),
          requiere_esteril: f.esteril === true,
        };
        const { data, error } = await supabaseAdmin.from("material_ubicaciones").insert(nuevo).select().single();
        if (error) return jsonError(`No se pudo subdividir: ${error.message}`, 400);
        creados.push(data);
        await registrarMovimiento(supabaseAdmin, mat, "Subdivisión", cant, String(body.usuario || "Usuario"), `Subdividido de bote ${loteOrigenId} a ${f.id_ubicacion}`);
      }
      return jsonOk({ creados });
    }

    if (accion === "eliminar_lote") {
      const loteId = String(body.lote_id || "").trim();
      if (!loteId) return jsonError("lote_id es obligatorio", 400);
      const { data: lote } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id", loteId).maybeSingle();
      if (!lote) return jsonError("Bote no encontrado", 404);
      const { error } = await supabaseAdmin.from("material_ubicaciones").delete().eq("id", loteId);
      if (error) return jsonError(`No se pudo eliminar: ${error.message}`, 400);
      await sincronizarStockMaterial(supabaseAdmin, lote.id_material);
      return jsonOk({ eliminado: loteId });
    }

  }

  // ── eliminar material del catálogo: solo Administrador ──
  if (accion === "eliminar") {
    const { error: authError, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;
    const idMaterial = String(body.id_material || "").trim();
    if (!idMaterial) return jsonError("id_material es obligatorio", 400);
    // Los lotes de material_ubicaciones caen en cascada (FK on delete cascade).
    const { error } = await supabaseAdmin.from("material").delete().eq("id_material", idMaterial);
    if (error) return jsonError(`No se pudo eliminar: ${error.message}`, 400);
    return jsonOk({ eliminado: idMaterial });
  }

  // ── revisión de inventario: aplicar/descartar (Admin/Gestor/Profesor) ──
  if (accion === "revision_aplicar" || accion === "revision_descartar") {
    const { error: authError, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;
    const idRevision = String(body.id_revision || "").trim();
    if (!idRevision) return jsonError("id_revision es obligatorio", 400);
    const { data: rev } = await supabaseAdmin.from("revisiones_inventario").select("*").eq("id_revision", idRevision).maybeSingle();
    if (!rev) return jsonError("Revisión no encontrada", 404);

    if (accion === "revision_descartar") {
      await supabaseAdmin.from("revisiones_inventario").delete().eq("id_revision", idRevision);
      return jsonOk({ descartada: idRevision });
    }

    // aplicar
    const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", rev.id_material).maybeSingle();
    if (!mat) return jsonError("Material no encontrado", 404);
    const lotes = await getLotes(supabaseAdmin, rev.id_material);
    const stockRealNum = Number(rev.stock_real);
    if (rev.id_lote || rev.id_ubicacion) {
      // Recuento de UNA ubicación: lo contado sustituye el stock de ese bote (mismo
      // criterio que "reemplazar" al validar propuestas: es el stock de ahora, no
      // una entrada). El ajuste se recalcula contra el stock de este momento, por si
      // hubo consumos entre el recuento y su aplicación.
      let lote = rev.id_lote ? lotes.find((l: any) => l.id === rev.id_lote) : null;
      if (rev.id_lote && !lote) {
        return jsonError("El bote contado ya no existe (se eliminó o se trasladó). Descarta esta revisión.", 400);
      }
      if (!lote) lote = lotes.find((l: any) => l.id_ubicacion === rev.id_ubicacion) || null; // se fichó ahí entretanto
      let previo: number;
      if (lote) {
        previo = Number(lote.stock_local) || 0;
        await supabaseAdmin.from("material_ubicaciones").update({ stock_local: stockRealNum }).eq("id", lote.id);
        await sincronizarStockMaterial(supabaseAdmin, rev.id_material);
      } else if (!lotes.length && (!mat.ubicacion || mat.ubicacion === rev.id_ubicacion)) {
        // Ítem legacy (sin botes) contado en su propio sitio
        previo = Number(mat.stock_actual) || 0;
        await supabaseAdmin.from("material").update({ stock_actual: stockRealNum, ubicacion: rev.id_ubicacion }).eq("id_material", rev.id_material);
      } else {
        // Ahí no constaba: se crea el bote. Si el material era legacy, su stock se
        // materializa antes como bote en su sitio, o sincronizar lo borraría.
        previo = 0;
        if (!lotes.length && (Number(mat.stock_actual) || 0) > 0) {
          await supabaseAdmin.from("material_ubicaciones").insert({
            id: genId("LU"), id_material: rev.id_material, id_ubicacion: mat.ubicacion,
            stock_local: Number(mat.stock_actual) || 0, stock_minimo_local: Number(mat.stock_minimo) || 0,
            stock_optimo_local: Number(mat.stock_optimo) || 0,
          });
        }
        const { error } = await supabaseAdmin.from("material_ubicaciones").insert({
          id: genId("LU"), id_material: rev.id_material, id_ubicacion: rev.id_ubicacion,
          stock_local: stockRealNum, stock_minimo_local: 0, stock_optimo_local: 0,
        });
        if (error) return jsonError(`No se pudo crear el bote en esa ubicación: ${error.message}`, 400);
        await sincronizarStockMaterial(supabaseAdmin, rev.id_material);
      }
      const ajuste = Math.abs(stockRealNum - previo);
      if (ajuste > 0) {
        await registrarMovimiento(supabaseAdmin, mat, "Ajuste", ajuste, String(body.usuario || "Usuario"),
          `Ajuste por recuento en ${rev.id_ubicacion}`, `${previo} → ${stockRealNum}`);
      }
      await supabaseAdmin.from("revisiones_inventario").delete().eq("id_revision", idRevision);
      const { data: matFinal } = await supabaseAdmin.from("material").select("*").eq("id_material", rev.id_material).single();
      return jsonOk({ material: matFinal, aplicada: idRevision });
    }
    // Revisiones antiguas, sin ubicación: recuento del total del material
    if (lotes.length > 0) {
      const stockAppActual = lotes.reduce((s: number, l: any) => s + (Number(l.stock_local) || 0), 0);
      const diferencia = stockRealNum - stockAppActual;
      const primerLote = lotes[0];
      const nuevoLocal = Math.max(0, (Number(primerLote.stock_local) || 0) + diferencia);
      await supabaseAdmin.from("material_ubicaciones").update({ stock_local: nuevoLocal }).eq("id", primerLote.id);
      await sincronizarStockMaterial(supabaseAdmin, rev.id_material);
    } else {
      await supabaseAdmin.from("material").update({ stock_actual: stockRealNum }).eq("id_material", rev.id_material);
    }
    await registrarMovimiento(supabaseAdmin, mat, "Ajuste", Math.abs(Number(rev.diferencia) || 0), String(body.usuario || "Usuario"), `Ajuste por revisión de inventario`);
    await supabaseAdmin.from("revisiones_inventario").delete().eq("id_revision", idRevision);
    const { data: matFinal } = await supabaseAdmin.from("material").select("*").eq("id_material", rev.id_material).single();
    return jsonOk({ material: matFinal, aplicada: idRevision });
  }

  return jsonError("accion no reconocida", 400);
});
