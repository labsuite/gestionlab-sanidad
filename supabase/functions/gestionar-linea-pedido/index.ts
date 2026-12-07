// Módulo Lineas_Pedido — crear, eliminar y recepción de líneas. Todo
// Admin/Gestor (mismo `gestionarPedidos` de PERMISOS que gestionar-pedido).
// La recepción es la pieza más delicada: reimplementa server-side todo lo
// que antes hacía _completarRecepcionLinea + subfunciones en
// js/pedidos-acciones.js (stock, movimiento, estado del pedido y de la
// solicitud origen) como una sola operación atómica.
import { requireAdminOrGestor, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";
import { resolverIdMaterial, claveNombreMaterial } from "../_shared/material.ts";
import { actualizarEstadoPedidoPostRecepcion, actualizarSolicitudOrigen, sincronizarLineasDeIntervencion, sincronizarCosteIntervencion } from "../_shared/pedidos.ts";

// Tipos de línea (2026-11-19): el tipo es de cada línea, no del pedido.
//   Material — fungible, entra en el inventario (salvo sin_inventario);
//   Equipo   — compra de un equipo (ficha en Equipos, no toca stock);
//   Servicio — parte económica de una INTERVENCIÓN (id_intervencion) sobre un
//              equipo existente; se da por realizada al cerrar la actuación.
const TIPOS_LINEA = ["Material", "Equipo", "Servicio"];

function genId(prefix: string): string {
  return prefix + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase();
}
const strField = (v: unknown) => (v === "" || v === null || v === undefined) ? null : String(v);
const _bool = (v: unknown) => v === true ? true : v === false ? false : undefined;
const hoy = () => new Date().toISOString().split("T")[0];
const normNombre = (n: string) => (n || "").normalize("NFC").replace(/\s*\[.*?\]/g, "").trim().toLowerCase();

async function buscarMaterialPorNombre(supabaseAdmin: any, nombreLinea: string) {
  const { data: exacto } = await supabaseAdmin.from("material").select("*").eq("nombre", nombreLinea).maybeSingle();
  if (exacto) return exacto;
  const { data: todos } = await supabaseAdmin.from("material").select("*");
  const porPrefijo = (todos || []).find((m: any) => nombreLinea.startsWith(m.nombre));
  if (porPrefijo) return porPrefijo;
  // El mismo nombre escrito de otra forma («Puntas de micropipeta, 1000 uL» = «Puntas
  // micropipeta, 1000uL»), solo si es UN material (2026-12-01).
  const k = claveNombreMaterial(nombreLinea);
  const iguales = k ? (todos || []).filter((m: any) => claveNombreMaterial(m.nombre) === k) : [];
  return iguales.length === 1 ? iguales[0] : null;
}

async function actualizarStockMaterial(supabaseAdmin: any, mat: any, cantRec: number, pedidoId: string, usuario: string, unidadLinea: string | null, idUbicacion: string | null) {
  const { data: lotesData } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", mat.id_material);
  const lotes = lotesData || [];
  if (idUbicacion) {
    // Ubicación elegida al recibir: usa el bote que ya hubiera ahí, o crea uno
    // nuevo — un pedido puede reabastecer un sitio que hasta ahora no tenía
    // stock de este material (mismo criterio que el destino de un Traslado).
    const loteExistente = lotes.find((l: any) => l.id_ubicacion === idUbicacion);
    let stockNuevoLote: number;
    if (loteExistente) {
      stockNuevoLote = (Number(loteExistente.stock_local) || 0) + cantRec;
      const datosLote: Record<string, unknown> = { stock_local: stockNuevoLote };
      if (unidadLinea) datosLote.unidad_lote = unidadLinea;
      await supabaseAdmin.from("material_ubicaciones").update(datosLote).eq("id", loteExistente.id);
    } else {
      stockNuevoLote = cantRec;
      await supabaseAdmin.from("material_ubicaciones").insert({
        id: genId("LU"), id_material: mat.id_material, id_ubicacion: idUbicacion,
        stock_local: cantRec, stock_minimo_local: 0, stock_optimo_local: 0, unidad_lote: unidadLinea || null,
      });
    }
    const idLoteExistente = loteExistente?.id;
    const nuevoTotal = lotes.reduce((s: number, l: any) => s + (l.id === idLoteExistente ? 0 : (Number(l.stock_local) || 0)), 0) + stockNuevoLote;
    await supabaseAdmin.from("material").update({ stock_actual: nuevoTotal }).eq("id_material", mat.id_material);
  } else if (lotes.length > 0) {
    const loteTarget = lotes[0];
    const nuevoLocal = (Number(loteTarget.stock_local) || 0) + cantRec;
    const datosLote: Record<string, unknown> = { stock_local: nuevoLocal };
    if (unidadLinea) datosLote.unidad_lote = unidadLinea;
    await supabaseAdmin.from("material_ubicaciones").update(datosLote).eq("id", loteTarget.id);
    const nuevoTotal = lotes.reduce((s: number, l: any) => s + (l.id === loteTarget.id ? nuevoLocal : (Number(l.stock_local) || 0)), 0);
    await supabaseAdmin.from("material").update({ stock_actual: nuevoTotal }).eq("id_material", mat.id_material);
  } else {
    const nuevoStock = (Number(mat.stock_actual) || 0) + cantRec;
    const datosMat: Record<string, unknown> = { stock_actual: nuevoStock };
    if (unidadLinea) datosMat.unidad = unidadLinea;
    await supabaseAdmin.from("material").update(datosMat).eq("id_material", mat.id_material);
  }
  await supabaseAdmin.from("movimientos").insert({
    id_movimiento: genId("MOV"), material: mat.nombre, id_material: mat.id_material,
    tipo: "Entrada", cantidad: cantRec,
    usuario, motivo: `Recepción pedido ${pedidoId}`,
    observaciones: idUbicacion ? `→ ${idUbicacion}` : null,
  });
}

// Reparto de lo recibido entre varios sitios (2026-11-21): [{id_ubicacion, cantidad}].
// Cada sitio suma a su bote o crea uno si ahí no había (actualizarStockMaterial).
// Los repartos con la misma ubicación se juntan; los de cantidad 0 se ignoran.
function leerRepartos(v: unknown): { id_ubicacion: string; cantidad: number }[] {
  if (!Array.isArray(v)) return [];
  const porUbic = new Map<string, number>();
  for (const r of v as Record<string, unknown>[]) {
    const id = String(r?.id_ubicacion || "").trim();
    const c = Number(r?.cantidad);
    if (!id || !Number.isFinite(c) || c <= 0) continue;
    porUbic.set(id, (porUbic.get(id) || 0) + c);
  }
  return [...porUbic].map(([id_ubicacion, cantidad]) => ({ id_ubicacion, cantidad }));
}

// `idMaterial` llega cuando el material se acaba de catalogar desde la propia
// recepción: la usuaria puede haberle corregido el nombre (se pidió "5 mL" y
// lo que existe es "2 mL"), así que buscarlo por el nombre de la línea no lo
// encontraría y el stock no entraría.
// `sinInventario` (true/false) lo decide quien recibe: true = se registra la
// recepción pero no entra stock (piezas de otra cosa, repuestos…). Se guarda
// en la línea; undefined = se respeta lo que ya tuviera la línea.
// `idEquipo`: en una línea de tipo Equipo, la ficha que se acaba de dar de alta al
// recibirlo (el alta se hace al recibir, cuando se ve el número de serie).
async function completarRecepcion(supabaseAdmin: any, idLinea: string, cantRec: number, observaciones: string | null, usuario: string, idUbicacion: string | null, idMaterial: string | null = null, sinInventario?: boolean, idEquipo: string | null = null, albaran: string | null = null, repartos: { id_ubicacion: string; cantidad: number }[] = []) {
  const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).maybeSingle();
  if (!linea) return { error: jsonError(`No se encontró la línea "${idLinea}"`, 404) };
  const { data: pedido } = await supabaseAdmin.from("pedidos").select("*").eq("id_pedido", linea.pedido).maybeSingle();
  if (!pedido) return { error: jsonError("Pedido no encontrado", 404) };

  let mat = null;
  const idMat = idMaterial || linea.id_material;
  if (idMat) {
    const { data } = await supabaseAdmin.from("material").select("*").eq("id_material", idMat).maybeSingle();
    mat = data;
  }
  if (linea.tipo_linea === "Servicio" && linea.id_intervencion) {
    return { error: jsonError("Este servicio se da por realizado al cerrar su actuación (en el hilo de la intervención), no desde el pedido.", 400) };
  }
  if (!mat) mat = await buscarMaterialPorNombre(supabaseAdmin, linea.material);

  const cantPed = Number(linea.cantidad_pedida) || 0;
  const cantRecTotal = (Number(linea.cantidad_recibida) || 0) + cantRec;
  const estadoLinea = cantRecTotal >= cantPed ? "Recibido" : (cantRecTotal > 0 ? "Recibido parcialmente" : "Pendiente");
  const datosLinea: Record<string, unknown> = { cantidad_recibida: cantRecTotal, estado_linea: estadoLinea };
  const fueraInventario = sinInventario ?? linea.sin_inventario === true;
  // Material sin ficha: recibirlo así lo daba por llegado sin meter nada en el
  // inventario, y en silencio (pasó con «Recibir albarán», 2026-11-26). Primero
  // se le da ficha (el cliente la pide al recibir) o se marca «Sin inventario».
  if ((linea.tipo_linea || "Material") === "Material" && !fueraInventario && cantRec > 0 && !mat) {
    return { error: jsonError(`«${linea.material}» no está en el catálogo: dale ficha antes de recibirlo, o márcalo «Sin inventario».`, 400) };
  }
  if (sinInventario !== undefined) datosLinea.sin_inventario = sinInventario;
  if (idEquipo && linea.tipo_linea === "Equipo") datosLinea.id_equipo = idEquipo;
  // Nº del albarán en que llegó (una línea puede llegar en varios): se acumulan.
  if (albaran) {
    const previos = String(linea.albaranes || "").split(",").map((x: string) => x.trim()).filter(Boolean);
    if (!previos.includes(albaran)) datosLinea.albaranes = [...previos, albaran].join(", ");
  }
  if (!fueraInventario && mat && mat.id_material !== linea.id_material) datosLinea.id_material = mat.id_material;
  // La marca "Desde solicitud …" es lo que enlaza la línea con su solicitud:
  // una observación escrita al recibir se le añade, no la sustituye.
  if (observaciones) {
    const marca = (linea.observaciones || "").match(/Desde solicitud SOL\S+/)?.[0];
    datosLinea.observaciones = marca && !observaciones.includes(marca) ? `${marca} · ${observaciones}` : observaciones;
  }

  const { data: lineaActualizada, error } = await supabaseAdmin.from("lineas_pedido").update(datosLinea).eq("id_linea", idLinea).select().single();
  if (error) return { error: jsonError(`No se pudo guardar la recepción: ${error.message}`, 400) };

  // Servicios y líneas fuera del inventario: no hay stock que tocar.
  if (linea.tipo_linea === "Material" && !fueraInventario && cantRec > 0 && mat) {
    if (repartos.length) {
      for (const r of repartos) await actualizarStockMaterial(supabaseAdmin, mat, r.cantidad, linea.pedido, usuario, linea.unidad || null, r.id_ubicacion);
    } else {
      await actualizarStockMaterial(supabaseAdmin, mat, cantRec, linea.pedido, usuario, linea.unidad || null, idUbicacion);
    }
  }
  await actualizarEstadoPedidoPostRecepcion(supabaseAdmin, linea.pedido);
  if (estadoLinea === "Recibido") await actualizarSolicitudOrigen(supabaseAdmin, lineaActualizada, linea.pedido);

  return { linea: lineaActualizada };
}

// El precio de una línea en historico_precio (precio medio del material y
// proveedor más barato). Lo usan «💶 Precios»/revisión de la factura
// (actualizar_precio) y «Editar línea» (editar): antes, editar cambiaba el
// precio de la línea y el histórico se quedaba con el viejo (2026-12-07).
// unidadesPorEnvase (opcional): cuánto traía cada envase en esta compra,
// verificado (aprobar presupuesto). undefined = no se toca.
async function registrarPrecioHistorico(supabaseAdmin: any, linea: any, pedidoId: string, precio: number, proveedor: string | null, unidadesPorEnvase?: number | null) {
  const envase = unidadesPorEnvase !== undefined ? { unidades_por_envase: unidadesPorEnvase && unidadesPorEnvase > 0 ? unidadesPorEnvase : null } : {};
  const idLinea = linea.id_linea;
  const idMaterial = linea.id_material ?? await resolverIdMaterial(supabaseAdmin, linea.material);
  // Un precio por LÍNEA: volver a aplicar la misma factura (o corregir el
  // precio) actualiza su fila en vez de añadir otra — antes se duplicaba y
  // el «(n=…)» del precio medio salía inflado (PED-MVA66C, 2026-11-23). Por
  // línea y no por material: dos líneas del mismo material pueden ser una
  // ampliación con otro precio. La fecha original se conserva.
  const { data: suya } = await supabaseAdmin.from("historico_precio").select("id_historico")
    .eq("id_pedido", pedidoId).eq("id_linea", idLinea).limit(1);
  let idHist = suya?.[0]?.id_historico;
  if (!idHist) {
    // Filas de antes de existir id_linea: se adopta una del mismo material
    // en este pedido que no sea de otra línea (ni de la hoja de la factura).
    const { data: ped } = await supabaseAdmin.from("pedidos").select("hoja_factura").eq("id_pedido", pedidoId).maybeSingle();
    const deHoja = new Set((Array.isArray(ped?.hoja_factura) ? ped.hoja_factura : []).map((c: any) => c?.id_historico).filter(Boolean));
    let q = supabaseAdmin.from("historico_precio").select("id_historico").eq("id_pedido", pedidoId).is("id_linea", null);
    q = idMaterial ? q.eq("id_material", idMaterial) : q.is("id_material", null).eq("nombre_material", linea.material);
    const { data: antiguas } = await q;
    idHist = (antiguas || []).map((h: any) => h.id_historico).find((id: string) => !deHoja.has(id));
  }
  if (idHist) {
    await supabaseAdmin.from("historico_precio")
      .update({ precio_unitario: precio, proveedor, id_linea: idLinea, id_material: idMaterial, ...envase }).eq("id_historico", idHist);
  } else {
    await supabaseAdmin.from("historico_precio").insert({
      id_historico: genId("HP"), nombre_material: linea.material, id_material: idMaterial,
      id_pedido: pedidoId, id_linea: idLinea, proveedor, fecha: hoy(), precio_unitario: precio, ...envase,
    });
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
  const { error: authError, supabaseAdmin, user } = await requireAdminOrGestor(req);
  if (authError) return authError;
  const usuarioNombre = String(body.usuario || user?.nombre || user?.email || "Usuario");

  if (accion === "crear") {
    const pedidoId = String(body.pedido || "").trim();
    if (!pedidoId) return jsonError("pedido es obligatorio", 400);
    const idSolicitud = strField(body.id_solicitud);

    let material: string, cantidadPedida: number, observaciones: string | null;
    // Fuera del inventario de fungibles: lo marca quien añade la línea, o lo
    // trae la solicitud si es de material no fungible o de un servicio.
    let sinInventario = body.sin_inventario === true;
    // El tipo es de cada línea (2026-11-19): 'Material' o 'Servicio' (servicio o equipo).
    let tipoLinea = TIPOS_LINEA.includes(String(body.tipo_linea)) ? String(body.tipo_linea) : "Material";
    let idEquipo = strField(body.id_equipo);
    const idIntervencion = strField(body.id_intervencion);
    if (idSolicitud) {
      const { data: sol } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", idSolicitud).maybeSingle();
      if (!sol) return jsonError(`No se encontró la solicitud "${idSolicitud}"`, 404);
      material = sol.material;
      cantidadPedida = Number(sol.cantidad_solicitada);
      observaciones = `Desde solicitud ${idSolicitud}`;
      if (sol.tipo && sol.tipo !== "Material") sinInventario = true;
      if (sol.tipo === "Servicio") tipoLinea = "Servicio";
    } else {
      material = String(body.material || "").trim();
      cantidadPedida = Number(body.cantidad_pedida);
      observaciones = strField(body.observaciones);
      if (!material) return jsonError("Indica el material", 400);
    }
    if (!cantidadPedida || cantidadPedida <= 0) return jsonError("Indica la cantidad", 400);

    // Un servicio unido a una intervención toma el equipo de ella.
    if (idIntervencion) {
      if (tipoLinea !== "Servicio") return jsonError("Solo una línea de servicio se une a una intervención", 400);
      const { data: interv } = await supabaseAdmin.from("intervenciones").select("id_equipo").eq("id_intervencion", idIntervencion).maybeSingle();
      if (!interv) return jsonError(`No se encontró la intervención "${idIntervencion}"`, 404);
      idEquipo = interv.id_equipo;
    }

    // Una línea metida cuando el presupuesto YA está solicitado no va en ese
    // presupuesto: hay que pedírsela aparte a la casa comercial. Se marca y la
    // app la enseña en un apartado propio hasta que se solicita (entonces
    // `marcar_presupuesto_solicitado` la junta con las demás). Solo aplica a
    // ese estado: en "Abierto" todavía no se ha pedido nada, y de
    // "Presupuesto aprobado" en adelante solo se añaden líneas por la
    // excepción de la factura (anadirLineaDesdeSinMatch), que ya han llegado.
    // Salvo (2026-12-01) una SOLICITUD, algo bajo mínimo o «+ Añadir línea»
    // (`fuera_de_presupuesto`) metidos en un pedido ya aprobado (la app pide
    // confirmación): tampoco van
    // en el presupuesto aprobado, así que se marcan igual para que se le pidan
    // aparte a la casa comercial.
    const { data: pedidoDestino } = await supabaseAdmin.from("pedidos").select("estado").eq("id_pedido", pedidoId).maybeSingle();
    const presupuestoPendiente = pedidoDestino?.estado === "Presupuesto solicitado"
      || (pedidoDestino?.estado === "Presupuesto aprobado" && (!!idSolicitud || body.fuera_de_presupuesto === true));

    const datos = {
      id_linea: genId("LIN"), pedido: pedidoId, material,
      id_material: sinInventario || tipoLinea !== "Material" ? null : await resolverIdMaterial(supabaseAdmin, material),
      cantidad_pedida: cantidadPedida,
      cantidad_recibida: 0, estado_linea: "Pendiente", observaciones,
      precio_unitario: body.precio_unitario ? Number(body.precio_unitario) : null,
      id_equipo: idEquipo,
      id_intervencion: idIntervencion,
      unidad: strField(body.unidad),
      presupuesto_pendiente: presupuestoPendiente,
      sin_inventario: sinInventario,
      tipo_linea: tipoLinea,
    };
    const { data, error } = await supabaseAdmin.from("lineas_pedido").insert(datos).select().single();
    if (error) return jsonError(`No se pudo añadir la línea: ${error.message}`, 400);

    if (idSolicitud) {
      await supabaseAdmin.from("solicitudes").update({ estado: "Añadida a pedido", lista_pedido: pedidoId }).eq("id_solicitud", idSolicitud);
    }
    if (idIntervencion) {
      await sincronizarCosteIntervencion(supabaseAdmin, idIntervencion);
      await sincronizarLineasDeIntervencion(supabaseAdmin, idIntervencion); // si ya estaba cerrada, sale realizada
    }
    const { data: lineaFinal } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", data.id_linea).single();
    return jsonOk({ linea: lineaFinal || data });
  }

  if (accion === "vincular_intervencion") {
    // Une (o separa, con id_intervencion vacío) una línea de servicio y su
    // intervención: p.ej. las de antes de 2026-11-19 o las que llegan desde
    // una solicitud de servicio.
    const idLinea = String(body.id_linea || "").trim();
    const idInterv = strField(body.id_intervencion);
    const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).maybeSingle();
    if (!linea) return jsonError("Línea no encontrada", 404);
    if (linea.tipo_linea !== "Servicio") return jsonError("Solo una línea de servicio se une a una intervención", 400);
    const datos: Record<string, unknown> = { id_intervencion: idInterv };
    if (idInterv) {
      const { data: interv } = await supabaseAdmin.from("intervenciones").select("id_equipo").eq("id_intervencion", idInterv).maybeSingle();
      if (!interv) return jsonError(`No se encontró la intervención "${idInterv}"`, 404);
      datos.id_equipo = interv.id_equipo;
    }
    const { error } = await supabaseAdmin.from("lineas_pedido").update(datos).eq("id_linea", idLinea);
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    await sincronizarCosteIntervencion(supabaseAdmin, linea.id_intervencion);
    if (idInterv) {
      await sincronizarCosteIntervencion(supabaseAdmin, idInterv);
      await sincronizarLineasDeIntervencion(supabaseAdmin, idInterv);
    }
    const { data: lineaFinal } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).single();
    return jsonOk({ linea: lineaFinal });
  }

  if (accion === "marcar_presupuesto_solicitado") {
    // La usuaria ya le ha pedido a la casa comercial el presupuesto de las
    // líneas que estaban aparte: dejan de estar pendientes y se juntan con el
    // resto del pedido. No se toca el estado del pedido (sigue donde estaba).
    // Si el pedido ya tiene el presupuesto aprobado (solicitudes metidas con
    // confirmación), sus solicitudes pasan a "En espera de recepción", igual
    // que las que estaban cuando se aprobó (cascadaSolicitudes de gestionar-pedido).
    const pedidoId = String(body.pedido || "").trim();
    if (!pedidoId) return jsonError("pedido es obligatorio", 400);
    const { data, error } = await supabaseAdmin.from("lineas_pedido")
      .update({ presupuesto_pendiente: false })
      .eq("pedido", pedidoId).eq("presupuesto_pendiente", true).select();
    if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);

    const solicitudesEnEspera: string[] = [];
    const { data: ped } = await supabaseAdmin.from("pedidos").select("estado").eq("id_pedido", pedidoId).maybeSingle();
    if (ped?.estado === "Presupuesto aprobado" || ped?.estado === "Recepción parcial") {
      const ids = (data || [])
        .map((l: any) => ((l.observaciones || "").match(/Desde solicitud (SOL\S+)/) || [])[1])
        .filter(Boolean);
      if (ids.length) {
        const { data: sols } = await supabaseAdmin.from("solicitudes")
          .update({ estado: "En espera de recepción" })
          .in("id_solicitud", ids).eq("estado", "Añadida a pedido").select("id_solicitud");
        (sols || []).forEach((s: any) => solicitudesEnEspera.push(s.id_solicitud));
      }
    }
    return jsonOk({ lineas: data || [], solicitudes_en_espera: solicitudesEnEspera });
  }

  if (accion === "eliminar") {
    const idLinea = String(body.id_linea || "").trim();
    if (!idLinea) return jsonError("id_linea es obligatorio", 400);
    const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).maybeSingle();
    if (!linea) return jsonError("Línea no encontrada", 404);

    const { error } = await supabaseAdmin.from("lineas_pedido").delete().eq("id_linea", idLinea);
    if (error) return jsonError(`No se pudo eliminar: ${error.message}`, 400);

    // Revertir solicitud vinculada si procede (2 intentos, igual que en recepción).
    const estadosRevertibles = ["Añadida a pedido", "En espera de recepción"];
    let solOrigen = null;
    const solIdMatch = (linea.observaciones || "").match(/Desde solicitud (SOL\S+)/);
    if (solIdMatch) {
      const { data } = await supabaseAdmin.from("solicitudes").select("*").eq("id_solicitud", solIdMatch[1]).in("estado", estadosRevertibles).maybeSingle();
      solOrigen = data;
    }
    if (!solOrigen) {
      const { data: candidatas } = await supabaseAdmin.from("solicitudes").select("*").eq("lista_pedido", linea.pedido).in("estado", estadosRevertibles);
      solOrigen = (candidatas || []).find((s: any) => normNombre(s.material) === normNombre(linea.material)) || null;
    }
    let solRevertida = null;
    if (solOrigen) {
      const { data } = await supabaseAdmin.from("solicitudes").update({ estado: "Pendiente", lista_pedido: null }).eq("id_solicitud", solOrigen.id_solicitud).select().single();
      solRevertida = data;
    }
    await sincronizarCosteIntervencion(supabaseAdmin, linea.id_intervencion);
    return jsonOk({ eliminada: idLinea, solicitud_revertida: solRevertida });
  }

  if (accion === "editar") {
    const idLinea = String(body.id_linea || "").trim();
    if (!idLinea) return jsonError("id_linea es obligatorio", 400);
    const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).maybeSingle();
    if (!linea) return jsonError("Línea no encontrada", 404);
    // Se bloquea por el estado de la LÍNEA, no del pedido entero — un pedido
    // pasa a "Recepción parcial" en cuanto se recibe UNA línea cualquiera, y
    // eso no debe impedir editar otras líneas del mismo pedido que siguen
    // sin recibirse (p.ej. mientras se completa un pedido con "Pedido súper
    // atrasado" y llegan los artículos en varios envíos).
    if (linea.estado_linea && linea.estado_linea !== "Pendiente") {
      return jsonError("Esta línea ya tiene recepción registrada y no admite cambios", 400);
    }

    const datos: Record<string, unknown> = {};
    if (body.cantidad_pedida !== undefined) {
      const cant = Number(body.cantidad_pedida);
      if (!cant || cant <= 0) return jsonError("Indica una cantidad válida", 400);
      datos.cantidad_pedida = cant;
    }
    if (body.precio_unitario !== undefined) {
      datos.precio_unitario = body.precio_unitario === "" || body.precio_unitario === null ? null : Number(body.precio_unitario);
    }
    if (body.observaciones !== undefined) datos.observaciones = strField(body.observaciones);
    if (body.unidad !== undefined) datos.unidad = strField(body.unidad);
    if (body.sin_inventario !== undefined) datos.sin_inventario = body.sin_inventario === true;

    // Renombrar: las solicitudes llegan a veces con nombres poco claros
    // ("bandexa branca") y el nombre de la línea es el que va a la casa
    // comercial. Si el nombre nuevo es de catálogo se enlaza a ese material;
    // si no, se conserva el enlace que tuviera (id_material sobrevive al
    // renombrado: "Puntas" → "Puntas amarillas 200 µl" sigue siendo el mismo).
    let nombreNuevo: string | null = null;
    if (body.material !== undefined) {
      const m = String(body.material || "").trim();
      if (!m) return jsonError("Indica el material", 400);
      if (m !== linea.material) {
        nombreNuevo = m;
        datos.material = m;
        datos.id_material = (await resolverIdMaterial(supabaseAdmin, m)) || linea.id_material || null;
      }
    }
    if (!Object.keys(datos).length) return jsonError("Nada que actualizar", 400);

    const { data, error } = await supabaseAdmin.from("lineas_pedido").update(datos).eq("id_linea", idLinea).select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);

    // Precio cambiado a mano: el histórico, igual que desde 💶 Precios. Sin
    // precio, la fila de esta línea sale del histórico.
    const precioAntes = linea.precio_unitario == null ? null : Number(linea.precio_unitario);
    if ("precio_unitario" in datos && datos.precio_unitario !== precioAntes) {
      if (datos.precio_unitario == null || !(Number(datos.precio_unitario) > 0)) {
        await supabaseAdmin.from("historico_precio").delete().eq("id_pedido", linea.pedido).eq("id_linea", idLinea);
      } else {
        const { data: ped } = await supabaseAdmin.from("pedidos").select("proveedor").eq("id_pedido", linea.pedido).maybeSingle();
        await registrarPrecioHistorico(supabaseAdmin, data, linea.pedido, Number(datos.precio_unitario), ped?.proveedor || null);
      }
    }

    // La solicitud de origen se renombra igual: así quien la pidió ve el
    // nombre corregido y la recepción la sigue encontrando por nombre.
    let solicitud = null;
    if (nombreNuevo) {
      const solIdMatch = (linea.observaciones || "").match(/Desde solicitud (SOL\S+)/);
      let solId: string | null = solIdMatch ? solIdMatch[1] : null;
      if (!solId) {
        const { data: candidatas } = await supabaseAdmin.from("solicitudes").select("id_solicitud, material")
          .eq("lista_pedido", linea.pedido).in("estado", ["Añadida a pedido", "En espera de recepción"]);
        solId = (candidatas || []).find((s: any) => normNombre(s.material) === normNombre(linea.material))?.id_solicitud || null;
      }
      if (solId) {
        const { data: sol } = await supabaseAdmin.from("solicitudes").update({ material: nombreNuevo })
          .eq("id_solicitud", solId).select().maybeSingle();
        solicitud = sol;
      }
    }
    if (linea.id_intervencion) await sincronizarCosteIntervencion(supabaseAdmin, linea.id_intervencion);
    return jsonOk({ linea: data, solicitud });
  }

  if (accion === "imputacion") {
    // Material común o del laboratorio, solo en esta línea. Va aparte de
    // "editar" porque se puede cambiar con la línea ya recibida: es contable,
    // no toca ni cantidades ni stock. null = volver a heredar de la ficha.
    const idLinea = String(body.id_linea || "").trim();
    if (!idLinea) return jsonError("id_linea es obligatorio", 400);
    const valor = body.material_comun === true ? true : body.material_comun === false ? false : null;
    const { data, error } = await supabaseAdmin.from("lineas_pedido")
      .update({ material_comun: valor }).eq("id_linea", idLinea).select().single();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    return jsonOk({ linea: data });
  }

  if (accion === "concepto_factura") {
    // Cómo figura la línea en la FACTURA, solo para la hoja de pedido (ver
    // lineas_pedido.conceptos_factura en schema.sql): uno o varios artículos
    // {concepto, cantidad, unidad, precio_unitario}. Caso real: una reparación
    // que la casa comercial factura como cámaras Neubauer, guantes y
    // disolventes. Como "imputacion", se puede tocar con la línea ya recibida:
    // no cambia el nombre, ni cantidades, ni stock, ni el precio de la línea.
    // Admite varias líneas a la vez (desde la revisión de la factura leída con IA).
    const lineas = Array.isArray(body.lineas) ? body.lineas as Record<string, unknown>[]
      : [{ id_linea: body.id_linea, conceptos: body.conceptos }];
    const num = (v: unknown) => {
      if (v === "" || v === null || v === undefined) return null;
      const n = Number(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    };
    const actualizadas = [];
    for (const l of lineas) {
      const idLinea = String(l.id_linea || "").trim();
      if (!idLinea) continue;
      const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("material").eq("id_linea", idLinea).maybeSingle();
      if (!linea) continue;
      let conceptos = (Array.isArray(l.conceptos) ? l.conceptos as Record<string, unknown>[] : [])
        .map((c) => ({
          concepto: String(c?.concepto ?? "").trim(),
          cantidad: num(c?.cantidad),
          unidad: strField(String(c?.unidad ?? "").trim()),
          precio_unitario: num(c?.precio_unitario),
        }))
        .filter((c) => c.concepto);
      // Un solo concepto igual al nombre y sin cifras propias = nada que guardar.
      if (conceptos.length === 1 && conceptos[0].concepto === String(linea.material || "").trim()
          && conceptos[0].cantidad == null && conceptos[0].precio_unitario == null) conceptos = [];
      const { data, error } = await supabaseAdmin.from("lineas_pedido")
        .update({ conceptos_factura: conceptos.length ? conceptos : null }).eq("id_linea", idLinea).select().single();
      if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
      actualizadas.push(data);
    }
    if (!actualizadas.length) return jsonError("Línea no encontrada", 404);
    return jsonOk({ lineas: actualizadas, linea: actualizadas[0] });
  }

  if (accion === "recepcion") {
    const idLinea = String(body.id_linea || "").trim();
    const repartos = leerRepartos(body.repartos);
    // Con reparto, lo recibido es la suma de lo que va a cada sitio.
    const cantRec = repartos.length ? repartos.reduce((t, r) => t + r.cantidad, 0) : Number(body.cantidad);
    if (!idLinea) return jsonError("id_linea es obligatorio", 400);
    if (!cantRec || cantRec <= 0) return jsonError("Indica una cantidad válida", 400);
    const resultado = await completarRecepcion(supabaseAdmin, idLinea, cantRec, strField(body.observaciones), usuarioNombre, strField(body.id_ubicacion), strField(body.id_material), _bool(body.sin_inventario), strField(body.id_equipo), strField(String(body.albaran ?? "").trim()), repartos);
    if (resultado.error) return resultado.error;
    return jsonOk(resultado);
  }

  if (accion === "recepcion_masiva") {
    const pedidoId = String(body.pedido || "").trim();
    const lineas = Array.isArray(body.lineas) ? body.lineas as Record<string, unknown>[] : [];
    if (!pedidoId) return jsonError("pedido es obligatorio", 400);
    if (!lineas.length) return jsonError("Introduce al menos una cantidad", 400);
    const albaran = strField(String(body.albaran ?? "").trim());
    const resultados = [];
    let procesadas = 0, errores = 0;
    for (const l of lineas) {
      const repartos = leerRepartos(l.repartos);
      const cantRec = repartos.length ? repartos.reduce((t, r) => t + r.cantidad, 0) : Number(l.cantidad);
      if (!cantRec || cantRec <= 0) continue;
      // id_material: el que se eligió en «🔗 Ya está en el catálogo» para una línea sin enlazar
      // (completarRecepcion deja la línea enlazada a él).
      const r = await completarRecepcion(supabaseAdmin, String(l.id_linea), cantRec, strField(l.observaciones), usuarioNombre, strField(l.id_ubicacion), strField(l.id_material), _bool(l.sin_inventario), null, albaran, repartos);
      if (r.error) { errores++; resultados.push({ id_linea: l.id_linea, ok: false }); }
      else { procesadas++; resultados.push({ id_linea: l.id_linea, ok: true }); }
    }
    return jsonOk({ procesadas, errores, resultados });
  }

  // Línea de material ya recibida (toda o en parte) que se registró sin ficha en
  // el catálogo, así que lo que llegó no entró en el inventario. Se le acaba de
  // dar ficha: se enlaza y entra ahora lo recibido. Solo una vez: si la línea ya
  // tiene material, su stock ya entró al recibirla.
  if (accion === "catalogar_recibida") {
    const idLinea = String(body.id_linea || "").trim();
    const idMaterial = strField(body.id_material);
    if (!idLinea || !idMaterial) return jsonError("id_linea e id_material son obligatorios", 400);
    const { data: linea } = await supabaseAdmin.from("lineas_pedido").select("*").eq("id_linea", idLinea).maybeSingle();
    if (!linea) return jsonError("Línea no encontrada", 404);
    if ((linea.tipo_linea || "Material") !== "Material" || linea.sin_inventario === true) return jsonError("Esta línea no entra en el inventario", 400);
    if (linea.id_material) return jsonError("Esta línea ya tiene ficha en el catálogo: lo recibido ya entró en el inventario", 400);
    const cant = Number(linea.cantidad_recibida) || 0;
    if (cant <= 0) return jsonError("Esta línea aún no se ha recibido: dale ficha al recibirla", 400);
    const { data: mat } = await supabaseAdmin.from("material").select("*").eq("id_material", idMaterial).maybeSingle();
    if (!mat) return jsonError(`No se encontró el material "${idMaterial}"`, 404);
    const { data: lineaActualizada, error } = await supabaseAdmin.from("lineas_pedido").update({ id_material: idMaterial }).eq("id_linea", idLinea).select().single();
    if (error) return jsonError(`No se pudo enlazar la línea: ${error.message}`, 400);
    await actualizarStockMaterial(supabaseAdmin, mat, cant, linea.pedido, usuarioNombre, linea.unidad || null, strField(body.id_ubicacion));
    return jsonOk({ linea: lineaActualizada, cantidad: cant });
  }

  if (accion === "actualizar_precio") {
    const pedidoId = String(body.pedido || "").trim();
    const proveedor = strField(body.proveedor);
    const lineas = Array.isArray(body.lineas) ? body.lineas as Record<string, unknown>[] : [];
    if (!pedidoId || !lineas.length) return jsonError("pedido y lineas son obligatorios", 400);
    const actualizadas = [];
    for (const l of lineas) {
      const idLinea = String(l.id_linea || "");
      const precio = strField(l.precio_unitario);
      if (!idLinea || !precio) continue;
      const { data: linea, error } = await supabaseAdmin.from("lineas_pedido").update({ precio_unitario: Number(precio) }).eq("id_linea", idLinea).select().single();
      if (error || !linea) continue;
      const env = l.unidades_por_envase === undefined ? undefined : (Number(l.unidades_por_envase) > 0 ? Number(l.unidades_por_envase) : null);
      await registrarPrecioHistorico(supabaseAdmin, linea, pedidoId, Number(precio), proveedor, env);
      actualizadas.push(linea);
    }
    for (const idInt of new Set(actualizadas.map((l: any) => l.id_intervencion).filter(Boolean))) {
      await sincronizarCosteIntervencion(supabaseAdmin, idInt as string);
    }
    return jsonOk({ actualizadas });
  }

  // Cuánto traía cada envase en una compra ya registrada (2026-12-07): lo que
  // Paloma corrige en la revisión del presupuesto o en las compras del
  // historial del material. Vacío = no se sabe.
  if (accion === "envase_historico") {
    const idHist = String(body.id_historico || "").trim();
    if (!idHist) return jsonError("id_historico es obligatorio", 400);
    const n = Number(body.unidades_por_envase);
    const valor = body.unidades_por_envase === "" || body.unidades_por_envase == null ? null : n;
    if (valor !== null && !(valor > 0)) return jsonError("Las unidades por envase tienen que ser un número mayor que 0", 400);
    const { data, error } = await supabaseAdmin.from("historico_precio")
      .update({ unidades_por_envase: valor }).eq("id_historico", idHist).select().maybeSingle();
    if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
    if (!data) return jsonError("Esa compra no está en el histórico", 404);
    return jsonOk({ historico: data });
  }

  return jsonError("accion no reconocida", 400);
});
