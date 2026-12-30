// ============================================================
// GUARDAR SOLICITUDES
// ============================================================
async function guardarSolicitud() {
  const tipo = v('sol-tipo') || 'Material';
  // No fungible y servicios: siempre texto libre, sin catálogo ni unidad.
  const esNuevo = tipo !== 'Material' || _solFuente === 'nuevo';
  // Declarar variables comunes ANTES del if/else para evitar problemas de scope
  const cant = v('sol-cantidad');
  if (!cant || parseFloat(cant) <= 0) { showToast('Indica la cantidad', 'error'); return; }
  const usuario        = currentUser?.name || 'Usuario';
  const urgencia       = v('sol-urgencia');
  const fechaNecesidad = v('sol-fecha-necesidad');
  const obsBase        = urgencia === 'Urgente' ? '⚠️ URGENTE — ' + v('sol-obs') : v('sol-obs');

  let materialNombre = '', unidadObs = '';
  if (esNuevo) {
    materialNombre = v('sol-material-libre');
    const unidad = tipo === 'Material' ? v('sol-unidad') : '';
    if (tipo === 'Material' && !unidad) { showToast('La unidad es obligatoria para material no catalogado', 'error'); return; }
    if (!materialNombre) { showToast('Indica el material', 'error'); return; }
    // Unidad va solo a observaciones, NO al nombre
    if (unidad) unidadObs = '[Unidad: ' + unidad + '] ';
  } else {
    const materialId = document.getElementById('sol-material-id').value;
    const mat = DATA.material.find(m => m.ID_Material === materialId);
    materialNombre = mat ? mat.Nombre : '';
  }
  if (!materialNombre) { showToast('Indica el material', 'error'); return; }

  showLoading('Guardando...');
  try {
    const { solicitud } = await callEdgeFunction('gestionar-solicitud', {
      accion: 'crear', tipo, material: materialNombre, cantidad_solicitada: cant, solicitante: usuario,
      motivo: v('sol-motivo') + (fechaNecesidad ? ' · Necesario: ' + fechaNecesidad : ''),
      proveedor_requerido: v('sol-proveedor'), observaciones: unidadObs + obsBase,
    });
    const objLocal = _solicitudSbToObj(solicitud);
    objLocal.Urgencia = urgencia;
    DATA.solicitudes.push(objLocal);
    showToast('Solicitud enviada', 'success');
    closeModal('modal-solicitud'); renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

async function rechazarSolicitud(solId) {
  if (!confirm('¿Rechazar esta solicitud?')) return;
  const idx = DATA.solicitudes.findIndex(s => s.ID_Solicitud === solId);
  if (idx === -1) return;
  showLoading('Actualizando...');
  try {
    const { solicitud } = await callEdgeFunction('gestionar-solicitud', { accion: 'rechazar', id_solicitud: solId });
    DATA.solicitudes[idx] = { ...DATA.solicitudes[idx], ..._solicitudSbToObj(solicitud) };
    showToast('Solicitud rechazada', 'success'); renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { showToast(e.message || 'Error', 'error'); }
  hideLoading();
}

// Automática de algo que ya está pedido por otra vía: no vuelve hasta que entre stock.
async function marcarSolicitudYaPedida(solId) {
  const idx = DATA.solicitudes.findIndex(s => s.ID_Solicitud === solId);
  if (idx === -1) return;
  if (!confirm(`¿"${DATA.solicitudes[idx].Material}" ya está pedido por otra vía?\n\nSe quita esta solicitud y no volverá a salir hasta que entre stock de este material.`)) return;
  showLoading('Actualizando...');
  try {
    const { solicitud } = await callEdgeFunction('gestionar-solicitud', { accion: 'ya_pedido', id_solicitud: solId });
    DATA.solicitudes[idx] = { ...DATA.solicitudes[idx], ..._solicitudSbToObj(solicitud) };
    showToast('Marcada como ya pedida', 'success'); renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { showToast(e.message || 'Error', 'error'); }
  hideLoading();
}

async function cancelarSolicitud(solId) {
  if (!confirm('¿Cancelar esta solicitud? Se marcará como Cancelada.')) return;
  const idx = DATA.solicitudes.findIndex(s => s.ID_Solicitud === solId);
  if (idx === -1) return;
  const sol = DATA.solicitudes[idx];
  if (sol.Estado !== 'Pendiente') { showToast('Solo se pueden cancelar solicitudes Pendientes', 'error'); return; }
  showLoading('Actualizando...');
  try {
    const { solicitud } = await callEdgeFunction('gestionar-solicitud', { accion: 'cancelar', id_solicitud: solId });
    DATA.solicitudes[idx] = { ...DATA.solicitudes[idx], ..._solicitudSbToObj(solicitud) };
    showToast('Solicitud cancelada', 'success'); renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { showToast(e.message || 'Error', 'error'); }
  hideLoading();
}

// ============================================================
// COMPRADO APARTE — lo pidieron por la app pero alguien lo compró por su
// cuenta (gamuzas en el súper…). Cierra la solicitud sin pasar por un pedido.
// ============================================================
function openModalCompraAparte(solId) {
  const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!sol) return;
  sv('ca-sol-id', solId);
  document.getElementById('ca-material').textContent = `${sol.Material} · ${sol.Cantidad_Solicitada}`;
  sv('ca-fecha', new Date().toISOString().split('T')[0]);
  sv('ca-importe', ''); sv('ca-nota', '');
  const mat = DATA.material.find(m => (sol.ID_Material && m.ID_Material === sol.ID_Material) || m.Nombre === sol.Material);
  document.getElementById('ca-stock-group').style.display = mat ? '' : 'none';
  document.getElementById('ca-sin-catalogo').style.display = mat ? 'none' : '';
  document.getElementById('ca-stock-check').checked = false;
  document.getElementById('ca-stock-campos').style.display = 'none';
  if (mat) {
    sv('ca-stock-cantidad', sol.Cantidad_Solicitada || '');
    const sug = sugerenciaUbicacionEntrada(mat);   // lo que entra, al almacén (js/config.js)
    document.getElementById('ca-stock-ubicacion-picker').innerHTML =
      ubicPickerHTML('ca-stock-ubicacion', { matId: mat.ID_Material, unidad: mat.Unidad, valor: sug.valor, lab: sug.lab });
  } else {
    document.getElementById('ca-stock-ubicacion-picker').innerHTML = '';
  }
  openModal('modal-compra-aparte');
}

async function guardarCompraAparte() {
  const solId = v('ca-sol-id');
  const idx = DATA.solicitudes.findIndex(s => s.ID_Solicitud === solId);
  if (idx === -1) return;
  const conStock = document.getElementById('ca-stock-group').style.display !== 'none'
    && document.getElementById('ca-stock-check').checked;
  const body = { accion: 'comprado_aparte', id_solicitud: solId, fecha: v('ca-fecha'), importe: v('ca-importe'), nota: v('ca-nota') };
  if (conStock) {
    const cant = parseFloat(v('ca-stock-cantidad'));
    if (!cant || cant <= 0) { showToast('Indica la cantidad que entra en el inventario', 'error'); return; }
    body.cantidad_stock = cant;
    body.id_ubicacion = v('ca-stock-ubicacion');
    if (!body.id_ubicacion) { showToast('Elige dónde se guarda', 'error'); return; }
  }
  showLoading('Guardando...');
  try {
    const { solicitud, stock } = await callEdgeFunction('gestionar-solicitud', body);
    DATA.solicitudes[idx] = { ...DATA.solicitudes[idx], ..._solicitudSbToObj(solicitud) };
    closeModal('modal-compra-aparte');
    // El stock lo ha tocado el servidor (bote + total + movimiento): recargar
    // para no reimplementar aquí esa cuenta.
    if (stock) await loadAllData();
    renderAll();
    showToast(stock ? `Comprado aparte · +${stock.cantidad} en inventario` : 'Marcado como comprado aparte', 'success');
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// Pedidos a los que todavía se les puede añadir material. "Presupuesto
// solicitado" también vale: en la práctica se siguen metiendo artículos
// después de pedir el presupuesto, y a la casa comercial no le importa. Esas
// líneas quedan marcadas por gestionar-linea-pedido y salen en un apartado
// aparte del detalle, porque hay que solicitarlas por separado. A partir de
// "Presupuesto aprobado" el pedido está cerrado en firme y en general ya no
// aparece aquí. Excepción (2026-12-01): una SOLICITUD sí se puede meter en un
// pedido con el presupuesto aprobado (`conAprobados`), previa confirmación —
// a veces llega una petición cuando el pedido aún no se ha hecho y conviene
// juntarla. Entra también como "pendiente de pedir presupuesto".
function _pedidosQueAdmitenLineas(conAprobados = false) {
  return DATA.pedidos.filter(p => p.Estado === 'Abierto' || p.Estado === 'Presupuesto solicitado'
    || (conAprobados && p.Estado === 'Presupuesto aprobado'));
}

function _avisoPedidoPresupuestoSolicitado(p) {
  if (p.Estado === 'Presupuesto solicitado')
    return ` · <span style="color:var(--warning)">presupuesto ya solicitado — irá aparte</span>`;
  if (p.Estado === 'Presupuesto aprobado')
    return ` · <span style="color:var(--danger,#dc2626)">presupuesto ya aprobado — irá aparte</span>`;
  return '';
}

// ── Solicitudes automáticas de lo que está bajo mínimo (2026-12-01) ──────────
// Al entrar (y tras cada recarga, como mucho cada 2 min) quien gestiona pedidos
// le pide al servidor que cree una solicitud por cada material bajo mínimo que
// no esté ya solicitado ni pedido, con lo que falta hasta el óptimo, y que
// cancele las automáticas que ya no hagan falta. El cálculo es del servidor
// (sincronizarStockMinimo en gestionar-solicitud), no de este navegador.
const SOLICITANTE_STOCK_AUTO = 'Automática · stock bajo mínimo';
let _ultimaSyncStockMinimo = 0;
async function sincronizarSolicitudesStockMinimo() {
  if (!puedeHacer('gestionarPedidos') || !moduloActivo('material') || !moduloActivo('solicitudes')) return;
  if (Date.now() - _ultimaSyncStockMinimo < 2 * 60 * 1000) return;
  _ultimaSyncStockMinimo = Date.now();
  try {
    const { creadas = [], canceladas = [] } = await callEdgeFunction('gestionar-solicitud', { accion: 'sincronizar_stock_minimo' });
    if (!creadas.length && !canceladas.length) return;
    creadas.forEach(s => DATA.solicitudes.push(_solicitudSbToObj(s)));
    canceladas.forEach(id => { const s = DATA.solicitudes.find(x => x.ID_Solicitud === id); if (s) s.Estado = 'Cancelado'; });
    renderAll();
    if (creadas.length) showToast(`📉 ${creadas.length} solicitud(es) nueva(s) de material bajo mínimo`, 'success');
  } catch (e) { console.warn('No se pudieron revisar las solicitudes de stock bajo mínimo', e); }
}

// Desde el aviso del panel: la lista de Material filtrada a lo que está bajo mínimo.
function verMaterialBajoMinimo() {
  _filtroMaterial = ''; _filtroMaterialCat = ''; _filtroMaterialUbicacion = '';
  showPage('material');
  const sel = document.getElementById('filter-material-stock');
  if (sel) sel.value = 'bajo';
  filtrarMaterialStock('bajo');
}

function _confirmarPedidoAprobado(pedido, material) {
  return confirm(
    `El pedido "${pedido.Nombre_Lista}" ya tiene el presupuesto aprobado.\n\n` +
    `"${material}" no va en ese presupuesto: quedará en el apartado «Pendientes de pedir presupuesto» del pedido ` +
    `y tendrás que pedírselo aparte a la casa comercial.\n\n¿Añadirlo igualmente?`);
}

async function solicitudAPedido(solId) {
  const pedidosAbiertos = _pedidosQueAdmitenLineas(true);
  if (!pedidosAbiertos.length) {
    const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
    if (sol) _pendingSolicitudParaPedido = { tipo: 'sol', solId, matNombre: sol.Material, cantidad: sol.Cantidad_Solicitada };
    openModalNuevoPedido(); return;
  }
  document.getElementById('sel-ped-sol-id').value = solId;
  const lista = document.getElementById('sel-ped-lista');
  lista.innerHTML = pedidosAbiertos.map(p => {
    const nLineas = DATA.lineasPedido.filter(l => l.Pedido === p.ID_Pedido).length;
    return `<div class="pedido-opcion" onclick="confirmarSolicitudAPedido('${p.ID_Pedido}')"><div><div class="pedido-opcion-nombre">${p.Nombre_Lista}</div><div class="pedido-opcion-meta">${p.Proveedor||'Sin proveedor asignado'} · ${nLineas} línea(s)${_avisoPedidoPresupuestoSolicitado(p)}</div></div><span style="color:var(--accent);font-size:18px">→</span></div>`;
  }).join('');
  openModal('modal-seleccionar-pedido');
}

async function confirmarSolicitudAPedido(pedidoId) {
  const solId = document.getElementById('sel-ped-sol-id').value;
  closeModal('modal-seleccionar-pedido');
  const pedido = DATA.pedidos.find(p => p.ID_Pedido === pedidoId);
  const sol    = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!pedido || !sol) { showToast('Error al añadir al pedido', 'error'); return; }
  if (pedido.Estado === 'Presupuesto aprobado' && !_confirmarPedidoAprobado(pedido, sol.Material)) return;
  showLoading('Añadiendo al pedido...');
  try {
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'crear', pedido: pedidoId, id_solicitud: solId });
    DATA.lineasPedido.push(_lineaPedidoSbToObj(linea));
    sol.Estado = 'Añadida a pedido'; sol.Lista_Pedido = pedidoId;
    showToast(`Añadido a "${pedido.Nombre_Lista}"`, 'success');
    renderAll();
    // Ofrecer navegación directa al pedido
    if (typeof mostrarToastConAccion === 'function') {
      mostrarToastConAccion(`✓ Añadido a "${pedido.Nombre_Lista}"`, 'Ver pedido', () => verDetallePedido(pedidoId));
    }
  } catch(e) { showToast(e.message || 'Error', 'error'); console.error(e); }
  hideLoading();
}

function solicitudStockAPedido(matId, cantidadPreset) {
  const mat = DATA.material.find(m => m.ID_Material === matId); if (!mat) return;
  let cantidad;
  if (cantidadPreset !== undefined && cantidadPreset !== '' && parseFloat(cantidadPreset) > 0) {
    cantidad = String(parseFloat(cantidadPreset));
  } else {
    cantidad = prompt(`¿Cuántas unidades (${mat.Unidad||'uds'}) de "${mat.Nombre}" quieres pedir?`, mat.Stock_Optimo||'');
    if (!cantidad || parseFloat(cantidad) <= 0) return;
  }
  // Lo que está bajo mínimo suele ser urgente: también a un pedido ya aprobado.
  const pedidosAbiertos = _pedidosQueAdmitenLineas(true);
  if (!pedidosAbiertos.length) { _pendingSolicitudParaPedido = { tipo: 'stock', matNombre: mat.Nombre, cantidad }; openModalNuevoPedido(); return; }
  document.getElementById('sel-ped-sol-id').value = '__stock__' + matId + '__' + cantidad;
  const lista = document.getElementById('sel-ped-lista');
  lista.innerHTML = pedidosAbiertos.map(p => {
    const nLineas = DATA.lineasPedido.filter(l => l.Pedido === p.ID_Pedido).length;
    return `<div class="pedido-opcion" onclick="confirmarStockAPedido('${p.ID_Pedido}','${mat.Nombre.replace(/'/g,"\\'")}','${cantidad}')"><div><div class="pedido-opcion-nombre">${p.Nombre_Lista}</div><div class="pedido-opcion-meta">${p.Proveedor||'Sin proveedor'} · ${nLineas} línea(s)${_avisoPedidoPresupuestoSolicitado(p)}</div></div><span style="color:var(--accent);font-size:18px">→</span></div>`;
  }).join('');
  openModal('modal-seleccionar-pedido');
}

async function confirmarStockAPedido(pedidoId, matNombre, cantidad) {
  closeModal('modal-seleccionar-pedido');
  const pedido = DATA.pedidos.find(p => p.ID_Pedido === pedidoId);
  const aprobado = pedido?.Estado === 'Presupuesto aprobado';
  if (aprobado && !_confirmarPedidoAprobado(pedido, matNombre)) return;
  showLoading('Añadiendo...');
  try {
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'crear', pedido: pedidoId, material: matNombre, cantidad_pedida: cantidad, observaciones: 'Stock bajo mínimo', fuera_de_presupuesto: aprobado });
    DATA.lineasPedido.push(_lineaPedidoSbToObj(linea));
    showToast(`"${matNombre}" añadido al pedido`, 'success'); renderAll();
  }
  catch(e) { showToast(e.message || 'Error', 'error'); }
  hideLoading();
}

// ============================================================
// GUARDAR PEDIDOS
// ============================================================
async function guardarNuevoPedido() {
  const nombre = v('ped-nombre');
  if (!nombre) { showToast('El nombre es obligatorio', 'error'); return; }
  showLoading('Creando lista...');
  try {
    const { pedido: pedidoCreado } = await callEdgeFunction('gestionar-pedido', {
      accion: 'crear', nombre_lista: nombre, proveedor: v('ped-proveedor'), observaciones: v('ped-obs'),
    });
    DATA.pedidos.push(_pedidoSbToObj(pedidoCreado));
    const id = pedidoCreado.id_pedido;
    closeModal('modal-nuevo-pedido');
    if (_pendingSolicitudParaPedido) {
      const { tipo: tipoPend, solId, matNombre, cantidad } = _pendingSolicitudParaPedido;
      _pendingSolicitudParaPedido = null;
      const bodyLinea = tipoPend === 'sol'
        ? { accion: 'crear', pedido: id, id_solicitud: solId }
        : { accion: 'crear', pedido: id, material: matNombre, cantidad_pedida: cantidad, observaciones: 'Stock bajo mínimo' };
      const { linea } = await callEdgeFunction('gestionar-linea-pedido', bodyLinea);
      DATA.lineasPedido.push(_lineaPedidoSbToObj(linea));
      if (tipoPend === 'sol') {
        const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
        if (sol) { sol.Estado = 'Añadida a pedido'; sol.Lista_Pedido = id; }
      }
      showToast(`Lista creada y "${matNombre}" añadido`, 'success');
    } else { showToast('Lista creada', 'success'); }
    renderPedidos(); renderSolicitudes(); renderDashboard(); updateBadges();
  } catch(e) { showToast(e.message || 'Error', 'error'); console.error(e); }
  hideLoading();
}

async function guardarLineaPedido() {
  const pedidoId = v('linea-pedido-id');
  const pedido = DATA.pedidos.find(p => p.ID_Pedido === pedidoId);
  const tipoLinea = v('linea-pedido-tipo') || 'Material';
  const esServicio = tipoLinea !== 'Material'; // equipo o servicio: sin inventario de fungibles
  let materialNombre = '', equipoId = '', nuevoEquipoDatos = null, unidadLinea = '';
  let idIntervencion = '', nuevaIntervencion = null;

  if (esServicio) {
    if (tipoLinea === 'Equipo') {
      // Solo se describe: la ficha (ID, nº de serie, ubicación) se da de alta al
      // recibirlo. «Tipo · Marca · Modelo» para poder precargar ese alta.
      const newEqTipo = v('linea-nuevo-eq-tipo').trim();
      if (!newEqTipo) { showToast('Indica el tipo de equipo', 'error'); return; }
      materialNombre = [newEqTipo, v('linea-nuevo-eq-marca').trim(), v('linea-nuevo-eq-modelo').trim()].filter(Boolean).join(' · ');
    } else {
      // Servicio: equipo existente + su intervención (elegida o nueva).
      equipoId = document.getElementById('linea-equipo-id').value;
      if (!equipoId) { showToast('Elige el equipo del servicio', 'error'); return; }
      const elegida = document.querySelector('input[name="linea-interv"]:checked')?.value || '';
      if (!elegida) { showToast('Elige la intervención del servicio o crea una nueva', 'error'); return; }
      materialNombre = v('linea-servicio-desc').trim();
      if (!materialNombre) { showToast('Indica la descripción del servicio', 'error'); return; }
      if (elegida === 'nueva') {
        nuevaIntervencion = {
          accion: 'crear', id_equipo: equipoId, tipo: v('linea-interv-tipo') || 'Correctivo',
          origen: 'Pedido ' + (pedido?.Nombre_Lista || pedidoId),
          proveedor: pedido?.Proveedor || '', descripcion_actuacion: materialNombre,
        };
      } else idIntervencion = elegida;
    }
  } else {
    const esLibre = _lineaFuente === 'libre';
    materialNombre = esLibre ? v('linea-material-libre') : (() => { const id = document.getElementById('linea-material-id').value; const mat = DATA.material.find(m => m.ID_Material === id); return mat ? mat.Nombre : ''; })();
    if (!materialNombre) { showToast('Indica el material', 'error'); return; }
    // Unidad pedida: texto libre en material no catalogado, o el desplegable
    // si el material catalogado tiene más de un tipo de unidad (ver _mostrarSelectorUnidadLinea)
    if (esLibre) {
      unidadLinea = v('linea-material-unidades');
    } else {
      const grupoUnidad = document.getElementById('linea-catalogo-unidad-group');
      if (grupoUnidad && grupoUnidad.style.display !== 'none') unidadLinea = v('linea-catalogo-unidad');
    }
  }

  const cant = v('linea-cantidad');
  if (!cant || parseFloat(cant) <= 0) { showToast('Indica la cantidad', 'error'); return; }
  const precio = v('linea-precio') || '';

  if (nuevoEquipoDatos) {
    showLoading('Creando equipo en inventario...');
    try {
      const { equipo } = await callEdgeFunction('gestionar-equipo', { accion: 'crear', ...nuevoEquipoDatos });
      DATA.equipos.push(_equipoSbToObj(equipo));
    } catch(e) {
      hideLoading(); showToast('Error al crear el equipo en el inventario', 'error'); return;
    }
    hideLoading();
  }

  const obs = v('linea-obs');
  showLoading('Guardando línea...');
  try {
    if (nuevaIntervencion) {
      const { intervencion } = await callEdgeFunction('gestionar-intervencion', nuevaIntervencion);
      DATA.intervenciones.push(_intervencionSbToObj(intervencion));
      idIntervencion = intervencion.id_intervencion;
    }
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', {
      accion: 'crear', pedido: pedidoId, material: materialNombre, cantidad_pedida: cant,
      observaciones: obs, precio_unitario: precio, id_equipo: equipoId, unidad: unidadLinea,
      sin_inventario: !esServicio && document.getElementById('linea-sin-inventario').checked,
      tipo_linea: tipoLinea, id_intervencion: idIntervencion,
      fuera_de_presupuesto: _lineaFueraDePresupuesto,
    });
    DATA.lineasPedido.push(_lineaPedidoSbToObj(linea));
    if (idIntervencion) await _refrescarIntervencion(idIntervencion); // coste y estado sincronizados
    closeModal('modal-nueva-linea');
    verDetallePedido(pedidoId);
    showToast(nuevoEquipoDatos ? 'Equipo creado en inventario y línea añadida'
      : nuevaIntervencion ? `Servicio añadido y nueva intervención ${idIntervencion} planificada en el equipo` : 'Línea añadida', 'success');
  } catch(e) {
    showToast(e.message || 'Error al guardar la línea. Vuelve a intentarlo.', 'error');
    console.error(e);
  }
  hideLoading();
}

// La usuaria ya le ha pedido a la casa comercial el presupuesto de las líneas
// que estaban en el apartado aparte: dejan de estar pendientes y se juntan con
// el resto del pedido. Es un "ya está hecho" que marca ella, no algo que la app
// pueda deducir sola.
async function marcarPresupuestoSolicitado(pedidoId) {
  const pendientes = DATA.lineasPedido.filter(l => l.Pedido === pedidoId && l.Presupuesto_Pendiente === 'Sí');
  if (!pendientes.length) return;
  if (!confirm(`¿Ya le has pedido presupuesto a la casa comercial de ${pendientes.length === 1 ? 'este artículo' : 'estos ' + pendientes.length + ' artículos'}? Se juntarán con el resto del pedido.`)) return;
  showLoading('Actualizando...');
  try {
    const res = await callEdgeFunction('gestionar-linea-pedido', { accion: 'marcar_presupuesto_solicitado', pedido: pedidoId });
    pendientes.forEach(l => { l.Presupuesto_Pendiente = 'No'; });
    // En un pedido ya aprobado, sus solicitudes pasan a "En espera de recepción".
    (res?.solicitudes_en_espera || []).forEach(id => {
      const s = DATA.solicitudes.find(x => x.ID_Solicitud === id);
      if (s) s.Estado = 'En espera de recepción';
    });
    showToast('Presupuesto marcado como solicitado', 'success');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error', 'error'); console.error(e); }
  hideLoading();
}

async function guardarEstadoPedido() {
  const pedidoId = v('estado-pedido-id');
  const nuevoEstado = v('estado-pedido-nuevo');
  // Recepción parcial y completa son automáticos — no se pueden poner manualmente
  if (nuevoEstado === 'Recepción parcial' || nuevoEstado === 'Recepción completa') {
    showToast('Este estado se asigna automáticamente al registrar recepciones de líneas', 'error'); return;
  }
  const idx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
  if (idx === -1) return;
  const numPres = v('estado-num-presupuesto');
  const numFact = v('estado-num-factura');
  const provNew = v('estado-proveedor');
  showLoading('Actualizando...');
  try {
    await callEdgeFunction('gestionar-pedido', {
      accion: 'actualizar_estado', id_pedido: pedidoId, estado: nuevoEstado,
      numero_presupuesto: numPres || undefined, numero_factura: numFact || undefined, proveedor: provNew || undefined,
    });
    await loadAllData();
    showToast('Estado actualizado', 'success');
    closeModal('modal-estado-pedido'); renderPedidos(); renderSolicitudes();
    if (document.getElementById('page-pedido-detalle').classList.contains('active')) verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error', 'error'); console.error(e); }
  hideLoading();
}

async function guardarRecepcionMasiva() {
  const pedidoId = v('recmas-pedido-id');
  const albaran = v('recmas-albaran').trim();
  // Solo lo que se ha tocado (confirmación activa): lo no marcado no viene en este albarán.
  // Cada artículo marcado es un grupo de líneas (ver _recmasGrupos): lo recibido se
  // reparte entre ellas al final del bucle.
  const marcadas = _recmasMarcadas();
  if (!marcadas.length) { showToast('Toca los artículos que vienen en el albarán', 'error'); return; }
  const aRecibir = [], sinFicha = [];
  for (const idPrimera of marcadas) {
    const grupo = (_recmasGrupos[idPrimera] || [idPrimera])
      .map(id => DATA.lineasPedido.find(x => x.ID_Linea === id)).filter(Boolean);
    const l = grupo[0];
    if (!l) continue;
    const esMaterial = (l.Tipo_Linea || 'Material') === 'Material';
    const yaRec = parseFloat(l.Cantidad_Recibida) || 0;
    // Equipos/servicios: llega lo que faltaba (no hay cantidad que contar).
    const cantidad = esMaterial
      ? parseFloat(document.getElementById('recmas-cant-' + l.ID_Linea)?.value) || 0
      : Math.max(0, (parseFloat(l.Cantidad_Pedida) || 1) - yaRec);
    if (cantidad <= 0) { showToast(`Indica cuánto llega de «${l.Material}» o desmárcalo`, 'error'); return; }
    const sinInv = !!document.getElementById('recmas-sininv-' + l.ID_Linea)?.checked;
    let repartos = [];
    if (!sinInv && document.getElementById('rep-recmas-' + l.ID_Linea)) {
      const r = repartoLeer('recmas-' + l.ID_Linea);
      if (r.error) { showToast(`«${l.Material}»: ${r.error}`, 'error'); return; }
      repartos = r.repartos;
    }
    const obs = document.getElementById('recmas-obs-' + l.ID_Linea)?.value || '';
    // Material que no está en el catálogo: no puede entrar en el inventario sin
    // ficha. Se aparta y, tras registrar el resto, se pide su ficha (una a una).
    // «🔗 Ya está en el catálogo»: material elegido a mano para una línea sin enlazar.
    const matVinculado = !sinInv ? (_recmasVinculos[l.ID_Linea] || '') : '';
    const partes = esMaterial ? _repartirEntreLineas(grupo, cantidad, repartos) : [{ linea: l, cantidad, repartos }];
    if (esMaterial && !sinInv && !matVinculado && !_materialDeLinea(l)) {
      sinFicha.push({ modo: 'recibir', lineaId: l.ID_Linea, pedidoId, cantRec: partes[0].cantidad, obs, idUbicacion: '', albaran,
        extra: partes.slice(1).map(p => ({ lineaId: p.linea.ID_Linea, cantRec: p.cantidad })) });
      continue;
    }
    // El material va siempre explícito (el elegido a mano o el que la app reconoce por el
    // nombre): así el servidor no tiene que volver a adivinarlo y la línea queda enlazada.
    const idMat = matVinculado || (esMaterial && !sinInv ? (_materialDeLinea(l)?.ID_Material || '') : '');
    partes.forEach(p => aRecibir.push({ id_linea: p.linea.ID_Linea, cantidad: p.cantidad, sin_inventario: sinInv, repartos: p.repartos, observaciones: obs,
      ...(idMat ? { id_material: idMat } : {}) }));
  }
  closeModal('modal-recepcion-masiva');
  if (aRecibir.length) {
    showLoading('Registrando albarán...');
    try {
      const { procesadas, errores } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'recepcion_masiva', pedido: pedidoId, lineas: aRecibir, albaran });
      await loadAllData();
      if (errores > 0) {
        showToast(`${procesadas} línea(s) procesada(s), ${errores} con error`, errores === aRecibir.length ? 'error' : 'success');
      } else {
        showToast(`Albarán registrado: ${procesadas} línea(s)`, 'success');
      }
      await _archivarSiTerminado(pedidoId);
      renderMaterial(); renderSolicitudes(); renderPedidos(); renderDashboard(); updateBadges();
      verDetallePedido(pedidoId);
    } catch(e) { showToast(e.message || 'Error registrando el albarán', 'error'); console.error(e); hideLoading(); return; }
    hideLoading();
  }
  if (sinFicha.length) {
    showToast(sinFicha.length === 1
      ? 'Un artículo no está en el catálogo: dale ficha para recibirlo (si cancelas, se queda pendiente).'
      : `${sinFicha.length} artículos no están en el catálogo: dales ficha uno a uno para recibirlos (el que canceles se queda pendiente).`, '', 6000);
    _abrirFichaParaRecepcion({ ...sinFicha[0], cola: sinFicha.slice(1) });
  }
}

// Reparte lo recibido de un artículo entre sus líneas (lo pedido y lo añadido después):
// cada una se llena hasta lo que le falta, por orden, y la última se lleva lo que sobre.
// Los sitios donde se guarda (repartos) se reparten igual, para que cada línea mande
// sus cantidades por sitio.
function _repartirEntreLineas(grupo, total, repartos) {
  if (grupo.length === 1) return [{ linea: grupo[0], cantidad: total, repartos }];
  const r3 = x => Math.round(x * 1000) / 1000;
  const cupos = grupo.map((l, i) => i === grupo.length - 1 ? Infinity
    : Math.max(0, (parseFloat(l.Cantidad_Pedida) || 0) - (parseFloat(l.Cantidad_Recibida) || 0)));
  const partes = grupo.map(l => ({ linea: l, cantidad: 0, repartos: [] }));
  const fuentes = repartos.length ? repartos.map(r => ({ ...r })) : [{ id_ubicacion: null, cantidad: total }];
  let i = 0;
  for (const f of fuentes) {
    let resto = f.cantidad;
    while (resto > 1e-9 && i < partes.length) {
      const libre = cupos[i] - partes[i].cantidad;
      if (libre <= 1e-9) { i++; continue; }
      const q = Math.min(libre, resto);
      partes[i].cantidad += q; resto -= q;
      if (f.id_ubicacion) {
        const ya = partes[i].repartos.find(r => r.id_ubicacion === f.id_ubicacion);
        if (ya) ya.cantidad += q; else partes[i].repartos.push({ id_ubicacion: f.id_ubicacion, cantidad: q });
      }
    }
  }
  return partes.filter(p => p.cantidad > 1e-9).map(p => ({ ...p, cantidad: r3(p.cantidad),
    repartos: p.repartos.map(r => ({ ...r, cantidad: r3(r.cantidad) })) }));
}

async function guardarRecepcionLinea() {
  const lineaId = v('rec-linea-id'), pedidoId = v('rec-pedido-id');
  const idx = DATA.lineasPedido.findIndex(l => l.ID_Linea === lineaId);
  if (idx === -1) return;
  const l = DATA.lineasPedido[idx];
  const cantPed = parseFloat(l.Cantidad_Pedida) || 0;
  // Equipo: alta de su ficha al recibirlo (una unidad cada vez) y recepción de 1.
  const pedidoEq = DATA.pedidos.find(p => p.ID_Pedido === pedidoId);
  if (l.Tipo_Linea === 'Equipo' && document.getElementById('rec-equipo-group').style.display !== 'none') {
    const id = v('rec-eq-id').trim(), tipo = v('rec-eq-tipo').trim(), marca = v('rec-eq-marca').trim();
    if (!id || !tipo || !marca) { showToast('El ID del activo, el tipo y la marca son obligatorios', 'error'); return; }
    if (DATA.equipos.some(e => e.ID_Activo === id)) { showToast('Ya existe un equipo con ese ID', 'error'); return; }
    showLoading('Dando de alta el equipo...');
    try {
      await callEdgeFunction('gestionar-equipo', {
        accion: 'crear', id_activo: id, tipo_equipo: tipo, marca, modelo: v('rec-eq-modelo').trim(),
        numero_serie: v('rec-eq-serie').trim(), ubicacion: v('rec-eq-ubicacion'),
        proveedor_compra: pedidoEq?.Proveedor || '', fecha_adquisicion: new Date().toISOString().split('T')[0],
        coste: l.Precio_Unitario || '', estado_operativo: 'Operativo',
        observaciones: `Recibido en el pedido «${pedidoEq?.Nombre_Lista || pedidoId}»`,
      });
    } catch (e) { hideLoading(); showToast(e.message || 'No se pudo dar de alta el equipo', 'error'); return; }
    hideLoading();
    await _completarRecepcionLinea(lineaId, pedidoId, 1, v('rec-obs'), '', '', undefined, id);
    showToast(`Equipo ${id} dado de alta y recibido`, 'success');
    return;
  }
  // Equipos/servicios: confirmar recibido/realizado sin actualizar stock
  if ((l.Tipo_Linea || 'Material') !== 'Material') {
    const yaRec = parseFloat(l.Cantidad_Recibida) || 0;
    await _completarRecepcionLinea(lineaId, pedidoId, cantPed - yaRec, v('rec-obs'));
    return;
  }
  const cantRec = parseFloat(v('rec-cantidad')) || 0;
  const sinInventario = document.getElementById('rec-sin-inventario').checked;
  const conUbicacion = !sinInventario && !!document.getElementById('rep-rec') && document.getElementById('rec-ubicacion-group')?.style.display !== 'none';
  let repartos = [];
  if (conUbicacion && cantRec > 0) {
    const r = repartoLeer('rec');
    if (r.error) { showToast(r.error, 'error'); return; }
    repartos = r.repartos;
  }
  // Para el alta de material sin ficha (más abajo) basta con un sitio: aún no tiene picker.
  const idUbicacion = repartos.length === 1 ? repartos[0].id_ubicacion : '';
  const mat = _materialDeLinea(l);
  // Fuera del inventario: no hace falta darle ficha en el catálogo.
  if (!mat && cantRec > 0 && !sinInventario) {
    closeModal('modal-recepcion-linea');
    _abrirFichaParaRecepcion({ modo: 'recibir', lineaId, pedidoId, cantRec, obs: v('rec-obs'), idUbicacion });
    showToast('Este material no está catalogado. Completa su ficha para continuar.', 'error');
    return;
  }
  await _completarRecepcionLinea(lineaId, pedidoId, cantRec, v('rec-obs'), idUbicacion, undefined, sinInventario, undefined, repartos);
}

// ── Material sin ficha al recibir ────────────────────────────
// Lo que no está en el catálogo no puede entrar en el inventario: antes de
// recibirlo se le da ficha (modal de material) y, al guardarla, se recibe
// contra ese material (guardarMaterial → _recepcionTrasCatalogar).
// `pend`: { modo, lineaId, pedidoId, cantRec, obs, idUbicacion, albaran, cola }
//   modo 'recibir'   — la línea aún no se ha recibido: se registra la recepción.
//   modo 'catalogar' — ya se recibió sin ficha (antes de 2026-11-26, «Recibir
//                      albarán» lo permitía): entra ahora en el inventario lo que llegó.
//   cola — siguientes artículos del mismo albarán que también necesitan ficha.
function _limpiarRecepcionPendiente() {
  _pendingRecepcion = null;
  document.getElementById('aviso-recepcion-pendiente')?.remove();
}

function _abrirFichaParaRecepcion(pend) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === pend.lineaId);
  if (!l) return;
  const unidad = _unidadLineaPedido(l);
  openModalMaterialCatalogacion(l.Material, unidad); // limpia cualquier pendiente anterior
  _pendingRecepcion = pend;
  const p = DATA.pedidos.find(x => x.ID_Pedido === pend.pedidoId);
  const quedan = pend.cola?.length
    ? ` Después ${pend.cola.length === 1 ? 'viene otro artículo' : `vienen otros ${pend.cola.length}`} del albarán sin ficha.` : '';
  const que = pend.modo === 'catalogar'
    ? 'entrará en el inventario lo que ya se recibió:'
    : 'se registrará la recepción de';
  const antes = pend.modo === 'recibir' ? _recibidoSinFicha(pend.lineaId) : 0;
  const yaLlego = antes > 0 ? ` También entrarán los <strong>${antes}</strong> que ya llegaron antes sin ficha.` : '';
  const aviso = document.createElement('div');
  aviso.id = 'aviso-recepcion-pendiente';
  aviso.style.cssText = 'grid-column:1/-1;padding:10px 12px;background:var(--warning-light);border-radius:var(--radius-sm);font-size:12px;color:var(--warning);border:1px solid #e8c98a;margin-bottom:4px';
  aviso.innerHTML = `⚠️ «${_escAttr(l.Material)}» no está en el catálogo. Al guardar su ficha ${que} <strong>${pend.cantRec} ${_escAttr(unidad || 'uds')}</strong> del pedido «${_escAttr(p?.Nombre_Lista || pend.pedidoId)}». Deja el stock de la ficha en 0: lo recibido se suma solo.${yaLlego}${quedan}`;
  document.querySelector('#modal-material .form-footer')?.before(aviso);
}

async function _recepcionTrasCatalogar(pend, idMaterial) {
  if (pend.modo === 'catalogar') {
    showLoading('Metiendo en el inventario lo recibido...');
    try {
      const { cantidad } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'catalogar_recibida', id_linea: pend.lineaId, id_material: idMaterial });
      await loadAllData();
      showToast(`Ficha creada: entran en el inventario los ${cantidad} recibidos`, 'success');
      renderMaterial(); renderSolicitudes(); renderPedidos(); renderDashboard(); updateBadges();
      verDetallePedido(pend.pedidoId);
    } catch (e) { showToast(e.message || 'No se pudo meter en el inventario lo recibido', 'error'); console.error(e); }
    hideLoading();
  } else {
    showToast('Material catalogado. Registrando recepción...', 'success');
    // Lo que ya llegó antes sin ficha (recepción parcial anterior) no entró en el
    // inventario: entra ahora, antes de recibir lo nuevo. Si no, al enlazar la
    // línea con la ficha nueva el 🏷️ ya no se ofrece y se perdería (2026-12-04).
    for (const id of [pend.lineaId, ...(pend.extra || []).map(ex => ex.lineaId)]) {
      if (_recibidoSinFicha(id) > 0) await _catalogarYaRecibido(id, idMaterial, pend.idUbicacion);
    }
    await _completarRecepcionLinea(pend.lineaId, pend.pedidoId, pend.cantRec, pend.obs, pend.idUbicacion, idMaterial, undefined, undefined, undefined, pend.albaran);
    // Otras líneas del mismo artículo en el albarán (pedido + ampliación): misma ficha.
    for (const ex of pend.extra || []) {
      await _completarRecepcionLinea(ex.lineaId, pend.pedidoId, ex.cantRec, pend.obs, pend.idUbicacion, idMaterial, undefined, undefined, undefined, pend.albaran);
    }
  }
  if (pend.cola?.length) _abrirFichaParaRecepcion({ ...pend.cola[0], cola: pend.cola.slice(1) });
}

// Cuánto de una línea de material se recibió ya sin ficha en el catálogo (y por
// tanto no entró en el inventario). 0 si la línea ya está enlazada a su material.
function _recibidoSinFicha(lineaId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l || (l.Tipo_Linea || 'Material') !== 'Material' || l.Sin_Inventario || l.ID_Material) return 0;
  return parseFloat(l.Cantidad_Recibida) || 0;
}

async function _catalogarYaRecibido(lineaId, idMaterial, idUbicacion) {
  showLoading('Metiendo en el inventario lo recibido antes...');
  try {
    await callEdgeFunction('gestionar-linea-pedido', { accion: 'catalogar_recibida', id_linea: lineaId, id_material: idMaterial, id_ubicacion: idUbicacion || undefined });
  } catch (e) { showToast(e.message || 'No se pudo meter en el inventario lo recibido antes', 'error'); console.error(e); }
  hideLoading();
}

// 🏷️ de una línea ya recibida sin ficha: darle ficha y meter en el inventario lo que llegó.
function darFichaLineaRecibida(lineaId, pedidoId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l) return;
  _abrirFichaParaRecepcion({ modo: 'catalogar', lineaId, pedidoId, cantRec: parseFloat(l.Cantidad_Recibida) || 0 });
}

// ── Orquestador principal de recepción ───────────────────────
// Toda la lógica (stock, lote, movimiento, estado del pedido, solicitud
// origen) vive ahora server-side en gestionar-linea-pedido (accion:
// 'recepcion') — aquí solo se llama y se refresca DATA desde el servidor,
// que es la fuente de verdad tras una operación que toca varias tablas.
async function _completarRecepcionLinea(lineaId, pedidoId, cantRec, obs, idUbicacion, idMaterial, sinInventario, idEquipo, repartos, albaran) {
  showLoading('Registrando recepción...');
  try {
    await callEdgeFunction('gestionar-linea-pedido', { accion: 'recepcion', id_linea: lineaId, cantidad: cantRec, observaciones: obs, id_ubicacion: idUbicacion || undefined, id_material: idMaterial || undefined, sin_inventario: typeof sinInventario === 'boolean' ? sinInventario : undefined, id_equipo: idEquipo || undefined, repartos: repartos?.length > 1 ? repartos : undefined, albaran: albaran || undefined });
    await loadAllData();
    showToast('Recepción registrada', 'success');
    closeModal('modal-recepcion-linea');
    await _archivarSiTerminado(pedidoId);
    renderMaterial(); renderSolicitudes(); renderPedidos(); renderDashboard(); updateBadges();
    verDetallePedido(pedidoId);
  } catch(e) {
    showToast(e.message || 'Error al guardar la recepción.', 'error');
    console.error('[recepción]', e);
  }
  hideLoading();
}

async function eliminarLineaPedido(lineaId, pedidoId) {
  if (!confirm('¿Eliminar esta línea del pedido?')) return;
  showLoading('Eliminando...');
  try {
    const { solicitud_revertida } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'eliminar', id_linea: lineaId });
    await loadAllData();
    if (solicitud_revertida) {
      showToast(`Línea eliminada. La solicitud ${solicitud_revertida.id_solicitud} volvió a Pendiente.`, 'success');
    } else {
      showToast('Línea eliminada', 'success');
    }
    verDetallePedido(pedidoId);
    renderSolicitudes();
  }
  catch(e) { showToast(e.message || 'Error eliminando', 'error'); console.error(e); }
  hideLoading();
}

// Cambia una sola línea entre material común y del laboratorio. Si el valor
// nuevo coincide con lo que dice la ficha del material, se guarda null para
// que la línea vuelva a heredar (y siga a la ficha si esta cambia).
async function toggleLineaComun(lineaId, pedidoId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l) return;
  const nuevo = !lineaEsComun(l);
  const mat = _materialDeLinea(l);
  const heredado = !!(mat && mat.Material_Comun === true);
  showLoading('Guardando...');
  try {
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', {
      accion: 'imputacion', id_linea: lineaId, material_comun: nuevo === heredado ? null : nuevo,
    });
    const idx = DATA.lineasPedido.findIndex(x => x.ID_Linea === lineaId);
    if (idx !== -1) DATA.lineasPedido[idx] = _lineaPedidoSbToObj(linea);
    const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
    const aviso = (p?.Trebello_Pedido_Id || p?.Trebello_Pedido_Comun_Id) ? ' Reenvía a Trebello para que allí cambie también.' : '';
    showToast((nuevo ? 'Línea marcada como material común.' : 'Línea imputada al laboratorio.') + aviso, 'success');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// Cómo figura una línea en la factura. Solo lo usa la hoja de pedido (Word y
// Trebello); en el resto de la app la línea sigue con su nombre. Se puede
// tocar en cualquier estado de la línea, porque la factura suele llegar
// cuando ya está recibida.
let _concFacTemp = [];

// El mismo editor sirve para dos cosas (hidden concfac-modo):
//  · 'linea'  — 🧾 de una línea: cómo se nombra ESA línea en la hoja (otra
//              forma de expresarlo, referencias…). lineas_pedido.conceptos_factura.
//  · 'pedido' — 🧾 Hoja como la factura: artículos que sustituyen a TODAS las
//              líneas en la hoja. pedidos.hoja_factura.
function _abrirEditorConceptos(modo, pedidoId, lineaId, titulo, subtitulo, conceptos, ayuda) {
  sv('concfac-modo', modo);
  sv('concfac-id', lineaId || '');
  sv('concfac-pedido-id', pedidoId);
  document.getElementById('concfac-titulo').textContent = titulo;
  document.getElementById('concfac-material').innerHTML = subtitulo;
  document.getElementById('concfac-ayuda').textContent = ayuda;
  _concFacTemp = (conceptos || []).map(c => ({ ...c }));
  if (!_concFacTemp.length) _concFacTemp.push({ concepto: '', cantidad: null, precio_unitario: null });
  _pintarConceptosFactura();
  openModal('modal-concepto-factura');
}

function _importeLineas(lineas) {
  return lineas.reduce((s, l) => s + importeRenglon(l.Precio_Unitario, l.Cantidad_Pedida), 0);
}

function openModalConceptoFactura(lineaId, pedidoId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l) return;
  const imp = _importeLineas([l]);
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const avisoPedido = (p?.Hoja_Factura || []).length ? '<div style="margin-top:6px;font-size:12px;color:var(--warning,#b45309)">⚠ Ahora mismo la hoja usa los artículos de la factura del pedido entero, así que esto no se verá hasta que en la ficha elijas «Las líneas del pedido».</div>' : '';
  _abrirEditorConceptos('linea', pedidoId, lineaId, '🧾 Cómo figura en la hoja',
    `Línea del pedido: <strong>${_escAttr(l.Material)}${imp ? ` (${imp.toFixed(2)} € sin IVA)` : ''}</strong>${avisoPedido}`,
    l.Conceptos_Factura,
    'Solo cambia cómo sale ESTA línea en la hoja de pedido (otra forma de expresarlo, la referencia…). En el inventario, las solicitudes y el resto de la app la línea sigue igual. Para cambiar solo el nombre basta una fila sin cantidad ni precio (usa los de la línea). Sin filas = la hoja usa la línea.');
}

// Artículos leídos de la factura → filas del editor. Se preselecciona el
// material solo si el nombre coincide exacto con uno del catálogo, o si ya
// estaba enlazado en la hoja guardada con el mismo texto; el resto lo enlaza
// a mano quien revisa.
function _conceptosDesdeItemsFactura(items, hojaPrevia) {
  const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
  return items.map(i => {
    const previo = (hojaPrevia || []).find(c => c.id_material && norm(c.concepto) === norm(i.material));
    const exacto = DATA.material.find(m => norm(m.Nombre) === norm(i.material));
    return { concepto: i.material, cantidad: i.cantidad ?? null, unidad: i.unidad || null, precio_unitario: i.precio_unitario ?? null,
             id_material: previo?.id_material || exacto?.ID_Material || null };
  });
}

function openModalHojaFactura(pedidoId, conceptosIniciales, notaInicial) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  const imp = _importeLineas(DATA.lineasPedido.filter(l => l.Pedido === pedidoId));
  // Si todavía no hay nada y hay una factura leída con IA, se precargan TODOS
  // los artículos que leyó (no solo los sin línea: la hoja tiene que salir
  // como la factura entera). El cargo extra (portes…) no: la hoja ya lo añade
  // aparte desde Gasto extra.
  let conceptos = conceptosIniciales || p.Hoja_Factura || [];
  let precargado = notaInicial || '';
  if (!conceptos.length) {
    const doc = facturaLeidaVigenteDe(pedidoId);
    if (doc) {
      conceptos = _conceptosDesdeItemsFactura(doc.Datos_Extraidos.items, p.Hoja_Factura);
      precargado = `<div style="margin-top:6px;font-size:12px;color:var(--text-muted)">Precargado con los ${conceptos.length} artículos leídos en ${_escAttr(doc.Nombre_Archivo || 'la factura')} — revísalo y pulsa Guardar.</div>`;
    } else if (facturasProveedorDe(pedidoId).length) {
      precargado = `<div style="margin-top:6px;font-size:12px;color:var(--warning,#b45309)">La factura subida aún no se ha leído con IA. Cancela, pulsa 🤖 en la factura (Documentación del proveedor) y vuelve aquí: los artículos saldrán ya rellenos.</div>`;
    }
  }
  // Los artículos que en la revisión de la factura ya van con una línea no
  // piden el material del catálogo: su precio se registra por la línea
  // (2026-12-07). Se reconocen por su texto, renglón a renglón.
  const docLeido = facturaLeidaVigenteDe(pedidoId);
  if (docLeido) {
    const r = docLeido.Datos_Extraidos;
    const lineaDe = _lineasDeRenglones(r, pedidoId);
    const libres = r.items.map((it, n) => ({ material: it.material, idLinea: lineaDe[n] }));
    const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
    conceptos = conceptos.map(c => {
      const i = libres.findIndex(x => x && norm(x.material) === norm(c.concepto));
      if (i === -1) return c;
      const { idLinea } = libres[i];
      libres[i] = null;
      return idLinea && !c.id_material ? { ...c, _linea: idLinea } : c;
    });
  }
  _abrirEditorConceptos('pedido', pedidoId, '', '🧾 Hoja como la factura',
    `Pedido: <strong>${_escAttr(p.Nombre_Lista)}</strong>${_totalFacturaLeida(pedidoId) != null ? ` · la factura leída suma ${_totalFacturaLeida(pedidoId).toFixed(2)} € sin IVA` : (imp ? ` · las líneas suman ${imp.toFixed(2)} € sin IVA` : '')}${precargado}`,
    conceptos,
    'La hoja de pedido (Word y Trebello) lleva estos artículos, como la factura, en lugar de las líneas. Las líneas y el inventario no cambian. Si enlazas un artículo a su material del catálogo, su precio pasa al histórico de precios (precio medio del material y proveedor más barato). Sin filas = la hoja vuelve a usar las líneas.');
}

// El selector "¿Qué artículos salen en la hoja?" de la ficha del pedido. Es
// una decisión, no una acción: "factura" abre el editor de artículos (hace
// falta saber cuáles) y "lineas" quita los que hubiera.
async function elegirArticulosHoja(pedidoId, opcion) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  const conHojaFactura = (p.Hoja_Factura || []).length > 0;
  if (opcion === 'factura') { openModalHojaFactura(pedidoId); return; }
  if (!conHojaFactura) return;
  if (_facturaLeidaDe(pedidoId)) { showToast('Este pedido tiene la factura leída: la hoja tiene que llevar lo mismo que la factura.', 'info'); return; }
  const nPrecios = p.Hoja_Factura.filter(c => c.id_historico).length;
  const avisoPrecios = nPrecios ? `\n\nTambién se quitan del histórico de precios los ${nPrecios} precio(s) que venían de estos artículos.` : '';
  if (!confirm(`La hoja dejará de llevar los ${p.Hoja_Factura.length} artículos de la factura y volverá a usar las líneas del pedido. Se pierden los artículos tecleados.${avisoPrecios}\n\n¿Seguir?`)) return;
  showLoading('Guardando...');
  try {
    await _guardarHojaFactura(pedidoId, []);
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

function _pintarConceptosFactura() {
  const cont = document.getElementById('concfac-filas');
  // Solo en la hoja del pedido entero: los artículos no tienen línea, así que
  // el material se elige aquí (en modo línea ya es el de la línea).
  const conMaterial = v('concfac-modo') === 'pedido';
  const etiqueta = m => `${m.Nombre} · ${m.ID_Material}`;
  const filas = _concFacTemp.map((c, i) => {
    const mat = c.id_material && DATA.material.find(m => m.ID_Material === c.id_material);
    const lineaDeLaFila = conMaterial && c._linea && DATA.lineasPedido.find(l => l.ID_Linea === c._linea);
    const campoMaterial = lineaDeLaFila ? `<div style="display:flex;align-items:center;gap:6px;margin-top:-2px;font-size:12px;color:var(--text-muted)">
        <span style="flex:1">🔗 Va con la línea «${_escAttr(lineaDeLaFila.Material)}»: su precio ya se registra con la línea.</span>
        <button class="btn btn-secondary" style="font-size:11px;padding:1px 8px" title="Enlazarlo a otro material del catálogo" onclick="_concFacTemp[${i}]._linea=null;_pintarConceptosFactura()">cambiar</button>
      </div>` : conMaterial ? `<div style="display:flex;align-items:center;gap:6px;margin-top:-2px">
        <input type="text" list="concfac-materiales" style="flex:1;font-size:12px;padding:4px 8px" placeholder="📦 Material del catálogo (opcional, para el precio medio)"
               value="${_escAttr(mat ? etiqueta(mat) : '')}" oninput="_concFacMaterial(${i}, this.value)">
        <span id="concfac-mat-estado-${i}" style="font-size:11px;white-space:nowrap">${_concFacEstadoMaterial(c)}</span>
      </div>` : '';
    return `<div style="display:flex;flex-direction:column;gap:4px${conMaterial ? ';padding-bottom:6px;border-bottom:1px solid var(--border)' : ''}">
      <div style="display:grid;grid-template-columns:1fr 64px 84px 28px;gap:6px;align-items:center">
        <input type="text" placeholder="Texto de la factura" value="${_escAttr(c.concepto || '')}" oninput="_concFacTemp[${i}].concepto=this.value">
        <input type="number" min="0" step="any" placeholder="Cant." value="${c.cantidad ?? ''}" oninput="_concFacTemp[${i}].cantidad=this.value===''?null:Number(this.value);_sumaConceptosFactura()">
        <input type="number" min="0" step="any" placeholder="€/ud" value="${c.precio_unitario ?? ''}" oninput="_concFacTemp[${i}].precio_unitario=this.value===''?null:Number(this.value);_sumaConceptosFactura();_concFacPintarEstado(${i})">
        <button class="icon-btn danger" title="Quitar" onclick="_concFacTemp.splice(${i},1);_pintarConceptosFactura()">✕</button>
      </div>${campoMaterial}
    </div>`;
  }).join('');
  const datalist = conMaterial ? `<datalist id="concfac-materiales">${DATA.material.map(m => `<option value="${_escAttr(etiqueta(m))}"></option>`).join('')}</datalist>` : '';
  cont.innerHTML = datalist + filas;
  _sumaConceptosFactura();
}

// Texto del datalist ("Nombre · ID") o nombre exacto → material del catálogo.
function _concFacMaterial(i, val) {
  const c = _concFacTemp[i]; if (!c) return;
  const txt = String(val || '').trim();
  const id = txt.includes('·') ? txt.split('·').pop().trim() : '';
  const m = (id && DATA.material.find(x => x.ID_Material === id))
    || DATA.material.find(x => String(x.Nombre).trim().toLowerCase() === txt.toLowerCase());
  c.id_material = m ? m.ID_Material : null;
  c._materialTecleado = txt && !m;
  _concFacPintarEstado(i);
}

function _concFacEstadoMaterial(c) {
  if (c.id_material) {
    return c.precio_unitario != null && c.precio_unitario > 0
      ? '<span style="color:var(--success,#15803d)" title="Su precio pasará al histórico">✓ cuenta en el precio medio</span>'
      : '<span style="color:var(--text-muted)" title="Sin precio no hay nada que guardar en el histórico">✓ enlazado · sin precio</span>';
  }
  return c._materialTecleado ? '<span style="color:var(--warning,#b45309)">elige uno de la lista</span>' : '';
}

function _concFacPintarEstado(i) {
  const el = document.getElementById(`concfac-mat-estado-${i}`);
  if (el && _concFacTemp[i]) el.innerHTML = _concFacEstadoMaterial(_concFacTemp[i]);
}

function _sumaConceptosFactura() {
  const el = document.getElementById('concfac-suma');
  const conCifras = _concFacTemp.filter(c => c.precio_unitario != null);
  if (!conCifras.length) { el.textContent = ''; return; }
  const suma = conCifras.reduce((s, c) => s + importeRenglon(c.precio_unitario, c.cantidad != null ? c.cantidad : 1), 0);
  const modo = v('concfac-modo');
  const lineas = modo === 'pedido'
    ? DATA.lineasPedido.filter(x => x.Pedido === v('concfac-pedido-id'))
    : DATA.lineasPedido.filter(x => x.ID_Linea === v('concfac-id'));
  if (modo === 'pedido') { el.innerHTML = `Suma: <strong>${suma.toFixed(2)} €</strong> sin IVA${_comparaConReferenciaHoja(v('concfac-pedido-id'), suma)}`; return; }
  const imp = _importeLineas(lineas);
  el.innerHTML = `Suma: <strong>${suma.toFixed(2)} €</strong> sin IVA${imp ? (Math.abs(suma - imp) < 0.01 ? ' · ✓ cuadra con la línea' : ` · ⚠ la línea es de ${imp.toFixed(2)} €`) : ''}`;
}

function anadirFilaConceptoFactura() {
  _concFacTemp.push({ concepto: '', cantidad: null, precio_unitario: null });
  _pintarConceptosFactura();
}

function _avisoTrebello(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  return (p?.Trebello_Pedido_Id || p?.Trebello_Pedido_Comun_Id) ? ' Pulsa «↻ Actualizar en Trebello» para que la hoja de allí cambie también.' : '';
}

async function _guardarConceptosLinea(lineaId, pedidoId, conceptos) {
  const { linea } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'concepto_factura', id_linea: lineaId, conceptos });
  const idx = DATA.lineasPedido.findIndex(x => x.ID_Linea === lineaId);
  if (idx !== -1) DATA.lineasPedido[idx] = _lineaPedidoSbToObj(linea);
  showToast(((linea.conceptos_factura || []).length ? 'Guardado cómo sale esta línea en la hoja.' : 'La hoja usará la línea tal cual.') + _avisoTrebello(pedidoId), 'success');
}

async function _guardarHojaFactura(pedidoId, conceptos) {
  const res = await callEdgeFunction('gestionar-pedido', { accion: 'hoja_factura', id_pedido: pedidoId, conceptos });
  const { pedido } = res;
  const idx = DATA.pedidos.findIndex(x => x.ID_Pedido === pedidoId);
  if (idx !== -1) Object.assign(DATA.pedidos[idx], _pedidoSbToObj(pedido));
  // El servidor rehace las filas del histórico que salen de esta hoja.
  const quitados = new Set(res.historico_quitado || []);
  DATA.historicoPrecio = (DATA.historicoPrecio || []).filter(h => !quitados.has(h.ID_Historico))
    .concat((res.historico_nuevo || []).map(_historicoPrecioSbToObj));
  const nuevos = (res.historico_nuevo || []).length;
  let precios = '';
  if (nuevos) precios = ` ${nuevos} precio(s) guardados en el histórico.`;
  else if (quitados.size) precios = ' Sus precios ya no constan en el histórico.';
  if (res.omitidos_por_linea) precios += ` ${res.omitidos_por_linea} ya constaba(n) por una línea del pedido y no se repite(n).`;
  showToast(((pedido.hoja_factura || []).length ? `La hoja llevará los ${pedido.hoja_factura.length} artículos de la factura en lugar de las líneas.` : 'La hoja vuelve a usar las líneas del pedido.') + precios + _avisoTrebello(pedidoId), 'success');
  if (nuevos || quitados.size) {
    if (typeof renderMaterial === 'function') renderMaterial();
    if (typeof renderContabilidad === 'function') renderContabilidad();
  }
}

async function guardarConceptoFactura() {
  const modo = v('concfac-modo');
  const pedidoId = v('concfac-pedido-id');
  const conceptos = _concFacTemp.map(c => ({ ...c, concepto: String(c.concepto || '').trim() })).filter(c => c.concepto);
  showLoading('Guardando...');
  try {
    if (modo === 'pedido') await _guardarHojaFactura(pedidoId, conceptos);
    else await _guardarConceptosLinea(v('concfac-id'), pedidoId, conceptos);
    closeModal('modal-concepto-factura');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// AVANCE SECUENCIAL DE ESTADO DE PEDIDO
// ============================================================
async function avanceEstadoPedido(pedidoId) {
  const idx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
  if (idx === -1) return;
  const p = DATA.pedidos[idx];
  const posActual = SECUENCIA_ESTADOS.indexOf(p.Estado);
  if (posActual === -1 || posActual >= SECUENCIA_ESTADOS.length - 1) {
    showToast('El pedido ya está en el estado final', 'info'); return;
  }
  const nuevoEstado = SECUENCIA_ESTADOS[posActual + 1];
  showLoading('Actualizando estado...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'avanzar_estado', id_pedido: pedidoId });
    await loadAllData();
    showToast(`Estado: ${nuevoEstado}`, 'success');
    renderPedidos();
    if (document.getElementById('page-pedido-detalle').classList.contains('active')) verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error', 'error'); console.error(e); }
  hideLoading();
}

async function eliminarPedido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const hayRecibidas = lineas.some(l => l.Estado_Linea === 'Recibido' || l.Estado_Linea === 'Recibido parcialmente');
  const aviso = hayRecibidas ? '\n⚠️ Hay líneas ya recibidas. Esta acción no revertirá el stock.' : (lineas.length ? `\nSe eliminarán también sus ${lineas.length} línea(s).` : '');
  if (!confirm(`¿Eliminar el pedido "${p.Nombre_Lista}" (${p.ID_Pedido})?${aviso}\n\nEsta acción no se puede deshacer.`)) return;
  showLoading('Eliminando...');
  try {
    // Las líneas de Lineas_Pedido caen en cascada al eliminar el pedido.
    await callEdgeFunction('gestionar-pedido', { accion: 'eliminar', id_pedido: pedidoId });
    DATA.lineasPedido = DATA.lineasPedido.filter(l => l.Pedido !== pedidoId);
    DATA.pedidos = DATA.pedidos.filter(x => x.ID_Pedido !== pedidoId);
    showToast('Pedido eliminado', 'success');
    showPage('pedidos');
    renderPedidos();
  } catch(e) { showToast(e.message || 'Error al eliminar', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// DOCUMENTACIÓN Y ARCHIVO DE PEDIDOS
// ============================================================
async function toggleDocPedido(pedidoId, campo, valor) {
  const idx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
  if (idx === -1) return;
  const p = DATA.pedidos[idx];
  const campoApi = { Doc_Hoja_Generada: 'doc_hoja_generada', Doc_Enviada_Jefatura: 'doc_enviada_jefatura' }[campo];
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'actualizar_campos', id_pedido: pedidoId, campos: { [campoApi]: valor } });
    p[campo] = valor ? 'TRUE' : '';
    hideLoading();
    // La hoja ya está en secretaría: el trámite es el último paso, el pedido se
    // da por terminado (ver _darPedidoPorTerminado).
    if (campo === 'Doc_Enviada_Jefatura' && valor) return _darPedidoPorTerminado(pedidoId);
    showToast('Documentación actualizada', 'success');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); }
  hideLoading();
}

// Enviar a Trebello o mandar la hoja a secretaría deja el pedido TRAMITADO,
// pero no terminado si queda algo por recibir (Paloma, 2026-12-09: se archivó
// un pedido con todo sin recibir y ya no se podía registrar el albarán).
// Con todo recibido (servicios: con la actuación cerrada), se archiva; si no,
// se queda abierto y se archiva solo al recibir lo último
// (_archivarSiTerminado). Si el pedido no había pasado por «Presupuesto
// aprobado» (reparaciones hechas con la factura en la mano), pasa a ese estado
// para que se pueda recibir.
// manual = el botón «📦 Archivar pedido»: archiva aunque falte algo, avisando.
function _lineasSinRecibir(pedidoId) {
  return DATA.lineasPedido.filter(l => l.Pedido === pedidoId && l.Estado_Linea !== 'Recibido');
}
function _pedidoTramitado(p) {
  return !!(p.Trebello_Pedido_Id || p.Trebello_Pedido_Comun_Id || p.Doc_Enviada_Jefatura === 'TRUE');
}
async function _darPedidoPorTerminado(pedidoId, manual) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p || p.Estado === 'Archivado') { verDetallePedido(pedidoId); return; }
  const sinRecibir = _lineasSinRecibir(pedidoId);
  if (!sinRecibir.length) return archivarPedido(pedidoId);
  if (manual) {
    if (!confirm(
      `Hay ${sinRecibir.length} línea(s) sin recibir. Archivado ya no se puede registrar ` +
      `el albarán, así que ese material no entrará en el inventario.\n\n` +
      `Normalmente no hace falta archivarlo a mano: se archiva solo al recibir lo último.\n\n` +
      `¿Archivarlo igualmente? (Cancelar = se queda abierto para recibirlo)`
    )) { verDetallePedido(pedidoId); return; }
    return archivarPedido(pedidoId);
  }
  if (['Abierto', 'Presupuesto solicitado'].includes(p.Estado)) {
    try {
      const { pedido } = await callEdgeFunction('gestionar-pedido', { accion: 'actualizar_estado', id_pedido: pedidoId, estado: 'Presupuesto aprobado' });
      if (pedido) Object.assign(p, _pedidoSbToObj(pedido)); else p.Estado = 'Presupuesto aprobado';
    } catch (e) { console.error(e); }
  }
  showToast(`Pedido tramitado. Se queda abierto porque hay ${sinRecibir.length} línea(s) sin recibir: se archivará solo cuando recibas lo último.`, 'success', 7000);
  verDetallePedido(pedidoId);
  if (typeof renderPedidos === 'function') renderPedidos();
}

// Tras una recepción (o al cerrar la actuación de un servicio): si el pedido ya
// estaba tramitado y no queda nada por recibir, se archiva solo.
async function _archivarSiTerminado(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p || p.Estado === 'Archivado' || !_pedidoTramitado(p) || _lineasSinRecibir(pedidoId).length) return false;
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'archivar', id_pedido: pedidoId });
    p.Estado = 'Archivado';
    showToast('Recibido todo: el pedido ya estaba tramitado y se ha archivado (📦 Ver archivo en Pedidos)', 'success', 6000);
    return true;
  } catch (e) { showToast(e.message || 'No se pudo archivar el pedido', 'error'); return false; }
}

// Deposita el pedido (datos + facturas del proveedor) en el módulo Compras de
// Trebello, que es donde la jefa tramita todos los pedidos del departamento.
// Ella genera allí la hoja en PDF, la firma y la tramita — aquí no se firma ni
// se envía ningún correo. Ver docs/modulo-pedidos.md.
// La hoja de pedido tiene que llevar EXACTAMENTE lo que dice la factura
// (2026-12-07): con una factura leída con IA, la hoja son sus artículos
// (pedidos.hoja_factura), nunca las líneas (precio × cantidad, con redondeos).
// Si aún no está guardada, se abre el editor relleno con la factura para
// revisarlo y guardarlo, y no se sigue. true = hay que esperar a eso.
function _facturaLeidaDe(pedidoId) {
  return facturaLeidaVigenteDe(pedidoId);
}
function _faltaHojaDeFactura(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p || (p.Hoja_Factura || []).length || !_facturaLeidaDe(pedidoId)) return false;
  showToast('La hoja de pedido tiene que llevar lo mismo que la factura: revisa sus artículos, pulsa Guardar y vuelve a pulsar el botón.', 'info');
  openModalHojaFactura(pedidoId);
  return true;
}

// Sin la factura del proveedor subida no se hace la hoja ni se envía a
// Trebello (2026-12-09). Lo que ya se tramitó antes de la regla, sigue.
function _faltaFacturaSubida(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return true;
  if (facturasProveedorDe(pedidoId).length) return false;
  if (p.Trebello_Pedido_Id || p.Trebello_Pedido_Comun_Id || p.Doc_Hoja_Generada === 'TRUE' || p.Doc_Enviada_Jefatura === 'TRUE') return false;
  showToast('Sube primero la factura del proveedor: sin ella no se hace la hoja de pedido ni se envía a Trebello.', 'info');
  return true;
}
// El gasto extra viaja a la hoja como un artículo más: si las líneas ya suman
// la factura, la hoja saldría con el importe dos veces (2026-12-09).
function _gastoExtraRepetido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const c = p && _cuadreCostePedido(p);
  if (!c?.doble) return false;
  showToast(`El gasto extra (${c.gasto.toFixed(2)} €) repite lo que ya suman las líneas: la hoja saldría con el doble. Quítalo con «Quitar el gasto extra», bajo el coste total, y vuelve a pulsar el botón.`, 'error', 8000);
  return true;
}

async function enviarPedidoATrebello(pedidoId) {
  const idx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
  if (idx === -1) return;
  if (_faltaFacturaSubida(pedidoId)) return;
  if (_gastoExtraRepetido(pedidoId)) return;
  if (_faltaHojaDeFactura(pedidoId)) return;
  const p = DATA.pedidos[idx];

  // Reenviar actualiza el pedido que ya está en Trebello; se avisa porque si la
  // jefa ya firmó la hoja con los datos viejos, esa firma deja de valer.
  if ((p.Trebello_Pedido_Id || p.Trebello_Pedido_Comun_Id) && !confirm(
    'Este pedido ya se envió a Trebello.\n\n' +
    'Volver a enviarlo actualiza el que hay allí con los datos actuales y vuelve a la revisión de la jefa. ' +
    'Si la jefa ya firmó la hoja, tendrá que volver a generarla y firmarla. ' +
    'Si ya está enviado a la Secretaría, Trebello no lo deja cambiar: antes hay que devolverlo.\n\n' +
    '¿Actualizarlo en Trebello?'
  )) return;

  showLoading('Enviando a Trebello...');
  try {
    const r = await callEdgeFunction('enviar-a-trebello', { id_pedido: pedidoId });
    p.Trebello_Pedido_Id   = r.trebello_pedido_id || p.Trebello_Pedido_Id || '';
    p.Trebello_Pedido_Comun_Id = r.trebello_pedido_comun_id || p.Trebello_Pedido_Comun_Id || '';
    p.Fecha_Envio_Trebello = new Date().toISOString();
    p.Doc_Enviada_Jefatura = 'TRUE';

    // Las que no viajaron no son un error del envío: el pedido ya está allí y
    // la factura se puede subir a mano. Pero hay que decirlo, no tragárselo.
    // Un pedido = una hoja (2026-12-07); «como material común» solo si todo lo es.
    const hojas = r.lineas_comunes ? ' como material común' : '';
    const problemas = [...(r.facturas_no_enviadas || []), ...(r.facturas_rechazadas || [])];
    if (r.avisos?.length) {
      showToast(`Pedido enviado${hojas}. Ojo: ${r.avisos.join('; ')}.`, 'warning');
    } else if (problemas.length) {
      showToast(`Pedido enviado, pero ${problemas.length} archivo(s) no: ${problemas.join('; ')}`, 'warning');
    } else {
      const n = r.facturas_enviadas || 0;
      showToast(r.nuevo
        ? `Pedido enviado a Trebello${hojas}${n ? ` con ${n} factura(s)` : ' (sin facturas)'}: queda para que la jefa lo revise y lo acepte`
        : `Pedido actualizado en Trebello${hojas}: vuelve a la revisión de la jefa`, 'success');
    }
    hideLoading();
    if (r.nuevo) return _darPedidoPorTerminado(pedidoId);
    verDetallePedido(pedidoId);
    if (typeof renderPedidos === 'function') renderPedidos();
  } catch(e) {
    // 409 (Trebello, 2026-12-11): ese pedido ya está enviado a la Secretaría (o
    // pagado) y Trebello no lo toca. No es un fallo: hay que devolverlo antes.
    if (e.status === 409) {
      showToast('Este pedido ya está enviado a la Secretaría en Trebello, así que no se ha cambiado nada. Pide a la jefa que lo devuelva (quitar la marca de enviado) y vuelve a enviarlo.' + (e.message ? ` (Trebello: ${e.message})` : ''), 'warning');
    } else {
      showToast(e.message || 'Error enviando a Trebello', 'error');
    }
  }
  hideLoading();
}

async function archivarPedido(pedidoId) {
  // Archivado directo sin confirmación
  const idx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
  if (idx === -1) return;
  const p = DATA.pedidos[idx];
  showLoading('Archivando...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'archivar', id_pedido: pedidoId });
    p.Estado = 'Archivado';
    showToast('Pedido terminado y archivado (📦 Ver archivo en Pedidos)', 'success');
    showPage('pedidos');
    renderPedidos();
  } catch(e) { showToast(e.message || 'Error archivando', 'error'); }
  hideLoading();
}

// Excepcional a propósito: un pedido tramitado está terminado. Solo para
// arreglar un archivado por error (p.ej. quedaba material sin recibir). Doble
// barrera: aviso + teclear DESARCHIVAR. El estado lo deduce el servidor.
async function desarchivarPedido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p || p.Estado !== 'Archivado') return;
  if (!confirm(
    '⚠️ ACCIÓN EXCEPCIONAL ⚠️\n\n' +
    'Este pedido ya está tramitado y terminado. Sacarlo del archivo solo tiene sentido ' +
    'si se archivó por error (por ejemplo, quedaba material sin recibir).\n\n' +
    'No cambia nada en Trebello ni en secretaría.\n\n¿Seguro que quieres continuar?'
  )) return;
  const txt = prompt('Para confirmar, escribe DESARCHIVAR en mayúsculas:');
  if ((txt || '').trim() !== 'DESARCHIVAR') {
    if (txt !== null) showToast('No coincide: el pedido sigue archivado', 'warning');
    return;
  }
  showLoading('Sacando del archivo...');
  try {
    const { pedido } = await callEdgeFunction('gestionar-pedido', { accion: 'desarchivar', id_pedido: pedidoId });
    Object.assign(p, _pedidoSbToObj(pedido));
    showToast(`Pedido fuera del archivo · estado: ${p.Estado}`, 'warning');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error desarchivando', 'error'); }
  hideLoading();
}

// ============================================================
// LECTURA CON IA DE DOCUMENTOS DEL PROVEEDOR
// ============================================================
// Dispara leer-documento-proveedor (Gemini) sobre un archivo ya subido por
// el proveedor vía el link público. Solo extrae y guarda el resultado
// (documentos_proveedor.datos_extraidos) — no toca cantidad_recibida ni
// precio_unitario de ninguna línea; eso lo hace el Gestor a mano desde el
// modal de revisión (abrirModalRevisionExtraccion en pedidos-render.js).
async function leerDocumentoConIA(idDocumento, pedidoId) {
  const esPres = esPresupuestoDoc(DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento));
  showLoading(esPres ? 'Leyendo el presupuesto con IA...' : 'Leyendo documento con IA...',
    'Puede tardar hasta 2-3 minutos. No cierres ni recargues la página.');
  try {
    const { resultado, pedido } = await callEdgeFunction('leer-documento-proveedor', { id_documento: idDocumento });
    const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
    if (doc) { doc.Datos_Extraidos = importeGlobalComoRenglon(resultado); doc.Extraido_En = resultado.generado_en; }
    // Número y fecha de factura detectados ya se guardaron directamente en
    // el pedido (sin paso manual) — solo falta reflejarlo en DATA local.
    if (pedido) {
      const pedIdx = DATA.pedidos.findIndex(p => p.ID_Pedido === pedidoId);
      if (pedIdx !== -1) Object.assign(DATA.pedidos[pedIdx], _pedidoSbToObj(pedido));
    }
    verDetallePedido(pedidoId);
    // La factura ya está leída: baja el contador del menú y el banner del dashboard
    // sin esperar a que se recargue la app.
    renderDashboard(); updateBadges();
    if (esPres) abrirModalRevisionPresupuesto(idDocumento, pedidoId);
    else abrirModalRevisionExtraccion(idDocumento, pedidoId);
  } catch (e) { showToast('Error leyendo el documento: ' + e.message, 'error'); console.error(e); }
  hideLoading();
}

async function eliminarDocumentoProveedor(idDocumento, pedidoId) {
  if (!confirm('¿Eliminar este documento? No se puede deshacer.')) return;
  showLoading('Eliminando...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'eliminar_documento', id_pedido: pedidoId, id_documento: idDocumento });
    DATA.documentosProveedor = DATA.documentosProveedor.filter(d => d.ID_Documento !== idDocumento);
    showToast('Documento eliminado', 'success');
    verDetallePedido(pedidoId);
    renderPedidos(); renderDashboard(); updateBadges();
  } catch (e) { showToast('Error eliminando: ' + e.message, 'error'); console.error(e); }
  hideLoading();
}

// Un renglón de la factura que es de varias líneas (2026-12-09): añadirle o
// quitarle una línea se guarda al momento (con las demás asignaciones de la
// pantalla) y la revisión se repinta, porque cambia qué líneas van juntas.
function _revextAnadirOtraLinea(n, idLinea) {
  const otras = (_revExtraccionActual.otras = _revExtraccionActual.otras || {});
  otras[n] = [...new Set([...(otras[n] || []), idLinea])];
  _revextGuardarAsignacionesYRepintar();
}
function _revextQuitarOtraLinea(n, idLinea) {
  const otras = _revExtraccionActual?.otras || {};
  otras[n] = (otras[n] || []).filter(id => id !== idLinea);
  _revextGuardarAsignacionesYRepintar();
}
async function _revextGuardarAsignacionesYRepintar() {
  const { idDocumento, pedidoId } = _revExtraccionActual || {};
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  if (!doc) return;
  const { asignaciones } = _recogerRevisionExtraccion();
  if (asignaciones) {
    try {
      const { datos_extraidos } = await callEdgeFunction('gestionar-pedido', { accion: 'asignar_renglones', id_pedido: pedidoId, id_documento: idDocumento, asignaciones });
      doc.Datos_Extraidos = importeGlobalComoRenglon(datos_extraidos);
    } catch (e) { showToast(e.message || 'No se pudo guardar la asignación', 'error'); }
  }
  abrirModalRevisionExtraccion(idDocumento, pedidoId, true);
}

// Aplica en lote los precios marcados en el modal de revisión — misma
// acción actualizar_precio que ya usa 💶 Precios (js/contabilidad.js), así
// que también queda registrado en historico_precio. Nunca toca
// cantidad_recibida ni cantidad_pedida desde aquí (ver abrirModalRevisionExtraccion).
// Lo marcado en la revisión: precios de las líneas emparejadas y textos para la hoja.
function _recogerRevisionExtraccion() {
  const checks = Array.from(document.querySelectorAll('#revision-extraccion-contenido .revext-check'));
  const lineasBody = [];
  for (const chk of checks) {
    if (!chk.checked) continue;
    const idLinea = chk.dataset.idLinea;
    const input = document.querySelector(`#revision-extraccion-contenido .revext-precio[data-id-linea="${idLinea}"]`);
    const precio = input ? input.value.trim() : '';
    if (!precio) continue;
    lineasBody.push({ id_linea: idLinea, precio_unitario: precio });
    // Líneas del mismo material que la factura cobra en este mismo renglón
    // (guantes talla L: 15 + 5 → un renglón de 20): el mismo precio.
    (chk.dataset.hermanas || '').split(',').filter(Boolean).forEach(id => {
      if (!lineasBody.some(l => l.id_linea === id)) lineasBody.push({ id_linea: id, precio_unitario: precio });
    });
  }
  // Artículos sin pareja asignados a mano a una línea (_revextAsignarLinea):
  // mandan sobre el precio de la fila emparejada de esa misma línea, porque ya
  // llevan la suma si la había.
  document.querySelectorAll('#revision-extraccion-contenido .revext-asig-check').forEach(chk => {
    if (!chk.checked) return;
    const n = chk.dataset.n;
    const idLinea = document.querySelector(`#revision-extraccion-contenido .revext-asig-linea[data-n="${n}"]`)?.value;
    const precio = (document.querySelector(`#revision-extraccion-contenido .revext-asig-precio[data-n="${n}"]`)?.value || '').trim();
    if (!idLinea || !precio) return;
    const i = lineasBody.findIndex(l => l.id_linea === idLinea);
    if (i !== -1) lineasBody.splice(i, 1);
    lineasBody.push({ id_linea: idLinea, precio_unitario: precio });
  });
  // Líneas que van juntas (renglones de varias líneas): su precio repartido
  // manda sobre cualquier otro de esa línea.
  document.querySelectorAll('#revision-extraccion-contenido .revext-reparto-precio').forEach(inp => {
    const precio = inp.value.trim();
    if (!(parseFloat(precio) > 0)) return;
    const i = lineasBody.findIndex(l => l.id_linea === inp.dataset.idLinea);
    if (i !== -1) lineasBody.splice(i, 1);
    lineasBody.push({ id_linea: inp.dataset.idLinea, precio_unitario: precio });
  });
  // Texto de la factura para la hoja de pedido (solo las casillas marcadas).
  const conceptos = Array.from(document.querySelectorAll('#revision-extraccion-contenido .revext-concepto-check'))
    .filter(chk => chk.checked)
    .map(chk => {
      const input = document.querySelector(`#revision-extraccion-contenido .revext-concepto[data-id-linea="${chk.dataset.idLinea}"]`);
      const texto = input ? input.value.trim() : '';
      return { id_linea: chk.dataset.idLinea, conceptos: texto ? [{ concepto: texto }] : [] };
    });
  // A qué línea va cada renglón de la factura sin pareja de la IA (también los
  // que la revisión dedujo): se guarda en el documento para que, al reabrir,
  // salgan asignados sin depender de adivinarlo (asignar_renglones).
  const selects = Array.from(document.querySelectorAll('#revision-extraccion-contenido .revext-asig-linea'));
  const lista = selects.filter(s => s.value).map(s => ({ material: s.dataset.material || '', k: Number(s.dataset.k) || 0, id_linea: s.value }));
  // Y las demás líneas de los renglones que son de varias (van detrás: la
  // primera entrada de cada renglón es su línea principal).
  Object.entries(_revExtraccionActual?.otras || {}).forEach(([n, ids]) => {
    const c = _revExtraccionActual.claves?.[n];
    if (c) ids.forEach(id => lista.push({ material: c.material, k: c.k, id_linea: id }));
  });
  const clave = l => l.map(a => `${a.material}|${a.k}|${a.id_linea}`).sort().join('\n');
  const asignaciones = clave(lista) !== clave(_revExtraccionActual?.r?.asignaciones_manuales || []) ? lista : null;
  // Cambiadas a mano en el desplegable (para avisar al cerrar sin guardar).
  const asignacionesTocadas = selects.filter(s => s.value !== (s.dataset.inicial || '')).length;
  return { lineasBody, conceptos, asignaciones, asignacionesTocadas };
}

// El gasto extra repite el importe que ya llevan las líneas (lo cuenta dos
// veces): pasa si se apuntó como gasto extra el importe global de una factura
// sin desglose y después se repartió entre las líneas (2026-12-09). Tras
// guardar precios se ofrece quitarlo; en la ficha hay un botón para lo mismo.
async function _ofrecerQuitarGastoExtraRepetido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const c = p && _cuadreCostePedido(p);
  if (!c?.doble) return;
  if (!confirm(`Las líneas ya suman lo que cobra la factura (${c.fact.toFixed(2)} € sin IVA), y el gasto extra «${p.Gasto_Extra_Concepto || 'Gasto extra'}» (${c.gasto.toFixed(2)} €) lo cuenta otra vez: el pedido saldría por el doble.\n\n¿Quitar el gasto extra?`)) return;
  await _quitarGastoExtra(pedidoId);
}
async function _quitarGastoExtra(pedidoId, preguntar) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  if (preguntar && !confirm(`¿Quitar el gasto extra «${p.Gasto_Extra_Concepto || 'Gasto extra'}» (${(parseFloat(p.Gasto_Extra_Importe) || 0).toFixed(2)} €)?`)) return;
  showLoading('Quitando el gasto extra...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'actualizar_campos', id_pedido: pedidoId, campos: { gasto_extra_concepto: '', gasto_extra_importe: '' } });
    p.Gasto_Extra_Concepto = ''; p.Gasto_Extra_Importe = '';
    showToast('Gasto extra quitado', 'success');
    if (document.getElementById('page-pedido-detalle')?.classList.contains('active')) verDetallePedido(pedidoId);
  } catch (e) { showToast(e.message || 'No se pudo quitar el gasto extra', 'error'); }
  hideLoading();
}

// Precios marcados que todavía no están en su línea (los ya guardados no cuentan).
function _preciosSinGuardarRevision() {
  return _soloPreciosNuevos(_recogerRevisionExtraccion().lineasBody);
}
function _soloPreciosNuevos(lineasBody) {
  return lineasBody.filter(l => {
    const linea = DATA.lineasPedido.find(x => x.ID_Linea === l.id_linea);
    return !linea || Math.abs((parseFloat(linea.Precio_Unitario) || 0) - (parseFloat(l.precio_unitario) || 0)) >= 0.005;
  });
}

// Guarda lo marcado sin cerrar nada; devuelve el texto del resumen ('' si no había nada).
async function _guardarRevisionExtraccion(pedidoId, { lineasBody, conceptos, asignaciones }) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (asignaciones && _revExtraccionActual?.idDocumento) {
    await callEdgeFunction('gestionar-pedido', { accion: 'asignar_renglones', id_pedido: pedidoId, id_documento: _revExtraccionActual.idDocumento, asignaciones });
  }
  if (lineasBody.length) await callEdgeFunction('gestionar-linea-pedido', { accion: 'actualizar_precio', pedido: pedidoId, proveedor: p?.Proveedor || '', lineas: lineasBody });
  if (conceptos.length) await callEdgeFunction('gestionar-linea-pedido', { accion: 'concepto_factura', lineas: conceptos });
  if (!lineasBody.length && !conceptos.length && !asignaciones) return '';
  await loadAllData();
  const partes = [];
  if (asignaciones) partes.push('qué renglones de la factura van con cada línea');
  if (lineasBody.length) partes.push(`${lineasBody.length} precio(s) en sus líneas y en el histórico`);
  if (conceptos.length) partes.push(`${conceptos.length} texto(s) de factura para la hoja`);
  return `Guardado: ${partes.join(' y ')}`;
}

async function aplicarPreciosExtraccion() {
  const pedidoId = v('revext-pedido-id');
  if (!DATA.pedidos.some(x => x.ID_Pedido === pedidoId)) return;
  // «✓ Aceptar»: guarda solo lo que falta; si ya está todo guardado, cierra.
  const sel = _recogerRevisionExtraccion();
  sel.lineasBody = _soloPreciosNuevos(sel.lineasBody);
  if (!sel.lineasBody.length && !sel.conceptos.length && !sel.asignaciones) {
    closeModal('modal-revision-extraccion');
    if (_revExtraccionActual?.cambiada) verDetallePedido(pedidoId);
    return;
  }
  showLoading('Guardando...');
  try {
    showToast(await _guardarRevisionExtraccion(pedidoId, sel), 'success');
    closeModal('modal-revision-extraccion');
    verDetallePedido(pedidoId);
    renderContabilidad(); renderMaterial();
    hideLoading();
    await _ofrecerQuitarGastoExtraRepetido(pedidoId);
  } catch (e) { showToast('Error guardando precios: ' + e.message, 'error'); console.error(e); }
  hideLoading();
}

// 💾 Guardar de una fila (sale al cambiar su precio o su línea): guarda solo
// el precio de esa fila (y de sus hermanas) y las asignaciones de renglones;
// lo demás que se haya escrito sigue en pantalla (repintar con foto).
async function _revextGuardarFila(btn) {
  const tr = btn.closest('tr');
  const { idDocumento, pedidoId } = _revExtraccionActual || {};
  if (!tr || !pedidoId) return;
  const inp = tr.querySelector('.revext-precio, .revext-asig-precio');
  const precio = (inp?.value || '').trim();
  const idLinea = inp?.dataset.idLinea || tr.querySelector('.revext-asig-linea')?.value;
  if (!idLinea || !(parseFloat(precio) >= 0) || precio === '') return;
  const lineasBody = [{ id_linea: idLinea, precio_unitario: precio }];
  (tr.querySelector('.revext-check')?.dataset.hermanas || '').split(',').filter(Boolean)
    .forEach(id => lineasBody.push({ id_linea: id, precio_unitario: precio }));
  showLoading('Guardando...');
  try {
    const { asignaciones } = _recogerRevisionExtraccion();
    showToast(await _guardarRevisionExtraccion(pedidoId, { lineasBody, conceptos: [], asignaciones }), 'success');
    _revExtraccionActual.cambiada = true;
    abrirModalRevisionExtraccion(idDocumento, pedidoId, true);
  } catch (e) { showToast(e.message || 'No se pudo guardar el precio', 'error'); console.error(e); }
  hideLoading();
}

// Cerrar sin perder precios: si hay marcados que aún no están en su línea, se pregunta.
async function cerrarRevisionExtraccion() {
  const pendientes = _preciosSinGuardarRevision();
  const tocadas = _recogerRevisionExtraccion().asignacionesTocadas;
  const avisos = [];
  if (pendientes.length) avisos.push(`${pendientes.length} precio(s) que todavía no se han guardado en sus líneas ni en el histórico de precios`);
  if (tocadas) avisos.push(`${tocadas} renglón(es) de la factura que has asignado a una línea y aún no se han guardado`);
  if (avisos.length && confirm(`Hay ${avisos.join(' y ')}.\n\nAceptar = guardarlo y cerrar\nCancelar = cerrar sin guardar`)) {
    await aplicarPreciosExtraccion();
    return;
  }
  closeModal('modal-revision-extraccion');
  // Se cambió una cantidad pedida («Poner N en la línea»): la ficha, al día.
  if (_revExtraccionActual?.cambiada) verDetallePedido(_revExtraccionActual.pedidoId);
}

// ============================================================
// EDITAR PROVEEDOR DEL PEDIDO
// ============================================================
function openModalEditarProveedor(pedidoId) {
  sv('edit-prov-pedido-id', pedidoId);
  const p   = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const sel = document.getElementById('edit-prov-select');
  sel.innerHTML = '<option value="">Sin asignar</option>' +
    DATA.proveedores.filter(x => x.Activo !== 'FALSE')
      .map(x => `<option value="${x.Nombre_Proveedor}"${p?.Proveedor === x.Nombre_Proveedor ? ' selected' : ''}>${x.Nombre_Proveedor}</option>`)
      .join('');
  openModal('modal-editar-proveedor');
}

async function guardarProveedorPedido() {
  const pedidoId = v('edit-prov-pedido-id');
  const nuevo    = v('edit-prov-select');
  const idx      = DATA.pedidos.findIndex(x => x.ID_Pedido === pedidoId);
  if (idx === -1) return;
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-pedido', { accion: 'actualizar_campos', id_pedido: pedidoId, campos: { proveedor: nuevo } });
    DATA.pedidos[idx].Proveedor = nuevo;
    showToast('Proveedor actualizado', 'success');
    closeModal('modal-editar-proveedor');
    verDetallePedido(pedidoId);
    renderPedidos();
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// GASTO EXTRA DEL PEDIDO (transporte, tasas...)
// ============================================================
function openModalGastoExtra(pedidoId, conceptoSugerido, importeSugerido) {
  sv('gasto-extra-pedido-id', pedidoId);
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  sv('gasto-extra-concepto', p?.Gasto_Extra_Concepto || conceptoSugerido || '');
  sv('gasto-extra-importe', p?.Gasto_Extra_Importe || (importeSugerido != null ? importeSugerido : ''));
  openModal('modal-gasto-extra');
}

async function guardarGastoExtraPedido() {
  const pedidoId = v('gasto-extra-pedido-id');
  const idx = DATA.pedidos.findIndex(x => x.ID_Pedido === pedidoId);
  if (idx === -1) return;
  const importe = parseFloat(v('gasto-extra-importe')) || 0;
  const concepto = importe > 0 ? (v('gasto-extra-concepto').trim() || 'Gasto extra') : '';
  // Si las líneas ya suman lo que cobra la factura, un gasto extra se contaría
  // dos veces (2026-12-09). Los portes que la factura cobra aparte no: entonces
  // las líneas no llegan al total de la factura.
  const c = _cuadreCostePedido({ ...DATA.pedidos[idx], Gasto_Extra_Importe: '' });
  if (importe > 0 && c.fact != null && Math.abs(c.lineas - c.fact) < 0.05 && !confirm(
    `Las líneas del pedido ya suman lo que cobra la factura (${c.fact.toFixed(2)} € sin IVA).\n\n` +
    `Con este gasto extra de ${importe.toFixed(2)} € el pedido contaría ${(c.fact + importe).toFixed(2)} €, y la hoja saldría con eso.\n\n` +
    `¿Guardarlo igualmente?`)) return;
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-pedido', {
      accion: 'actualizar_campos', id_pedido: pedidoId,
      campos: { gasto_extra_concepto: concepto, gasto_extra_importe: importe > 0 ? importe : '' },
    });
    DATA.pedidos[idx].Gasto_Extra_Concepto = concepto;
    DATA.pedidos[idx].Gasto_Extra_Importe = importe > 0 ? String(importe) : '';
    showToast('Gasto extra actualizado', 'success');
    closeModal('modal-gasto-extra');
    verDetallePedido(pedidoId);
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

function openModalEditarLinea(lineaId, pedidoId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l) return;
  sv('edlinea-id', lineaId);
  sv('edlinea-pedido-id', pedidoId);
  const unidad = _unidadLineaPedido(l);
  sv('edlinea-material', l.Material || '');
  sv('edlinea-cantidad', l.Cantidad_Pedida || '');
  sv('edlinea-precio', l.Precio_Unitario || '');
  sv('edlinea-obs', l.Observaciones || '');
  document.getElementById('edlinea-sin-inv-group').style.display = (l.Tipo_Linea || 'Material') !== 'Material' ? 'none' : '';
  document.getElementById('edlinea-sin-inventario').checked = !!l.Sin_Inventario;

  // Unidad pedida: combo (input + datalist) siempre visible, mismo criterio que
  // la unidad de un lote en el modal de material (ver _unidadesSugeridas). Antes
  // era un <select> que solo aparecía si el material catalogado declaraba más de
  // una unidad, así que en la mayoría de las líneas la unidad no se podía
  // corregir — ni cuando la había heredado mal de la solicitud.
  const mat = _materialDeLinea(l);
  const extra = (mat?.Unidades_Extra || '').split(',').map(u => u.trim()).filter(Boolean);
  const sugerencias = _unidadesSugeridas(mat?.Unidad || '', extra);
  const dl = document.getElementById('edlinea-unidades-list');
  if (dl) dl.innerHTML = sugerencias.map(u => `<option value="${_escAttr(u)}"></option>`).join('');
  sv('edlinea-unidad', unidad);
  openModal('modal-editar-linea-pedido');
}

async function guardarEdicionLinea() {
  const lineaId = v('edlinea-id');
  const pedidoId = v('edlinea-pedido-id');
  const idx = DATA.lineasPedido.findIndex(x => x.ID_Linea === lineaId);
  if (idx === -1) return;
  const cantidad = parseFloat(v('edlinea-cantidad'));
  if (!cantidad || cantidad <= 0) { showToast('Indica una cantidad válida', 'error'); return; }
  const precio = v('edlinea-precio');
  const obs = v('edlinea-obs');
  const unidad = v('edlinea-unidad').trim();
  const material = v('edlinea-material').trim();
  if (!material) { showToast('Indica el material', 'error'); return; }
  showLoading('Guardando...');
  try {
    const { linea, solicitud } = await callEdgeFunction('gestionar-linea-pedido', {
      accion: 'editar', id_linea: lineaId, material,
      cantidad_pedida: cantidad, precio_unitario: precio, observaciones: obs, unidad,
      sin_inventario: document.getElementById('edlinea-sin-inventario').checked,
    });
    DATA.lineasPedido[idx] = _lineaPedidoSbToObj(linea);
    if (solicitud) {
      const iSol = DATA.solicitudes.findIndex(s => s.ID_Solicitud === solicitud.id_solicitud);
      if (iSol !== -1) DATA.solicitudes[iSol] = { ...DATA.solicitudes[iSol], ..._solicitudSbToObj(solicitud) };
    }
    showToast('Línea actualizada', 'success');
    closeModal('modal-editar-linea-pedido');
    verDetallePedido(pedidoId);
  } catch(e) { showToast('Error: ' + e.message, 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// EDITAR SOLICITUD (solo Profesor, solo en estado Pendiente)
// ============================================================
function openModalEditarSolicitud(solId) {
  const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!sol || sol.Estado !== 'Pendiente') { showToast('Esta solicitud no se puede editar', 'error'); return; }
  sv('edit-sol-id', solId);
  sv('edit-sol-cantidad', sol.Cantidad_Solicitada);
  sv('edit-sol-urgencia', sol.Urgencia || 'Normal');
  sv('edit-sol-motivo', sol.Motivo || '');
  // Observaciones: limpiar etiqueta interna [Unidad:...] si la hubiera para no mostrarla al usuario
  const obsLimpia = (sol.Observaciones || '').replace(/\[Unidad:[^\]]+\]\s*/g, '').replace(/\[Recibido:[^\]]+\]\s*/g, '').trim();
  sv('edit-sol-obs', obsLimpia);
  const sel = document.getElementById('edit-sol-proveedor');
  if (sel) {
    sel.innerHTML = '<option value="">Sin preferencia</option>' + DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}"${sol.Proveedor_Requerido === p.Nombre_Proveedor ? ' selected' : ''}>${p.Nombre_Proveedor}</option>`).join('');
  }
  // Material: editable solo si el ítem todavía no está catalogado (evita desincronizar de un Material ya existente)
  const esItemNuevo = !DATA.material.some(m => m.Nombre === sol.Material || sol.Material.startsWith(m.Nombre));
  const matLabel = document.getElementById('edit-sol-material-nombre');
  const matInput = document.getElementById('edit-sol-material-input');
  const matHint  = document.getElementById('edit-sol-material-hint');
  if (matLabel) matLabel.style.display = esItemNuevo ? 'none' : '';
  if (matInput) { matInput.style.display = esItemNuevo ? '' : 'none'; matInput.value = sol.Material; }
  if (matHint)  matHint.style.display = esItemNuevo ? '' : 'none';
  if (matLabel) matLabel.textContent = sol.Material;
  openModal('modal-editar-solicitud');
}

async function guardarEdicionSolicitud() {
  const solId = v('edit-sol-id');
  const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!sol) { showToast('Error: solicitud no encontrada', 'error'); return; }
  const cant = v('edit-sol-cantidad');
  if (!cant || parseFloat(cant) <= 0) { showToast('Indica la cantidad', 'error'); return; }
  const urgencia = v('edit-sol-urgencia');
  const motivo   = v('edit-sol-motivo');
  const proveedor = v('edit-sol-proveedor');
  const obsBase  = urgencia === 'Urgente' ? '⚠️ URGENTE — ' + v('edit-sol-obs') : v('edit-sol-obs');
  // Preservar etiquetas internas ([Unidad:...]) que pudieran existir en observaciones originales
  const tagUnidad = ((sol.Observaciones || '').match(/\[Unidad:[^\]]+\]/)||[])[0] || '';
  const obsFinal = (tagUnidad ? tagUnidad + ' ' : '') + obsBase;
  const matInput = document.getElementById('edit-sol-material-input');
  if (matInput && matInput.style.display !== 'none') {
    const nombreNuevo = matInput.value.trim();
    if (!nombreNuevo) { showToast('Indica el nombre del material', 'error'); return; }
    sol.Material = nombreNuevo;
  }
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-solicitud', {
      accion: 'editar', id_solicitud: sol.ID_Solicitud, cantidad_solicitada: cant,
      motivo, proveedor_requerido: proveedor, observaciones: obsFinal,
      material: (matInput && matInput.style.display !== 'none') ? sol.Material : undefined,
    });
    sol.Cantidad_Solicitada = cant;
    sol.Urgencia = urgencia;
    sol.Motivo = motivo;
    sol.Proveedor_Requerido = proveedor;
    sol.Observaciones = obsFinal;
    showToast('Solicitud actualizada', 'success');
    closeModal('modal-editar-solicitud');
    renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// SERVICIO ↔ INTERVENCIÓN (2026-11-19)
// ============================================================
// La línea de servicio es la parte económica de una intervención: el servidor
// sincroniza el coste de la intervención con el precio de la línea y da la
// línea por realizada al cerrar la actuación (_shared/pedidos.ts).

// Relee de Supabase una intervención y las líneas unidas a ella (tras cambiar
// precio o estado, el servidor las ha tocado).
async function _refrescarIntervencion(idIntervencion) {
  const [{ data: i }, { data: ls }] = await Promise.all([
    _sbMigracion.from('intervenciones').select('*').eq('id_intervencion', idIntervencion).maybeSingle(),
    _sbMigracion.from('lineas_pedido').select('*').eq('id_intervencion', idIntervencion),
  ]);
  if (i) {
    const idx = DATA.intervenciones.findIndex(x => x.ID_Intervencion === idIntervencion);
    if (idx !== -1) DATA.intervenciones[idx] = _intervencionSbToObj(i); else DATA.intervenciones.push(_intervencionSbToObj(i));
  }
  for (const l of ls || []) {
    const idx = DATA.lineasPedido.findIndex(x => x.ID_Linea === l.id_linea);
    if (idx !== -1) DATA.lineasPedido[idx] = _lineaPedidoSbToObj(l);
  }
  // El estado del pedido puede haber cambiado (p.ej. a «Recepción completa»).
  const pedidosIds = [...new Set((ls || []).map(l => l.pedido))];
  if (pedidosIds.length) {
    const { data: peds } = await _sbMigracion.from('pedidos').select('*').in('id_pedido', pedidosIds);
    for (const p of peds || []) {
      const idx = DATA.pedidos.findIndex(x => x.ID_Pedido === p.id_pedido);
      if (idx !== -1) DATA.pedidos[idx] = _pedidoSbToObj(p);
    }
    // Servicio realizado al cerrar la actuación: puede ser lo último que faltaba.
    for (const id of pedidosIds) await _archivarSiTerminado(id);
  }
}

async function guardarUnirIntervencion() {
  const lineaId = v('unir-int-linea-id'), pedidoId = v('unir-int-pedido-id');
  const idInterv = document.querySelector('input[name="unir-int"]:checked')?.value || '';
  if (!idInterv) { showToast('Elige la intervención', 'error'); return; }
  showLoading('Uniendo...');
  try {
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'vincular_intervencion', id_linea: lineaId, id_intervencion: idInterv });
    const idx = DATA.lineasPedido.findIndex(x => x.ID_Linea === lineaId);
    if (idx !== -1) DATA.lineasPedido[idx] = _lineaPedidoSbToObj(linea);
    await _refrescarIntervencion(idInterv);
    const pIdx = DATA.pedidos.findIndex(x => x.ID_Pedido === pedidoId);
    const { data: ped } = await _sbMigracion.from('pedidos').select('*').eq('id_pedido', pedidoId).maybeSingle();
    if (ped && pIdx !== -1) DATA.pedidos[pIdx] = _pedidoSbToObj(ped);
    closeModal('modal-unir-intervencion');
    verDetallePedido(pedidoId);
    showToast(linea.estado_linea === 'Recibido' ? `Unida a ${idInterv} (ya cerrada: el servicio queda realizado)` : `Unida a ${idInterv}`, 'success');
  } catch (e) { showToast(e.message || 'No se pudo unir', 'error'); console.error(e); }
  hideLoading();
}

// Desde la ficha de una intervención: pedírsela a la casa comercial.
const _ESTADOS_PEDIDO_ABIERTOS = ['Abierto', 'Presupuesto solicitado', 'Presupuesto aprobado', 'Recepción parcial'];

function openModalPedirServicio(idIntervencion) {
  const i = DATA.intervenciones.find(x => x.ID_Intervencion === idIntervencion);
  if (!i) return;
  sv('pedir-serv-interv-id', idIntervencion);
  document.getElementById('pedir-serv-interv').textContent = `${i.ID_Intervencion} · ${i.Tipo || ''} · ${i.Equipo || ''}`;
  const abiertos = DATA.pedidos.filter(p => _ESTADOS_PEDIDO_ABIERTOS.includes(p.Estado))
    // primero los del mismo proveedor que la intervención
    .sort((a, b) => (b.Proveedor === i.Proveedor) - (a.Proveedor === i.Proveedor));
  document.getElementById('pedir-serv-pedido').innerHTML = abiertos
    .map(p => `<option value="${p.ID_Pedido}">${_escAttr(p.Nombre_Lista)} · ${_escAttr(p.Proveedor || 'sin proveedor')} · ${p.Estado}</option>`).join('')
    + '<option value="__nuevo">＋ Pedido nuevo…</option>';
  if (!abiertos.length) sv('pedir-serv-pedido', '__nuevo');
  const provs = DATA.proveedores.filter(p => p.Activo !== 'FALSE');
  document.getElementById('pedir-serv-proveedor').innerHTML = '<option value="">Sin asignar todavía</option>'
    + provs.map(p => `<option value="${_escAttr(p.Nombre_Proveedor)}">${_escAttr(p.Nombre_Proveedor)}</option>`).join('');
  const provCoincide = provs.find(p => (p.Nombre_Proveedor || '').toLowerCase() === (i.Proveedor || '').toLowerCase());
  sv('pedir-serv-proveedor', provCoincide ? provCoincide.Nombre_Proveedor : '');
  sv('pedir-serv-nuevo-nombre', '');
  const eq = DATA.equipos.find(e => e.ID_Activo === _idEquipoDeIntervencion(i));
  sv('pedir-serv-desc', [i.Tipo, eq ? [eq.Tipo_Equipo, eq.Marca, eq.Modelo].filter(Boolean).join(' ') : ''].filter(Boolean).join(' — '));
  sv('pedir-serv-precio', i.Coste_Intervencion || '');
  _togglePedirServNuevo();
  openModal('modal-pedir-servicio');
}

function _togglePedirServNuevo() {
  const nuevo = v('pedir-serv-pedido') === '__nuevo';
  document.getElementById('pedir-serv-nuevo-group').style.display = nuevo ? '' : 'none';
  document.getElementById('pedir-serv-prov-group').style.display = nuevo ? '' : 'none';
}

async function guardarPedirServicio() {
  const idInterv = v('pedir-serv-interv-id');
  const i = DATA.intervenciones.find(x => x.ID_Intervencion === idInterv);
  const desc = v('pedir-serv-desc').trim();
  if (!desc) { showToast('Indica la descripción del servicio', 'error'); return; }
  let pedidoId = v('pedir-serv-pedido');
  if (pedidoId === '__nuevo' && !v('pedir-serv-nuevo-nombre').trim()) { showToast('Ponle nombre al pedido nuevo', 'error'); return; }
  showLoading('Añadiendo al pedido...');
  try {
    if (pedidoId === '__nuevo') {
      const { pedido } = await callEdgeFunction('gestionar-pedido', {
        accion: 'crear', nombre_lista: v('pedir-serv-nuevo-nombre').trim(), proveedor: v('pedir-serv-proveedor'), observaciones: '',
      });
      DATA.pedidos.push(_pedidoSbToObj(pedido));
      pedidoId = pedido.id_pedido;
    }
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', {
      accion: 'crear', pedido: pedidoId, material: desc, cantidad_pedida: 1,
      precio_unitario: v('pedir-serv-precio'), tipo_linea: 'Servicio', id_intervencion: idInterv,
      id_equipo: i ? _idEquipoDeIntervencion(i) : '',
    });
    DATA.lineasPedido.push(_lineaPedidoSbToObj(linea));
    await _refrescarIntervencion(idInterv);
    closeModal('modal-pedir-servicio');
    const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
    showToast(`Añadido al pedido «${p?.Nombre_Lista || pedidoId}»`, 'success');
    renderPedidos();
  } catch (e) { showToast(e.message || 'No se pudo añadir al pedido', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// PRESUPUESTO Y FACTURA SUBIDOS DESDE LA FICHA (2026-12-07)
// ============================================================
// Las casas comerciales no siempre usan el link: Gestión sube el presupuesto
// (para revisarlo antes de aprobarlo) o la factura. subir-documento guarda el
// archivo y crea su fila en documentos_proveedor; con IA, se lee al momento.
function elegirDocumentoProveedor(pedidoId, tipo) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/pdf,image/jpeg,image/png';
  inp.onchange = () => { if (inp.files?.[0]) subirDocumentoProveedor(pedidoId, tipo, inp.files[0]); };
  inp.click();
}

// Zona de la ficha (presupuesto / factura): arrastrar el adjunto desde Outlook
// sin descargarlo, clic para buscar el archivo, o Ctrl+V si el portapapeles
// trae un archivo (el Outlook de Paloma no lo copia como archivo: 2026-12-07,
// pero se deja). Un archivo cada vez.
function _archivoDe(lista) { return Array.from(lista || []).find(f => f && f.size > 0) || null; }
function pegarDocumentoProveedor(ev, pedidoId, tipo) {
  const file = _archivoDe(ev.clipboardData?.files)
    || _archivoDe(Array.from(ev.clipboardData?.items || []).filter(i => i.kind === 'file').map(i => i.getAsFile()));
  ev.preventDefault();
  if (!file) { showToast('En el portapapeles no hay ningún archivo. En Outlook: clic derecho en el adjunto → Copiar, y vuelve a pegar aquí. Si no funciona, arrástralo hasta aquí.', 'info'); return; }
  subirDocumentoProveedor(pedidoId, tipo, file);
}
function soltarDocumentoProveedor(ev, pedidoId, tipo) {
  ev.preventDefault();
  ev.currentTarget?.classList.remove('encima');
  const file = _archivoDe(ev.dataTransfer?.files);
  if (!file) { showToast('No ha llegado ningún archivo. Si arrastras desde Outlook, suelta el adjunto (no el correo).', 'info'); return; }
  subirDocumentoProveedor(pedidoId, tipo, file);
}

async function subirDocumentoProveedor(pedidoId, tipo, file) {
  const nombre = tipo === 'presupuesto' ? 'el presupuesto' : 'la factura';
  if (file.size > 10 * 1024 * 1024) { showToast(`El archivo pesa ${(file.size / 1048576).toFixed(1)} MB; el máximo es 10 MB`, 'error'); return; }
  // Pegado o arrastrado desde Outlook a veces llega sin tipo: se mira la extensión.
  const porExtension = ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' })[String(file.name).split('.').pop().toLowerCase()];
  const tipoMime = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) ? file.type : (porExtension || file.type || '');
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(tipoMime)) { showToast('Tiene que ser un PDF o una foto (JPEG o PNG)', 'error'); return; }
  showLoading(`Subiendo ${nombre}...`);
  let documento;
  try {
    const base64 = await new Promise((res, rej) => {
      const rd = new FileReader();
      rd.onload = () => res(String(rd.result).split(',')[1] || '');
      rd.onerror = () => rej(new Error('No se pudo leer el archivo'));
      rd.readAsDataURL(file);
    });
    ({ documento } = await callEdgeFunction('subir-documento', {
      tipo: tipo === 'presupuesto' ? 'presupuesto_proveedor' : 'factura_proveedor',
      id: pedidoId, nombre_archivo: file.name, tipo_mime: tipoMime, contenido_base64: base64,
    }));
    DATA.documentosProveedor.push(_documentoProveedorSbToObj(documento));
  } catch (e) {
    hideLoading();
    showToast(e.message || `No se pudo subir ${nombre}`, 'error');
    return;
  }
  hideLoading();
  verDetallePedido(pedidoId);
  renderPedidos(); updateBadges();
  if (iaActivada()) leerDocumentoConIA(documento.id_documento, pedidoId);
  else showToast(`${nombre[0].toUpperCase()}${nombre.slice(1)} se ha subido`, 'success');
}

// ── Revisión del presupuesto: acciones (la pantalla, en pedidos-render.js) ──

// Renglón n del presupuesto → sus líneas (una o varias; ninguna = sobra, que
// se guarda como '__ninguna__'). Una entrada por línea, con el mismo material
// y k: así el servidor no cambia y la revisión de la factura, que lee una
// sola, sigue igual (2026-12-09). Se guarda al momento con las demás
// asignaciones a mano del documento.
async function _revpresAsignar(n, idsLineas) {
  const { idDocumento, pedidoId } = _revPresupuestoActual || {};
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  const r = doc?.Datos_Extraidos;
  const it = r?.items?.[n];
  if (!it) return;
  const k = r.items.slice(0, n).filter(x => x.material === it.material).length;
  const ids = [...new Set((idsLineas || []).filter(Boolean))];
  const asignaciones = (r.asignaciones_manuales || []).filter(a => !(a.material === it.material && a.k === k))
    .concat((ids.length ? ids : ['__ninguna__']).map(id => ({ material: it.material, k, id_linea: id })));
  try {
    const { datos_extraidos } = await callEdgeFunction('gestionar-pedido', { accion: 'asignar_renglones', id_pedido: pedidoId, id_documento: idDocumento, asignaciones });
    doc.Datos_Extraidos = importeGlobalComoRenglon(datos_extraidos);
    _pintarRevisionPresupuesto();
  } catch (e) { showToast(e.message || 'No se pudo guardar la asignación', 'error'); _pintarRevisionPresupuesto(); }
}

function _revpresLineasDelRenglon(n) {
  const { idDocumento, pedidoId } = _revPresupuestoActual || {};
  const r = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento)?.Datos_Extraidos;
  return r ? (_lineasDeRenglonesPresupuesto(r, pedidoId)[n] || []) : [];
}
function _revpresAnadirLineaRenglon(n, idLinea) {
  _revpresAsignar(n, [..._revpresLineasDelRenglon(n), idLinea]);
}
function _revpresQuitarLineaRenglon(n, idLinea) {
  _revpresAsignar(n, _revpresLineasDelRenglon(n).filter(id => id !== idLinea));
}

// Cambia la cantidad de la línea a la del presupuesto, y su unidad a la del
// presupuesto si la trae: 1000 bolsas sueltas → 1 caja/s; 1 caja de
// torniquete → 100 unidad (nunca «100 cajas», el error de 2026-12-07).
async function _revpresCantidadLinea(idLinea, cant, unidadNueva, btn) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === idLinea);
  if (!l) return;
  const u = unidadNueva || _unidadLineaPedido(l) || 'ud';
  if (!confirm(`«${l.Material}»: la línea pasa de ${l.Cantidad_Pedida} ${_unidadLineaPedido(l) || ''} a ${cant} ${u}.\n\nEs lo que se pedirá, lo que se recibirá y lo que cuenta Contabilidad.`)) return;
  if (btn) btn.disabled = true;
  try {
    const { linea } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'editar', id_linea: idLinea, cantidad_pedida: cant, ...(unidadNueva ? { unidad: unidadNueva } : {}) });
    const i = DATA.lineasPedido.findIndex(x => x.ID_Linea === idLinea);
    if (i !== -1 && linea) DATA.lineasPedido[i] = _lineaPedidoSbToObj(linea);
    _revPresupuestoActual.cambiada = true;
    _pintarRevisionPresupuesto();
  } catch (e) { if (btn) btn.disabled = false; showToast(e.message || 'No se pudo cambiar la línea', 'error'); }
}

// Un renglón que no está en el pedido: se abre «Nueva línea» relleno con él.
// La línea nueva se llama como el renglón, así que la revisión la empareja sola.
function _revpresAnadirLinea(n) {
  const { idDocumento, pedidoId } = _revPresupuestoActual || {};
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  const it = doc?.Datos_Extraidos?.items?.[n];
  if (!it) return;
  closeModal('modal-revision-presupuesto');
  openModalNuevaLinea(pedidoId);
  setSourceLinea('libre', { reset: true });
  sv('linea-material-libre', it.material);
  _mostrarAvisoNoCat('linea', 'Se añadirá como material no catalogado.');
  sv('linea-material-unidades', it.unidad || '');
  sv('linea-cantidad', it.cantidad != null ? it.cantidad : '');
  sv('linea-precio', it.precio_unitario != null ? it.precio_unitario : '');
  sv('linea-obs', `No estaba en el pedido — viene en el presupuesto ${doc.Nombre_Archivo || ''}`.trim());
}

// «Es lo mismo» / «Está bien»: las cantidades cuadran aunque no lo parezca
// (1 caja de torniquete = 100 gomas). Solo para esta revisión: no cambia nada.
// Correcciones en la fila de la revisión del presupuesto (valen para esta
// revisión): el precio, y cuántas unidades trae cada envase aquí ('aqui') y
// la vez anterior ('antes'), para comparar por unidad suelta (las batas).
function _revpresPrecio(i, valor) {
  const clave = _revPresupuestoActual?.claves?.[i];
  if (clave == null) return;
  const v = parseFloat(valor);
  if (v > 0) _revPresupuestoActual.precios[clave] = v; else delete _revPresupuestoActual.precios[clave];
  _pintarRevisionPresupuesto();
}
// Precio de una línea en un grupo de líneas que comparten renglones (el
// importe se reparte entre ellas). Vale para esta revisión.
function _revpresPrecioLinea(idLinea, valor) {
  if (!_revPresupuestoActual) return;
  const v = parseFloat(valor);
  if (v > 0) _revPresupuestoActual.preciosLinea[idLinea] = v; else delete _revPresupuestoActual.preciosLinea[idLinea];
  _pintarRevisionPresupuesto();
}
async function _revpresEnvase(i, cual, valor) {
  const clave = _revPresupuestoActual?.claves?.[i];
  if (clave == null) return;
  const v = parseFloat(valor);
  if (cual === 'antes') {
    // La vez anterior es una compra ya registrada: se guarda en ella al momento.
    const { filas } = _gruposRevisionPresupuesto(_revPresupuestoActual.pedidoId, DATA.documentosProveedor.find(d => d.ID_Documento === _revPresupuestoActual.idDocumento)?.Datos_Extraidos);
    const idHist = filas.find(f => f.clave === clave)?.ref?.ref?.idHistorico;
    if (idHist) await guardarEnvaseCompra(idHist, v > 0 ? v : '');
  } else {
    // Esta oferta: se guarda en su compra al aprobar el presupuesto.
    const e = (_revPresupuestoActual.envases[clave] = _revPresupuestoActual.envases[clave] || {});
    if (v > 0) e[cual] = v; else delete e[cual];
  }
  _pintarRevisionPresupuesto();
}

// Cuánto traía cada envase en una compra registrada (historico_precio):
// información verificada que se guarda (Paloma, 2026-12-07).
async function guardarEnvaseCompra(idHistorico, valor) {
  try {
    const { historico } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'envase_historico', id_historico: idHistorico, unidades_por_envase: valor });
    const h = DATA.historicoPrecio.find(x => x.ID_Historico === idHistorico);
    if (h) h.Unidades_Por_Envase = historico?.unidades_por_envase != null ? Number(historico.unidades_por_envase) : null;
    showToast('Guardado en esa compra', 'success');
  } catch (e) { showToast(e.message || 'No se pudo guardar', 'error'); console.error(e); }
}

function _revpresEsLoMismo(i) {
  const clave = _revPresupuestoActual?.claves?.[i];
  if (clave == null) return;
  _revPresupuestoActual.mismas.add(clave);
  _pintarRevisionPresupuesto();
}

function cerrarRevisionPresupuesto() {
  closeModal('modal-revision-presupuesto');
  if (_revPresupuestoActual?.cambiada) { verDetallePedido(_revPresupuestoActual.pedidoId); renderContabilidad(); }
}

// Aprobar: los precios marcados pasan a sus líneas (y al histórico); el
// pedido pasa a «Presupuesto aprobado» si aún no lo estaba, con el número del
// presupuesto; y el documento queda marcado como aprobado.
async function aprobarPresupuesto() {
  const { idDocumento, pedidoId } = _revPresupuestoActual || {};
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  if (!p || !doc?.Datos_Extraidos) return;
  // TODOS los precios pasan a sus líneas y al histórico (Paloma, 2026-12-07).
  // Una fila por grupo de líneas del mismo material: el precio va a todas.
  // En un grupo de líneas que comparten renglones, cada una lleva el suyo (data-id).
  const lineasBody = [];
  document.querySelectorAll('#revpres-contenido .revpres-fila').forEach(tr => {
    // Y cuánto trae cada envase según el presupuesto revisado: a su compra.
    const envase = parseFloat(tr.dataset.envase);
    tr.querySelectorAll('.revpres-precio').forEach(inp => {
      const precio = parseFloat(inp.value);
      if (!(precio > 0)) return;
      const ids = inp.dataset.id ? [inp.dataset.id] : String(tr.dataset.ids || '').split(',').filter(Boolean);
      ids.forEach(id => lineasBody.push({ id_linea: id, precio_unitario: precio, ...(!inp.dataset.id && envase > 0 ? { unidades_por_envase: envase } : {}) }));
    });
  });
  const r = doc.Datos_Extraidos;
  const { lineaDe, filas, avisoUnidades } = _gruposRevisionPresupuesto(pedidoId, r);
  const avisos = [];
  const nFaltan = filas.filter(f => f.estado === 'falta').length;
  const nUnid = filas.filter(avisoUnidades).length;
  const nSobran = lineaDe.filter(x => !x.length).length;
  const nCaro = filas.filter(f => (f.porLinea ? f.porLinea.map(x => x.val?.nivel) : [f.val?.nivel]).includes('muy-caro')).length;
  const nDescuadre = filas.filter(f => f.descuadre).length;
  if (nDescuadre) avisos.push(`${nDescuadre} grupo(s) de líneas juntas cuyos precios no suman lo que dice el presupuesto`);
  if (nFaltan) avisos.push(`${nFaltan} artículo(s) del pedido no están en el presupuesto`);
  if (nSobran) avisos.push(`${nSobran} renglón(es) del presupuesto no son de ninguna línea`);
  const sinPrecio = [...document.querySelectorAll('#revpres-contenido .revpres-precio')].filter(inp => !(parseFloat(inp.value) > 0)).length;
  if (nUnid) avisos.push(`${nUnid} artículo(s) con otras cantidades o unidades`);
  if (sinPrecio) avisos.push(`${sinPrecio} artículo(s) se quedan SIN precio (no cuadra la cantidad y no has escrito el precio)`);
  if (nCaro) avisos.push(`${nCaro} precio(s) un 20 % o más por encima de la última vez`);
  const pasaEstado = ['Abierto', 'Presupuesto solicitado'].includes(p.Estado);
  const que = [lineasBody.length ? `pasar ${lineasBody.length} precio(s) a sus líneas y al histórico` : '', pasaEstado ? 'marcar el pedido como «Presupuesto aprobado»' : ''].filter(Boolean).join(' y ');
  if (!confirm(`${avisos.length ? `⚠ Quedan avisos:\n· ${avisos.join('\n· ')}\n\n` : ''}¿Aprobar el presupuesto${que ? ` y ${que}` : ''}?`)) return;
  showLoading('Aprobando el presupuesto...');
  try {
    if (lineasBody.length) await callEdgeFunction('gestionar-linea-pedido', { accion: 'actualizar_precio', pedido: pedidoId, proveedor: p.Proveedor || '', lineas: lineasBody });
    await callEdgeFunction('gestionar-pedido', { accion: 'marcar_presupuesto_aprobado', id_pedido: pedidoId, id_documento: idDocumento });
    if (pasaEstado) await callEdgeFunction('gestionar-pedido', { accion: 'actualizar_estado', id_pedido: pedidoId, estado: 'Presupuesto aprobado', ...(r.numero_presupuesto ? { numero_presupuesto: r.numero_presupuesto } : {}) });
    await loadAllData();
    closeModal('modal-revision-presupuesto');
    verDetallePedido(pedidoId);
    renderPedidos(); renderContabilidad();
    showToast(`Presupuesto aprobado${lineasBody.length ? `: ${lineasBody.length} precio(s) en sus líneas` : ''}`, 'success');
  } catch (e) { showToast(e.message || 'No se pudo aprobar el presupuesto', 'error'); console.error(e); }
  hideLoading();
}
