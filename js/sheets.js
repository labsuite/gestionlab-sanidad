// ============================================================
// SUPABASE — carga de datos y llamadas a Edge Functions
// ============================================================

// ----------------------------------------------------------------
// callEdgeFunction — wrapper para las Edge Functions de Supabase que hacen
// de "servidor" de GestionLab (crear-usuario, gestionar-proveedor...).
// Reenvía el access_token de la sesión de Supabase Auth actual: el gateway
// de Edge Functions lo usa para verificar la firma, y la propia función
// vuelve a comprobarlo (auth.getUser) para identificar el rol server-side.
// ----------------------------------------------------------------
async function callEdgeFunction(nombre, body) {
  if (previewRole) throw new Error('Estás en vista previa — sal de ese modo para guardar cambios reales');
  const { data: { session } } = await _sbMigracion.auth.getSession();
  // Sin sesión NO se manda la clave anónima como si fuese un token: el servidor
  // la rechaza con un 401 genérico y quien usa la app solo ve "Error al …".
  // Hasta 2026-11-23 las tablas se leían también sin sesión (clave anónima), así que la
  // app seguía pintando los datos y parecía funcionar hasta que se intentaba guardar
  // algo: hay que decirlo claro y devolver a la pantalla de login.
  if (!session?.access_token) {
    if (typeof _sesionCaducada === 'function') _sesionCaducada();
    throw new Error('Tu sesión ha caducado. Vuelve a entrar para guardar cambios.');
  }
  const enviar = () => fetch(`${SUPABASE_MIGRACION_URL}/functions/v1/${nombre}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  // Safari (Mac/iPad) reutiliza tras unos minutos sin actividad una conexión
  // que el servidor ya cerró: el POST falla con "Load failed" (TypeError, sin
  // respuesta) sin haber salido, y al segundo clic va bien. Visto 2026-10-08
  // con las solicitudes de compra: el rato de rellenar el formulario basta.
  // Se reintenta UNA vez y solo si no hubo respuesta; un error del servidor
  // (4xx/5xx) no se repite.
  let r;
  try {
    r = await enviar();
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    try { r = await enviar(); }
    catch { throw new Error('No hay conexión con el servidor. Comprueba la red y vuelve a intentarlo.'); }
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) {
    if (typeof _sesionCaducada === 'function') _sesionCaducada();
    throw new Error('Tu sesión ha caducado. Vuelve a entrar para guardar cambios.');
  }
  if (!r.ok) {
    const err = new Error(data.error || `Error del servidor (${r.status})`);
    err.status = r.status;  // p. ej. 409 de Trebello: pedido ya en la Secretaría
    throw err;
  }
  return data;
}

// ----------------------------------------------------------------
// subirDocumento / abrirDocumento — Storage privado de Supabase (bucket
// "documentos"), sustituye a la subida directa a Google Drive de antes de
// la migración de login. subirDocumento devuelve una ruta interna (no una
// URL pública, el bucket es privado); abrirDocumento pide un enlace firmado
// de 1h justo antes de abrirlo. Los valores ya guardados con el sistema
// antiguo son URLs de Drive completas (http…) — abrirDocumento las abre
// directamente sin pasar por el bucket.
// ----------------------------------------------------------------
async function subirDocumento(tipo, id, fileData, fileName, fileType) {
  const { path } = await callEdgeFunction('subir-documento', {
    tipo, id, nombre_archivo: fileName, tipo_mime: fileType, contenido_base64: fileData,
  });
  return path;
}

// URL temporal (firmada) de un documento de Storage, para abrirlo o incrustarlo
// (p.ej. la factura en la pantalla partida de la revisión con IA).
async function urlDocumento(path) {
  if (/^https?:\/\//i.test(path)) return path;
  const { data: { session } } = await _sbMigracion.auth.getSession();
  const r = await fetch(`${SUPABASE_MIGRACION_URL}/functions/v1/obtener-documento?path=${encodeURIComponent(path)}`, {
    headers: { 'Authorization': `Bearer ${session?.access_token || SUPABASE_MIGRACION_ANON}` },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error del servidor (${r.status})`);
  return data.url;
}

async function abrirDocumento(path) {
  if (!path) return;
  try {
    window.open(await urlDocumento(path), '_blank');
  } catch(e) { showToast(e.message || 'No se pudo abrir el documento', 'error'); }
}

// ----------------------------------------------------------------
// Mapeo de filas de Supabase → mismo formato de objeto que ya usa la app
// (rowToObj de Sheets), para no tener que tocar el resto del código que
// lee DATA.proveedores con nombres tipo Nombre_Proveedor.
// ----------------------------------------------------------------
function _proveedorSbToObj(p) {
  return {
    ID_Proveedor: p.id_proveedor || '',
    Nombre_Proveedor: p.nombre_proveedor || '',
    Tipo_Proveedor: p.tipo_proveedor || '',
    Persona_Contacto: p.persona_contacto || '',
    Email_Contacto: p.email_contacto || '',
    Telefono: p.telefono || '',
    Web: p.web || '',
    Observaciones: p.observaciones || '',
    Activo: p.activo ? 'TRUE' : 'FALSE',
  };
}

function _ubicacionSbToObj(u) {
  return {
    ID_Ubicacion: u.id_ubicacion || '',
    Laboratorio_Aula: u.laboratorio_aula || '',
    Zona: u.zona || '',
    Subzona: u.subzona || '',
    Descripcion_Completa: u.descripcion_completa || '',
    Activa: u.activa ? 'TRUE' : 'FALSE',
    Extra: u.extra || {},   // valores de los campos propios del centro (js/configuracion.js)
  };
}

// Ficha de un laboratorio (tabla `laboratorios`, migración 20261206120000)
function _laboratorioSbToObj(l) {
  return {
    Nombre: l.nombre || '',
    Descripcion: l.descripcion || '',
    Es_Almacen: l.es_almacen === true,
    Modulos: Array.isArray(l.modulos) ? l.modulos.filter(m => m && m.modulo) : [],   // [{ciclo, modulo}]
    // [{nombre, descripcion}] en su orden (migración 20261207120000). undefined = base sin
    // la columna: entonces las zonas salen de los sitios (zonasLaboratorio en js/config.js).
    Zonas: Array.isArray(l.zonas)
      ? l.zonas.filter(z => z && z.nombre).map(z => ({ nombre: String(z.nombre), descripcion: String(z.descripcion || '') }))
      : undefined,
  };
}

function _equipoSbToObj(e) {
  return {
    Extra: e.extra || {},   // valores de los campos propios del centro (js/configuracion.js)
    ID_Activo: e.id_activo || '',
    Tipo_Equipo: e.tipo_equipo || '',
    Marca: e.marca || '',
    Modelo: e.modelo || '',
    Numero_Serie: e.numero_serie || '',
    Ubicacion: e.ubicacion || '',
    Responsable: e.responsable || '',
    Modulos_Responsables: e.modulos_responsables || '',
    Fecha_Adquisicion: e.fecha_adquisicion || '',
    Origen_Financiacion: e.origen_financiacion || '',
    Proveedor_Compra: e.proveedor_compra || '',
    Proveedor_Servicio_Tecnico: e.proveedor_servicio_tecnico || '',
    Estado_Operativo: e.estado_operativo || '',
    Periodicidad_Mantenimiento: '',
    Periodicidad_Custom: '',
    Fecha_Ultimo_Preventivo: '',
    Fecha_Proximo_Preventivo: '',
    Manual_Ficha_Tecnica: e.manual_ficha_tecnica || '',
    Observaciones: e.observaciones || '',
    Coste: e.coste != null ? String(e.coste) : '',
    // El protocolo NO llega en la carga general (pesa 12 MB entre todos los equipos y tardaba
    // ~10 s): undefined = aún sin pedir → cargarProtocoloEquipo(). Tiene_Protocolo sí llega siempre.
    Protocolo_Uso: e.protocolo_uso === undefined ? undefined : (e.protocolo_uso || ''),
    Tiene_Protocolo: e.protocolo_uso === undefined ? !!e._tiene_protocolo : !!String(e.protocolo_uso || '').trim(),
    Tipo_Mantenimiento: e.tipo_mantenimiento || '',
    Mes_Inicio_Temporada: e.mes_inicio_temporada != null ? String(e.mes_inicio_temporada) : '',
    Mes_Fin_Temporada: e.mes_fin_temporada != null ? String(e.mes_fin_temporada) : '',
    // Evaluaciones en que se usa ("1,3"); vacío = todo el curso. Ver evaluacionesDelCurso().
    Evaluaciones_Uso: e.evaluaciones_uso || '',
  };
}

// "ID – Tipo Marca Modelo", igual que ya construía seleccionarEquipoIncidencia()
// a mano — se reconstruye aquí para que el campo Equipo de intervenciones/
// incidencias siga mostrándose igual que antes de migrar (DATA.equipos ya
// está poblado en loadAllData() cuando se llama a esto).
function _equipoConLabel(idEquipo) {
  if (!idEquipo) return '';
  const eq = DATA.equipos.find(e => e.ID_Activo === idEquipo);
  if (!eq) return idEquipo;
  const label = [eq.Tipo_Equipo, eq.Marca, eq.Modelo].filter(Boolean).join(' ');
  return label ? `${idEquipo} – ${label}` : idEquipo;
}

const _boolSb = v => v === true ? 'Sí' : (v === false ? 'No' : '');

function _intervencionSbToObj(i) {
  return {
    ID_Intervencion: i.id_intervencion || '',
    Equipo: _equipoConLabel(i.id_equipo),
    Tipo: i.tipo || '',
    Origen: i.origen || '',
    Fecha_Planificada: i.fecha_planificada || '',
    Fecha_Realizacion: i.fecha_realizacion || '',
    Realizado_Por: i.realizado_por || '',
    Tecnico_Externo: i.tecnico_externo || '',
    Proveedor: i.proveedor || '',
    Descripcion_Actuacion: i.descripcion_actuacion || '',
    Resultado: i.resultado || '',
    Equipo_Operativo_Tras_Intervencion: _boolSb(i.equipo_operativo_tras_intervencion),
    URL_Adjunto: i.url_adjunto || '',
    Factura_Asociada: i.factura_asociada || '',
    Actualiza_Proximo_Preventivo: _boolSb(i.actualiza_proximo_preventivo),
    Observaciones: i.observaciones || '',
    Nombre_Adjunto: i.nombre_adjunto || '',
    Estado: i.estado || '',
    Fecha_Estimada_Resolucion: i.fecha_estimada_resolucion || '',
    Coste_Intervencion: i.coste_intervencion != null ? String(i.coste_intervencion) : '',
    Actuacion_Finalizada: _boolSb(i.actuacion_finalizada),
    Lugar_Intervencion: i.lugar_intervencion || '',
    Fecha_Retirada: i.fecha_retirada || '',
    Fecha_Devolucion: i.fecha_devolucion || '',
  };
}

function _incidenciaSbToObj(i) {
  return {
    ID_Incidencia: i.id_incidencia || '',
    Equipo: _equipoConLabel(i.id_equipo),
    Reportado_Por: i.reportado_por || '',
    Fecha_Hora: (i.fecha_hora || '').replace('T', ' ').slice(0, 16),
    Descripcion_Problema: i.descripcion_problema || '',
    Impacto: i.impacto || '',
    Urgencia: i.urgencia || '',
    Estado: i.estado || '',
    Intervencion_Generada: i.intervencion_generada || '',
    Relacionada_Con: i.relacionada_con || '',
  };
}

// Fechas de una evaluación de un curso (tabla evaluaciones_curso, desde 2026-10-26).
function _evaluacionCursoSbToObj(e) {
  return {
    Curso_Academico: e.curso_academico || '',
    Numero: Number(e.numero),
    Fecha_Inicio: e.fecha_inicio || '',
    Fecha_Fin: e.fecha_fin || '',
  };
}

function _planMantenimientoSbToObj(p) {
  return {
    ID_Plan: p.id_plan || '',
    ID_Equipo: p.id_equipo || '',
    Tipo_Intervencion: p.tipo_intervencion || '',
    Periodicidad: p.periodicidad || '',
    Operacion: p.operacion || '',
    Activo: p.activo ? 'TRUE' : 'FALSE',
    Instrucciones: p.instrucciones || '',
    Solo_Profesorado: p.solo_profesorado ? 'Sí' : 'No',
    Curso_Inicio: p.curso_inicio || '',
  };
}

function _registroMantSbToObj(r) {
  return {
    ID_Registro: r.id_registro || '',
    ID_Plan: r.id_plan || '',
    ID_Equipo: r.id_equipo || '',
    Curso_Academico: r.curso_academico || '',
    Periodo: r.periodo || '',
    Fecha_Realizacion: r.fecha_realizacion || '',
    Realizado_Por: r.realizado_por || '',
    Supervisado_Por: r.supervisado_por || '',
    Observaciones: r.observaciones || '',
    Estado: r.estado || 'finalizado',
    Pasos: Array.isArray(r.pasos) ? r.pasos : null,
    Fecha_Inicio: r.fecha_inicio || '',
    Iniciado_Por: r.iniciado_por || '',
    Aplazado_A: r.aplazado_a || '',
    Actualizado_En: r.actualizado_en || '',
    // Verificación de una micropipeta (réplicas, cálculo y resultado), solo en sus revisiones
    Verificacion: r.verificacion && typeof r.verificacion === 'object' ? r.verificacion : null,
    // Apto / apto tras intervención / no apto (desde 2026-11-25; antes, vacío)
    Resultado: r.resultado || '',
  };
}

function _tareaSbToObj(t) {
  return {
    ID_Tarea: t.id_tarea || '',
    ID_Intervencion: t.id_intervencion || '',
    Descripcion: t.descripcion || '',
    Resultado: t.resultado || '',
    Operativo: _boolSb(t.operativo),
    Observaciones: t.observaciones || '',
  };
}

function _materialSbToObj(m) {
  return {
    Extra: m.extra || {},   // valores de los campos propios del centro (js/configuracion.js)
    Atributos: m.atributos || {},
    ID_Material: m.id_material || '',
    Nombre: m.nombre || '',
    Categoria: m.categoria || '',
    Referencia_Proveedor: m.referencia_proveedor || '',
    Proveedor: m.proveedor || '',
    Unidad: m.unidad || '',
    Unidades_Extra: m.unidades_extra || '',
    Ubicacion: m.ubicacion || '',
    Stock_Actual: m.stock_actual != null ? String(m.stock_actual) : '0',
    Stock_Minimo: m.stock_minimo != null ? String(m.stock_minimo) : '0',
    Stock_Optimo: m.stock_optimo != null ? String(m.stock_optimo) : '0',
    Observaciones: m.observaciones || '',
    Gestion_Automatica: m.gestion_automatica ? 'TRUE' : 'FALSE',
    Material_Comun: m.material_comun === true,
    Reutilizable: m.reutilizable === true,
  };
}

function _materialUbicacionSbToObj(l) {
  return {
    ID: l.id || '',
    ID_Material: l.id_material || '',
    ID_Ubicacion: l.id_ubicacion || '',
    Stock_Local: l.stock_local != null ? String(l.stock_local) : '0',
    Stock_Minimo_Local: l.stock_minimo_local != null ? String(l.stock_minimo_local) : '',
    Stock_Optimo_Local: l.stock_optimo_local != null ? String(l.stock_optimo_local) : '',
    ID_Lote_Padre: l.id_lote_padre || '',
    Unidad_Lote: l.unidad_lote || '',
    Requiere_Esteril: l.requiere_esteril === true,
  };
}

function _pedidoSbToObj(p) {
  return {
    ID_Pedido: p.id_pedido || '',
    Nombre_Lista: p.nombre_lista || '',
    Proveedor: p.proveedor || '',
    Fecha_Creacion: p.fecha_creacion || '',
    Fecha_Presupuesto: p.fecha_presupuesto || '',
    Fecha_Aprobacion: p.fecha_aprobacion || '',
    Fecha_Pedido_Enviado: p.fecha_pedido_enviado || '',
    Fecha_Recepcion_Completa: p.fecha_recepcion_completa || '',
    Fecha_Factura: p.fecha_factura || '',
    Estado: p.estado || 'Abierto',
    Numero_Presupuesto: p.numero_presupuesto || '',
    Numero_Factura: p.numero_factura || '',
    Observaciones: p.observaciones || '',
    Doc_Hoja_Generada: p.doc_hoja_generada ? 'TRUE' : '',
    Doc_Hoja_Path: p.doc_hoja_path || '',
    Doc_Hoja_Completada: '',
    Doc_Enviada_Jefatura: p.doc_enviada_jefatura ? 'TRUE' : '',
    Ciclo: p.ciclo || '',
    Modulo: p.modulo || '',
    Tipo: p.tipo || 'Material',
    Gasto_Extra_Concepto: p.gasto_extra_concepto || '',
    Gasto_Extra_Importe: p.gasto_extra_importe != null ? String(p.gasto_extra_importe) : '',
    Trebello_Pedido_Id: p.trebello_pedido_id || '',
    Fecha_Envio_Trebello: p.fecha_envio_trebello || '',
    Trebello_Pedido_Comun_Id: p.trebello_pedido_comun_id || '',
    // Artículos de la factura que en la hoja sustituyen a TODAS las líneas.
    Hoja_Factura: Array.isArray(p.hoja_factura) ? p.hoja_factura : [],
  };
}

// Un presupuesto o factura con UN precio para varios artículos, sin desglose:
// la IA a veces lo devolvía como «cargo_extra» (que es para portes, tasas…),
// y de ahí acababa en el Gasto extra del pedido, contado dos veces (2026-12-09).
// Es el precio de los artículos: pasa a ser un renglón más, «importe global»,
// que en la revisión se asigna a varias líneas y se reparte entre ellas.
// Se reconoce porque ningún artículo trae precio, o porque el concepto lo dice.
// Idempotente: después ya no hay cargo_extra. leer-documento-proveedor hace lo
// mismo en el servidor (esto cubre lo ya leído).
function importeGlobalComoRenglon(datos) {
  const ce = datos?.cargo_extra;
  const items = Array.isArray(datos?.items) ? datos.items : [];
  if (!ce || !(Number(ce.importe) > 0) || !items.length) return datos;
  const sinPrecios = items.every(it => it.precio_unitario == null);
  const loDice = /importe global|precio global|sin desglos|precio total|importe total/i.test(ce.concepto || '');
  if (!sinPrecios && !loDice) return datos;
  return {
    ...datos,
    items: [...items, {
      material: !ce.concepto ? 'Importe global' : loDice ? ce.concepto : `Importe global: ${ce.concepto}`,
      cantidad: 1, unidad: '', unidades_por_envase: null,
      precio_unitario: Number(ce.importe), importe_global: true,
    }],
    cargo_extra: null,
  };
}

function _documentoProveedorSbToObj(d) {
  return {
    ID_Documento: d.id_documento || '',
    Pedido: d.pedido || '',
    Nombre_Archivo: d.nombre_archivo || '',
    Path: d.path || '',
    Tamano_Bytes: d.tamano_bytes != null ? String(d.tamano_bytes) : '',
    Fecha_Subida: d.fecha_subida || '',
    Datos_Extraidos: importeGlobalComoRenglon(d.datos_extraidos || null),
    Extraido_En: d.extraido_en || '',
  };
}

function _lineaPedidoSbToObj(l) {
  return {
    ID_Linea: l.id_linea || '',
    Pedido: l.pedido || '',
    Material: l.material || '',
    ID_Material: l.id_material || '',
    Cantidad_Pedida: l.cantidad_pedida != null ? String(l.cantidad_pedida) : '',
    Cantidad_Recibida: l.cantidad_recibida != null ? String(l.cantidad_recibida) : '0',
    Estado_Linea: l.estado_linea || '',
    Observaciones: l.observaciones || '',
    Precio_Unitario: l.precio_unitario != null ? String(l.precio_unitario) : '',
    ID_Equipo: l.id_equipo || '',
    Unidad: l.unidad || '',
    // 'Sí' = línea metida con el presupuesto ya solicitado; va en su propio
    // apartado del detalle hasta que se le pida presupuesto a la casa comercial.
    Presupuesto_Pendiente: l.presupuesto_pendiente ? 'Sí' : 'No',
    // null = hereda de la ficha del material; true/false = forzado en esta
    // línea. Usar lineaEsComun() (js/config.js), no leerlo a mano.
    Material_Comun: l.material_comun === true ? true : l.material_comun === false ? false : null,
    // Cómo figura en la factura: [{concepto, cantidad, unidad, precio_unitario}].
    // Solo lo usa la hoja de pedido. Vacío = la hoja usa la línea tal cual.
    Conceptos_Factura: Array.isArray(l.conceptos_factura) ? l.conceptos_factura : [],
    // true = se recibe pero no entra en el inventario (piezas de otra cosa,
    // material no fungible, servicios…): no suma stock ni pide ficha.
    Sin_Inventario: l.sin_inventario === true,
    // 'Material' | 'Equipo' | 'Servicio': es de la línea, no del pedido.
    Tipo_Linea: ['Equipo', 'Servicio'].includes(l.tipo_linea) ? l.tipo_linea : 'Material',
    // Servicio = parte económica de esta intervención (la parte técnica).
    ID_Intervencion: l.id_intervencion || '',
    // Nº de los albaranes en que llegó, separados por coma.
    Albaranes: l.albaranes || '',
  };
}

function _solicitudSbToObj(s) {
  return {
    ID_Solicitud: s.id_solicitud || '',
    Material: s.material || '',
    ID_Material: s.id_material || '',
    Cantidad_Solicitada: s.cantidad_solicitada != null ? String(s.cantidad_solicitada) : '',
    Solicitante: s.solicitante || '',
    Fecha: (s.fecha || '').slice(0, 10),
    Motivo: s.motivo || '',
    Proveedor_Requerido: s.proveedor_requerido || '',
    Estado: s.estado || 'Pendiente',
    Lista_Pedido: s.lista_pedido || '',
    Observaciones: s.observaciones || '',
    Snooze_Hasta: s.snooze_hasta || '',
    Compra_Fecha: s.compra_fecha || '',
    Compra_Importe: s.compra_importe != null ? String(s.compra_importe) : '',
    Compra_Nota: s.compra_nota || '',
    // 'Material' (fungible) · 'No fungible' · 'Servicio'
    Tipo: s.tipo || 'Material',
  };
}

function _historicoPrecioSbToObj(h) {
  return {
    ID_Historico: h.id_historico || '',
    Nombre_Material: h.nombre_material || '',
    ID_Material: h.id_material || '',
    ID_Pedido: h.id_pedido || '',
    ID_Linea: h.id_linea || '',
    Proveedor: h.proveedor || '',
    Fecha: h.fecha || '',
    Precio_Unitario: h.precio_unitario != null ? String(h.precio_unitario) : '',
    // Cuánto traía cada envase en esa compra, verificado (2026-12-07)
    Unidades_Por_Envase: h.unidades_por_envase != null ? Number(h.unidades_por_envase) : null,
  };
}

function _movimientoSbToObj(m) {
  return {
    ID_Movimiento: m.id_movimiento || '',
    Material: m.material || '',
    ID_Material: m.id_material || '',
    Tipo: m.tipo || '',
    Cantidad: m.cantidad != null ? String(m.cantidad) : '',
    Usuario: m.usuario || '',
    Fecha: (m.fecha || '').slice(0, 10),
    Motivo: m.motivo || '',
    Observaciones: m.observaciones || '',
  };
}

function _revisionInventarioSbToObj(r) {
  return {
    ID_Revision: r.id_revision || '',
    Fecha: (r.fecha || '').slice(0, 10),
    ID_Material: r.id_material || '',
    Nombre_Material: r.nombre_material || '',
    Stock_App: r.stock_app != null ? String(r.stock_app) : '',
    Stock_Real: r.stock_real != null ? String(r.stock_real) : '',
    Diferencia: r.diferencia != null ? String(r.diferencia) : '',
    Usuario: r.usuario || '',
    Observaciones: r.observaciones || '',
    ID_Lote: r.id_lote || '',
    ID_Ubicacion: r.id_ubicacion || '',
  };
}

function _propuestaUbicacionSbToObj(p) {
  return {
    ID_Propuesta: p.id_propuesta || '',
    ID_Equipo: p.id_equipo || '',
    ID_Ubicacion: p.id_ubicacion || '',
    No_Encontrado: p.no_encontrado ? 'TRUE' : '',
    Ubicacion_Anterior: p.ubicacion_anterior || '',
    Propuesto_Por: p.propuesto_por || '',
    Email_Propuesto_Por: p.email_propuesto_por || '',
    Observaciones: p.observaciones || '',
    Fecha: (p.fecha || '').slice(0, 10),
    Estado: p.estado || 'pendiente',
    Revisado_Por: p.revisado_por || '',
    Fecha_Revision: (p.fecha_revision || '').slice(0, 10),
    Notas_Revision: p.notas_revision || '',
  };
}

function _propuestaMaterialSbToObj(p) {
  return {
    ID_Propuesta: p.id_propuesta || '',
    Categoria: p.categoria || '',
    Tipo_Base: p.tipo_base || '',
    Nombre_Base: p.nombre_base || '',
    Atributos: p.atributos || {},
    Texto_Etiqueta: p.texto_etiqueta || '',
    Nombre_Generado: p.nombre_generado || '',
    Unidad: p.unidad || '',
    Cantidad: p.cantidad != null ? String(p.cantidad) : '',
    ID_Ubicacion: p.id_ubicacion || '',
    Foto_Path: p.foto_path || '',
    ID_Material_Sugerido: p.id_material_sugerido || '',
    IA_Extraido: p.ia_extraido || null,
    IA_Avisos: p.ia_avisos || '',
    Propuesto_Por: p.propuesto_por || '',
    Email_Propuesto_Por: p.email_propuesto_por || '',
    Observaciones: p.observaciones || '',
    Fecha: (p.fecha || '').slice(0, 10),
    Estado: p.estado || 'pendiente',
    Revisado_Por: p.revisado_por || '',
    Fecha_Revision: (p.fecha_revision || '').slice(0, 10),
    Notas_Revision: p.notas_revision || '',
    ID_Material_Creado: p.id_material_creado || '',
  };
}

function _fichaAtributosSbToObj(f) {
  return {
    ID_Ficha: f.id_ficha || '',
    Categoria: f.categoria || '',
    Tipo_Base: f.tipo_base || '',
    Nombre_Base: f.nombre_base || '',
    Orden: f.orden != null ? Number(f.orden) : 0,
    Atributos: Array.isArray(f.atributos) ? f.atributos : [],
    Activa: f.activa !== false,
  };
}

function _tipoResiduoSbToObj(t) {
  return {
    ID_Residuo: t.id_residuo || '',
    Nombre: t.nombre || '',
    Descripcion: t.descripcion || '',
    Riesgo: t.riesgo || '',
    Contenedor_Tipo: t.contenedor_tipo || '',
    Lab: t.lab || '',
    Zona: t.zona || '',
  };
}

function _contenedorResiduoSbToObj(c) {
  return {
    ID_Contenedor: c.id_contenedor || '',
    Categoria: c.categoria || '',
    Lab: c.lab || '',
    Zona: c.zona || '',
    Nivel: c.nivel || '',
    Estado: c.estado || 'activo',
    Fecha_Apertura: c.fecha_apertura || '',
    Fecha_Cierre: c.fecha_cierre || '',
    Fecha_Actualizacion: (c.fecha_actualizacion || '').slice(0, 10),
    Actualizado_Por: c.actualizado_por || '',
    Formato: c.formato || '',
  };
}

function _adicionResiduoSbToObj(a) {
  return {
    ID_Adicion: a.id_adicion || '',
    ID_Contenedor: a.id_contenedor || '',
    ID_Residuo: a.id_residuo || '',
    Descripcion_Libre: a.descripcion_libre || '',
    Fecha: (a.fecha || '').slice(0, 10),
    Usuario: a.usuario || '',
    Observaciones: a.observaciones || '',
  };
}

function _excepcionResiduoIaSbToObj(e) {
  return {
    ID_Excepcion: e.id_excepcion || '',
    ID_Contenedor: e.id_contenedor || '',
    Categoria_Contenedor: e.categoria_contenedor || '',
    ID_Residuo: e.id_residuo || '',
    Descripcion_Libre: e.descripcion_libre || '',
    Motivo_IA: e.motivo_ia || '',
    Usuario: e.usuario || '',
    Fecha: (e.fecha || '').slice(0, 10),
    Estado: e.estado || 'pendiente',
    Revisado_Por: e.revisado_por || '',
  };
}

function _tareaPersonalSbToObj(t) {
  return {
    ID_Tarea: t.id_tarea || '',
    Email: t.email || '',
    Texto: t.texto || '',
    Fecha_Limite: t.fecha_limite || '',
    Completada: t.completada ? 'true' : 'false',
    Fecha_Creacion: (t.fecha_creacion || '').slice(0, 10),
  };
}

function _consultaResiduoSbToObj(c) {
  return {
    ID_Consulta: c.id_consulta || '',
    Fecha: (c.fecha || '').slice(0, 10),
    Usuario: c.usuario || '',
    Descripcion: c.descripcion || '',
    Ubicacion_Dejado: c.ubicacion_dejado || '',
    Estado: c.estado || 'Pendiente',
    Categoria_IA: c.categoria_ia || '',
    Guia_Provisional: c.guia_provisional || '',
    Prioridad: c.prioridad || 'Normal',
  };
}

function _configReservaSbToObj(c) {
  return {
    ID_Equipo: c.id_equipo || '',
    Politica: c.politica || 'BLOCK',
    Params_Template: JSON.stringify(c.params_template || []),
    Max_Horas: c.max_horas != null ? String(c.max_horas) : '',
    Antelacion_Min_Horas: c.antelacion_min_horas != null ? String(c.antelacion_min_horas) : '',
  };
}

function _reservaSbToObj(r) {
  return {
    ID_Reserva: r.id_reserva || '',
    ID_Equipo: r.id_equipo || '',
    Usuario: r.usuario || '',
    Fecha_Inicio: r.fecha_inicio || '',
    Fecha_Fin: r.fecha_fin || '',
    Condiciones: JSON.stringify(r.condiciones || {}),
    Proposito: r.proposito || '',
    Estado: r.estado || 'Confirmada',
    Aprobado_Por: r.aprobado_por || '',
    Observaciones_Admin: r.observaciones_admin || '',
    Inicio_Real: r.inicio_real || '',
    Fin_Real: r.fin_real || '',
  };
}

function _registroCabinaSbToObj(r) {
  return {
    ID_Registro: r.id_registro || '',
    ID_Equipo: r.id_equipo || '',
    Usuario: r.usuario || '',
    Fecha: r.fecha || '',
    Hora_Inicio: (r.hora_inicio || '').slice(0, 5),
    Hora_Fin: (r.hora_fin || '').slice(0, 5),
    Practica_Tecnica: r.practica_tecnica || '',
    Nivel_Riesgo: r.nivel_riesgo || '',          // antiguo (BSL): ya no se escribe
    Grupo_Riesgo: r.grupo_riesgo || '',
    Verificacion_Previa: r.verificacion_previa || '',
    Desinfeccion_Inicial: r.desinfeccion_inicial || '',
    Descontaminacion_Posterior: r.descontaminacion_posterior || '',
    Minutos_UV: r.minutos_uv ?? '',
    Incidencias: r.incidencias || '',
    Estado: r.estado || 'Abierta',
    Correcciones: Array.isArray(r.correcciones) ? r.correcciones : [],
  };
}

function _registroAutoclaveSbToObj(r) {
  return {
    ID_Registro: r.id_registro || '',
    ID_Equipo: r.id_equipo || '',
    Usuario: r.usuario || '',
    Fecha: r.fecha || '',
    Hora_Inicio: (r.hora_inicio || '').slice(0, 5),
    Hora_Fin: (r.hora_fin || '').slice(0, 5),
    Programa_Ciclo: r.programa_ciclo || '',
    Tipo_Carga: r.tipo_carga || '',
    Resultado_Control: r.resultado_control || '',  // antiguo (indicadores juntos): ya no se escribe
    Temperatura_Max: r.temperatura_max ?? '',
    Presion_Max: r.presion_max ?? '',
    Cinta_Indicadora: r.cinta_indicadora || '',
    Integrador_Quimico: r.integrador_quimico || '',
    Indicador_Biologico: r.indicador_biologico || '',
    Resultado_Biologico: r.resultado_biologico || '',
    Fecha_Lectura_Biologico: r.fecha_lectura_biologico || '',
    Biologico_Leido_Por: r.biologico_leido_por || '',
    Incidencias: r.incidencias || '',
    Estado: r.estado || 'Cerrada',
    Correcciones: Array.isArray(r.correcciones) ? r.correcciones : [],
  };
}

function _registroVitrinaSbToObj(r) {
  return {
    ID_Registro: r.id_registro || '',
    ID_Equipo: r.id_equipo || '',
    Usuario: r.usuario || '',
    Fecha: r.fecha || '',
    Hora_Inicio: (r.hora_inicio || '').slice(0, 5),
    Hora_Fin: (r.hora_fin || '').slice(0, 5),
    Practica_Tecnica: r.practica_tecnica || '',
    Productos_Quimicos: r.productos_quimicos || '',
    Verificacion_Previa: r.verificacion_previa || '',
    Limpieza_Posterior: r.limpieza_posterior || '',
    Incidencias: r.incidencias || '',
    Estado: r.estado || 'Abierta',
    Correcciones: Array.isArray(r.correcciones) ? r.correcciones : [],
  };
}

function _cajaCongeladoSbToObj(c) {
  return {
    ID_Caja: c.id_caja || '',
    Nombre: c.nombre || '',
    ID_Equipo: c.id_equipo || '',
    Compartimento: c.compartimento || '',
    Filas: Number(c.filas) || 9,
    Columnas: Number(c.columnas) || 9,
    Descripcion: c.descripcion || '',
    Activa: c.activa !== false,
    Creado_Por: c.creado_por || '',
  };
}

function _muestraCongeladaSbToObj(m) {
  const num = x => (x === null || x === undefined) ? null : Number(x);
  return {
    ID_Muestra: m.id_muestra || '',
    ID_Lote: m.id_lote || '',
    Tipo: m.tipo || '',
    Nombre: m.nombre || '',
    Abreviatura: m.abreviatura || '',
    ID_Caja: m.id_caja || '',
    Posicion: m.posicion || '',
    Formato: m.formato || 'Tubo',
    Cantidad_Inicial: num(m.cantidad_inicial),
    Cantidad_Actual: num(m.cantidad_actual),
    Unidad: m.unidad || '',
    Descongelaciones: Number(m.descongelaciones) || 0,
    Pase: num(m.pase),
    ID_Lote_Origen: m.id_lote_origen || '',
    Fecha_Congelacion: m.fecha_congelacion || '',
    Caducidad: m.caducidad || '',
    ID_Material: m.id_material || '',
    Datos: m.datos || {},
    Observaciones: m.observaciones || '',
    Estado: m.estado || 'Disponible',
    Fecha_Baja: m.fecha_baja || '',
    Motivo_Baja: m.motivo_baja || '',
    Creado_Por: m.creado_por || '',
    Fecha_Alta: m.fecha_alta || '',
  };
}

function _usoMuestraSbToObj(u) {
  const num = x => (x === null || x === undefined) ? null : Number(x);
  return {
    ID_Uso: u.id_uso || '',
    ID_Muestra: u.id_muestra || '',
    ID_Lote: u.id_lote || '',
    Evento: u.evento || 'Uso',
    Fecha: u.fecha || '',
    Autor: u.autor || '',
    Motivo: u.motivo || '',
    Cantidad: num(u.cantidad),
    Restante: num(u.restante),
    Unidad: u.unidad || '',
    ID_Lote_Nuevo: u.id_lote_nuevo || '',
  };
}

function _usuarioSbToObj(u) {
  return {
    ID_Usuario: u.id_usuario || '',
    Nombre: u.nombre || '',
    Email: u.email || '',
    Rol: u.rol || 'Alumno',
    Activo: u.activo ? 'TRUE' : 'FALSE',
    Ubicaciones_Asignadas: u.ubicaciones_asignadas || '',
    Modulo: u.modulo || '',
    Ciclo_Principal: u.ciclo_principal || '',
    Puede_Revisar_Inventario: u.puede_revisar_inventario ? 'TRUE' : '',
    // IDs de las cuentas de grupo que lleva este docente, separados por coma
    Grupos_Asignados: u.grupos_asignados || '',
  };
}

// ============================================================
// CARGAR TODOS LOS DATOS
// ============================================================
// Supabase (PostgREST) devuelve como máximo 1000 filas por consulta y corta el resto
// sin avisar: con la carga de protocolos del 25/10/2026, planes_mantenimiento pasó de
// 1000 filas y la app dejó de ver ~360 planes activos. Si una tabla llega al límite,
// se vuelve a leer entera por páginas, ordenada por su clave primaria para que las
// páginas no se solapen ni dejen huecos. Las tablas pequeñas se leen como siempre.
const _SB_MAX_FILAS = 1000;
// Columnas de `equipos` que se leen al cargar la app: TODAS menos `protocolo_uso`, que son
// textos de hasta 73 KB por equipo (12 MB en total: era ~10 s de los ~15 s de loadAllData).
// ⚠ Al añadir una columna a `equipos`, añadirla también aquí o llegará undefined.
const _COLS_EQUIPOS_CARGA = 'id_activo,tipo_equipo,marca,modelo,numero_serie,ubicacion,responsable,' +
  'fecha_adquisicion,origen_financiacion,proveedor_compra,proveedor_servicio_tecnico,estado_operativo,' +
  'manual_ficha_tecnica,observaciones,coste,tipo_mantenimiento,mes_inicio_temporada,mes_fin_temporada,' +
  'modulos_responsables,evaluaciones_uso';

// Protocolo de uso de un equipo, pedido solo cuando hace falta (tarjeta desplegada, editar
// ficha). Se queda guardado en DATA.equipos hasta la próxima carga completa.
async function cargarProtocoloEquipo(idActivo) {
  const eq = DATA.equipos.find(e => e.ID_Activo === idActivo);
  if (eq && eq.Protocolo_Uso !== undefined) return eq.Protocolo_Uso;
  const { data, error } = await _sbMigracion.from('equipos').select('protocolo_uso').eq('id_activo', idActivo).maybeSingle();
  if (error) throw new Error('No se pudo cargar el protocolo de uso: ' + error.message);
  const md = data?.protocolo_uso || '';
  if (eq) { eq.Protocolo_Uso = md; eq.Tiene_Protocolo = !!md.trim(); }
  return md;
}

async function _leerTablaCompleta(tabla, pk, columnas = '*') {
  const primera = await _sbMigracion.from(tabla).select(columnas);
  if (primera.error || (primera.data || []).length < _SB_MAX_FILAS) return primera;
  let data = [];
  for (let desde = 0; ; desde += _SB_MAX_FILAS) {
    const pagina = await _sbMigracion.from(tabla).select(columnas).order(pk).range(desde, desde + _SB_MAX_FILAS - 1);
    if (pagina.error) {
      // Mejor las primeras 1000 filas que una tabla vacía.
      console.warn(`[loadAllData] ${tabla}: fallo al paginar, se usan solo las primeras ${_SB_MAX_FILAS} filas`, pagina.error);
      return primera;
    }
    data = data.concat(pagina.data || []);
    if ((pagina.data || []).length < _SB_MAX_FILAS) return { data, error: null };
  }
}

/** ¿Vienen los ciclos y módulos de Trebello? (lectura provisional configurada en el centro) */
function ciclosDeTrebello() { return !!CENTRO.trebelloSupabase; }
function _fuenteCiclos() { return ciclosDeTrebello() ? _sb : _sbMigracion; }

async function loadAllData() {
  // Desde 2026-11-23 las tablas solo se leen CON sesión (RLS «to authenticated»; antes
  // también con la clave pública, y cualquiera podía leer nombres, emails y el token de los
  // pedidos sin entrar). Sin sesión válida, la carga devolvería todo vacío: a la entrada.
  const { data: { session: _sesionCarga } } = await _sbMigracion.auth.getSession();
  if (!_sesionCarga?.access_token) {
    if (typeof _sesionCaducada === 'function') _sesionCaducada();
    return false;
  }
  showLoading('Cargando datos...');
  try {
    const [sbCiclosRes, sbModulosRes, sbModuloCicloRes, sbUserModulosRes, sbUsuariosRes,
           sbProveedoresRes, sbUbicacionesRes, sbEquiposRes,
           sbIntervencionesRes, sbIncidenciasRes, sbTareasRes,
           sbPlanesRes, sbRegistroMantRes,
           sbMaterialRes, sbMaterialUbicacionesRes, sbPedidosRes, sbLineasPedidoRes, sbDocumentosProveedorRes,
           sbSolicitudesRes, sbHistoricoPrecioRes, sbMovimientosRes, sbRevisionesRes,
           sbConfigReservasRes, sbReservasRes,
           sbRegistrosCabinaRes, sbRegistrosAutoclaveRes, sbRegistrosVitrinaRes, sbUsuariosCatalogoRes,
           sbTiposResiduoRes, sbContenedoresResiduoRes, sbAdicionesResiduoRes, sbConsultasResiduoRes,
           sbExcepcionesResiduoIaRes,
           sbPropuestasUbicacionRes, sbPropuestasMaterialRes, sbFichasAtributosRes,
           sbTareasPersonalesRes, sbEvaluacionesCursoRes, sbCajasCongeladoRes, sbMuestrasCongeladasRes, sbUsosMuestraRes,
           sbVerifParamRes, sbVerifPrepRes, sbVerifSesRes, sbEquiposConProtocoloRes, sbVerifExtraRes,
           sbConfigModulosRes, sbConfigCamposRes, sbConfigAccionesRes, sbCamposPropiosRes, sbEquiposExtraRes,
           sbLaboratoriosRes] = await Promise.all([
      // .then(r=>r, fallback) porque el builder de Supabase no tiene .catch()
      // Ciclos y módulos: de Trebello si esta instalación lo tiene configurado (provisional,
      // ver js/config.js); si no, de las tablas propias, que se editan en Usuarios → Ciclos
      // y módulos (propuesta 3 del PFFP).
      _fuenteCiclos().from('ciclos').select('id,nombre').then(r => r, () => ({ data: [] })),
      _fuenteCiclos().from('modulos').select('id,nombre,lab_teoria,lab_practicas').then(r => r, () => ({ data: [] })),
      _fuenteCiclos().from('modulo_ciclo').select('modulo_id,ciclo_id').then(r => r, () => ({ data: [] })),
      _sb.from('user_modulos').select('user_id,modulo_id,curso_academico').then(r => r, () => ({ data: [] })),
      // 'email' se quitó del select: esa columna ya no existe en public.users del proyecto
      // compartido (probablemente movida a auth.users por la otra app) — el select fallaba
      // con 400 (42703). Sin poder leer el email no se puede casar por email de todas formas,
      // así que este bloque queda inerte hasta averiguar el nombre real de la columna con quien
      // mantenga ese proyecto (Sanidad CMA / app de Vercel). La tabla devuelve 0 filas hoy.
      _sb.from('users').select('id,full_name,role,ciclo_principal,is_active,puede_revisar_inventario').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('proveedores', 'id_proveedor').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('ubicaciones', 'id_ubicacion').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('equipos', 'id_activo', _COLS_EQUIPOS_CARGA).then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('intervenciones', 'id_intervencion').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('incidencias', 'id_incidencia').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('tareas_intervencion', 'id_tarea').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('planes_mantenimiento', 'id_plan').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('registro_mantenimientos', 'id_registro').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('material', 'id_material').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('material_ubicaciones', 'id').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('pedidos', 'id_pedido').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('lineas_pedido', 'id_linea').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('documentos_proveedor', 'id_documento').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('solicitudes', 'id_solicitud').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('historico_precio', 'id_historico').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('movimientos', 'id_movimiento').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('revisiones_inventario', 'id_revision').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('config_reservas', 'id_equipo').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('reservas_equipos', 'id_reserva').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('registros_cabina', 'id_registro').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('registros_autoclave', 'id_registro').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('registros_vitrina', 'id_registro').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('usuarios', 'id_usuario').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('tipos_residuo', 'id_residuo').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('contenedores_residuo', 'id_contenedor').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('adiciones_residuo', 'id_adicion').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('consultas_residuo', 'id_consulta').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('excepciones_residuo_ia', 'id_excepcion').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('propuestas_ubicacion_equipo', 'id_propuesta').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('propuestas_material', 'id_propuesta').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('atributos_material', 'id_ficha').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('tareas_personales', 'id_tarea').then(r => r, () => ({ data: [] })),
      _sbMigracion.from('evaluaciones_curso').select('*').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('cajas_congelado', 'id_caja').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('muestras_congeladas', 'id_muestra').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('usos_muestra', 'id_uso').then(r => r, () => ({ data: [] })),
      // Verificación de micropipetas (2026-11-24): se guardan tal cual (snake_case), porque
      // los usa el módulo de cálculo compartido con el servidor (verif_pipetas.js).
      _leerTablaCompleta('verif_pipetas_parametros', 'id_activo').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('verif_preparaciones', 'id').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('verif_sesiones', 'id').then(r => r, () => ({ data: [] })),
      // Solo QUÉ equipos tienen protocolo de uso (el texto se pide al abrirlo: cargarProtocoloEquipo)
      // (hoy ~320 filas; el servidor corta en 1000, como en el resto de lecturas sin paginar)
      _sbMigracion.from('equipos').select('id_activo')
        .not('protocolo_uso', 'is', null).neq('protocolo_uso', '').then(r => r, () => ({ data: [] })),
      _leerTablaCompleta('verif_extraordinarias', 'id').then(r => r, () => ({ data: [] })),
      // Módulos encendidos/apagados y renombrados (js/configuracion.js). Vacía = como de fábrica.
      _sbMigracion.from('config_modulos').select('*').then(r => r, () => ({ error: true })),
      // Campos ocultos o renombrados y botones ocultos (js/configuracion.js). Vacías = como de fábrica.
      _sbMigracion.from('config_campos').select('*').then(r => r, () => ({ error: true })),
      _sbMigracion.from('config_acciones').select('*').then(r => r, () => ({ error: true })),
      // Campos propios: definición, y los valores de los equipos aparte, porque los equipos
      // se leen con una lista fija de columnas y `extra` puede no existir aún en una base
      // sin la migración 20261130140000 (entonces esta lectura falla sola y no pasa nada).
      _sbMigracion.from('campos_propios').select('*').then(r => r, () => ({ error: true })),
      _leerTablaCompleta('equipos', 'id_activo', 'id_activo,extra').then(r => r, () => ({ error: true })),
      // Laboratorios con ficha propia. Sin la tabla (base sin la migración 20261206120000),
      // los laboratorios salen de los sitios, como antes (listaLaboratorios en js/config.js).
      _sbMigracion.from('laboratorios').select('*').then(r => r, () => ({ error: true })),
    ]);

    // Sesión que el navegador cree válida pero el servidor rechaza (contraseña cambiada,
    // sesión revocada): sin lectura anónima, todo llegaría vacío. A la entrada, sin pisar DATA.
    if (sbEquiposRes?.error && (sbEquiposRes.status === 401 || /jwt|token/i.test(sbEquiposRes.error.message || ''))) {
      hideLoading();
      if (typeof _sesionCaducada === 'function') _sesionCaducada();
      return false;
    }

    const _conProtocolo = new Set((sbEquiposConProtocoloRes?.data || []).map(r => r.id_activo));
    // Sin la tabla (instalación sin la migración 20261130000000): todo encendido, y la
    // pantalla Configuración lo avisa.
    DATA.configModulosDisponible = !sbConfigModulosRes?.error;
    DATA.configModulos           = sbConfigModulosRes?.data || [];
    DATA.configCamposDisponible  = !sbConfigCamposRes?.error && !sbConfigAccionesRes?.error;
    DATA.configCampos            = sbConfigCamposRes?.data || [];
    DATA.configAcciones          = sbConfigAccionesRes?.data || [];
    DATA.camposPropiosDisponible = !sbCamposPropiosRes?.error && !sbEquiposExtraRes?.error;
    DATA.camposPropios           = sbCamposPropiosRes?.data || [];
    const _extraEquipos = new Map((sbEquiposExtraRes?.data || []).map(r => [r.id_activo, r.extra || {}]));
    DATA.equipos                 = (sbEquiposRes?.data || []).map(e => _equipoSbToObj({ ...e, _tiene_protocolo: _conProtocolo.has(e.id_activo), extra: _extraEquipos.get(e.id_activo) || {} }));
    DATA.intervenciones          = (sbIntervencionesRes?.data || []).map(_intervencionSbToObj);
    DATA.incidencias             = (sbIncidenciasRes?.data || []).map(_incidenciaSbToObj);
    DATA.tareasIntervencion      = (sbTareasRes?.data || []).map(_tareaSbToObj);
    DATA.proveedores             = (sbProveedoresRes?.data || []).map(_proveedorSbToObj);
    DATA.ubicaciones             = (sbUbicacionesRes?.data || []).map(_ubicacionSbToObj);
    DATA.laboratoriosDisponible  = !sbLaboratoriosRes?.error;
    DATA.laboratorios            = (sbLaboratoriosRes?.data || []).map(_laboratorioSbToObj);
    DATA.usuarios                = (sbUsuariosCatalogoRes?.data || []).map(_usuarioSbToObj);
    DATA.material                = (sbMaterialRes?.data || []).map(_materialSbToObj);
    DATA.movimientos             = (sbMovimientosRes?.data || []).map(_movimientoSbToObj);
    DATA.solicitudes             = (sbSolicitudesRes?.data || []).map(_solicitudSbToObj);
    DATA.pedidos                 = (sbPedidosRes?.data || []).map(_pedidoSbToObj);
    DATA.lineasPedido            = (sbLineasPedidoRes?.data || []).map(_lineaPedidoSbToObj);
    DATA.documentosProveedor     = (sbDocumentosProveedorRes?.data || []).map(_documentoProveedorSbToObj);
    DATA.ciclosModulos           = []; // se construye más abajo desde la tabla pivot modulo_ciclo
    DATA.materialUbicaciones     = (sbMaterialUbicacionesRes?.data || []).map(_materialUbicacionSbToObj);
    DATA.historicoPrecio         = (sbHistoricoPrecioRes?.data || []).map(_historicoPrecioSbToObj);
    DATA.tareas                  = (sbTareasPersonalesRes?.data || []).map(_tareaPersonalSbToObj);
    DATA.planesMantenimiento     = (sbPlanesRes?.data || []).map(_planMantenimientoSbToObj);
    DATA.evaluacionesCurso       = (sbEvaluacionesCursoRes?.data || []).map(_evaluacionCursoSbToObj);
    DATA.verifParametros         = sbVerifParamRes?.data || [];
    DATA.verifPreparaciones      = sbVerifPrepRes?.data || [];
    DATA.verifSesiones           = sbVerifSesRes?.data || [];
    // Verificaciones extraordinarias de pipetas tras una reparación (2026-11-25)
    DATA.verifExtraordinarias    = sbVerifExtraRes?.data || [];
    DATA.registroMantenimientos  = (sbRegistroMantRes?.data || []).map(_registroMantSbToObj);
    DATA.tiposResiduo            = (sbTiposResiduoRes?.data || []).map(_tipoResiduoSbToObj);
    DATA.contenedoresResiduo     = (sbContenedoresResiduoRes?.data || []).map(_contenedorResiduoSbToObj);
    DATA.adicionesResiduo        = (sbAdicionesResiduoRes?.data || []).map(_adicionResiduoSbToObj);
    DATA.revisionesInventario    = (sbRevisionesRes?.data || []).map(_revisionInventarioSbToObj);
    DATA.consultasResiduo        = (sbConsultasResiduoRes?.data || []).map(_consultaResiduoSbToObj);
    DATA.excepcionesResiduoIa    = (sbExcepcionesResiduoIaRes?.data || []).map(_excepcionResiduoIaSbToObj);
    DATA.propuestasUbicacion     = (sbPropuestasUbicacionRes?.data || []).map(_propuestaUbicacionSbToObj);
    DATA.propuestasMaterial      = (sbPropuestasMaterialRes?.data || []).map(_propuestaMaterialSbToObj);
    DATA.fichasAtributos         = (sbFichasAtributosRes?.data || []).map(_fichaAtributosSbToObj)
                                     .sort((a, b) => a.Orden - b.Orden);
    DATA.configReservas          = (sbConfigReservasRes?.data || []).map(_configReservaSbToObj);
    DATA.reservas                = (sbReservasRes?.data || []).map(_reservaSbToObj);
    DATA.registrosCabina         = (sbRegistrosCabinaRes?.data || []).map(_registroCabinaSbToObj);
    DATA.registrosAutoclave      = (sbRegistrosAutoclaveRes?.data || []).map(_registroAutoclaveSbToObj);
    DATA.registrosVitrina        = (sbRegistrosVitrinaRes?.data || []).map(_registroVitrinaSbToObj);
    DATA.cajasCongelado          = (sbCajasCongeladoRes?.data || []).map(_cajaCongeladoSbToObj);
    DATA.muestrasCongeladas      = (sbMuestrasCongeladasRes?.data || []).map(_muestraCongeladaSbToObj);
    DATA.usosMuestra             = (sbUsosMuestraRes?.data || []).map(_usoMuestraSbToObj);

    // Supabase: ciclos, módulos y asignaciones usuario→módulo
    const sbCiclos      = sbCiclosRes?.data      || [];
    const sbModulos     = sbModulosRes?.data     || [];
    const sbModuloCiclo = sbModuloCicloRes?.data || [];
    const sbUserModulos = sbUserModulosRes?.data || [];
    const sbUsuarios    = sbUsuariosRes?.data    || [];

    DATA.sbUsuarios = sbUsuarios;
    // Tal cual, para la pestaña «Ciclos y módulos» (js/ciclos-modulos.js)
    DATA.ciclosDeTrebello = ciclosDeTrebello();
    DATA.ciclosLista      = sbCiclos;
    DATA.modulosLista     = sbModulos;
    DATA.moduloCicloLista = sbModuloCiclo;

    if (sbModuloCiclo.length && sbModulos.length) {
      // Construir ciclosModulos desde la tabla pivot modulo_ciclo (muchos-a-muchos)
      DATA.ciclosModulos = sbModuloCiclo.map(mc => {
        const mod   = sbModulos.find(m => m.id === mc.modulo_id);
        const ciclo = sbCiclos.find(c => c.id === mc.ciclo_id);
        return {
          Ciclo:        ciclo?.nombre         || '',
          Modulo:       mod?.nombre           || '',
          _sbModuloId:  mc.modulo_id,
          lab_teoria:   mod?.lab_teoria       || '',
          lab_practicas: mod?.lab_practicas   || ''
        };
      }).filter(cm => cm.Ciclo && cm.Modulo);
    }

    DATA.userModulos = sbUserModulos.map(um => {
      const mod = sbModulos.find(m => m.id === um.modulo_id);
      const ciclosDelMod = sbModuloCiclo
        .filter(mc => mc.modulo_id === um.modulo_id)
        .map(mc => sbCiclos.find(c => c.id === mc.ciclo_id)?.nombre || '')
        .filter(Boolean);
      return {
        user_id:         um.user_id,
        modulo_id:       um.modulo_id,
        curso_academico: um.curso_academico,
        nombre_modulo:   mod?.nombre          || '',
        nombre_ciclos:   ciclosDelMod,
        lab_teoria:      mod?.lab_teoria      || '',
        lab_practicas:   mod?.lab_practicas   || ''
      };
    });

    // Complementar DATA.usuarios con profesores/alumnos de Supabase que tengan módulos con lab asignado
    const _roleMap    = { TEACHER: 'Profesor', STUDENT: 'Alumno' };
    const _emailsSheets = new Set(DATA.usuarios.map(u => (u.Email || '').toLowerCase().trim()));
    sbUsuarios
      .filter(su =>
        (su.role === 'TEACHER' || su.role === 'STUDENT') &&
        DATA.userModulos.some(um => um.user_id === su.id && (um.lab_teoria || um.lab_practicas))
      )
      .forEach(su => {
        if (_emailsSheets.has((su.email || '').toLowerCase().trim())) return;
        const misModulos = DATA.userModulos.filter(um => um.user_id === su.id);
        const labs   = [...new Set(misModulos.flatMap(um => [um.lab_teoria, um.lab_practicas].filter(Boolean)))];
        const modulos = [...new Set(misModulos.map(um => um.nombre_modulo).filter(Boolean))];
        DATA.usuarios.push({
          ID_Usuario:               su.id,
          Nombre:                   su.full_name             || '',
          Email:                    su.email                 || '',
          Rol:                      _roleMap[su.role]        || '',
          Activo:                   su.is_active ? 'TRUE' : 'FALSE',
          Ubicaciones_Asignadas:    labs.join(','),
          Modulo:                   modulos.join(','),
          Ciclo_Principal:          su.ciclo_principal       || '',
          Puede_Revisar_Inventario: su.puede_revisar_inventario ? 'TRUE' : 'FALSE',
          _sbOnly: true
        });
      });

    renderAll();
    // Sin esperar: crea las solicitudes de lo que esté bajo mínimo (js/pedidos-acciones.js).
    if (typeof sincronizarSolicitudesStockMinimo === 'function') sincronizarSolicitudesStockMinimo();
  } catch(e) {
    showToast('Error cargando datos. Comprueba tu conexión.', 'error');
    console.error(e);
  }
  hideLoading();
}
