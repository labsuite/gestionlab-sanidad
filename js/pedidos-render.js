// ============================================================
// SOLICITUDES — RENDER Y LÓGICA
// ============================================================
let _mostrarSolicitudesArchivadas = false;
let _mostrarSnoozed = false;

// Snooze de solicitudes (col K de Solicitudes — compartido entre dispositivos)
// Una solicitud Pendiente con fecha de necesidad lejana se oculta sola hasta
// _DIAS_AVISO_NECESARIO días antes de esa fecha, sin que nadie pulse 🕐: si se
// queda a la vista meses, se acaba ignorando y se olvida. Un Snooze_Hasta
// explícito manda siempre (por eso «Mostrar ya» guarda hoy, no lo vacía).
const _DIAS_AVISO_NECESARIO = 30;
function _fechaNecesariaSolicitud(s) {
  return (s.Motivo || '').match(/Necesario:\s*(\d{4}-\d{2}-\d{2})/)?.[1] || '';
}
function _snoozeAutomatico(s) {
  if (s.Snooze_Hasta || s.Estado !== 'Pendiente') return '';
  const nec = _fechaNecesariaSolicitud(s);
  if (!nec) return '';
  const d = new Date(nec + 'T12:00:00');
  d.setDate(d.getDate() - _DIAS_AVISO_NECESARIO);
  return d.toISOString().split('T')[0];
}
function _getSnoozes() {
  const map = {};
  DATA.solicitudes.forEach(s => {
    const hasta = s.Snooze_Hasta || _snoozeAutomatico(s);
    if (hasta) map[s.ID_Solicitud] = hasta;
  });
  return map;
}
// Solicitudes Pendientes que no están ocultas (🕐 o por fecha de necesidad lejana).
// Una sola regla para el aviso del panel principal y los dos badges del menú: si
// se ocultó, no se avisa de ella hasta la fecha.
function solicitudesPendientesVisibles() {
  const hoy = new Date().toISOString().split('T')[0];
  const snoozes = _getSnoozes();
  return DATA.solicitudes.filter(s => s.Estado === 'Pendiente' && !(snoozes[s.ID_Solicitud] && snoozes[s.ID_Solicitud] > hoy));
}
// Tras cambiar una solicitud: el panel principal y los badges también cuentan.
function _refrescarAvisosSolicitudes() {
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof updateBadges === 'function') updateBadges();
}
async function aplicarSnooze(solId) {
  const input = document.getElementById('snooze-date-' + solId);
  const fecha = input?.value;
  if (!fecha) { showToast('Indica una fecha', 'error'); return; }
  const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!sol) return;
  const anterior = sol.Snooze_Hasta;
  sol.Snooze_Hasta = fecha;
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-solicitud', { accion: 'snooze', id_solicitud: solId, fecha });
    renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { sol.Snooze_Hasta = anterior; showToast('Error guardando', 'error'); console.error(e); }
  hideLoading();
}
async function cancelarSnooze(solId) {
  const sol = DATA.solicitudes.find(s => s.ID_Solicitud === solId);
  if (!sol) return;
  const anterior = sol.Snooze_Hasta;
  // Se guarda la fecha de hoy en vez de vaciarla: vacía, el ocultado automático
  // por fecha de necesidad la volvería a esconder.
  const hoy = new Date().toISOString().split('T')[0];
  sol.Snooze_Hasta = hoy;
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-solicitud', { accion: 'snooze', id_solicitud: solId, fecha: hoy });
    renderSolicitudes(); _refrescarAvisosSolicitudes();
  } catch(e) { sol.Snooze_Hasta = anterior; showToast('Error guardando', 'error'); console.error(e); }
  hideLoading();
}
function toggleSnoozeInput(solId) {
  const el = document.getElementById('snooze-panel-' + solId);
  if (el) el.style.display = el.style.display === 'none' ? 'flex' : 'none';
}
function toggleMostrarSnoozed() {
  _mostrarSnoozed = !_mostrarSnoozed;
  renderSolicitudes();
}

// Badge de estados
const _estadoBadge = {
  'Pendiente':              'badge-orange',
  'Añadida a pedido':       'badge-blue',
  'En espera de recepción': 'badge-blue',
  'Recibido':               'badge-green',
  'Comprado aparte':        'badge-green',
  'Rechazado':              'badge-red',
  'Cancelado':              'badge-gray'
};
const _urgenciaBadge = { 'Urgente': 'badge-red', 'Normal': 'badge-gray' };

// extraAttrs: atributos extra para el tag <div> (data-sec, style, etc.)
// snoozeHasta: ISO date string si está en snooze activo, null si no
function _renderFilaSolicitud(s, rol, extraAttrs, snoozeHasta) {
  const puedeGestionar = rol === 'Administrador' || rol === 'Gestor';
  const esProfesor = rol === 'Profesor' || rol === 'Alumno';
  const urgencia = s.Urgencia || ((s.Observaciones||'').includes('⚠️ URGENTE') ? 'Urgente' : 'Normal');
  const mejorProv = typeof getMejorProveedorPrecio === 'function' ? getMejorProveedorPrecio(s.Material) : null;
  const hintProv = mejorProv && puedeGestionar
    ? `<div class="sol-card-hint">💡 <strong style="color:var(--accent)">${mejorProv.proveedor}</strong> · ${fmtPrecioUnit(mejorProv.media)} € sin IVA</div>`
    : '';
  const mostrarVerPedido = !esProfesor && s.Lista_Pedido && !['Pendiente','Rechazado'].includes(s.Estado);
  const puedeEditarProfesor = esProfesor && s.Estado === 'Pendiente';
  const puedeEditarGestor   = puedeGestionar && s.Estado === 'Pendiente';
  const puedeEditar = puedeEditarProfesor || puedeEditarGestor;

  const fechaNecesariaRaw = _fechaNecesariaSolicitud(s);
  const fechaNecesaria = fechaNecesariaRaw
    ? `<span class="sol-card-necesario"> · 📅 ${formatDate(fechaNecesariaRaw)}</span>`
    : '';
  const prov = s.Proveedor_Requerido ? ` · ${s.Proveedor_Requerido}` : '';

  const estadosActivos = ['Pendiente', 'Añadida a pedido', 'En espera de recepción'];
  const puedeSnooze = estadosActivos.includes(s.Estado);
  const hoy = new Date().toISOString().split('T')[0];

  const btnSnooze = puedeSnooze
    ? `<button class="icon-btn" style="${snoozeHasta ? 'color:var(--accent2)' : ''}" title="${snoozeHasta ? 'Oculta hasta ' + formatDate(snoozeHasta) : 'Ocultar hasta una fecha'}" onclick="toggleSnoozeInput('${s.ID_Solicitud}')">🕐</button>`
    : '';

  let snoozePanel = '';
  if (puedeSnooze) {
    if (snoozeHasta) {
      snoozePanel = `<div class="sol-card-snooze" id="snooze-panel-${s.ID_Solicitud}" style="display:flex">
        <span>😴 Oculta hasta ${formatDate(snoozeHasta)}${!s.Snooze_Hasta ? ` · un mes antes de la fecha prevista` : ''}</span>
        <input type="date" id="snooze-date-${s.ID_Solicitud}" min="${hoy}" value="${snoozeHasta}">
        <button class="btn btn-secondary" style="padding:2px 8px;font-size:11px" onclick="aplicarSnooze('${s.ID_Solicitud}')">Cambiar</button>
        <button class="btn btn-secondary" style="padding:2px 8px;font-size:11px" onclick="cancelarSnooze('${s.ID_Solicitud}')">Mostrar ya</button>
      </div>`;
    } else {
      snoozePanel = `<div class="sol-card-snooze" id="snooze-panel-${s.ID_Solicitud}" style="display:none">
        <span style="white-space:nowrap">Ocultar hasta:</span>
        <input type="date" id="snooze-date-${s.ID_Solicitud}" min="${hoy}" value="${fechaNecesariaRaw || ''}">
        <button class="btn btn-secondary" style="padding:2px 8px;font-size:11px" onclick="aplicarSnooze('${s.ID_Solicitud}')">Confirmar</button>
        <button class="btn btn-secondary" style="padding:2px 8px;font-size:11px" onclick="toggleSnoozeInput('${s.ID_Solicitud}')">Cancelar</button>
      </div>`;
    }
  }

  const cardClass = `sol-card${snoozeHasta ? ' sol-card-snoozed' : ''}`;
  const open = extraAttrs ? ` ${extraAttrs}` : '';
  return `<div class="${cardClass}"${open}>
    <div class="sol-card-left">
      <div class="sol-card-material">
        ${s.Material}
        <span class="sol-card-qty">${s.Cantidad_Solicitada}</span>
        ${s.Tipo === 'Servicio' ? `<span class="badge badge-blue" style="font-size:10px">🔧 Servicio</span>` : s.Tipo === 'No fungible' ? `<span class="badge badge-purple" style="font-size:10px">🧰 No fungible</span>` : ''}
        ${urgencia === 'Urgente' ? `<span class="badge badge-red" style="font-size:10px">⚠️ Urgente</span>` : ''}
      </div>
      <div class="sol-card-meta">
        <span style="color:var(--text-muted);font-size:10px">${s.ID_Solicitud}</span>
        <span>·</span>
        <span>${s.Solicitante}</span>
        <span>·</span>
        <span>${formatDate(s.Fecha)}</span>
        ${prov ? `<span>${prov}</span>` : ''}
        ${fechaNecesaria}
      </div>
      ${s.Solicitante === SOLICITANTE_STOCK_AUTO && s.Motivo ? `<div class="sol-card-hint">📉 ${_escAttr(s.Motivo)}</div>` : ''}
      ${hintProv}
      ${s.Estado === 'Comprado aparte' ? _infoCompraAparte(s) : ''}
    </div>
    <div class="sol-card-right">
      <span class="badge ${_estadoBadge[s.Estado] || 'badge-gray'}">${s.Estado || 'Pendiente'}</span>
      <div class="row-actions">
        ${puedeGestionar && s.Estado === 'Pendiente' ? `<button class="icon-btn" title="Añadir a pedido" onclick="solicitudAPedido('${s.ID_Solicitud}')">🛒</button>` : ''}
        ${puedeGestionar && s.Estado === 'Pendiente' && s.Solicitante === SOLICITANTE_STOCK_AUTO ? `<button class="icon-btn" title="Ya está pedido por otra vía: no volverá a salir hasta que entre stock" onclick="marcarSolicitudYaPedida('${s.ID_Solicitud}')">📦</button>` : ''}
        ${mostrarVerPedido ? `<button class="icon-btn" title="Ver pedido" onclick="verDetallePedido('${s.Lista_Pedido}')">📋</button>` : ''}
        ${puedeGestionar && s.Estado === 'Pendiente' ? `<button class="icon-btn" title="Comprado aparte (sin pedido)" onclick="openModalCompraAparte('${s.ID_Solicitud}')">🛍️</button>` : ''}
        ${puedeGestionar && s.Estado === 'Pendiente' ? `<button class="icon-btn" title="Rechazar" onclick="rechazarSolicitud('${s.ID_Solicitud}')">✕</button>` : ''}
        ${puedeEditar ? `<button class="icon-btn" title="Editar solicitud" onclick="openModalEditarSolicitud('${s.ID_Solicitud}')">✏️</button>` : ''}
        ${puedeEditarProfesor ? `<button class="icon-btn" title="Cancelar solicitud" onclick="cancelarSolicitud('${s.ID_Solicitud}')">🗑️</button>` : ''}
        ${btnSnooze}
      </div>
    </div>
    ${snoozePanel}
  </div>`;
}

// Línea de la tarjeta de una solicitud comprada por cuenta propia: cuándo,
// cuánto costó y la nota que se dejó (dónde, quién lo adelantó…).
function _infoCompraAparte(s) {
  const partes = [];
  if (s.Compra_Fecha) partes.push(formatDate(s.Compra_Fecha));
  if (s.Compra_Importe) partes.push((parseFloat(s.Compra_Importe) || 0).toFixed(2).replace('.', ',') + ' €');
  if (s.Compra_Nota) partes.push(_escAttr(s.Compra_Nota));
  return `<div class="sol-card-hint">🛍️ Comprado aparte${partes.length ? ' · ' + partes.join(' · ') : ''}</div>`;
}

const _seccionesColapsadas = new Set(['recibido', 'comprado-aparte', 'rechazado', 'cancelado']);

function toggleSeccionSolicitud(key) {
  const rows = document.querySelectorAll('[data-sec="' + key + '"]');
  const arrow = document.getElementById('sol-arrow-' + key);
  if (_seccionesColapsadas.has(key)) {
    _seccionesColapsadas.delete(key);
    rows.forEach(r => r.style.display = '');
    if (arrow) arrow.textContent = '▾';
  } else {
    _seccionesColapsadas.add(key);
    rows.forEach(r => r.style.display = 'none');
    if (arrow) arrow.textContent = '▸';
  }
}

function renderSolicitudes(filtroEstado = '') {
  const tbody = document.getElementById('tabla-solicitudes');
  if (!tbody) return;
  const rol = getUserRole();
  const esProfesor = rol === 'Profesor' || rol === 'Alumno';
  let items = DATA.solicitudes;
  if (esProfesor) {
    const miNombre = getEffectiveUser().name || '';
    items = items.filter(s => s.Solicitante === miNombre);
  }
  // Filtrar: solo año actual y anterior
  const _anioActual = new Date().getFullYear();
  items = items.filter(s => {
    const anio = s.Fecha ? new Date(s.Fecha).getFullYear() : _anioActual;
    return anio >= _anioActual - 1;
  });

  if (filtroEstado) items = items.filter(s => s.Estado === filtroEstado);

  const snoozes = _getSnoozes();
  const hoy = new Date().toISOString().split('T')[0];
  const snoozedItems = items.filter(s => snoozes[s.ID_Solicitud] && snoozes[s.ID_Solicitud] > hoy);
  if (!_mostrarSnoozed) items = items.filter(s => !snoozes[s.ID_Solicitud] || snoozes[s.ID_Solicitud] <= hoy);

  const toggleContainer = document.getElementById('solicitudes-toggle-container');
  if (toggleContainer) {
    toggleContainer.innerHTML = '';
    if (snoozedItems.length) {
      const earliest = snoozedItems.map(s => snoozes[s.ID_Solicitud]).sort()[0];
      toggleContainer.innerHTML = `<div style="display:flex;justify-content:flex-end;padding-bottom:4px">
        <button class="btn btn-secondary" style="padding:1px 8px;font-size:11px;opacity:0.55;border-color:var(--border)" onclick="toggleMostrarSnoozed()" title="${snoozedItems.length} solicitud${snoozedItems.length > 1 ? 'es' : ''} pospuesta${snoozedItems.length > 1 ? 's' : ''} · próxima: ${formatDate(earliest)}">💤 ${snoozedItems.length}${_mostrarSnoozed ? ' · ocultar' : ''}</button>
      </div>`;
    }
  }

  const ORDEN  = ['Pendiente', 'Añadida a pedido', 'En espera de recepción', 'Recibido', 'Comprado aparte', 'Rechazado', 'Cancelado'];
  const ICONOS = { 'Pendiente': '⏳', 'Añadida a pedido': '🛒', 'En espera de recepción': '🔄', 'Recibido': '✅', 'Comprado aparte': '🛍️', 'Rechazado': '❌', 'Cancelado': '🚫' };
  // key: solo alfanumérico y guión, sin tildes ni espacios
  const toKey = str => str.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();

  let html = '';
  let hayAlgo = false;
  for (const estado of ORDEN) {
    const grupo = [...items.filter(s => s.Estado === estado)]
      .sort((a, b) => new Date(b.Fecha) - new Date(a.Fecha));
    if (!grupo.length) continue;
    hayAlgo = true;
    const key = toKey(estado);
    const collapsed = _seccionesColapsadas.has(key);
    html += `<div class="sol-sec-header" onclick="toggleSeccionSolicitud('${key}')">
      <span>${ICONOS[estado] || '📋'} ${estado} · ${grupo.length}</span>
      <span id="sol-arrow-${key}">${collapsed ? '▸' : '▾'}</span>
    </div>`;
    html += grupo.map(s => {
      const attrs = `data-sec="${key}"${collapsed ? ' style="display:none"' : ''}`;
      const snoozeHasta = snoozes[s.ID_Solicitud] && snoozes[s.ID_Solicitud] > hoy ? snoozes[s.ID_Solicitud] : null;
      return _renderFilaSolicitud(s, rol, attrs, snoozeHasta);
    }).join('');
  }

  tbody.innerHTML = hayAlgo
    ? html
    : `<div style="padding:32px 16px"><div class="empty-state"><div class="empty-state-icon">📋</div><div class="empty-state-title">Sin solicitudes</div></div></div>`;
  _actualizarBadgeSolicitudes();
  _notificarCambiosSolicitudes();
}

function filtrarSolicitudesEstado(val) { renderSolicitudes(val || ''); }

function _nCambiosSolicitudProfesor() {
  const usuario = getEffectiveUser().email || getEffectiveUser().name || '';
  if (!usuario) return 0;
  const guardados = JSON.parse(localStorage.getItem('glab_sol_estados_' + usuario) || 'null');
  if (!guardados) return 0;
  const miNombre = getEffectiveUser().name || '';
  return DATA.solicitudes.filter(s =>
    s.Solicitante === miNombre &&
    guardados[s.ID_Solicitud] !== undefined &&
    guardados[s.ID_Solicitud] !== s.Estado
  ).length;
}

function _actualizarBadgeSolicitudes() {
  const badge = document.getElementById('badge-solicitudes');
  if (!badge) return;
  const rol = getUserRole();
  if (rol === 'Profesor' || rol === 'Alumno') {
    const n = _nCambiosSolicitudProfesor();
    badge.textContent = n;
    badge.style.display = n > 0 ? '' : 'none';
  } else {
    const pendientes = solicitudesPendientesVisibles().length;
    badge.textContent = pendientes;
    badge.style.display = pendientes > 0 ? '' : 'none';
  }
}

function _notificarCambiosSolicitudes() {
  const rol = getUserRole();
  if (rol !== 'Profesor' && rol !== 'Alumno') return;
  const usuario = getEffectiveUser().email || getEffectiveUser().name || '';
  if (!usuario) return;
  const storageKey = 'glab_sol_estados_' + usuario;
  const guardados = JSON.parse(localStorage.getItem(storageKey) || 'null');
  const miNombre = getEffectiveUser().name || '';
  const misSols = DATA.solicitudes.filter(s => s.Solicitante === miNombre);
  if (!guardados) {
    const estado = {};
    misSols.forEach(s => { estado[s.ID_Solicitud] = s.Estado; });
    localStorage.setItem(storageKey, JSON.stringify(estado));
    return;
  }
  const cambios = misSols.filter(s =>
    guardados[s.ID_Solicitud] !== undefined && guardados[s.ID_Solicitud] !== s.Estado
  );
  const tbody = document.getElementById('tabla-solicitudes');
  const bannerExistente = document.getElementById('banner-cambios-solicitudes');
  if (bannerExistente) bannerExistente.remove();
  if (!cambios.length || !tbody) return;
  const detalles = cambios.slice(0, 4).map(s =>
    `<strong>${s.Material}</strong>: ${guardados[s.ID_Solicitud]} → ${s.Estado}`
  ).join(' · ');
  const masTexto = cambios.length > 4 ? ` · y ${cambios.length - 4} más` : '';
  const banner = document.createElement('div');
  banner.id = 'banner-cambios-solicitudes';
  banner.style.cssText = 'margin-bottom:12px;padding:12px 16px;background:var(--accent-light,#e8f0fe);border-radius:var(--radius,6px);border-left:3px solid var(--accent,#4f46e5);font-size:13px;display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap';
  banner.innerHTML = `<div style="flex:1"><strong style="color:var(--accent,#4f46e5)">${cambios.length} solicitud${cambios.length > 1 ? 'es' : ''} actualizada${cambios.length > 1 ? 's' : ''}:</strong><span style="color:var(--text-soft);margin-left:6px">${detalles}${masTexto}</span></div><button class="btn btn-sm btn-secondary" onclick="_marcarCambiosSolicitudesVisto()">Entendido</button>`;
  if (tbody) tbody.parentElement.insertBefore(banner, tbody);
}

function _marcarCambiosSolicitudesVisto() {
  const usuario = getEffectiveUser().email || getEffectiveUser().name || '';
  if (!usuario) return;
  const miNombre = getEffectiveUser().name || '';
  const estado = {};
  DATA.solicitudes.filter(s => s.Solicitante === miNombre).forEach(s => { estado[s.ID_Solicitud] = s.Estado; });
  localStorage.setItem('glab_sol_estados_' + usuario, JSON.stringify(estado));
  const banner = document.getElementById('banner-cambios-solicitudes');
  if (banner) banner.remove();
  _actualizarBadgeSolicitudes();
}
// ============================================================
// PEDIDOS — RENDER
// ============================================================
const SECUENCIA_ESTADOS = ['Abierto','Presupuesto solicitado','Presupuesto aprobado','Recepción parcial','Recepción completa'];

function estadoPedidoClass(estado) {
  return {'Abierto':'estado-abierto','Presupuesto solicitado':'estado-presupuesto','Presupuesto aprobado':'estado-aprobado','Recepción parcial':'estado-recepcion','Recepción completa':'estado-completo'}[estado] || 'estado-abierto';
}

// Facturas que el proveedor ha subido por el link público y todavía nadie ha
// pasado por el lector de IA (`Extraido_En` vacío), en pedidos no archivados.
// Único sitio donde se define el criterio: lo usan el banner del dashboard
// (renderDashboard) y el badge del menú (updateBadges), que deben coincidir.
function facturasProveedorSinLeer() {
  // Sin IA en la instalación no hay lector: no se avisa de lo que no se puede hacer.
  if (!iaActivada()) return [];
  return DATA.documentosProveedor.filter(d => !d.Extraido_En && !esPresupuestoDoc(d) && !esDocSustituido(d) &&
    DATA.pedidos.some(p => p.ID_Pedido === d.Pedido && p.Estado !== 'Archivado'));
}

let _mostrarArchivados = false;
const _pedidosAnioColapsados = new Set();
function _togglePedidosAnio(key) {
  const el = document.getElementById(key);
  const arrow = document.getElementById('arr-' + key);
  if (_pedidosAnioColapsados.has(key)) {
    _pedidosAnioColapsados.delete(key);
    if (el) el.style.display = '';
    if (arrow) arrow.textContent = '▾';
  } else {
    _pedidosAnioColapsados.add(key);
    if (el) el.style.display = 'none';
    if (arrow) arrow.textContent = '▸';
  }
}

function renderPedidos(filtroEstado = '') {
  const cont = document.getElementById('pedidos-lista');
  if (!cont) return;
  const archivados = DATA.pedidos.filter(p => p.Estado === 'Archivado');
  const activos    = DATA.pedidos.filter(p => p.Estado !== 'Archivado');
  const base = _mostrarArchivados ? archivados : activos;
  let filtrados = filtroEstado ? base.filter(p => p.Estado === filtroEstado) : base;
  filtrados = [...filtrados].sort((a,b) => new Date(b.Fecha_Creacion) - new Date(a.Fecha_Creacion));
  const toggleHtml = archivados.length > 0 ? `<div style="margin-bottom:12px"><button class="btn btn-secondary" onclick="_mostrarArchivados=!_mostrarArchivados;renderPedidos()">${_mostrarArchivados ? '← Ver pedidos activos' : '📦 Ver archivo (' + archivados.length + ')'}</button></div>` : '';
  if (!filtrados.length) {
    cont.innerHTML = toggleHtml + `<div class="empty-state"><div class="empty-state-icon">🛒</div><div class="empty-state-title">${_mostrarArchivados ? 'Sin pedidos archivados' : 'Sin listas de pedido'}</div><div class="empty-state-text">${_mostrarArchivados ? '' : 'Crea la primera lista con el botón superior'}</div></div>`;
    return;
  }
  // Helper card
  const _card = p => {
    const lineas    = DATA.lineasPedido.filter(l => l.Pedido === p.ID_Pedido);
    const recibidas = lineas.filter(l => l.Estado_Linea === 'Recibido').length;
    const facturaSubida = facturasProveedorDe(p.ID_Pedido).length > 0;
    const docTitulos = [p.Doc_Hoja_Generada==='TRUE'?'📄 Hoja de pedido generada':'', p.Doc_Enviada_Jefatura==='TRUE'?'📬 Enviada a jefatura':'', facturaSubida?'📎 Factura subida':''].filter(Boolean);
    const docBadges = docTitulos.length ? `<span style="font-size:14px" title="${docTitulos.join(' · ')}">${docTitulos.map(t => t.slice(0, t.indexOf(' '))).join(' ')}</span>` : '';
    return `<div class="pedido-card" onclick="verDetallePedido('${p.ID_Pedido}')">
      <div class="pedido-card-header">
        <div><div class="pedido-card-title">${p.Nombre_Lista}</div><div class="pedido-card-meta">${p.Proveedor||'Sin proveedor asignado'} · Creado ${formatDate(p.Fecha_Creacion)}</div></div>
        <div style="display:flex;gap:8px;align-items:center" onclick="event.stopPropagation()">
          ${lineas.some(l => l.Tipo_Linea !== 'Material') ? `<span class="badge badge-blue" style="font-size:10px" title="Lleva algún equipo o servicio">🔧 Equipo/servicio</span>` : ''}
          ${docBadges}
          <span class="estado-pedido ${estadoPedidoClass(p.Estado)}">${p.Estado}</span>
          ${!['Archivado','Recepción parcial','Recepción completa'].includes(p.Estado) ? `<button class="icon-btn" title="Cambiar estado" onclick="openModalEstadoPedido('${p.ID_Pedido}')">🔄</button>` : ''}
        </div>
      </div>
      <div class="pedido-card-stats">
        <div class="pedido-stat"><strong>${lineas.length}</strong> líneas</div>
        <div class="pedido-stat"><strong>${recibidas}</strong> recibidas</div>
        ${p.Numero_Factura ? `<div class="pedido-stat">Factura <strong>${p.Numero_Factura}</strong></div>` : ''}
        ${(() => { const coste = lineas.reduce((sum,l) => sum + (parseFloat(l.Precio_Unitario)||0)*(parseFloat(l.Cantidad_Pedida)||0), parseFloat(p.Gasto_Extra_Importe)||0); return coste > 0 ? `<div class="pedido-stat">Total <strong>${coste.toFixed(2)} €</strong></div>` : ''; })()}
      </div>
    </div>`;
  };

  if (_mostrarArchivados && !filtroEstado) {
    // Agrupar archivados por año
    const _porAnio = {};
    filtrados.forEach(p => {
      const anio = p.Fecha_Creacion ? new Date(p.Fecha_Creacion).getFullYear() : 'Sin fecha';
      if (!_porAnio[anio]) _porAnio[anio] = [];
      _porAnio[anio].push(p);
    });
    const aniosOrden = Object.keys(_porAnio).sort((a, b) => b - a);
    let archivoHtml = toggleHtml;
    for (const anio of aniosOrden) {
      const key = 'ped-anio-' + anio;
      const col = _pedidosAnioColapsados.has(key);
      archivoHtml += `<div style="margin-bottom:8px">
        <div onclick="_togglePedidosAnio('${key}')" style="cursor:pointer;padding:8px 14px;background:var(--bg-soft,#f5f5f3);border-radius:var(--radius,6px);display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;user-select:none">
          <span>📅 ${anio} · ${_porAnio[anio].length} pedido${_porAnio[anio].length > 1 ? 's' : ''}</span>
          <span id="arr-${key}" style="font-size:14px">${col ? '▸' : '▾'}</span>
        </div>
        <div id="${key}" style="${col ? 'display:none' : ''}">
          ${_porAnio[anio].map(_card).join('')}
        </div>
      </div>`;
    }
    cont.innerHTML = archivoHtml;
  } else {
    cont.innerHTML = toggleHtml + filtrados.map(_card).join('');
  }
}
function filtrarPedidosEstado(v) { renderPedidos(v); }

// Material catalogado de una línea: por ID_Material si lo tiene, y solo si no,
// por nombre. Buscar solo por nombre fallaba en cuanto el texto de la línea se
// separaba del catálogo por una coma ("Puntas micropipeta 5000uL" frente a
// "Puntas micropipeta, 5000uL"), y con él se perdía la unidad del material.
function _materialDeLinea(l) {
  if (l.ID_Material) {
    const porId = DATA.material.find(m => m.ID_Material === l.ID_Material);
    if (porId) return porId;
  }
  return DATA.material.find(m => m.Nombre === l.Material || l.Material.startsWith(m.Nombre))
    || materialPorClaveNombre(l.Material);
}

// ── Mismo material escrito de otra forma (2026-12-01) ────────────────────────
// «Puntas de micropipeta, 1000 uL» y «Puntas micropipeta, 1000uL» son lo mismo,
// pero la comparación exacta no lo veía y «Recibir albarán» las daba por «no
// están en el catálogo». La clave ignora mayúsculas, tildes, µ/u, signos,
// espacios y palabras vacías. Solo vale si UN material tiene esa clave: si hay
// dos (duplicados en el catálogo), no se adivina. Espejo en el servidor:
// claveNombreMaterial() en supabase/functions/_shared/material.ts — misma lista.
const _PALABRAS_VACIAS_MAT = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'y', 'en']);
function _palabrasNombreMaterial(s) {
  return String(s || '').toLowerCase().replace(/[µμ]/g, 'u').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter(w => w && !_PALABRAS_VACIAS_MAT.has(w));
}
function claveNombreMaterial(s) { return _palabrasNombreMaterial(s).join(''); }
function materialPorClaveNombre(nombre) {
  const k = claveNombreMaterial(nombre);
  if (!k) return null;
  const iguales = DATA.material.filter(m => claveNombreMaterial(m.Nombre) === k);
  return iguales.length === 1 ? iguales[0] : null;
}
// Materiales del catálogo que se parecen (comparten la mitad o más de las palabras,
// sin plurales). Para proponer «¿es este?», nunca para enlazar solo.
function sugerenciasMaterialPorNombre(nombre, n = 3) {
  const raiz = w => w.length > 3 ? w.replace(/(es|s)$/, '') : w;
  const toks = s => new Set(_palabrasNombreMaterial(s).filter(w => w.length > 1).map(raiz));
  const tl = toks(nombre);
  if (!tl.size) return [];
  return DATA.material.map(m => {
    const tm = toks(m.Nombre);
    let c = 0; tl.forEach(t => { if (tm.has(t)) c++; });
    return { m, s: c / tl.size };
  }).filter(x => x.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.m);
}

// Unidad de una línea: la elegida al pedirla (si el material tenía varios
// tipos), si no la del catálogo de material, si no la solicitud vinculada
function _unidadLineaPedido(l) {
  if (l.Unidad) return l.Unidad;
  const mat = _materialDeLinea(l);
  if (mat?.Unidad) return mat.Unidad;
  const solIdM = (l.Observaciones || '').match(/Desde solicitud (SOL\S+)/);
  if (solIdM) {
    const solVinc = DATA.solicitudes.find(s => s.ID_Solicitud === solIdM[1]);
    const uMatch = (solVinc?.Observaciones || '').match(/\[Unidad:\s*([^\]]+)\]/);
    if (uMatch) return uMatch[1].trim();
  }
  return '';
}

// modo 'pendientes' = solo las líneas metidas después de pedir el presupuesto
// (esas hay que solicitarlas aparte); si no, las que ya iban en el presupuesto
// solicitado, que es el email de siempre.
function generarTextoEmailPedido(pedidoId, modo) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return '';
  const soloPendientes = modo === 'pendientes';
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId && (l.Presupuesto_Pendiente === 'Sí') === soloPendientes);
  const prov = DATA.proveedores.find(x => x.Nombre_Proveedor === p.Proveedor);
  // Nos tuteamos con las comerciales: solo el nombre de pila, sin apellido.
  // Y saludo a la española: coma vocativa y punto al final, no coma.
  const nombrePila = (prov?.Persona_Contacto || '').trim().split(/\s+/)[0];
  const saludo = nombrePila ? `Hola, ${nombrePila}.` : 'Buenos días.';
  const cuerpoLineas = lineas.map(l => {
    const unidad = _unidadLineaPedido(l);
    return `- ${l.Material}: ${l.Cantidad_Pedida}${unidad ? ' ' + unidad : ''}`;
  }).join('\n');
  // Ampliar un pedido con el presupuesto ya aprobado es casi pedir un favor
  // (2026-12-01): el texto lo reconoce, asume que les complica la gestión y
  // deja que la casa comercial decida cómo tramitarlo, sin dar nada por hecho.
  const yaAprobado = soloPendientes && ['Presupuesto aprobado', 'Recepción parcial'].includes(p.Estado);
  const refPresupuesto = p.Numero_Presupuesto ? ` (presupuesto ${p.Numero_Presupuesto})` : '';
  let intro, cierre;
  if (yaAprobado) {
    intro = `Sé que el pedido${refPresupuesto} ya tiene el presupuesto aprobado y está en marcha, así que esto es más un favor que otra cosa. ` +
      'Nos han surgido unos artículos más y he pensado que quizá podríais sumarlos a ese mismo pedido:';
    cierre = 'Soy consciente de que a estas alturas puede complicaros la gestión. Si no encaja, o si es mejor tramitarlo aparte ' +
      '(con su propio presupuesto, otro envío o un plazo distinto), avisadme sin ningún problema y lo hacemos como mejor os venga. ' +
      'Y si podéis incluirlos, nos haríais un gran favor.';
  } else if (soloPendientes) {
    intro = 'Os escribo para ampliar el pedido que ya os había solicitado (CIFP Manuel Antonio, departamento de Sanidade) con estos artículos adicionales:';
    cierre = 'Quedo a la espera de presupuesto/confirmación de estos artículos, que podéis sumar al pedido anterior.';
  } else {
    intro = 'Os escribo para solicitar el siguiente pedido para el CIFP Manuel Antonio (departamento de Sanidade):';
    cierre = 'Quedo a la espera de presupuesto/confirmación.';
  }
  return `${saludo}\n\n${intro}\n\n${cuerpoLineas}\n\n${cierre}\n\nMuchas gracias.`;
}

function abrirModalEmailPedido(pedidoId, modo) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  sv('email-ped-id', pedidoId);
  const prov = DATA.proveedores.find(x => x.Nombre_Proveedor === p.Proveedor);
  const email = (prov?.Email_Contacto || '').trim();
  document.getElementById('email-ped-para').textContent = email || 'Sin correo — añádelo en la ficha de la casa comercial';
  document.getElementById('email-ped-para').style.color = email ? '' : 'var(--text-muted)';
  document.getElementById('email-ped-copiar-para').style.display = email ? '' : 'none';
  document.getElementById('email-ped-texto').value = generarTextoEmailPedido(pedidoId, modo);
  document.getElementById('email-ped-asunto').textContent =
    `${p.Nombre_Lista}${modo === 'pendientes' ? ' (ampliación)' : ''} — CIFP Manuel Antonio, departamento de Sanidade`;
  openModal('modal-email-pedido');
}

async function _copiarAlPortapapeles(texto, aviso) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = texto;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  showToast(aviso, 'success');
}

function copiarTextoEmailPedido() {
  _copiarAlPortapapeles(document.getElementById('email-ped-texto').value, 'Texto copiado al portapapeles');
}

function copiarCampoEmailPedido(id, aviso) {
  _copiarAlPortapapeles(document.getElementById(id).textContent, aviso);
}

async function abrirModalLinkProveedor(pedidoId) {
  showLoading('Generando link...');
  try {
    const { token } = await callEdgeFunction('gestionar-pedido', { accion: 'generar_link_publico', id_pedido: pedidoId });
    const url = new URL('subir-factura.html', location.href);
    url.search = `?pedido=${encodeURIComponent(pedidoId)}&token=${encodeURIComponent(token)}`;
    document.getElementById('link-prov-url').value = url.href;
    openModal('modal-link-proveedor');
  } catch(e) { showToast('Error generando el link: ' + e.message, 'error'); console.error(e); }
  hideLoading();
}

async function copiarLinkProveedor() {
  const input = document.getElementById('link-prov-url');
  try {
    await navigator.clipboard.writeText(input.value);
  } catch (e) {
    input.select();
    document.execCommand('copy');
  }
  showToast('Link copiado al portapapeles', 'success');
}

// ── Revisión de lo leído por la IA en un documento del proveedor ──────
// Escribe dos cosas: el texto de la factura de cada línea para la hoja de
// pedido (conceptos_factura, ver _celdaConceptoFactura) y precio_unitario, en lote, vía
// la misma acción actualizar_precio que ya usa el botón 💶 Precios
// (js/contabilidad.js) — nunca cantidad_recibida (eso exige comprobar
// físicamente lo que ha llegado, no lo que diga una factura) ni
// cantidad_pedida (eso es lo que se decidió pedir, no lo que facture el
// proveedor). Cada línea tiene un checkbox (desmarcado y deshabilitado si
// no se detectó precio) y el precio en un campo editable por si la lectura
// viene casi bien pero hay que corregir un dígito — lo que no esté bien
// simplemente se desmarca y no se aplica. Nunca crea líneas de pedido
// nuevas: lo que no encaja con ninguna línea existente se muestra aparte,
// solo a título informativo.
let _revExtraccionActual = null;

// Cómo llama la factura a esta línea. Si no coincide con el nombre con que se
// pidió, se ofrece guardarlo para la hoja de pedido (lineas_pedido.conceptos_factura)
// — en el resto de la app la línea conserva su nombre. Siempre desmarcado: en
// las facturas reales casi todas las líneas difieren (referencia, envase…) y
// solo algunas hace falta cambiarlas. El texto es editable porque la IA a
// veces arrastra referencias o códigos de más.
function _normConcepto(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function _celdaConceptoFactura(m) {
  const textoFactura = String(m.item_detectado?.material || '').trim();
  if (!textoFactura) return '';
  const linea = DATA.lineasPedido.find(l => l.ID_Linea === m.id_linea);
  const conc = linea?.Conceptos_Factura || [];
  const actual = conc.length === 1 ? conc[0].concepto : '';
  if (conc.length > 1) return `<div style="margin-top:4px;font-size:11px;color:var(--text-muted)">🧾 En la hoja ya figura como ${conc.length} artículos de la factura (cámbialo con 🧾 en la línea)</div>`;
  if (!actual && _normConcepto(textoFactura) === _normConcepto(m.material_linea)) return '';
  const valor = actual || textoFactura;
  // Solo la casilla; el texto (editable) aparece al marcarla, para no llenar
  // la revisión de cajas que casi nunca se tocan.
  return `<label style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:11px;color:var(--text-muted)">
      <input type="checkbox" class="revext-concepto-check" data-id-linea="${m.id_linea}" style="width:14px;height:14px;flex:none" onchange="this.closest('td').querySelector('.revext-concepto').style.display=this.checked?'':'none'">
      🧾 En la hoja como en la factura
    </label>
    <input type="text" class="revext-concepto" data-id-linea="${m.id_linea}" value="${_escAttr(valor)}" style="display:none;width:100%;font-size:12px;margin-top:2px">`;
}

// Un artículo de la factura sin pareja que ya se sumó a mano a una línea
// (desplegable «¿asignar a una línea?» o 🧾 de la línea). La asignación en sí
// no se guarda —solo el precio y, si se quiso, el texto para la hoja—, así que
// se deduce: el artículo figura entre los textos de factura de la línea, o el
// precio guardado de la línea es el leído por la IA más el de este artículo.
// Sin esto la fila volvía a salir en rojo «Sin línea» cada vez y se reasignaba
// una y otra vez (2026-11-25, PEDLG75G9: sonda PT100 ya sumada al termómetro).
function _lineaQueYaIncluye(item, pedidoId, r) {
  const tokens = s => new Set(_normConcepto(s).split(' ').filter(Boolean));
  const parecido = (a, b) => {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return false;
    let comunes = 0; A.forEach(t => { if (B.has(t)) comunes++; });
    return comunes / (A.size + B.size - comunes) >= 0.8;
  };
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const porTexto = lineas.find(l => (l.Conceptos_Factura || []).some(c => parecido(c.concepto, item.material)));
  if (porTexto) return porTexto;
  // Líneas a las que la IA no asignó ningún artículo: la creada con «+ Añadir
  // línea nueva» o una que la IA no reconoció. Si una de ellas se llama como el
  // artículo, o tiene guardado justo su precio, es la suya (2026-12-07:
  // Tartrazina añadida desde la factura y asignada a mano seguía en rojo,
  // porque la regla de la suma de abajo necesita un precio leído en esa línea).
  const emparejadas = new Set((r.matches || []).map(m => m.id_linea));
  const libres = lineas.filter(l => !emparejadas.has(l.ID_Linea));
  const porNombre = libres.find(l => parecido(l.Material, item.material));
  if (porNombre) return porNombre;
  const precioItem = Number(item.precio_unitario);
  if (!(precioItem > 0)) return null;
  // Por precio solo si ningún otro artículo sin pareja cuesta lo mismo.
  const mismoPrecio = (r.sin_match || []).filter(s => Math.abs(Number(s.precio_unitario) - precioItem) < 0.01).length;
  const porPrecio = mismoPrecio <= 1 && libres.find(l => Math.abs(parseFloat(l.Precio_Unitario) - precioItem) < 0.01);
  if (porPrecio) return porPrecio;
  return lineas.find(l => {
    const guardado = parseFloat(l.Precio_Unitario);
    const leido = (r.matches || []).find(m => m.id_linea === l.ID_Linea)?.item_detectado?.precio_unitario;
    return !isNaN(guardado) && leido != null && Math.abs(guardado - (Number(leido) + precioItem)) < 0.01;
  }) || null;
}

// Renglones de la factura que la IA metió en una línea emparejada con OTRO
// texto (tipos o tallas de un mismo artículo: escobillones tipo 4, 7 y 8 →
// una línea de 36, PEDNIYCOU3, 2026-12-07). No figuran ni en matches ni en
// sin_match, pero se nota: esa línea lleva más cantidad que su propio renglón.
// Entre las que la llevan, la que más palabras comparte con el renglón.
function _matchQueAbsorbio(itemFactura, r) {
  const items = r.items || [];
  const cantDe = (lista, mat) => lista.filter(x => x.material === mat).reduce((s, x) => s + (Number(x.cantidad) || 0), 0);
  const tokens = s => new Set(_normConcepto(s).split(' ').filter(t => t.length > 1 && !/^\d+$/.test(t)));
  const A = tokens(itemFactura.material);
  const candidatos = [];
  const vistos = new Set();
  for (const m of r.matches || []) {
    const mat = m.item_detectado?.material;
    if (!mat || vistos.has(mat)) continue;
    vistos.add(mat);
    if (!(cantDe((r.matches || []).map(x => x.item_detectado || {}), mat) > cantDe(items, mat))) continue;
    let comunes = 0; tokens(mat).forEach(t => { if (A.has(t)) comunes++; });
    candidatos.push({ m, comunes });
  }
  candidatos.sort((a, b) => b.comunes - a.comunes);
  const mejor = candidatos[0];
  if (!mejor) return null;
  return (candidatos.length === 1 || mejor.comunes >= 2) ? mejor.m : null;
}

// A qué línea va cada renglón de la factura (índice = renglón; null = sin
// línea), con las reglas de la revisión: lo que emparejó la IA (por texto, en
// orden), los repetidos que sumó, lo guardado a mano, lo deducido y lo que la
// IA juntó con otro. Lo usan la revisión (precio de las líneas con varios
// renglones) y el editor de la hoja como la factura (no pedir el catálogo).
function _lineasDeRenglones(r, pedidoId) {
  if (!r) return [];
  const items = (r.items || []).length ? r.items : (r.matches || []).map(m => m.item_detectado || {});
  const usados = new Set();
  const vistos = {};
  const deEstePedido = id => DATA.lineasPedido.some(l => l.ID_Linea === id && l.Pedido === pedidoId);
  return items.map(it => {
    const k = vistos[it.material] || 0;
    vistos[it.material] = k + 1;
    const i = (r.matches || []).findIndex((m, j) => !usados.has(j) && m.item_detectado?.material === it.material);
    if (i !== -1) { usados.add(i); return r.matches[i].id_linea; }
    const mismo = (r.matches || []).find(m => m.item_detectado?.material === it.material);
    if (mismo) return mismo.id_linea;
    const g = (r.asignaciones_manuales || []).find(a => a.material === it.material && a.k === k);
    if (g && deEstePedido(g.id_linea)) return g.id_linea;
    const deducida = _lineaQueYaIncluye(it, pedidoId, r);
    if (deducida) return deducida.ID_Linea;
    if ((r.sin_match || []).some(s => s.material === it.material)) return null;
    return _matchQueAbsorbio(it, r)?.id_linea || null;
  });
}

// Todas las líneas de cada renglón de la factura (lista; vacía = sin línea):
// la de _lineasDeRenglones y, además, las que se le añadieron a mano porque
// el renglón es de varias líneas (2026-12-09: un kit que trae dos artículos
// del pedido). Se guardan como una entrada más de asignar_renglones con el
// mismo material y k; _lineasDeRenglones solo lee la primera.
function _lineasDeRenglonesFactura(r, pedidoId) {
  if (!r) return [];
  const items = (r.items || []).length ? r.items : (r.matches || []).map(m => m.item_detectado || {});
  const principal = _lineasDeRenglones(r, pedidoId);
  const deEstePedido = id => DATA.lineasPedido.some(l => l.ID_Linea === id && l.Pedido === pedidoId);
  return items.map((it, n) => {
    const k = items.slice(0, n).filter(x => x.material === it.material).length;
    const manuales = (r.asignaciones_manuales || []).filter(a => a.material === it.material && a.k === k).map(a => a.id_linea);
    return [...new Set([principal[n], ...manuales].filter(id => id && deEstePedido(id)))];
  });
}

// Líneas que comparten renglones de la factura: cada grupo, con sus líneas
// y el importe de todos los renglones que tocan a alguna (null si a alguno le
// falta cantidad o precio). El importe se reparte entre ellas en la revisión.
function _repartosFactura(items, lineasDe, pedidoId) {
  const padre = {};
  const raiz = x => { while (padre[x] !== x) x = padre[x] = padre[padre[x]]; return x; };
  lineasDe.forEach(ids => ids.forEach(id => { if (!(id in padre)) padre[id] = id; }));
  lineasDe.forEach(ids => ids.slice(1).forEach(id => { padre[raiz(id)] = raiz(ids[0]); }));
  const porRaiz = new Map();
  lineasDe.forEach(ids => { if (ids.length > 1) { const k = raiz(ids[0]); if (!porRaiz.has(k)) porRaiz.set(k, new Set()); } });
  Object.keys(padre).forEach(id => { const k = raiz(id); if (porRaiz.has(k)) porRaiz.get(k).add(id); });
  return [...porRaiz.values()].map(ids => {
    const ns = lineasDe.map((ls, n) => ls.some(id => ids.has(id)) ? n : -1).filter(n => n !== -1);
    const completos = ns.every(n => items[n].cantidad != null && items[n].precio_unitario != null);
    const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
    const lineas = DATA.lineasPedido.filter(l => ids.has(l.ID_Linea)).map(l => {
      const referencia = _referenciaPrecioLinea(l, p?.Proveedor, pedidoId);
      const ref = referencia?.ref;
      return { id: l.ID_Linea, l, C: parseFloat(l.Cantidad_Pedida) || 0, refPrecio: ref?.precio > 0 ? ref.precio : null, referencia };
    });
    return { ns, lineas, T: completos ? ns.reduce((s, n) => s + importeRenglon(items[n].precio_unitario, items[n].cantidad), 0) : null };
  });
}

// Precios de un grupo de líneas que comparten renglones: lo escrito manda; lo
// que queda va entero a la única sin precio, o se reparte como el último
// precio pagado de cada una si todas lo tienen (como en el presupuesto).
function _calcularRepartoFactura(g, escritos) {
  const res = g.lineas.map(x => ({ id: x.id, C: x.C, precio: escritos[x.id] > 0 ? escritos[x.id] : null, auto: false }));
  const faltan = res.filter(x => x.precio == null && x.C > 0);
  if (g.T != null && faltan.length) {
    const resto = g.T - res.reduce((s, x) => s + (x.precio != null ? x.precio * x.C : 0), 0);
    const refDe = id => g.lineas.find(x => x.id === id).refPrecio;
    if (resto > 0) {
      if (faltan.length === 1) { faltan[0].precio = precioSinRedondear(resto / faltan[0].C); faltan[0].auto = 'resto'; }
      else if (faltan.every(x => refDe(x.id) > 0)) {
        const peso = faltan.reduce((s, x) => s + refDe(x.id) * x.C, 0);
        faltan.forEach(x => { x.precio = precioSinRedondear(resto * (refDe(x.id) * x.C / peso) / x.C); x.auto = 'historico'; });
      } else {
        // Sin precios anteriores de todas, el mismo precio por unidad: la
        // factura no detalla más y no se puede obligar a saberlo (2026-12-09).
        const unidades = faltan.reduce((s, x) => s + x.C, 0);
        faltan.forEach(x => { x.precio = precioSinRedondear(resto / unidades); x.auto = 'iguales'; });
      }
    }
  }
  const suma = res.reduce((s, x) => s + (x.precio != null ? x.precio * x.C : 0), 0);
  const completo = res.every(x => x.precio != null);
  return { res, suma, completo, descuadre: completo && g.T != null && Math.abs(suma - g.T) >= 0.02 ? suma - g.T : 0 };
}

function abrirModalRevisionExtraccion(idDocumento, pedidoId, repintar) {
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  const r = doc?.Datos_Extraidos;
  sv('revext-pedido-id', pedidoId);
  const cont = document.getElementById('revision-extraccion-contenido');
  // Al repintar (se ha añadido o quitado una línea a un renglón), lo que había
  // escrito o marcado en pantalla se conserva.
  const antes = repintar ? _fotoRevisionExtraccion(cont) : null;
  _revExtraccionActual = { idDocumento, pedidoId, r, cambiada: repintar ? _revExtraccionActual?.cambiada : undefined };
  if (!r) { cont.innerHTML = `<div class="empty-state" style="padding:24px">Todavía no se ha leído este documento.</div>`; openModal('modal-revision-extraccion'); return; }

  // Una fila por artículo de la FACTURA, en su mismo orden, para ir bajando a
  // la vez por el PDF (izquierda) y por aquí. Cada fila dice a qué línea del
  // pedido la asignó la IA; las que no tienen línea se tratan más abajo.
  const usados = new Set();
  const matchDe = (it) => (r.matches || []).find((m, i) => {
    if (usados.has(i) || m.item_detectado?.material !== it.material) return false;
    usados.add(i); return true;
  });
  const items = (r.items || []).length ? r.items : (r.matches || []).map(m => m.item_detectado || {});
  // Renglones que la IA juntó en otra línea (_matchQueAbsorbio).
  const absorbidos = new Map();
  items.forEach((it, n) => {
    if ((r.matches || []).some(mm => mm.item_detectado?.material === it.material)) return;
    if ((r.sin_match || []).some(s => s.material === it.material)) return;
    const m = _matchQueAbsorbio(it, r);
    if (m) absorbidos.set(n, m);
  });
  // Todos los renglones de cada línea y su precio conjunto: importe total
  // facturado ÷ cantidad pedida (como _revextPropuestaLinea). Con eso la fila
  // de la línea avisa si lo guardado no cuadra (cinta guardada a 32,64 € con
  // cuatro renglones de 16,32: las asignaciones se guardaban, el precio no).
  const lineaDe = _lineasDeRenglones(r, pedidoId);
  // Renglones con varias líneas (2026-12-09): sus líneas forman un grupo y el
  // importe se reparte abajo, en «🔗 van juntas»; sus filas no guardan precio.
  const lineasDe = _lineasDeRenglonesFactura(r, pedidoId);
  const repartos = _repartosFactura(items, lineasDe, pedidoId);
  const enReparto = new Map();
  repartos.forEach((g, gi) => g.lineas.forEach(x => enReparto.set(x.id, gi)));
  _revExtraccionActual.repartos = repartos;
  _revExtraccionActual.lineasDe = lineasDe;
  _revExtraccionActual.claves = items.map((it, n) => ({ material: it.material || '', k: items.slice(0, n).filter(x => x.material === it.material).length }));
  const lineasPedAll = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  // Las demás líneas del renglón (✕ para quitarla) y un desplegable para añadirle otra.
  const otrasLineasHtml = (n, principal) => {
    const otras = lineasDe[n].filter(id => id !== principal).map(id => lineasPedAll.find(l => l.ID_Linea === id)).filter(Boolean);
    (_revExtraccionActual.otras = _revExtraccionActual.otras || {})[n] = otras.map(l => l.ID_Linea);
    const libres = lineasPedAll.filter(l => l.ID_Linea !== principal && !lineasDe[n].includes(l.ID_Linea));
    const chips = otras.map(l => `<span style="display:inline-flex;align-items:center;gap:4px;padding:1px 4px 1px 8px;margin:4px 4px 0 0;border-radius:10px;background:var(--accent-light);font-size:12px">+ ${_escAttr(String(l.Material || '').slice(0, 60))}<button class="icon-btn" style="font-size:11px;padding:0 4px" title="Quitar esta línea del renglón" onclick="_revextQuitarOtraLinea(${n}, '${l.ID_Linea}')">✕</button></span>`).join('');
    const sel = libres.length ? `<select style="font-size:11px;margin-top:4px;max-width:100%;color:var(--text-muted)" title="Si este renglón de la factura es de varias líneas del pedido (un kit que trae dos artículos), añade aquí las demás: el importe se reparte entre ellas" onchange="if (this.value) _revextAnadirOtraLinea(${n}, this.value)"><option value="">+ Este renglón también es de otra línea…</option>${libres.map(l => `<option value="${l.ID_Linea}">${_escAttr(String(l.Material || '').slice(0, 60))}</option>`).join('')}</select>` : '';
    const enGrupo = lineasDe[n].some(id => enReparto.has(id));
    return `${chips ? `<div>${chips}</div>` : ''}${enGrupo ? `<div style="font-size:11px;margin-top:3px;color:var(--accent)">🔗 Va con otras líneas: el precio se reparte abajo, en «Líneas que van juntas».</div>` : ''}${sel ? `<div>${sel}</div>` : ''}`;
  };
  const conjuntoDeLinea = (idLinea) => {
    if (enReparto.has(idLinea)) return null;
    const ns = lineaDe.map((id, i) => id === idLinea ? i : -1).filter(i => i !== -1);
    const linea = DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
    const pedida = parseFloat(linea?.Cantidad_Pedida) || 0;
    if (ns.length < 2 || !(pedida > 0) || ns.some(i => items[i].cantidad == null || items[i].precio_unitario == null)) return null;
    const total = ns.reduce((s, i) => s + importeRenglon(items[i].precio_unitario, items[i].cantidad), 0);
    return { ns, total, pedida, precio: precioSinRedondear(total / pedida) };
  };
  const yaConjunto = new Set(); // una sola fila por línea lleva el aviso
  // Líneas del mismo material (mismo material del catálogo o mismo nombre) y
  // sus renglones de la factura: cantidades e importe facturado del grupo, y
  // las que no tienen renglón (guantes talla L: líneas de 15 y 5, la factura en
  // un renglón de 20; la IA solo empareja una y la otra se quedaba sin precio).
  const yaGrupo = new Set();
  const cubiertasPorHermana = new Set(); // líneas sin renglón que cubre la fila de otra
  const grupoDeLinea = (idLinea) => {
    const linea = DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
    if (!linea || enReparto.has(idLinea)) return null;
    const igual = l => l.ID_Linea === idLinea || (linea.ID_Material && l.ID_Material === linea.ID_Material) || _normConcepto(l.Material) === _normConcepto(linea.Material);
    const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId && igual(l));
    const ids = new Set(lineas.map(l => l.ID_Linea));
    const ns = lineaDe.map((id, i) => ids.has(id) ? i : -1).filter(i => i !== -1);
    if (ns.some(i => items[i].cantidad == null || items[i].precio_unitario == null)) return null;
    return {
      lineas,
      sinRenglon: lineas.filter(l => !lineaDe.includes(l.ID_Linea)),
      cantPedida: lineas.reduce((s, l) => s + (parseFloat(l.Cantidad_Pedida) || 0), 0),
      cantFactura: ns.reduce((s, i) => s + Number(items[i].cantidad), 0),
      importeFactura: ns.reduce((s, i) => s + importeRenglon(items[i].precio_unitario, items[i].cantidad), 0),
    };
  };
  // Asignaciones guardadas (asignar_renglones de gestionar-pedido): cada
  // renglón se reconoce por su texto y cuántos renglones iguales van antes.
  const claveRenglon = n => ({ material: items[n].material || '', k: items.slice(0, n).filter(x => x.material === items[n].material).length });
  const asignadaA = n => {
    const c = claveRenglon(n);
    const a = (r.asignaciones_manuales || []).find(x => x.material === c.material && x.k === c.k);
    return a ? DATA.lineasPedido.find(l => l.ID_Linea === a.id_linea && l.Pedido === pedidoId) || null : null;
  };
  // Lo que cuenta para proponer el precio de una línea con varios renglones
  // (_revextPropuestaLinea): cantidad y precio de cada renglón tal como vienen.
  const datosRenglon = (n, idLinea) => `data-cant="${items[n].cantidad ?? ''}" data-precio="${items[n].precio_unitario ?? ''}"${idLinea ? ` data-id-linea="${idLinea}"` : ''}`;
  const filasMatch = items.map((itemFactura, n) => {
    const m = matchDe(itemFactura);
    const it = m?.item_detectado || itemFactura;
    const unidad = it.unidad ? ' ' + it.unidad : '';
    const precioFactura = it.precio_envase_original ?? it.precio_unitario;
    const factura = `<div style="font-weight:500">${_escAttr(itemFactura.material || '')}</div>
      <div class="revext-fila-factura">${itemFactura.cantidad ?? '—'}${unidad} × ${precioFactura != null ? Number(precioFactura).toFixed(2) + ' €' : '—'}</div>`;
    if (!m) {
      // La IA suma en UNA línea los renglones repetidos de la factura (p. ej.
      // bandejas 12 + 3): el segundo no es "sin línea", va en la fila de arriba.
      const mismaLinea = (r.matches || []).find(mm => mm.item_detectado?.material === itemFactura.material);
      if (mismaLinea) {
        return `<tr class="revext-fijo" ${datosRenglon(n, mismaLinea.id_linea)} style="border-bottom:1px solid var(--border)">
          <td style="padding:6px 8px;color:var(--text-muted);text-align:center;vertical-align:top;font-size:11px">${n + 1}</td>
          <td style="padding:6px 8px;vertical-align:top">${factura}</td>
          <td style="padding:6px 8px;color:var(--text-muted);font-size:12px" colspan="2">↑ La IA lo ha sumado a la misma línea que la fila de arriba con este artículo${otrasLineasHtml(n, mismaLinea.id_linea)}</td>
        </tr>`;
      }
      // Sin pareja: se puede asignar a mano a una línea para guardar su precio
      // (la IA falla a veces: la sonda del termómetro, un patrón McFarland…).
      const lineasPed = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
      const precioItem = itemFactura.precio_unitario;
      // Ni emparejado por texto ni en sin_match: la IA lo juntó con otro
      // artículo en una línea, sumando cantidades y PROMEDIANDO precios
      // (PEDLG75G9: dos patrones McFarland 50,90 y 129,70 → 90,30).
      const sumadoAOtra = !(r.sin_match || []).some(s => s.material === itemFactura.material);
      // Ya sumado antes a una línea: sale con esa línea elegida y sin rojo; la
      // casilla sigue bloqueada (su precio suelto pisaría la suma guardada)
      // hasta que se vuelva a elegir línea en el desplegable.
      // Lo guardado manda; si no hay nada guardado, se deduce.
      const guardada = asignadaA(n);
      const absorbe = guardada ? null : absorbidos.get(n);
      const yaEn = guardada || _lineaQueYaIncluye(itemFactura, pedidoId, r)
        || (absorbe ? DATA.lineasPedido.find(l => l.ID_Linea === absorbe.id_linea) : null);
      // Reconocida por el nombre pero sin precio aún: casilla marcada para guardarlo.
      const repartido = !!yaEn && enReparto.has(yaEn.ID_Linea);
      const faltaPrecio = !repartido && yaEn && !absorbe && !(parseFloat(yaEn.Precio_Unitario) > 0) && precioItem != null;
      const filaDeLaLinea = absorbe ? items.findIndex(x => x.material === absorbe.item_detectado?.material) + 1 : 0;
      const notaInicial = guardada
        ? `✓ Asignado a esta línea${guardada.Precio_Unitario ? ` (guardado: ${fmtPrecioUnit(guardada.Precio_Unitario)} €)` : ''}.`
        : absorbe && yaEn
        ? `✓ La IA lo ha sumado a esta línea, con el renglón ${filaDeLaLinea}. El precio de la línea va en esa fila.`
        : yaEn
        ? (faltaPrecio ? '✓ Va con esta línea, que aún no tiene precio: se guardará este.' : `✓ Ya va con esta línea${yaEn.Precio_Unitario ? ` (guardado: ${fmtPrecioUnit(yaEn.Precio_Unitario)} €)` : ''}. No hace falta volver a asignarlo.`)
        : sumadoAOtra ? '⚠ La IA lo ha juntado con otro artículo en una línea, promediando el precio. Revisa esa fila o asígnalo aquí a su línea.' : '';
      return `<tr style="border-bottom:1px solid var(--border)${yaEn ? '' : ';background:var(--danger-light,#fdf0f0)'}">
        <td style="padding:6px 8px;text-align:center;vertical-align:top;font-size:11px;color:var(--text-muted)">${n + 1}</td>
        <td style="padding:6px 8px;vertical-align:top">${factura}</td>
        <td style="padding:6px 8px;vertical-align:top">
          <select class="revext-asig-linea" data-n="${n}" data-material="${_escAttr(claveRenglon(n).material)}" data-k="${claveRenglon(n).k}" data-inicial="${yaEn?.ID_Linea || ''}" data-prev="${yaEn?.ID_Linea || ''}" onchange="_revextAsignarLinea(${n}); _revextValorar(this.closest('tr').querySelector('.revext-asig-precio'))" style="width:100%;font-size:12px">
            <option value="">Sin línea — ¿asignar a una línea?</option>
            ${lineasPed.map(l => `<option value="${l.ID_Linea}"${yaEn?.ID_Linea === l.ID_Linea ? ' selected' : ''}>${_escAttr(String(l.Material || '').slice(0, 60))}${l.Precio_Unitario ? ` · ${fmtPrecioUnit(l.Precio_Unitario)} €` : ' · sin precio'}</option>`).join('')}
          </select>
          <div class="revext-asig-nota" data-n="${n}" style="font-size:11px;color:var(--text-muted);margin-top:3px">${repartido ? '' : notaInicial}</div><div class="revext-val" style="font-size:11px;margin-top:3px"></div>${otrasLineasHtml(n, yaEn?.ID_Linea || '')}</td>
        <td style="padding:6px 8px;text-align:right;vertical-align:top"><input type="number" class="revext-asig-precio" data-n="${n}" data-precio-item="${precioItem ?? ''}" data-cant="${itemFactura.cantidad ?? ''}" data-inicial="${precioItem ?? ''}" min="0" step="any" value="${precioItem ?? ''}"${repartido ? ' disabled title="El precio de esta línea se reparte abajo, en «Líneas que van juntas»"' : ''} oninput="_revextValorar(this); _revextFilaCambiada(this)" style="width:90px;text-align:right${repartido ? ';opacity:.4' : ''}"><input type="checkbox" class="revext-asig-check" data-n="${n}"${repartido ? ' data-reparto="1"' : ''} data-marcado="${faltaPrecio ? '1' : ''}" ${faltaPrecio ? 'checked' : 'disabled'} hidden>${_revextBotonGuardar()}</td>
      </tr>`;
    }
    const lineaObj = DATA.lineasPedido.find(l => l.ID_Linea === m.id_linea);
    const pedidaLinea = parseFloat(lineaObj?.Cantidad_Pedida);
    // Línea con varios renglones de la factura: su precio es el conjunto, no
    // el que leyó la IA para este renglón. Si lo guardado no cuadra, la fila
    // sale marcada con la cifra buena y lo dice.
    const conj = yaConjunto.has(m.id_linea) ? null : conjuntoDeLinea(m.id_linea);
    if (conj) yaConjunto.add(m.id_linea);
    // Al leer la factura, el servidor reparte el precio del envase entre sus
    // unidades si la línea pedía unidades sueltas (ajustarPrecioPorEnvase). Si
    // la línea ya cuenta envases (bolsas ZIP: de 1000 bolsas a 1 caja), vale
    // el precio del envase: se mira con la cantidad de la línea de AHORA.
    const enEnvases = it.precio_envase_original != null && Math.abs(pedidaLinea - Number(it.cantidad)) < 0.01;
    const precioPropuesto = conj ? conj.precio : (enEnvases ? it.precio_envase_original : it.precio_unitario);
    const tienePrecio = precioPropuesto != null;
    // Si la línea ya tiene precio guardado (otra revisión o una corrección a
    // mano, p. ej. termómetro + sonda), la fila sale DESMARCADA: volver a
    // guardar lo leído por la IA desharía esa corrección. Salvo que no cuadre
    // con el conjunto de sus renglones (eso no es una corrección, es un error).
    const precioGuardado = parseFloat(lineaObj?.Precio_Unitario);
    const yaGuardado = !isNaN(precioGuardado) && precioGuardado > 0;
    // Se compara el importe (precio × pedida, a céntimos) con lo facturado:
    // 2,42 € × 36 = 87,12 € frente a 87,24 € no cuadra aunque el precio
    // «parezca» el mismo redondeado.
    const noCuadra = conj && yaGuardado && Math.abs(importeRenglon(precioGuardado, conj.pedida) - importeRenglon(conj.precio, conj.pedida)) >= 0.005;
    // Lo que cobra la factura frente a lo que cuenta Contabilidad (precio ×
    // cantidad pedida), por grupo de líneas del mismo material: guantes XL en
    // dos líneas (10 + 15) y dos renglones (15 + 10) que la IA cruzó cuadran
    // en conjunto. Se comparan importes, no cantidades: la factura cuenta a
    // veces cajas y la línea unidades (frascos 6 cajas × 8,57 = 30 × 1,71).
    const grupo = conj || yaGrupo.has(m.id_linea) ? null : grupoDeLinea(m.id_linea);
    if (grupo) grupo.lineas.forEach(l => yaGrupo.add(l.ID_Linea));
    // Hermanas sin renglón (guantes L: líneas de 5 y 15, renglón de 20): mismo
    // precio, si las cantidades del grupo cuadran con las de la factura.
    const cuadranHermanas = !!grupo && grupo.sinRenglon.length > 0 && Math.abs(grupo.cantPedida - grupo.cantFactura) < 0.001;
    const hermanas = cuadranHermanas ? grupo.sinRenglon : [];
    hermanas.forEach(l => cubiertasPorHermana.add(l.ID_Linea));
    const hermanasSinPrecio = cuadranHermanas && hermanas.some(l => Math.abs((parseFloat(l.Precio_Unitario) || 0) - (precioPropuesto ?? NaN)) >= 0.005);
    const cantFactura = Number(itemFactura.cantidad);
    const repartida = enReparto.has(m.id_linea);
    const marcado = !repartida && tienePrecio && (!yaGuardado || noCuadra || hermanasSinPrecio);
    // Lo que sale en la casilla: lo leído si se va a guardar al aceptar; si
    // no, lo que ya está guardado (una corrección a mano no se pisa). El botón
    // 💾 Guardar de la fila solo aparece si se cambia (_revextFilaCambiada).
    const valorInicial = marcado || !yaGuardado ? (tienePrecio ? precioPropuesto : '') : precioGuardado;
    const leidoDistinto = yaGuardado && !marcado && tienePrecio && Math.abs(precioGuardado - precioPropuesto) >= 1e-6;
    const notaGuardado = !yaGuardado || repartida ? ''
      : leidoDistinto
      ? `<div style="font-size:11px;color:var(--text-muted)">guardado · la factura dice ${fmtPrecioUnit(precioPropuesto)} € <a href="#" onclick="event.preventDefault(); const i = this.closest('td').querySelector('.revext-precio'); i.value = '${precioPropuesto}'; i.dispatchEvent(new Event('input'))">usar</a></div>`
      : `<div style="font-size:11px;color:${noCuadra ? 'var(--warning,#b45309)' : 'var(--text-muted)'}">${Math.abs(precioGuardado - (precioPropuesto ?? NaN)) < 1e-6 ? '✓ ya guardado' : `guardado: ${fmtPrecioUnit(precioGuardado)} €`}</div>`;
    const notaConjunto = conj
      ? `<div style="font-size:11px;margin-top:3px;color:${noCuadra ? 'var(--warning,#b45309)' : 'var(--text-muted)'}">${noCuadra ? '⚠ ' : ''}Esta línea lleva los renglones ${conj.ns.map(i => i + 1).join(', ')} de la factura: ${conj.total.toFixed(2)} € ÷ ${conj.pedida} pedidas = <strong>${fmtPrecioUnit(conj.precio)} €/ud</strong>.${noCuadra ? ` Lo guardado (${fmtPrecioUnit(precioGuardado)} €) no cuadra: al pulsar ✓ Aceptar se guardará la cifra nueva (si no es así, escribe la buena).` : ''}</div>`
      : '';
    // Cantidad facturada ≠ pedida (asas: factura 5, línea 1). Contabilidad
    // cuenta precio × cantidad pedida, así que lo facturado no llega. No se
    // compara si el servidor pasó envases a unidades (cuentan distinto).
    let notaCantidad = '';
    if (cuadranHermanas) {
      notaCantidad = `<div style="font-size:11px;margin-top:3px;color:var(--text-muted)">La factura cobra ${grupo.cantFactura} entre esta línea (${pedidaLinea}) y ${hermanas.map(l => `«${_escAttr(l.Material)}» (${l.Cantidad_Pedida})`).join(', ')}: el precio se guarda también en ${hermanas.length > 1 ? 'esas' : 'esa'}.</div>`;
    } else if (grupo && precioPropuesto != null) {
      // Importe de las líneas con el precio con que se quedará esta: el de la
      // fila si va marcada; si no, el guardado (torniquete ya a 23 € por caja:
      // con el leído por la IA, 0,23, avisaba sin motivo).
      const precioQueQueda = marcado || !yaGuardado ? Number(precioPropuesto) : precioGuardado;
      const importeLineas = grupo.lineas.reduce((s, l) => s + importeRenglon(
        l.ID_Linea === m.id_linea ? precioQueQueda : l.Precio_Unitario, l.Cantidad_Pedida), 0);
      // Margen del redondeo a céntimos del precio por unidad (bolsas ZIP:
      // 32,40 € / 1000 = 0,0324 → 0,03).
      const margen = grupo.cantPedida * 0.005 + 0.01;
      if (Math.abs(importeLineas - grupo.importeFactura) > margen) {
        // Dos lecturas posibles, y desde la factura no se sabe cuál es: o la
        // línea tiene mal la cantidad (asas: 5 bolsas, no 1), o cuenta en otra
        // unidad y lo que falla es el precio (torniquete: 1 caja de 100 gomas
        // a 23,00 €, no 100 cajas a 0,23). Antes solo se ofrecía la primera
        // cuando el precio coincidía, y ese precio lo había copiado la propia
        // revisión de la factura: se pusieron 100 cajas (2026-12-07).
        const unidad = _unidadLineaPedido(lineaObj) || 'ud';
        const btn = 'class="btn btn-secondary" style="font-size:11px;padding:1px 8px;margin:3px 4px 0 0"';
        const precioPorPedida = precioSinRedondear(grupo.importeFactura / pedidaLinea);
        const opciones = [];
        if (grupo.lineas.length === 1 && cantFactura > 0 && lineaObj?.Estado_Linea === 'Pendiente') {
          opciones.push(`<button ${btn} title="Cambia la cantidad pedida de la línea a ${cantFactura} ${_escAttr(unidad)} (es lo que se recibirá y lo que cuenta Contabilidad)" onclick="_revextCantidadLinea('${m.id_linea}', ${cantFactura}, this, ${Math.round(grupo.importeFactura * 100) / 100})">Son ${cantFactura} ${_escAttr(unidad)}</button>`);
        }
        if (grupo.lineas.length === 1 && pedidaLinea > 0) {
          opciones.push(`<button ${btn} title="Deja la cantidad en ${pedidaLinea} y pone en esta fila el precio que sale de la factura: ${grupo.importeFactura.toFixed(2)} € ÷ ${pedidaLinea}. Se guarda al pulsar 💾 Guardar o ✓ Aceptar" onclick="_revextPrecioPorPedida('${m.id_linea}', ${precioPorPedida}, this)">${pedidaLinea === 1 ? 'Es' : 'Son'} ${pedidaLinea} ${_escAttr(unidad)} a ${fmtPrecioUnit(precioPorPedida)} €</button>`);
        }
        notaCantidad = `<div class="revext-cant-aviso" style="font-size:11px;margin-top:3px;color:var(--warning,#b45309)">⚠ La factura cobra ${grupo.importeFactura.toFixed(2)} € y la línea cuenta ${importeLineas.toFixed(2)} € (${grupo.cantPedida} ${_escAttr(unidad)} × precio): Contabilidad usa lo de la línea.${opciones.length
          ? `<div>¿Qué es lo correcto?</div><div>${opciones.join('')}</div>`
          : ' Revisa la cantidad o el precio de la línea.'}</div>`;
      }
    }
    // Más caro o más barato que la última vez: _revextValorar, en la fila
    // (Paloma, 2026-12-09; antes la factura no lo decía). Si el servidor dividió el precio del envase entre sus unidades
    // (ajustarPrecioPorEnvase en leer-documento-proveedor) se explica aquí.
    const precioPorUnidad = it.precio_envase_original != null && !enEnvases
      ? `<div style="font-size:11px;color:var(--success,#16a34a)">${it.precio_envase_original.toFixed(2)} € ÷ ${it.unidades_por_envase} = ${fmtPrecioUnit(it.precio_unitario)} €/ud</div>`
      : '';
    return `<tr class="revext-fijo" ${datosRenglon(n, m.id_linea)} style="border-bottom:1px solid var(--border)">
      <td style="padding:6px 8px;text-align:center;vertical-align:top;font-size:11px;color:var(--text-muted)">${n + 1}</td>
      <td style="padding:6px 8px;vertical-align:top">${factura}</td>
      <td style="padding:6px 8px;vertical-align:top">→ ${_escAttr(m.material_linea)}
        <div class="revext-fila-factura">pedido <span class="revext-pedida">${isNaN(pedidaLinea) ? (m.cantidad_pedida ?? '—') : pedidaLinea}</span> · recibido ${lineaObj?.Cantidad_Recibida || m.cantidad_recibida || 0}</div><div class="revext-val" style="font-size:11px;margin-top:3px"></div>${notaConjunto}${notaCantidad}${_celdaConceptoFactura(m)}${otrasLineasHtml(n, m.id_linea)}</td>
      <td style="padding:6px 8px;text-align:right;vertical-align:top"><input type="number" class="revext-precio" data-id-linea="${m.id_linea}" data-inicial="${valorInicial}" min="0" step="any" value="${valorInicial}"${repartida ? ' disabled title="El precio de esta línea se reparte abajo, en «Líneas que van juntas»"' : ''} oninput="_revextValorar(this); _revextFilaCambiada(this)" style="width:90px;text-align:right${repartida ? ';opacity:.4' : ''}"><input type="checkbox" class="revext-check" data-id-linea="${m.id_linea}"${cuadranHermanas ? ` data-hermanas="${hermanas.map(l => l.ID_Linea).join(',')}"` : ''} data-marcado="${marcado ? '1' : ''}" ${marcado ? 'checked' : ''} ${tienePrecio && !repartida ? '' : 'disabled'} hidden>${precioPorUnidad}${notaGuardado}${_revextBotonGuardar()}</td>
    </tr>`;
  }).join('');

  const tabla = items.length ? `<table style="width:100%;border-collapse:collapse;font-size:13px">
    <thead><tr style="border-bottom:2px solid var(--border)">
      <th style="padding:6px 8px;color:var(--text-muted);font-weight:600;font-size:11px;text-align:center">#</th>
      <th style="text-align:left;padding:6px 8px;color:var(--text-muted);font-weight:600">En la factura</th>
      <th style="text-align:left;padding:6px 8px;color:var(--text-muted);font-weight:600">Línea del pedido</th>
      <th style="text-align:right;padding:6px 8px;color:var(--text-muted);font-weight:600" title="Los precios leídos que aún no están en su línea se guardan al pulsar «✓ Aceptar». Si cambias uno, sale 💾 Guardar en su fila.">€/ud sin IVA</th>
    </tr></thead>
    <tbody>${filasMatch}</tbody>
  </table>` : `<div class="empty-state" style="padding:16px">No se detectó ningún artículo en el documento.</div>`;

  const pedido = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const puedeAnadirDesdeFactura = true; // la línea nueva se añade como material; el tipo es de cada línea
  // Los ya sumados a mano a una línea dejan de contar como "sin línea".
  const asignadoGuardado = i => (r.asignaciones_manuales || []).some(a => a.material === i.material && DATA.lineasPedido.some(l => l.ID_Linea === a.id_linea && l.Pedido === pedidoId));
  const yaIncluidos = new Set((r.sin_match || []).map((i, idx) => (asignadoGuardado(i) || _lineaQueYaIncluye(i, pedidoId, r)) ? idx : -1).filter(idx => idx !== -1));
  const sinMatch = (r.sin_match || []).length > yaIncluidos.size ? `<div style="margin-top:16px;padding:10px 14px;background:var(--danger-light,#fdf0f0);border-radius:var(--radius-sm);font-size:13px">
    <div style="font-weight:600;margin-bottom:6px">⚠️ Detectado en el documento pero sin línea de pedido coincidente:</div>
    <div style="display:flex;flex-direction:column;gap:6px">
      ${r.sin_match.map((i, idx) => yaIncluidos.has(idx) ? '' : `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <span>${i.material}${i.cantidad != null ? ` — ${i.cantidad}${i.unidad ? ' ' + i.unidad : ''}` : ''}</span>
        ${puedeAnadirDesdeFactura ? `<button class="btn btn-secondary" style="font-size:11px;padding:3px 10px;white-space:nowrap" onclick="anadirLineaDesdeSinMatch(${idx})">+ Añadir línea nueva</button>` : ''}
      </div>`).join('')}
    </div>
    <div style="font-size:11px;color:var(--text-muted);margin-top:8px">Si en realidad es una de tus líneas y la IA no la ha reconocido, asígnala arriba en su fila («¿asignar a una línea?») y su precio se guardará con los demás. Usa "+ Añadir línea nueva" solo si de verdad llegó algo que no estaba en el pedido (p.ej. un reactivo no contemplado en el presupuesto). Esto funciona aunque el pedido ya no admita añadir líneas a mano. Si es parte de algo que ya está en el pedido, no hagas nada: en la hoja de pedido sale igualmente, porque la hoja se prepara con la factura entera.</div>
  </div>` : '';

  const cargoExtra = r.cargo_extra ? `<div style="margin-top:16px;padding:10px 14px;background:var(--accent-light);border-radius:var(--radius-sm);font-size:13px;display:flex;align-items:center;justify-content:space-between;gap:12px">
    <div>🚚 Cargo extra detectado: <strong>${r.cargo_extra.concepto}</strong> — ${Number(r.cargo_extra.importe).toFixed(2)} €</div>
    <button class="btn btn-secondary" style="font-size:12px;padding:4px 12px;white-space:nowrap" onclick="closeModal('modal-revision-extraccion');openModalGastoExtra('${pedidoId}','${(r.cargo_extra.concepto||'').replace(/'/g,"\\'")}',${r.cargo_extra.importe})">Precargar en Gasto extra</button>
  </div>` : '';

  // El número/fecha de factura detectados ya se guardaron directamente en
  // el pedido al leer el documento (leerDocumentoConIA, pedidos-acciones.js)
  // — la fecha que figura ahí es la de la factura, no la de subida del
  // documento ni la de creación del pedido. Este aviso es solo informativo,
  // no requiere ninguna acción.
  const datosFactura = (r.numero_factura || r.fecha_factura) ? `<div style="margin-top:16px;padding:10px 14px;background:var(--accent-light);border-radius:var(--radius-sm);font-size:13px">
    🧾 Factura detectada y guardada en el pedido: ${r.numero_factura ? `<strong>${r.numero_factura}</strong>` : '(sin número)'}${r.fecha_factura ? ` · ${formatDate(r.fecha_factura)}` : ''}
  </div>` : '';

  // Si el modelo principal estaba saturado, la leyó el de respaldo (más ligero).
  const avisoRespaldo = /lite/i.test(r.modelo_ia || '')
    ? `<div style="margin-bottom:10px;padding:8px 12px;border-radius:var(--radius-sm);background:#fef3c7;color:#92400e;font-size:12px">⚠ La IA principal estaba saturada y esta factura la ha leído el modelo de respaldo (${_escAttr(r.modelo_ia)}), más ligero. Revisa los precios con un poco más de cuidado, o vuelve a leerla 🔄 más tarde.</div>`
    : '';
  // Líneas del pedido que no salen en esta factura (2026-12-07). Aviso, no
  // error: pueden venir en otra factura, no haberse servido o haberse anulado.
  // Si salen en otra factura leída del pedido, se dice cuál.
  const otrasFacturas = facturasProveedorDe(pedidoId)
    .filter(d => d.ID_Documento !== idDocumento && d.Datos_Extraidos && !esDocSustituido(d))
    .map(d => ({ nombre: d.Nombre_Archivo || 'otra factura', ids: new Set(_lineasDeRenglonesFactura(d.Datos_Extraidos, pedidoId).flat()) }));
  const lineasSinRenglon = DATA.lineasPedido.filter(l => l.Pedido === pedidoId && !lineasDe.some(ls => ls.includes(l.ID_Linea)) && !cubiertasPorHermana.has(l.ID_Linea));
  const lineasFuera = lineasSinRenglon.length ? `<div style="margin-top:16px;padding:10px 14px;background:#fef3c7;color:#92400e;border-radius:var(--radius-sm);font-size:13px">
    <div style="font-weight:600;margin-bottom:6px">📋 Líneas del pedido que no aparecen en esta factura (${lineasSinRenglon.length}):</div>
    <div style="display:flex;flex-direction:column;gap:3px">
      ${lineasSinRenglon.map(l => {
        const otra = otrasFacturas.find(f => f.ids.has(l.ID_Linea));
        const precio = parseFloat(l.Precio_Unitario);
        return `<div>• ${_escAttr(l.Material || '')} <span style="color:var(--text-muted)">— pedido ${l.Cantidad_Pedida || '—'} · recibido ${l.Cantidad_Recibida || 0} · ${precio > 0 ? fmtPrecioUnit(precio) + ' €/ud' : 'sin precio'}${otra ? ` · ✓ está en ${_escAttr(otra.nombre)}` : ''}</span></div>`;
      }).join('')}
    </div>
    <div style="font-size:11px;margin-top:8px">Puede que vengan en otra factura, que aún no se hayan servido o que se anularan. Si alguna sí está en esta factura con otro nombre, asígnala arriba en su renglón («¿asignar a una línea?»).</div>
  </div>` : '';
  // Grupos de líneas que comparten renglones: un precio por línea, que se
  // guarda con lo demás. Si lo guardado ya suma lo de la factura, sale eso.
  const bloqueRepartos = repartos.map((g, gi) => {
    const guardados = {};
    g.lineas.forEach(x => { const v = parseFloat(x.l.Precio_Unitario); if (v > 0) guardados[x.id] = v; });
    const sumaGuardada = g.lineas.reduce((s, x) => s + (guardados[x.id] || 0) * x.C, 0);
    const deInicio = g.T != null && Object.keys(guardados).length === g.lineas.length && Math.abs(sumaGuardada - g.T) < 0.02;
    const filas = g.lineas.map(x => {
      const u = _unidadLineaPedido(x.l) || 'ud';
      return `<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px dashed var(--border)">
        <div><div style="font-weight:500">${_escAttr(x.l.Material || '')}</div><div class="revext-fila-factura">pedido ${x.C} ${_escAttr(u)}${guardados[x.id] ? ` · guardado: ${fmtPrecioUnit(guardados[x.id])} €` : ' · sin precio'}</div><div class="revext-reparto-val" data-id-linea="${x.id}" style="font-size:12px;margin-top:3px"></div></div>
        <div style="text-align:right;white-space:nowrap"><input type="number" class="revext-reparto-precio" data-g="${gi}" data-id-linea="${x.id}" data-escrito="${deInicio ? '1' : ''}" min="0" step="any" value="${deInicio ? guardados[x.id] : ''}" style="width:90px;text-align:right" oninput="this.dataset.escrito = this.value ? '1' : ''; _revextRecalcReparto(${gi})"> €/${_escAttr(u)}<div class="revext-reparto-nota" data-id-linea="${x.id}" style="font-size:11px;color:var(--text-muted)"></div></div>
      </div>`;
    }).join('');
    return `<div class="revext-reparto" data-g="${gi}" style="margin-top:16px;padding:10px 14px;border:1.5px solid var(--accent);border-radius:var(--radius-sm);font-size:13px">
      <div style="font-weight:600">🔗 ${g.lineas.length} líneas que van juntas en la factura</div>
      <div style="font-size:12px;color:var(--text-muted);margin-top:2px">Renglones ${g.ns.map(n => n + 1).join(', ')}${g.T != null ? `: ${g.T.toFixed(2)} € en total` : ''}. Si la factura no dice cuánto es cada una, el importe se reparte solo (como la última vez o, si no, a partes iguales por unidad); puedes cambiar cualquier precio y el resto se ajusta. Se guarda con los demás.</div>
      <div class="revext-reparto-estado" style="font-size:12px;margin:4px 0"></div>
      ${filas}
    </div>`;
  }).join('');
  cont.innerHTML = avisoRespaldo + tabla + bloqueRepartos + sinMatch + lineasFuera + cargoExtra + datosFactura;
  if (antes) _restaurarRevisionExtraccion(cont, antes);
  repartos.forEach((_, gi) => _revextRecalcReparto(gi));
  cont.querySelectorAll('.revext-precio, .revext-asig-precio').forEach(inp => { _revextValorar(inp); _revextFilaCambiada(inp); });
  if (repintar) return;
  openModal('modal-revision-extraccion');
  _cargarVisorFactura(doc);
}

// Lo escrito y marcado en la revisión de la factura, para no perderlo al repintar.
function _fotoRevisionExtraccion(cont) {
  const foto = [];
  cont.querySelectorAll('input, select').forEach(el => {
    const clave = [el.className, el.dataset.idLinea || '', el.dataset.n || '', el.dataset.idx || ''].join('|');
    if (el.classList.contains('revext-reparto-precio') && el.dataset.escrito !== '1') return;
    if (el.type === 'checkbox' && el.disabled) return;
    foto.push({ clave, valor: el.type === 'checkbox' ? el.checked : el.value, escrito: el.dataset.escrito });
  });
  return foto;
}
function _restaurarRevisionExtraccion(cont, foto) {
  cont.querySelectorAll('input, select').forEach(el => {
    if (el.tagName === 'SELECT') return; // las asignaciones ya están guardadas
    const clave = [el.className, el.dataset.idLinea || '', el.dataset.n || '', el.dataset.idx || ''].join('|');
    const f = foto.find(x => x.clave === clave);
    if (!f) return;
    if (el.type === 'checkbox') { if (!el.disabled) el.checked = f.valor; }
    else { el.value = f.valor; if (f.escrito != null) el.dataset.escrito = f.escrito; }
  });
}

// Botón 💾 Guardar de una fila de la revisión de la factura: oculto hasta que
// se cambia el precio o la línea de esa fila (Paloma, 2026-12-10: antes había
// una casilla «¿Guardar este precio?» en cada fila, también en las que no
// había nada que guardar). Lo leído sin tocar se guarda con «✓ Aceptar».
function _revextBotonGuardar() {
  return '<div class="revext-guardar-fila" style="display:none;margin-top:4px"><button class="btn btn-primary" style="font-size:11px;padding:2px 10px" onclick="_revextGuardarFila(this)" title="Guarda este precio en su línea del pedido y en el histórico de precios">💾 Guardar</button></div>';
}
// ¿Ha cambiado algo en la fila? Enseña u oculta su 💾 Guardar y deja la
// casilla oculta (lo que «✓ Aceptar» guarda) marcada si hay cambio, o como
// estaba al abrir si se deshace.
function _revextFilaCambiada(el) {
  const tr = el?.closest('tr');
  const inp = tr?.querySelector('.revext-precio, .revext-asig-precio');
  const chk = tr?.querySelector('.revext-check, .revext-asig-check');
  const caja = tr?.querySelector('.revext-guardar-fila');
  if (!inp || !chk || !caja) return;
  const sel = tr.querySelector('.revext-asig-linea');
  const distinto = (a, b) => (a === '' || b === '') ? a !== b : Math.abs(parseFloat(a) - parseFloat(b)) >= 1e-9;
  const lineaCambiada = !!sel && sel.value !== (sel.dataset.inicial || '');
  const cambiada = !inp.disabled && (distinto(inp.value.trim(), inp.dataset.inicial || '') || lineaCambiada);
  const conLinea = !sel || !!sel.value;
  if (cambiada && conLinea && inp.value.trim()) { chk.disabled = false; chk.checked = true; }
  else if (!cambiada) { chk.checked = chk.dataset.marcado === '1'; chk.disabled = chk.dataset.marcado !== '1' && !!sel; }
  caja.style.display = cambiada && conLinea && inp.value.trim() ? '' : 'none';
}

function _textoValoracion(val, referencia) {
  const ref = referencia.ref;
  return `${val.icono} ${val.texto}: ${fmtPrecioUnit(ref.precio)} €${referencia.mismaCasa ? '' : ` en ${ref.proveedor || 'otra casa'}`} (${formatDate(ref.fecha) || ref.fecha}).${val.fin || ''}`;
}

// Aviso de más caro o más barato que la última vez en una fila normal de la
// revisión de la factura: el precio de la casilla frente al último pagado por
// esa línea en otro pedido (_referenciaPrecioLinea). Se recalcula al escribir
// y al cambiar la línea del renglón. Las filas repartidas no lo llevan aquí
// (lo lleva el bloque «Líneas que van juntas»).
function _revextValorar(inp) {
  const tr = inp?.closest('tr');
  const div = tr?.querySelector('.revext-val');
  if (!div) return;
  div.textContent = '';
  if (inp.disabled) return;
  const idLinea = inp.dataset.idLinea || tr.querySelector('.revext-asig-linea')?.value;
  const linea = idLinea && DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
  const precio = parseFloat(inp.value);
  if (!linea || !(precio > 0)) return;
  const pedidoId = _revExtraccionActual?.pedidoId;
  const referencia = _referenciaPrecioLinea(linea, DATA.pedidos.find(x => x.ID_Pedido === pedidoId)?.Proveedor, pedidoId);
  const val = referencia?.ref ? _valoracionPrecio(precio, referencia.ref) : null;
  div.style.color = val?.color || 'var(--text-muted)';
  div.textContent = val ? _textoValoracion(val, referencia) : 'Sin precios anteriores con los que comparar.';
}

// Recalcula los precios de un grupo de líneas que van juntas: rellena las que
// no ha escrito Paloma y dice si suman lo de la factura.
function _revextRecalcReparto(gi) {
  const g = _revExtraccionActual?.repartos?.[gi];
  const cont = document.getElementById('revision-extraccion-contenido');
  const caja = cont?.querySelector(`.revext-reparto[data-g="${gi}"]`);
  if (!g || !caja) return;
  const escritos = {};
  caja.querySelectorAll('.revext-reparto-precio').forEach(inp => { const v = parseFloat(inp.value); if (inp.dataset.escrito === '1' && v > 0) escritos[inp.dataset.idLinea] = v; });
  const c = _calcularRepartoFactura(g, escritos);
  c.res.forEach(x => {
    const inp = caja.querySelector(`.revext-reparto-precio[data-id-linea="${x.id}"]`);
    const nota = caja.querySelector(`.revext-reparto-nota[data-id-linea="${x.id}"]`);
    if (inp.dataset.escrito !== '1') inp.value = x.precio ?? '';
    inp.style.borderColor = x.precio == null ? '#f59e0b' : '';
    nota.textContent = inp.dataset.escrito === '1' ? 'escrito por ti' : x.auto === 'resto' ? 'lo que queda del importe' : x.auto === 'historico' ? 'repartido como la última vez' : x.auto === 'iguales' ? 'repartido a partes iguales' : '';
    // Más caro o más barato que la última vez (los mismos avisos que el presupuesto).
    const valDiv = caja.querySelector(`.revext-reparto-val[data-id-linea="${x.id}"]`);
    const referencia = g.lineas.find(y => y.id === x.id).referencia;
    const ref = referencia?.ref;
    const val = x.precio != null && ref ? _valoracionPrecio(x.precio, ref) : null;
    valDiv.style.color = val?.color || 'var(--text-muted)';
    valDiv.textContent = val ? _textoValoracion(val, referencia)
      : x.precio != null && !ref ? 'Sin precios anteriores con los que comparar.' : '';
  });
  const est = caja.querySelector('.revext-reparto-estado');
  if (g.T == null) { est.style.color = '#92400e'; est.textContent = '⚠ A algún renglón le falta la cantidad o el precio: escribe el precio de cada línea.'; }
  else if (!c.completo) { est.style.color = '#92400e'; est.textContent = '⚠ Falta el precio de alguna línea.'; }
  else if (c.descuadre) { est.style.color = '#92400e'; est.textContent = `⚠ Con estos precios suman ${c.suma.toFixed(2)} € y la factura cobra ${g.T.toFixed(2)} € (${c.descuadre > 0 ? '+' : '−'}${Math.abs(c.descuadre).toFixed(2)} €).`; }
  else { est.style.color = 'var(--success)'; est.textContent = `✓ Las ${g.lineas.length} líneas suman ${g.T.toFixed(2)} €, lo mismo que la factura.`; }
}

// Un artículo sin pareja asignado a mano a una línea. Si esa línea lleva más
// renglones de la factura, se propone su precio conjunto (_revextPropuestaLinea);
// si no, el precio del artículo. Se guarda con lo demás, y la asignación
// también (asignar_renglones), para que al reabrir siga asignado.
function _revextAsignarLinea(n) {
  const cont = document.getElementById('revision-extraccion-contenido');
  const sel = cont.querySelector(`.revext-asig-linea[data-n="${n}"]`);
  const chk = cont.querySelector(`.revext-asig-check[data-n="${n}"]`);
  const inp = cont.querySelector(`.revext-asig-precio[data-n="${n}"]`);
  const nota = cont.querySelector(`.revext-asig-nota[data-n="${n}"]`);
  const idLinea = sel.value;
  const prev = sel.dataset.prev || '';
  sel.dataset.prev = idLinea;
  // Si toca líneas que van juntas (renglones de varias líneas), cambia el
  // grupo: se guarda la asignación y se repinta.
  const reparte = id => id && (_revExtraccionActual?.repartos || []).some(g => g.lineas.some(x => x.id === id));
  if ((_revExtraccionActual?.otras?.[n] || []).length || reparte(prev) || reparte(idLinea)) { _revextGuardarAsignacionesYRepintar(); return; }
  const base = parseFloat(inp.dataset.precioItem);
  chk.disabled = !idLinea;
  chk.checked = !!idLinea;
  nota.textContent = '';
  // La línea que deja: los renglones que le quedan, con su nuevo precio.
  if (prev && prev !== idLinea) _revextRepartirLinea(prev);
  if (!idLinea) { inp.value = isNaN(base) ? '' : base; _revextValorar(inp); _revextFilaCambiada(inp); return; }
  const p = _revextRepartirLinea(idLinea);
  if (p) { nota.textContent = p.explicacion; _revextFilaCambiada(inp); return; }
  inp.value = isNaN(base) ? '' : base;
  _revextValorar(inp);
  _revextFilaCambiada(inp);
  const linea = DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
  if (linea?.Precio_Unitario) nota.textContent = `La línea tenía ${fmtPrecioUnit(linea.Precio_Unitario)} €: se sustituye por este precio.`;
}

// Precio de una línea a la que van VARIOS renglones de la factura: importe
// total facturado ÷ cantidad pedida. Vale para los dos casos de verdad: piezas
// de una misma unidad (termómetro 195,80 + sonda 87,25 para 1 → 283,05) y
// tipos, tallas o colores de un mismo artículo (cinta 4 × 16,32 para 4 → 16,32;
// escobillones 87,24 € para 36 → 2,42). La suma a secas dejó la cinta a 32,64 €
// el rollo (PEDNIYCOU3, 2026-12-07). null si la línea lleva un solo renglón.
function _revextPropuestaLinea(idLinea) {
  const cont = document.getElementById('revision-extraccion-contenido');
  const renglones = [];
  cont.querySelectorAll('.revext-fijo').forEach(tr => {
    if (tr.dataset.idLinea === idLinea) renglones.push({ cant: parseFloat(tr.dataset.cant), precio: parseFloat(tr.dataset.precio) });
  });
  cont.querySelectorAll('.revext-asig-linea').forEach(s => {
    if (s.value !== idLinea) return;
    const inp = cont.querySelector(`.revext-asig-precio[data-n="${s.dataset.n}"]`);
    renglones.push({ cant: parseFloat(inp.dataset.cant), precio: parseFloat(inp.dataset.precioItem) });
  });
  if (renglones.length < 2 || renglones.some(x => isNaN(x.cant) || isNaN(x.precio))) return null;
  const total = renglones.reduce((s, x) => s + importeRenglon(x.precio, x.cant), 0);
  const linea = DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
  const pedida = parseFloat(linea?.Cantidad_Pedida) > 0 ? parseFloat(linea.Cantidad_Pedida) : renglones.reduce((s, x) => s + x.cant, 0);
  if (!(pedida > 0)) return null;
  const precio = precioSinRedondear(total / pedida);
  return { precio, explicacion: `Esta línea lleva ${renglones.length} renglones de la factura: ${total.toFixed(2)} € en total ÷ ${pedida} pedidas = ${fmtPrecioUnit(precio)} €/ud. Cambia la cifra si no es así.` };
}

// «Poner N en la línea»: la cantidad pedida pasa a ser la facturada (asas:
// factura 5 bolsas, línea 1). Es lo que se recibirá y lo que cuenta
// Contabilidad, por eso se pregunta. Solo líneas sin recepción (editar).
async function _revextCantidadLinea(idLinea, cant, btn, importeFactura) {
  const linea = DATA.lineasPedido.find(l => l.ID_Linea === idLinea);
  if (!linea) return;
  const unidad = _unidadLineaPedido(linea) || 'ud';
  // Con el precio que tiene la línea AHORA, ¿sale lo que cobra la factura?
  // Si no, cambiar la cantidad lo empeora (asas: 5 × 56,55 = 282,75 € con una
  // factura de 56,55 €, desde una revisión abierta antes de cambiar el precio).
  const precioActual = parseFloat(linea.Precio_Unitario);
  if (importeFactura != null && precioActual > 0 && Math.abs(cant * precioActual - importeFactura) > cant * 0.005 + 0.01) {
    alert(`Con el precio que tiene ahora la línea (${fmtPrecioUnit(precioActual)} €), ${cant} ${unidad} serían ${importeRenglon(precioActual, cant).toFixed(2)} €, y la factura cobra ${Number(importeFactura).toFixed(2)} €.

No se cambia nada. Cierra y vuelve a abrir la revisión para ver los datos al día.`);
    return;
  }
  if (!confirm(`¿Cambiar la cantidad pedida de «${linea.Material}» de ${linea.Cantidad_Pedida} ${unidad} a ${cant} ${unidad}?\n\nEs la cantidad que se recibirá en el inventario y la que cuenta Contabilidad. Si en realidad es ${linea.Cantidad_Pedida} ${unidad} con más unidades dentro (una caja de 100), cancela y usa el otro botón, el del precio.`)) return;
  showLoading('Guardando...');
  try {
    const { linea: nueva } = await callEdgeFunction('gestionar-linea-pedido', { accion: 'editar', id_linea: idLinea, cantidad_pedida: cant });
    const idx = DATA.lineasPedido.findIndex(l => l.ID_Linea === idLinea);
    if (idx !== -1) DATA.lineasPedido[idx] = _lineaPedidoSbToObj(nueva);
    const fila = btn.closest('tr');
    const pedida = fila?.querySelector('.revext-pedida');
    if (pedida) pedida.textContent = cant;
    btn.closest('.revext-cant-aviso').outerHTML = `<div style="font-size:11px;margin-top:3px;color:var(--success,#15803d)">✓ La línea ahora es de ${cant}.</div>`;
    if (_revExtraccionActual) _revExtraccionActual.cambiada = true;
    showToast(`Cantidad pedida cambiada a ${cant}`, 'success');
  } catch (e) { showToast(e.message || 'No se pudo cambiar la cantidad', 'error'); console.error(e); }
  hideLoading();
}

// «Es 1 caja a 23,00 €»: la cantidad se queda y el precio de la fila pasa a
// ser el importe facturado ÷ lo pedido. Se guarda con 💾 Guardar, como los
// demás precios (así también va al histórico).
function _revextPrecioPorPedida(idLinea, precio, btn) {
  const cont = document.getElementById('revision-extraccion-contenido');
  const inp = cont.querySelector(`.revext-precio[data-id-linea="${idLinea}"]`);
  const chk = cont.querySelector(`.revext-check[data-id-linea="${idLinea}"]`);
  if (!inp || !chk) return;
  inp.value = precio;
  _revextValorar(inp);
  _revextFilaCambiada(inp);
  btn.closest('.revext-cant-aviso').outerHTML = `<div style="font-size:11px;margin-top:3px;color:var(--success,#15803d)">✓ Se guardará ${fmtPrecioUnit(precio)} €/ud al pulsar 💾 Guardar o ✓ Aceptar.</div>`;
}

// Pone el precio propuesto en todos los renglones asignados a esa línea (si
// solo queda uno, vuelve a su propio precio). Devuelve la propuesta o null.
function _revextRepartirLinea(idLinea) {
  const cont = document.getElementById('revision-extraccion-contenido');
  const p = _revextPropuestaLinea(idLinea);
  cont.querySelectorAll('.revext-asig-linea').forEach(s => {
    if (s.value !== idLinea) return;
    const inp = cont.querySelector(`.revext-asig-precio[data-n="${s.dataset.n}"]`);
    const base = parseFloat(inp.dataset.precioItem);
    inp.value = p ? p.precio : (isNaN(base) ? '' : base);
    _revextValorar(inp);
    _revextFilaCambiada(inp);
  });
  return p;
}

// Lado izquierdo de la revisión: la propia factura. PDF en <iframe> (visor del
// navegador), imagen en <img>. En móvil el visor se oculta por CSS y queda un
// botón para abrirla aparte.
async function _cargarVisorFactura(doc, visorId = 'revext-visor', abrirId = 'revext-abrir-movil') {
  const visor = document.getElementById(visorId);
  const abrir = document.getElementById(abrirId);
  if (!visor) return;
  visor.innerHTML = '<div class="empty-state" style="padding:24px">Cargando la factura…</div>';
  abrir.innerHTML = '';
  if (!doc?.Path) { visor.innerHTML = '<div class="empty-state" style="padding:24px">No se encuentra el archivo de la factura.</div>'; return; }
  try {
    const url = await urlDocumento(doc.Path);
    const esImagen = /\.(png|jpe?g|webp|gif)$/i.test(doc.Nombre_Archivo || doc.Path);
    visor.innerHTML = esImagen
      ? `<img src="${_escAttr(url)}" alt="Factura">`
      : `<iframe src="${_escAttr(url)}#view=FitH&navpanes=0" title="Factura"></iframe>`;
    abrir.innerHTML = `<button class="btn btn-secondary" style="width:100%" onclick="window.open('${_escAttr(url)}','_blank')">📄 Ver la factura</button>`;
  } catch (e) {
    visor.innerHTML = `<div class="empty-state" style="padding:24px">No se pudo cargar la factura: ${_escAttr(e.message || '')}</div>`;
  }
}

// Excepción puntual y deliberada a "no se pueden añadir líneas tras
// Presupuesto aprobado" (puedeAddLinea en verDetallePedido): a veces el
// proveedor factura un reactivo que no estaba en el presupuesto original.
// gestionar-linea-pedido/crear no tiene restricción de estado server-side
// (solo la acción 'editar' la tiene) — aquí simplemente se abre el modal de
// siempre, precargado, para que quede a criterio de quien lo confirma.
function anadirLineaDesdeSinMatch(idx) {
  if (!_revExtraccionActual) return;
  const { idDocumento, pedidoId, r } = _revExtraccionActual;
  const it = r.sin_match?.[idx];
  if (!it) return;
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  closeModal('modal-revision-extraccion');
  openModalNuevaLinea(pedidoId);
  setSourceLinea('libre', { reset: true });
  sv('linea-material-libre', it.material);
  _mostrarAvisoNoCat('linea', 'Se añadirá como material no catalogado.');
  sv('linea-material-unidades', it.unidad || '');
  sv('linea-cantidad', it.cantidad != null ? it.cantidad : '');
  sv('linea-precio', it.precio_unitario != null ? it.precio_unitario : '');
  sv('linea-obs', `No estaba en el pedido — detectada en ${doc?.Nombre_Archivo || 'el documento'} leído con IA`);
}

// Una fila de línea del detalle. Se usa tanto para las líneas normales como
// para las del apartado "Pendientes de pedir presupuesto" — son idénticas, lo
// único que cambia es dónde se pintan.
function _filaLineaPedido(l, p, puedeEditar) {
  const pedidoId = p.ID_Pedido;
  let unidadLinea = _unidadLineaPedido(l);
  unidadLinea = unidadLinea ? ' ' + unidadLinea : '';
  const estadoLinea = {'Pendiente':'badge-orange','Recibido parcialmente':'badge-blue','Recibido':'badge-green'}[l.Estado_Linea] || 'badge-gray';
  const puedeEliminar = puedeEditar && l.Estado_Linea === 'Pendiente';
  const equipoVinc = l.ID_Equipo ? DATA.equipos.find(e => e.ID_Activo === l.ID_Equipo) : null;
  // Material común: lo hereda de la ficha; el 🤝 de la línea lo cambia solo aquí.
  const esServicio = l.Tipo_Linea === 'Servicio';
  const esEquipo = l.Tipo_Linea === 'Equipo';
  const esComun = lineaEsComun(l); // false en equipo o servicio
  // Material recibido sin ficha en el catálogo: no entró en el inventario.
  const sinFichaRecibida = l.Tipo_Linea === 'Material' && !l.Sin_Inventario && !l.ID_Material
    && (parseFloat(l.Cantidad_Recibida) || 0) > 0 && !_materialDeLinea(l);
  // Servicio unido a su intervención: se da por realizado al cerrar la actuación.
  const interv = esServicio && l.ID_Intervencion ? DATA.intervenciones.find(i => i.ID_Intervencion === l.ID_Intervencion) : null;
  const intIdx = interv ? DATA.intervenciones.indexOf(interv) : -1;
  const infoServicio = !esServicio ? '' : interv
    ? `<div style="font-size:11px;margin-top:2px"><a href="#" onclick="openFichaIntervencion(${intIdx});return false">🔧 ${interv.ID_Intervencion} · ${_escAttr(interv.Tipo || '')} · ${_escAttr(interv.Estado || '')}</a> <span style="color:var(--text-muted)">— se da por realizado al cerrar la actuación</span></div>`
    : `<div style="font-size:11px;margin-top:2px;color:var(--warning,#b45309)">⚠ Sin intervención${puedeEditar ? ` · <a href="#" onclick="openModalUnirIntervencion('${l.ID_Linea}','${pedidoId}');return false">🔗 Unir</a>` : ''}</div>`;
  // Lo que encuentra el buscador de líneas (_filtrarLineasPedido).
  const textoBusqueda = [l.Material, l.Observaciones, l.ID_Linea, unidadLinea, l.Estado_Linea, l.Tipo_Linea,
    (l.Conceptos_Factura || []).map(c => c.concepto).join(' '),
    equipoVinc ? [equipoVinc.ID_Activo, equipoVinc.Tipo_Equipo, equipoVinc.Marca, equipoVinc.Modelo].join(' ') : ''].filter(Boolean).join(' ');
  return `<div class="linea-row" data-busca="${_escAttr(textoBusqueda)}">
    <div class="linea-nombre">${l.Material}${(l.Conceptos_Factura || []).length ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px" title="Solo en la hoja de pedido: así figura en la factura">🧾 En la hoja, como en la factura: ${l.Conceptos_Factura.map(c => _escAttr(c.concepto) + (c.cantidad != null ? ` ×${c.cantidad}` : '')).join(' · ')}</div>` : ''}${equipoVinc && !interv ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px">${esEquipo ? '🖥️' : '🔧'} ${equipoVinc.ID_Activo} — ${[equipoVinc.Tipo_Equipo,equipoVinc.Marca,equipoVinc.Modelo].filter(Boolean).join(' ')}</div>` : ''}${infoServicio}</div>
    <div class="linea-meta">
      <span>Ped: ${l.Cantidad_Pedida}${unidadLinea}</span>
      <span style="color:var(--text)">Rec: ${l.Cantidad_Recibida||'0'}${unidadLinea}</span>${l.Albaranes ? `
      <span style="color:var(--text-muted);font-size:11px" title="Albarán en que llegó">🧾 ${_escAttr(l.Albaranes)}</span>` : ''}
      <span class="badge ${estadoLinea}" style="font-size:10px">${l.Estado_Linea||'Pendiente'}</span>
      ${esServicio ? `<span class="badge badge-blue" style="font-size:10px">🔧 Servicio</span>` : ''}
      ${esEquipo ? `<span class="badge badge-blue" style="font-size:10px" title="Compra de un equipo: no entra en el inventario de fungibles">🖥️ Equipo</span>` : ''}
      ${l.Sin_Inventario && !esServicio && !esEquipo ? `<span class="badge badge-gray" style="font-size:10px" title="Se registra como recibido, pero no entra en el inventario">🚫 Sin inventario</span>` : ''}
      ${esComun ? `<span class="badge badge-purple" style="font-size:10px" title="Va a la partida &quot;${CICLO_MATERIAL_COMUN}&quot; y, en Trebello, a su propia hoja">🤝 Común</span>` : ''}
    </div>
    <div class="linea-actions">
      ${puedeEditar && !esServicio && !esEquipo ? `<button class="icon-btn" title="${esComun ? 'Quitar de material común (solo esta línea)' : 'Marcar como material común (solo esta línea)'}" onclick="toggleLineaComun('${l.ID_Linea}','${pedidoId}')" style="${esComun ? '' : 'opacity:.45'}">🤝</button>` : ''}
      ${puedeEditar ? `<button class="icon-btn" title="Cómo se nombra en la hoja de pedido (otra forma de expresarlo, referencias…)" onclick="openModalConceptoFactura('${l.ID_Linea}','${pedidoId}')" style="${(l.Conceptos_Factura || []).length ? '' : 'opacity:.45'}">🧾</button>` : ''}
      ${puedeEditar && (l.Estado_Linea || 'Pendiente') === 'Pendiente' ? `<button class="icon-btn" title="Editar línea" onclick="openModalEditarLinea('${l.ID_Linea}','${pedidoId}')">✏️</button>` : ''}
      ${puedeEditar && !interv && l.Estado_Linea !== 'Recibido' && ['Presupuesto aprobado','Recepción parcial','Recepción completa'].includes(p.Estado) ? `<button class="icon-btn" title="Registrar recepción" onclick="openModalRecepcion('${l.ID_Linea}','${pedidoId}')">📥</button>` : ''}
      ${puedeEditar && sinFichaRecibida ? `<button class="icon-btn" title="Se recibió sin ficha en el catálogo, así que no entró en el inventario. Darle ficha y meter lo recibido" onclick="darFichaLineaRecibida('${l.ID_Linea}','${pedidoId}')">🏷️</button>` : ''}
      ${puedeEliminar ? `<button class="icon-btn danger" title="Eliminar línea" onclick="eliminarLineaPedido('${l.ID_Linea}','${pedidoId}')">🗑️</button>` : ''}
    </div>
  </div>`;
}

// "716.00 € · ✓ cuadra con las líneas" — para la franja de "Hoja de pedido".
function _resumenHojaFactura(p) {
  const suma = (p.Hoja_Factura || []).reduce((s, c) => s + importeRenglon(c.precio_unitario, c.cantidad != null ? c.cantidad : 1), 0);
  const conPrecio = (p.Hoja_Factura || []).filter(c => c.id_historico).length;
  const precios = conPrecio ? ` · 📦 ${conPrecio} con precio en el histórico` : '';
  return `${suma.toFixed(2)} € sin IVA${_comparaConReferenciaHoja(p.ID_Pedido, suma, 'factura')}${precios}`;
}

// Con qué se compara la suma de la hoja como la factura: con la factura leída
// con IA si la hay (la hoja tiene que ser la factura, 2026-12-07), y si no,
// con las líneas (precio × cantidad pedida, que lleva redondeos).
function _totalFacturaLeida(pedidoId) {
  const doc = facturaLeidaVigenteDe(pedidoId);
  if (!doc) return null;
  return doc.Datos_Extraidos.items.reduce((s, i) => s + importeRenglon(i.precio_unitario, i.cantidad != null ? i.cantidad : 1), 0);
}
function _comparaConReferenciaHoja(pedidoId, suma) {
  const fact = _totalFacturaLeida(pedidoId);
  if (fact != null) return Math.abs(suma - fact) < 0.01 ? ' · ✓ igual que la factura leída' : ` · ⚠ la factura leída suma ${fact.toFixed(2)} €`;
  const imp = DATA.lineasPedido.filter(l => l.Pedido === pedidoId)
    .reduce((s, l) => s + importeRenglon(l.Precio_Unitario, l.Cantidad_Pedida), 0);
  return imp ? (Math.abs(suma - imp) < 0.01 ? ' · ✓ cuadra con las líneas' : ` · ⚠ las líneas suman ${imp.toFixed(2)} €`) : '';
}

// Coste total del pedido: líneas (precio × cantidad pedida) + gasto extra, sin
// IVA, como la base de la factura. Si hay factura leída y no cuadra con ella, se dice; y si las líneas ya
// suman la factura, el gasto extra la está contando dos veces (2026-12-09: un
// importe global puesto como gasto extra y, además, repartido entre las líneas).
function _cuadreCostePedido(p) {
  const gasto = parseFloat(p.Gasto_Extra_Importe) || 0;
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === p.ID_Pedido)
    .reduce((s, l) => s + (parseFloat(l.Precio_Unitario) || 0) * (parseFloat(l.Cantidad_Pedida) || 0), 0);
  const doc = facturaLeidaVigenteDe(p.ID_Pedido);
  const fact = doc ? _totalFacturaLeida(p.ID_Pedido) + (Number(doc.Datos_Extraidos.cargo_extra?.importe) || 0) : null;
  const margen = 0.05;
  const descuadre = fact != null && Math.abs(lineas + gasto - fact) >= margen;
  return { gasto, lineas, coste: lineas + gasto, fact, descuadre, doble: descuadre && gasto > 0 && Math.abs(lineas - fact) < margen };
}
function _costeTotalPedidoHtml(p) {
  const { gasto, lineas, coste, fact, descuadre, doble } = _cuadreCostePedido(p);
  if (!(coste > 0)) return '—';
  let aviso = '';
  if (fact != null) {
    if (descuadre) {
      aviso = `<div style="font-size:12px;font-weight:400;color:#92400e;margin-top:3px">⚠ La factura suma ${fact.toFixed(2)} € sin IVA${doble
        ? `: las líneas ya suman eso y el gasto extra (${gasto.toFixed(2)} €) lo cuenta otra vez. <button class="btn btn-secondary" style="font-size:11px;padding:1px 8px;margin-left:4px" onclick="_quitarGastoExtra('${p.ID_Pedido}', true)">Quitar el gasto extra</button>`
        : ` y aquí salen ${coste.toFixed(2)} € (líneas ${lineas.toFixed(2)} €${gasto ? ` + gasto extra ${gasto.toFixed(2)} €` : ''}).`}</div>`;
    }
  }
  return `${coste.toFixed(2)} €${aviso}`;
}

function verDetallePedido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (!p) return;
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const docsProv = facturasProveedorDe(pedidoId);
  const presupuestosProv = presupuestosProveedorDe(pedidoId);
  const puedeEditar  = getUserRole() === 'Administrador' || getUserRole() === 'Gestor';
  const puedeAddLinea = ['Abierto','Presupuesto solicitado','Presupuesto aprobado'].includes(p.Estado) && puedeEditar;
  // Líneas metidas cuando el presupuesto ya estaba solicitado: van en su propio
  // apartado hasta que se les pide presupuesto aparte (ver el bloque
  // "Pendientes de pedir presupuesto" más abajo y marcarPresupuestoSolicitado).
  const lineasPendientes  = lineas.filter(l => l.Presupuesto_Pendiente === 'Sí');
  const lineasSolicitadas = lineas.filter(l => l.Presupuesto_Pendiente !== 'Sí');
  const cont = document.getElementById('pedido-detalle-contenido');
  cont.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-header">
        <div><div class="card-title">${p.Nombre_Lista}</div><div style="font-size:12px;color:var(--text-muted);margin-top:2px">${p.ID_Pedido}</div></div>
        <div style="display:flex;gap:8px;align-items:center">
          ${DATA.lineasPedido.some(l => l.Pedido === p.ID_Pedido && l.Tipo_Linea !== 'Material') ? `<span class="badge badge-blue" style="font-size:10px" title="Lleva algún equipo o servicio">🔧 Equipo/servicio</span>` : ''}
          <span class="estado-pedido ${estadoPedidoClass(p.Estado)}">${p.Estado}</span>
          ${puedeEditar && !['Recepción parcial','Recepción completa','Archivado'].includes(p.Estado) ? `<button class="btn btn-secondary" onclick="openModalEstadoPedido('${p.ID_Pedido}')">🔄 Estado</button>` : ''}
          ${puedeHacer('eliminarItems') ? `<button class="icon-btn" title="Eliminar pedido" onclick="eliminarPedido('${p.ID_Pedido}')" style="color:var(--danger,#dc2626)">🗑️</button>` : ''}
        </div>
      </div>
      <div style="padding:16px 20px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px">
        <div class="detail-item"><div class="detail-label">Proveedor</div><div class="detail-value" style="display:flex;align-items:center;gap:8px">${p.Proveedor||'—'}${puedeEditar && !['Presupuesto aprobado','Recepción parcial','Recepción completa'].includes(p.Estado) ? `<button class="icon-btn" title="Cambiar proveedor" onclick="openModalEditarProveedor('${p.ID_Pedido}')" style="font-size:12px;padding:2px 6px">✏️</button>` : ''}</div></div>
        <div class="detail-item"><div class="detail-label">Creado</div><div class="detail-value">${formatDate(p.Fecha_Creacion)||'—'}</div></div>
        <div class="detail-item"><div class="detail-label">Presupuesto</div><div class="detail-value">${formatDate(p.Fecha_Presupuesto)||'—'}</div></div>
        <div class="detail-item"><div class="detail-label">Aprobado</div><div class="detail-value">${formatDate(p.Fecha_Aprobacion)||'—'}</div></div>
        <div class="detail-item"><div class="detail-label">Nº Factura</div><div class="detail-value">${p.Numero_Factura||'—'}</div></div>
        <div class="detail-item"><div class="detail-label">Fecha factura</div><div class="detail-value">${formatDate(p.Fecha_Factura)||'—'}</div></div>
        <div class="detail-item"><div class="detail-label">Coste total (sin IVA)</div><div class="detail-value">${_costeTotalPedidoHtml(p)}</div></div>
        <div class="detail-item"><div class="detail-label">Gasto extra</div><div class="detail-value" style="display:flex;align-items:center;gap:8px">${parseFloat(p.Gasto_Extra_Importe)>0 ? `${p.Gasto_Extra_Concepto||'Gasto extra'} · ${parseFloat(p.Gasto_Extra_Importe).toFixed(2)} €` : '—'}${puedeEditar ? `<button class="icon-btn" title="Añadir/editar gasto extra" onclick="openModalGastoExtra('${p.ID_Pedido}')" style="font-size:12px;padding:2px 6px">✏️</button>` : ''}</div></div>
      </div>
      ${puedeEditar ? (() => {
        // Orden = orden real del trámite: primero llega la factura del proveedor,
        // luego se prepara la hoja. Las dos vías (Trebello / hoja a mano) son
        // alternativas. Ver "Ficha del pedido: documentación" en docs/modulo-pedidos.md.
        const enTrebello = !!(p.Trebello_Pedido_Id || p.Trebello_Pedido_Comun_Id);
        const hojaGenerada = p.Doc_Hoja_Generada === 'TRUE';
        const enviadaAMano = !enTrebello && p.Doc_Enviada_Jefatura === 'TRUE';
        const conHojaFactura = (p.Hoja_Factura || []).length > 0;
        // Con factura leída, la hoja es la factura: sin elegir (2026-12-07).
        const facturaLeida = !!facturaLeidaVigenteDe(pedidoId);
        // Sin la factura del proveedor no hay hoja ni Trebello (2026-12-09): la
        // hoja tiene que llevar lo que dice la factura. Lo ya tramitado antes
        // de esta regla se sigue enseñando.
        const sinFactura = !docsProv.length && !enTrebello && !hojaGenerada && !enviadaAMano;
        // Un presupuesto o una factura del proveedor. 📋 abre su revisión: la
        // del presupuesto (líneas, unidades, precios) o la de la factura.
        const filaDocProv = d => {
          const pres = esPresupuestoDoc(d);
          const sustituido = esDocSustituido(d);
          const revisar = pres ? `abrirModalRevisionPresupuesto('${d.ID_Documento}','${pedidoId}')` : `abrirModalRevisionExtraccion('${d.ID_Documento}','${pedidoId}')`;
          const aprobado = pres && d.Datos_Extraidos?.aprobado_en ? ` · <span style="color:var(--success)">✓ aprobado ${formatDate(String(d.Datos_Extraidos.aprobado_en).slice(0, 10))}</span>` : '';
          return `<div class="linea-row"${sustituido ? ' style="opacity:.55"' : ''}>
              <div class="linea-nombre">${sustituido ? '<s>' : ''}${_escAttr(d.Nombre_Archivo)}${sustituido ? '</s>' : ''}<div style="font-size:11px;color:var(--text-muted);margin-top:2px">${formatDate(d.Fecha_Subida)||''}${sustituido ? ` · versión anterior: la sustituye la última que subiste, que es la que cuenta` : aprobado}</div></div>
              <div class="linea-actions">
                ${sustituido ? '' : d.Datos_Extraidos
                  ? `<button class="icon-btn" title="${pres ? 'Revisar el presupuesto' : 'Ver datos leídos con IA'}" onclick="${revisar}">📋</button>
                     ${iaActivada() ? `<button class="icon-btn" title="Releer con IA" onclick="leerDocumentoConIA('${d.ID_Documento}','${pedidoId}')">🔄</button>` : ''}`
                  : iaActivada() ? `<button class="icon-btn" title="Leer con IA" onclick="leerDocumentoConIA('${d.ID_Documento}','${pedidoId}')">🤖</button>` : ''}
                <button class="icon-btn" title="Abrir" onclick="abrirDocumento('${_escAttr(d.Path)}')">📄</button>
                <button class="icon-btn danger" title="Eliminar documento" onclick="eliminarDocumentoProveedor('${d.ID_Documento}','${pedidoId}')">🗑️</button>
              </div>
            </div>`;
        };
        const tit = t => `<div style="font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em">${t}</div>`;
        const btn = 'class="btn btn-secondary" style="font-size:12px;padding:4px 12px"';
        // Con una vía hecha, la otra se atenúa (sigue usable).
        const tarjeta = (activa, atenuada, cuerpo) => `<div style="border:1.5px solid ${activa ? 'var(--success)' : 'var(--border)'};border-radius:var(--radius-sm);padding:12px 14px;display:flex;flex-direction:column;gap:8px;${atenuada ? 'opacity:.55' : ''}">${cuerpo}</div>`;
        return `<div style="padding:0 20px 16px 20px;border-top:1px solid var(--border);margin-top:4px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;padding-top:14px;flex-wrap:wrap;gap:8px">
          ${tit('1 · Documentación del proveedor')}
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button data-accion="pedidos.link-proveedor" ${btn} onclick="abrirModalLinkProveedor('${pedidoId}')">🔗 Link para proveedor</button>
          </div>
        </div>
        ${puedeEditar ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:12px">
          ${[['presupuesto', '📑 Presupuesto', 'se lee con IA y se comprueba contra las líneas'], ['factura', '📎 Factura', 'súbela tú, sin esperar a la casa comercial']].map(([tipo, txt, para]) => `<div class="zona-pegar" tabindex="0" title="Arrastra aquí el adjunto desde Outlook, o haz clic para buscar el archivo: ${para}"
            onclick="elegirDocumentoProveedor('${pedidoId}','${tipo}')"
            onpaste="pegarDocumentoProveedor(event,'${pedidoId}','${tipo}')"
            ondragover="event.preventDefault();this.classList.add('encima')" ondragleave="this.classList.remove('encima')"
            ondrop="soltarDocumentoProveedor(event,'${pedidoId}','${tipo}')">
            <strong>${txt}</strong><span>Arrástralo aquí o haz clic para buscarlo</span>
          </div>`).join('')}
        </div>` : ''}
        ${presupuestosProv.length ? `<div style="font-size:13px;font-weight:500;margin-bottom:6px">📑 Presupuesto${presupuestosProv.length > 1 ? ` <span style="font-weight:400;color:var(--text-muted);font-size:12px">· cuenta el último; ${presupuestosProv.length - 1 > 1 ? `${presupuestosProv.length - 1} versiones anteriores` : 'una versión anterior'}</span>` : ''}</div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">${presupuestosProv.map(filaDocProv).join('')}</div>` : ''}
        <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:default">
          <input type="checkbox" ${docsProv.length?'checked':''} disabled style="width:16px;height:16px">
          <span style="${docsProv.length?'color:var(--success);font-weight:500':'color:var(--text-soft)'}">📎 Factura subida${docsProv.length > 1 ? ` <span style="font-weight:400;color:var(--text-muted);font-size:12px">· cuenta la última; ${docsProv.length - 1 > 1 ? `${docsProv.length - 1} versiones anteriores` : 'una versión anterior'}</span>` : ''}</span>
        </label>
        ${docsProv.length ? `<div style="margin-top:10px;display:flex;flex-direction:column;gap:8px">
            ${docsProv.map(filaDocProv).join('')}
          </div>` : `<div style="font-size:12px;color:var(--text-muted);margin-top:6px">Pulsa "🔗 Link para proveedor" y compártelo con la casa comercial${puedeEditar ? ', o arrástrala tú al recuadro «📎 Factura»' : ''}.</div>`}

        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;padding-top:14px;margin-top:16px;border-top:1px solid var(--border);flex-wrap:wrap;gap:8px">
          ${tit('2 · Hoja de pedido')}
          ${lineas.length ? `<button ${btn} onclick="abrirModalPrecios('${p.ID_Pedido}')">💶 Precios</button>` : ''}
        </div>
        ${lineas.length && facturaLeida && !conHojaFactura ? `<div style="font-size:13px;padding:8px 12px;margin-bottom:14px;background:#fef3c7;color:#92400e;border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span>🧾 La hoja de pedido tiene que llevar lo mismo que la factura. Revisa sus artículos y guárdalos antes de enviarla.</span>
          <button class="btn btn-primary" style="font-size:12px;padding:4px 12px" onclick="openModalHojaFactura('${p.ID_Pedido}')">Preparar la hoja con la factura →</button>
        </div>` : ''}
        ${sinFactura ? `<div style="font-size:13px;padding:10px 12px;background:var(--bg);border:1px dashed var(--border);border-radius:var(--radius-sm);color:var(--text-soft)">📎 Sube primero la factura del proveedor (arriba, en «📎 Factura», o con el link para la casa comercial). Hasta entonces no se puede hacer la hoja de pedido ni enviarlo a Trebello.</div>` : `
        ${lineas.length && !facturaLeida ? `<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">¿Qué artículos salen en la hoja?</div>
        <div class="toggle-source" style="max-width:460px;margin-bottom:${conHojaFactura ? '8px' : '14px'}">
          <button class="${conHojaFactura ? '' : 'active'}" onclick="elegirArticulosHoja('${p.ID_Pedido}','lineas')">Las líneas del pedido</button>
          <button class="${conHojaFactura ? 'active' : ''}" onclick="elegirArticulosHoja('${p.ID_Pedido}','factura')" title="Cuando la casa comercial factura el pedido con otros artículos">Los de la factura</button>
        </div>` : ''}
        ${lineas.length ? `
        ${conHojaFactura ? `<div style="font-size:13px;padding:8px 12px;margin-bottom:14px;background:var(--accent-light);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span>🧾 <strong>${p.Hoja_Factura.length} artículos de la factura</strong> en lugar de las líneas · ${_resumenHojaFactura(p)}</span>
          <button class="btn btn-secondary" style="font-size:11px;padding:2px 10px" onclick="openModalHojaFactura('${p.ID_Pedido}')">✏️ Revisar</button>
        </div>` : ''}` : ''}

        <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">¿Cómo se tramita? Una de las dos:</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">
          ${tarjeta(enTrebello, enviadaAMano, `
            <div style="font-weight:600;font-size:13px">📤 Por Trebello</div>
            <div style="font-size:12px;color:var(--text-muted)">Deposita el pedido y las facturas en Compras de Trebello. La hoja la genera y la firma allí la jefa: no hace falta generarla aquí. El pedido se archiva solo cuando esté enviado y recibido todo.</div>
            ${enTrebello ? `<div style="display:flex;align-items:center;gap:8px;font-size:13px;flex-wrap:wrap">
                <span style="color:var(--success);font-weight:500">✓ Enviado${p.Trebello_Pedido_Id && p.Trebello_Pedido_Comun_Id ? ' (2 hojas)' : ''}${p.Fecha_Envio_Trebello ? ` · ${formatDate(p.Fecha_Envio_Trebello.slice(0,10))}` : ''}</span>
                ${TREBELLO_URL ? `<a href="${TREBELLO_URL}/gl/compras?tab=pedidos" target="_blank" rel="noopener" class="btn btn-secondary" style="font-size:11px;padding:2px 10px;text-decoration:none">↗ Ver en Trebello</a>` : ''}
              </div>
              <button class="btn btn-secondary" style="font-size:11px;padding:2px 10px;align-self:flex-start" onclick="enviarPedidoATrebello('${p.ID_Pedido}')" title="Solo si has cambiado algo del pedido después de enviarlo">↻ Actualizar en Trebello</button>`
            : (lineas.length ? `<button class="btn btn-primary" style="font-size:12px;padding:4px 12px;align-self:flex-start" onclick="enviarPedidoATrebello('${p.ID_Pedido}')">📤 Enviar a Trebello</button>`
              : `<div style="font-size:12px;color:var(--text-muted)">Añade primero las líneas del pedido.</div>`)}`)}
          ${tarjeta(enviadaAMano, enTrebello, `
            <div style="font-weight:600;font-size:13px">📄 Hoja a mano</div>
            <div style="font-size:12px;color:var(--text-muted)">Generas tú la hoja de pedido y la mandas a secretaría.</div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <button class="btn ${hojaGenerada || enTrebello ? 'btn-secondary' : 'btn-primary'}" style="font-size:12px;padding:4px 12px" onclick="abrirGeneradorHoja('${p.ID_Pedido}')">📄 ${hojaGenerada ? 'Volver a generar' : 'Generar hoja'}</button>
              ${p.Doc_Hoja_Path ? `<button class="btn btn-secondary" style="font-size:11px;padding:2px 10px" onclick="abrirDocumento('${p.Doc_Hoja_Path}')">📥 Abrir hoja</button>` : ''}
            </div>
            ${enTrebello ? '' : `<label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer" title="El pedido se archiva solo cuando esté enviada y recibido todo">
              <input type="checkbox" id="chk-enviada-jefatura" ${p.Doc_Enviada_Jefatura==='TRUE'?'checked':''} onchange="toggleDocPedido('${p.ID_Pedido}','Doc_Enviada_Jefatura',this.checked)" style="width:16px;height:16px">
              <span style="${p.Doc_Enviada_Jefatura==='TRUE'?'color:var(--success);font-weight:500':'color:var(--text-soft)'}">📬 Ya la he enviado a secretaría</span>
            </label>
            <div style="font-size:11px;color:var(--text-muted)">El pedido se archiva solo cuando esté enviada y recibido todo.</div>`}`)}
        </div>`}

        ${p.Estado!=='Archivado' && (enTrebello || p.Doc_Enviada_Jefatura==='TRUE') ? `<div style="margin-top:14px"><button class="btn btn-secondary" onclick="_darPedidoPorTerminado('${p.ID_Pedido}', true)">📦 Archivar pedido</button></div>` : ''}
        ${p.Estado==='Archivado' ? `<div style="margin-top:18px;padding:10px 14px;border:1.5px dashed var(--danger,#dc2626);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <span style="font-size:12px;color:var(--text-muted)">⚠️ <strong style="color:var(--danger,#dc2626)">Solo en casos muy excepcionales:</strong> el pedido está tramitado y terminado. Sácalo del archivo únicamente si se archivó por error.</span>
          <button class="btn btn-secondary" style="font-size:11px;padding:2px 10px;color:var(--danger,#dc2626);border-color:var(--danger,#dc2626)" onclick="desarchivarPedido('${p.ID_Pedido}')">↩︎ Desarchivar</button>
        </div>` : ''}
      </div>`;
      })() : ''}
    </div>
    <div class="card">
      <div class="card-header">
        <div class="card-title">Líneas del pedido (${lineas.length})</div>
        <div style="display:flex;gap:8px">
          ${puedeEditar && lineasSolicitadas.length ? `<button data-accion="pedidos.email-proveedor" class="btn btn-secondary" style="font-size:12px;padding:4px 12px" onclick="abrirModalEmailPedido('${pedidoId}')">✉️ Email al proveedor</button>` : ''}
          ${puedeEditar && ['Presupuesto aprobado','Recepción parcial'].includes(p.Estado) && lineas.some(l => l.Estado_Linea !== 'Recibido') ? `<button class="btn btn-primary" style="font-size:12px;padding:4px 12px" onclick="openModalRecepcionMasiva('${pedidoId}')">📥 Recibir albarán</button>` : ''}
          ${puedeAddLinea ? `<button class="btn btn-secondary" onclick="anadirLineaPedido('${pedidoId}')">+ Añadir línea</button>` : ''}
        </div>
      </div>
      <div style="padding:12px 16px">
        ${lineas.length > 1 ? `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <input type="search" id="buscar-lineas-pedido" placeholder="🔍 Buscar en las líneas (nombre, observaciones, texto de la factura…)" value="${_escAttr(_busqLineasPedido[pedidoId] || '')}"
                 oninput="_busqLineasPedido['${pedidoId}']=this.value;_filtrarLineasPedido(this.value)" style="flex:1">
          <span id="buscar-lineas-pedido-cuenta" style="font-size:12px;color:var(--text-muted);white-space:nowrap"></span>
        </div>
        <div id="buscar-lineas-pedido-nada" class="empty-state" style="padding:16px;display:none">Ninguna línea coincide con la búsqueda.</div>` : ''}
        ${!lineas.length ? `<div class="empty-state" style="padding:24px"><div class="empty-state-icon">📝</div><div class="empty-state-title">Sin líneas todavía</div></div>` :
          _lineasPorRecibirYRecibidas(lineasSolicitadas, p, puedeEditar)}
        ${lineasPendientes.length ? `<div style="margin-top:${lineasSolicitadas.length ? '18px' : '0'};border:1px solid var(--warning);border-radius:var(--radius-sm);overflow:hidden">
          <div style="padding:10px 14px;background:var(--warning-light);display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <div style="font-size:13px;font-weight:600;color:var(--warning)">⏳ Pendientes de pedir presupuesto (${lineasPendientes.length})</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:3px;max-width:52ch">${p.Estado === 'Presupuesto solicitado' || p.Estado === 'Abierto' ? 'Se añadieron después de solicitar el presupuesto, así que no van en el que ya pediste' : 'Se añadieron con el presupuesto ya aprobado, así que no van en él'}: hay que solicitarlas aparte. Cuando lo hagas, márcalas y se juntan con el resto.</div>
            </div>
            ${puedeEditar ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
              <button data-accion="pedidos.email-proveedor" class="btn btn-secondary" style="font-size:12px;padding:4px 12px;white-space:nowrap" onclick="abrirModalEmailPedido('${pedidoId}','pendientes')">✉️ Email de ampliación</button>
              <button class="btn btn-primary" style="font-size:12px;padding:4px 12px;white-space:nowrap" onclick="marcarPresupuestoSolicitado('${pedidoId}')">✅ Ya las he solicitado</button>
            </div>` : ''}
          </div>
          <div style="padding:6px 14px 10px 14px">
            ${lineasPendientes.map(l => _filaLineaPedido(l, p, puedeEditar)).join('')}
          </div>
        </div>` : ''}
      </div>
    </div>`;
  _filtrarLineasPedido(_busqLineasPedido[pedidoId] || '');
  showPage('pedido-detalle');
}

// Líneas del pedido: primero lo que queda por recibir y, aparte y plegado, lo
// ya recibido entero (Paloma, 2026-12-10: en pedidos largos costaba ver qué
// faltaba). Si está todo recibido, o nada, salen todas como siempre.
function _lineasPorRecibirYRecibidas(lineas, p, puedeEditar) {
  const fila = l => _filaLineaPedido(l, p, puedeEditar);
  const recibidas = lineas.filter(l => l.Estado_Linea === 'Recibido');
  const porRecibir = lineas.filter(l => l.Estado_Linea !== 'Recibido');
  if (!recibidas.length || !porRecibir.length) return lineas.map(fila).join('');
  return `<div style="font-size:12px;font-weight:600;color:var(--warning,#b45309);margin-bottom:4px">📦 Por recibir (${porRecibir.length})</div>
    ${porRecibir.map(fila).join('')}
    <details class="lineas-recibidas" style="margin-top:14px;border-top:1px solid var(--border);padding-top:8px">
      <summary style="cursor:pointer;font-size:12px;font-weight:600;color:var(--success,#16a34a)">✅ Ya recibidas (${recibidas.length})</summary>
      <div style="margin-top:6px">${recibidas.map(fila).join('')}</div>
    </details>`;
}

// Buscador de las líneas de la ficha del pedido (2026-12-07: pedidos de 40+
// líneas). Filtra en pantalla, sin volver a pintar; la búsqueda se guarda por
// pedido para que siga puesta tras editar una línea (verDetallePedido repinta).
const _busqLineasPedido = {};
function _filtrarLineasPedido(query) {
  const cont = document.getElementById('pedido-detalle-contenido');
  if (!cont) return;
  const filas = Array.from(cont.querySelectorAll('.linea-row[data-busca]'));
  let visibles = 0;
  filas.forEach(f => {
    const ok = coincideBusqueda([f.dataset.busca || ''], query);
    f.style.display = ok ? '' : 'none';
    if (ok) visibles++;
  });
  // Lo encontrado entre las ya recibidas (plegadas) se despliega.
  const plegadas = cont.querySelector('details.lineas-recibidas');
  if (plegadas && String(query || '').trim() && Array.from(plegadas.querySelectorAll('.linea-row[data-busca]')).some(f => f.style.display !== 'none')) plegadas.open = true;
  const cuenta = document.getElementById('buscar-lineas-pedido-cuenta');
  if (cuenta) cuenta.textContent = String(query || '').trim() ? `${visibles} de ${filas.length}` : '';
  const nada = document.getElementById('buscar-lineas-pedido-nada');
  if (nada) nada.style.display = filas.length && !visibles ? '' : 'none';
}

// ============================================================
// MODALES PEDIDOS / SOLICITUDES
// ============================================================
// ── Servicio ↔ intervención (2026-11-19) ──────────────────────────────
// Un servicio de un pedido es la parte económica de una intervención sobre un
// equipo existente. Al elegir el equipo se ofrecen sus intervenciones (también
// las cerradas: la factura suele llegar después) o crear una nueva.
const _idEquipoDeIntervencion = i => (i.Equipo || '').split(' – ')[0].trim();

function _intervencionesDeEquipo(idEquipo) {
  return DATA.intervenciones
    .filter(i => _idEquipoDeIntervencion(i) === idEquipo)
    .sort((a, b) => String(b.Fecha_Realizacion || b.Fecha_Planificada || '').localeCompare(String(a.Fecha_Realizacion || a.Fecha_Planificada || '')))
    .slice(0, 10);
}

function _htmlOpcionesIntervencion(idEquipo, name, conNueva, onchange) {
  const lista = _intervencionesDeEquipo(idEquipo);
  const fila = (valor, html, marcada) => `<label style="display:flex;gap:8px;align-items:flex-start;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:6px;cursor:pointer;font-size:13px">
      <input type="radio" name="${name}" value="${valor}" ${marcada ? 'checked' : ''} onchange="${onchange || ''}" style="margin-top:3px;flex:none"><span>${html}</span></label>`;
  const opciones = lista.map(i => {
    const fecha = formatDate(i.Fecha_Realizacion || i.Fecha_Planificada) || 'sin fecha';
    const yaEnPedido = DATA.lineasPedido.some(l => l.ID_Intervencion === i.ID_Intervencion);
    return fila(i.ID_Intervencion, `<strong>${i.ID_Intervencion}</strong> · ${_escAttr(i.Tipo || '—')} · ${fecha} · ${_escAttr(i.Estado || '')}${i.Proveedor ? ' · ' + _escAttr(i.Proveedor) : ''}
      ${i.Descripcion_Actuacion ? `<div style="font-size:11px;color:var(--text-muted)">${_escAttr(i.Descripcion_Actuacion.slice(0, 90))}</div>` : ''}
      ${yaEnPedido ? '<div style="font-size:11px;color:var(--warning,#b45309)">Ya está en un pedido</div>' : ''}`, false);
  }).join('');
  const nueva = conNueva ? fila('nueva', '＋ <strong>Nueva intervención</strong> <span style="font-size:11px;color:var(--text-muted)">(queda planificada en el equipo)</span>', !lista.length) : '';
  return (opciones || '<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">Este equipo no tiene intervenciones todavía.</div>') + nueva;
}

function _pintarIntervencionesLinea(idEquipo) {
  const grupo = document.getElementById('linea-interv-group');
  if (!idEquipo) { grupo.style.display = 'none'; document.getElementById('linea-interv-tipo-group').style.display = 'none'; return; }
  document.getElementById('linea-interv-lista').innerHTML = _htmlOpcionesIntervencion(idEquipo, 'linea-interv', true, '_onElegirIntervencionLinea()');
  grupo.style.display = '';
  _onElegirIntervencionLinea();
}

function _onElegirIntervencionLinea() {
  const elegida = document.querySelector('input[name="linea-interv"]:checked')?.value || '';
  document.getElementById('linea-interv-tipo-group').style.display = elegida === 'nueva' ? '' : 'none';
  // Descripción propuesta a partir de la intervención elegida (editable).
  const i = DATA.intervenciones.find(x => x.ID_Intervencion === elegida);
  if (i && !v('linea-servicio-desc')) {
    const eq = DATA.equipos.find(e => e.ID_Activo === _idEquipoDeIntervencion(i));
    sv('linea-servicio-desc', [i.Tipo, eq ? [eq.Tipo_Equipo, eq.Marca, eq.Modelo].filter(Boolean).join(' ') : _idEquipoDeIntervencion(i)].filter(Boolean).join(' — '));
  }
}

// Unir una línea de servicio ya existente a su intervención.
function openModalUnirIntervencion(lineaId, pedidoId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  if (!l) return;
  sv('unir-int-linea-id', lineaId);
  sv('unir-int-pedido-id', pedidoId);
  document.getElementById('unir-int-linea').textContent = l.Material;
  const sel = document.getElementById('unir-int-equipo');
  sel.innerHTML = '<option value="">— Elige el equipo —</option>' + [...DATA.equipos]
    .sort((a, b) => (a.ID_Activo || '').localeCompare(b.ID_Activo || ''))
    .map(e => `<option value="${_escAttr(e.ID_Activo)}">${_escAttr(e.ID_Activo)} — ${_escAttr([e.Tipo_Equipo, e.Marca, e.Modelo].filter(Boolean).join(' '))}</option>`).join('');
  sel.value = l.ID_Equipo || '';
  _pintarIntervencionesUnir();
  openModal('modal-unir-intervencion');
}

function _pintarIntervencionesUnir() {
  const idEquipo = v('unir-int-equipo');
  document.getElementById('unir-int-lista').innerHTML = idEquipo
    ? _htmlOpcionesIntervencion(idEquipo, 'unir-int', false)
    : '<div style="font-size:12px;color:var(--text-muted)">Elige primero el equipo.</div>';
}

function buscarEquipoLinea(query) {
  const list = document.getElementById('linea-equipo-autocomplete');
  if (!list) return;
  if (!query || query.length < 1) { list.classList.remove('open'); return; }
  const resultados = DATA.equipos.filter(eq =>
    coincideBusqueda([eq.ID_Activo, eq.Tipo_Equipo, eq.Marca, eq.Modelo], query)
  ).slice(0, 8);
  if (!resultados.length) { list.classList.remove('open'); return; }
  list.innerHTML = resultados.map(eq => {
    const desc = [eq.Tipo_Equipo, eq.Marca, eq.Modelo].filter(Boolean).join(' ');
    const ubi  = eq.Ubicacion ? getNombreUbicacion(eq.Ubicacion) : '';
    const meta = [desc, ubi].filter(Boolean).join(' · ');
    const label = (eq.ID_Activo + ' — ' + desc).replace(/'/g,"\\'");
    return `<div class="autocomplete-item" onclick="seleccionarEquipoLinea('${eq.ID_Activo}','${label}')">
      <div><div class="autocomplete-item-name">${eq.ID_Activo}</div><div class="autocomplete-item-meta">${meta}</div></div>
    </div>`;
  }).join('');
  list.classList.add('open');
}

function seleccionarEquipoLinea(id, label) {
  document.getElementById('linea-equipo-id').value = id;
  document.getElementById('linea-equipo-search').value = '';
  document.getElementById('linea-equipo-autocomplete').classList.remove('open');
  document.getElementById('linea-equipo-selected-text').textContent = label;
  document.getElementById('linea-equipo-selected').style.display = 'flex';
  _pintarIntervencionesLinea(id);
}

function clearEquipoLinea() {
  document.getElementById('linea-equipo-id').value = '';
  document.getElementById('linea-equipo-search').value = '';
  document.getElementById('linea-equipo-autocomplete').classList.remove('open');
  document.getElementById('linea-equipo-selected').style.display = 'none';
  _pintarIntervencionesLinea('');
}

// Material fungible (lo de siempre: catálogo o no catalogado), material no
// fungible o servicio. Lo no fungible y los servicios son siempre texto libre:
// no viven en el catálogo de material y al pedirlos la línea sale fuera del
// inventario (lineas_pedido.sin_inventario).
const _AYUDA_TIPO_SOLICITUD = {
  'Material': 'Lo que se gasta y se repone: reactivos, puntas, guantes… Entra en el inventario al recibirlo.',
  'No fungible': 'Lo que no se gasta: una micropipeta, una pieza, un pequeño aparato… No entra en el inventario de material.',
  'Servicio': 'Una reparación, una calibración, una revisión, un transporte…',
};
function setTipoSolicitud(tipo) {
  sv('sol-tipo', tipo);
  const ids = { 'Material': 'material', 'No fungible': 'nofungible', 'Servicio': 'servicio' };
  Object.entries(ids).forEach(([t, id]) => document.getElementById('btn-soltipo-' + id).classList.toggle('active', t === tipo));
  document.getElementById('sol-tipo-ayuda').textContent = _AYUDA_TIPO_SOLICITUD[tipo] || '';
  const esMaterial = tipo === 'Material';
  const lbl = document.getElementById('sol-material-libre-label');
  const inp = document.getElementById('sol-material-libre');
  if (tipo === 'Servicio') { lbl.textContent = 'Servicio que se necesita *'; inp.placeholder = 'Ej: reparación de la centrífuga, calibración de micropipetas…'; }
  else if (tipo === 'No fungible') { lbl.textContent = 'Qué se necesita *'; inp.placeholder = 'Ej: micropipeta 10-100 µl, filtro HEPA de la cabina…'; }
  else { lbl.textContent = 'Nombre del material *'; inp.placeholder = 'Describe el material que necesitas...'; }
  if (esMaterial) { setSourceSolicitud('catalogo', { reset: true }); }
  else {
    document.getElementById('sol-catalogo-group').style.display = 'none';
    document.getElementById('sol-nuevo-group').style.display = '';
    document.getElementById('sol-unidad-group').style.display = 'none';
  }
  if (tipo === 'Servicio' && !v('sol-cantidad')) sv('sol-cantidad', '1');
}

// Catálogo o no catalogado. Sin pestañas desde 2026-11-26: se escribe en el
// buscador y, si no está, el formulario pasa solo a «no catalogado» (abajo).
let _solFuente = 'catalogo', _lineaFuente = 'catalogo';
function setSourceSolicitud(source, opts = {}) {
  _solFuente = source;
  const esCatalogo = source === 'catalogo';
  document.getElementById('sol-catalogo-group').style.display = esCatalogo ? '' : 'none';
  document.getElementById('sol-nuevo-group').style.display = esCatalogo ? 'none' : '';
  document.getElementById('sol-unidad-group').style.display = esCatalogo ? 'none' : '';
  _ajustarNoCatalogado('sol', esCatalogo, opts);
}
function setSourceLinea(source, opts = {}) {
  _lineaFuente = source;
  const esCatalogo = source === 'catalogo';
  document.getElementById('linea-catalogo-group').style.display = esCatalogo ? '' : 'none';
  document.getElementById('linea-libre-group').style.display = esCatalogo ? 'none' : '';
  document.getElementById('linea-libre-unidad-group').style.display = esCatalogo ? 'none' : '';
  if (!esCatalogo) document.getElementById('linea-catalogo-unidad-group').style.display = 'none';
  _ajustarNoCatalogado('linea', esCatalogo, opts);
}

// ── Un solo campo: lo que no está en el catálogo pasa solo a «no catalogado» ──
// (2026-11-26) Antes había dos pestañas («Buscar en catálogo» / «Material no
// catalogado») y había que buscar, ver que no estaba y cambiar de pestaña. Ahora
// solo hay el buscador:
//  · si lo escrito (6+ letras) no da ningún resultado, el formulario pasa solo a
//    «no catalogado» con lo escrito como nombre y el cursor al final, para seguir
//    escribiendo sin cortar;
//  · la lista acaba siempre con «➕ Pedir … como material no catalogado», para
//    cuando hay resultados pero ninguno es, o con menos de 6 letras;
//  · en «no catalogado», «Buscar en el catálogo» devuelve el texto al buscador. A
//    partir de ahí ya no salta solo (rebotaría a cada tecla): queda solo el ➕.
const _NO_CAT = {
  sol:   { search: 'sol-search',   list: 'sol-autocomplete',   libre: 'sol-material-libre',   aviso: 'sol-aviso-no-catalogado',   fuente: 'nuevo', cambiar: (s, o) => setSourceSolicitud(s, o), buscar: v => buscarMaterialSolicitud(v) },
  linea: { search: 'linea-search', list: 'linea-autocomplete', libre: 'linea-material-libre', aviso: 'linea-aviso-no-catalogado', fuente: 'libre', cambiar: (s, o) => setSourceLinea(s, o),     buscar: v => buscarMaterialLinea(v) },
};
const _noCatSinSalto = { sol: false, linea: false };

// Letras mínimas para el salto automático: con menos, una búsqueda a medio
// escribir ya podría no dar nada. Por debajo no salta, pero la lista ofrece el ➕.
const _NO_CAT_MIN_LETRAS = 6;
// n = lo que devolvió buscarMaterialGenerico (-1: aún no ha buscado).
function _materialSinResultados(clave, query, n) {
  const c = _NO_CAT[clave];
  const texto = String(query || '').trim();
  if (!c || n < 0) return;
  if (n === 0 && !_noCatSinSalto[clave] && texto.replace(/\s/g, '').length >= _NO_CAT_MIN_LETRAS) { _pasarANoCatalogado(clave); return; }
  const list = document.getElementById(c.list);
  const opcion = `<div class="autocomplete-item" onclick="_pasarANoCatalogado('${clave}')">
    <div><div class="autocomplete-item-name">➕ Pedir «${_esc(texto)}» como material no catalogado</div>
    <div class="autocomplete-item-meta">${n === 0 ? 'No hay nada así en el catálogo' : '¿No es ninguno de estos?'}</div></div>
  </div>`;
  list.innerHTML = (n === 0 ? '' : list.innerHTML) + opcion;
  list.classList.add('open');
}

function _pasarANoCatalogado(clave) {
  const c = _NO_CAT[clave];
  const texto = document.getElementById(c.search).value.trim();
  c.cambiar(c.fuente, { desdeBusqueda: true });
  document.getElementById(c.list).classList.remove('open');
  const inp = document.getElementById(c.libre);
  inp.value = texto;
  _mostrarAvisoNoCat(clave, 'No está en el catálogo, así que se pedirá como material no catalogado.');
  inp.focus();
  try { inp.setSelectionRange(texto.length, texto.length); } catch (e) {}
}

function _mostrarAvisoNoCat(clave, texto) {
  const aviso = document.getElementById(_NO_CAT[clave].aviso);
  if (!aviso) return;
  aviso.innerHTML = texto + ` <a href="#" onclick="_volverACatalogo('${clave}');return false">Buscar en el catálogo</a>`;
  aviso.style.display = '';
}

function _volverACatalogo(clave) {
  const c = _NO_CAT[clave];
  c.cambiar('catalogo');            // _ajustarNoCatalogado devuelve el texto al buscador
  const search = document.getElementById(c.search);
  search.focus();
  c.buscar(search.value);
}

// Se llama en cada cambio. `reset`: al abrir el modal o cambiar de tipo;
// `desdeBusqueda`: el paso a «no catalogado», que pone él mismo el aviso.
function _ajustarNoCatalogado(clave, esCatalogo, opts) {
  const c = _NO_CAT[clave];
  const aviso = document.getElementById(c.aviso);
  if (!aviso || opts.desdeBusqueda) return;
  aviso.style.display = 'none';
  if (opts.reset) { _noCatSinSalto[clave] = false; return; }
  if (esCatalogo) {                 // vuelta al buscador desde «no catalogado»
    _noCatSinSalto[clave] = true;
    document.getElementById(c.search).value = document.getElementById(c.libre).value.trim();
  }
}

// Selector de unidad al añadir una línea de pedido: solo se muestra si el
// material tiene más de un tipo de unidad (Unidad + Unidades_Extra), como el
// azul de lactofenol en botella o gotero. Con un único tipo no se muestra —
// la línea usa la Unidad del material como hasta ahora.
function _mostrarSelectorUnidadLinea(mat) {
  const grupo = document.getElementById('linea-catalogo-unidad-group');
  const sel = document.getElementById('linea-catalogo-unidad');
  if (!grupo || !sel) return;
  const extra = (mat?.Unidades_Extra || '').split(',').map(u => u.trim()).filter(Boolean);
  const opciones = [mat?.Unidad || '', ...extra].filter(Boolean);
  if (opciones.length <= 1) { grupo.style.display = 'none'; sel.innerHTML = ''; return; }
  sel.innerHTML = opciones.map(u => `<option value="${u}">${u}</option>`).join('');
  grupo.style.display = '';
}

function openModalSolicitud() {
  document.getElementById('sol-tipo-group').style.display = '';
  sv('sol-cantidad', '');
  setTipoSolicitud('Material');
  document.getElementById('sol-material-id').value = '';
  document.getElementById('sol-material-selected').style.display = 'none';
  document.getElementById('sol-search').value = '';
  sv('sol-material-libre', '');
  sv('sol-cantidad',''); sv('sol-urgencia','Normal'); sv('sol-fecha-necesidad','');
  sv('sol-motivo',''); sv('sol-obs',''); sv('sol-unidad','');
  const sel = document.getElementById('sol-proveedor');
  sel.innerHTML = '<option value="">Sin preferencia</option>' + DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">${p.Nombre_Proveedor}</option>`).join('');
  openModal('modal-solicitud');
}

function openModalNuevoPedido() {
  sv('ped-nombre',''); sv('ped-obs','');
  const sel = document.getElementById('ped-proveedor');
  sel.innerHTML = '<option value="">Sin asignar todavía</option>' + DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">${p.Nombre_Proveedor}</option>`).join('');
  openModal('modal-nuevo-pedido');
}

// El tipo (material fungible / servicio-equipo) se elige en cada línea, no en
// el pedido: un equipo y sus fungibles suelen venir juntos (2026-11-19).
// «+ Añadir línea» en un pedido con el presupuesto ya aprobado (2026-12-01):
// con confirmación, y la línea entra como «pendiente de pedir presupuesto»
// (fuera_de_presupuesto). La excepción de la factura (anadirLineaDesdeSinMatch)
// abre openModalNuevaLinea directamente: sus líneas ya llegaron y no se marcan.
let _lineaFueraDePresupuesto = false;
function anadirLineaPedido(pedidoId) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const aprobado = p?.Estado === 'Presupuesto aprobado';
  if (aprobado && !confirm(
    `El pedido "${p.Nombre_Lista}" ya tiene el presupuesto aprobado.\n\n` +
    `Lo que añadas no va en ese presupuesto: quedará en el apartado «Pendientes de pedir presupuesto» ` +
    `y tendrás que pedírselo aparte a la casa comercial.\n\n¿Añadir una línea igualmente?`)) return;
  openModalNuevaLinea(pedidoId);
  _lineaFueraDePresupuesto = aprobado;
}

function openModalNuevaLinea(pedidoId) {
  _lineaFueraDePresupuesto = false;
  sv('linea-pedido-id', pedidoId);
  // Se dejan limpias las dos secciones, por si se cambia de tipo a medias.
  sv('linea-servicio-desc', '');
  clearEquipoLinea();
  sv('linea-nuevo-eq-tipo', '');
  sv('linea-nuevo-eq-marca', ''); sv('linea-nuevo-eq-modelo', '');
  setSourceLinea('catalogo', { reset: true });
  document.getElementById('linea-material-id').value = '';
  document.getElementById('linea-material-selected').style.display = 'none';
  document.getElementById('linea-search').value = '';
  sv('linea-material-libre',''); sv('linea-material-unidades','');
  document.getElementById('linea-catalogo-unidad-group').style.display = 'none';
  document.getElementById('linea-catalogo-unidad').innerHTML = '';
  sv('linea-cantidad', '');
  document.getElementById('linea-sin-inventario').checked = false;
  sv('linea-precio', '');
  sv('linea-obs','');
  setTipoLinea('Material');
  openModal('modal-nueva-linea');
}

// Material fungible / Equipo (compra, ficha nueva en Equipos) / Servicio
// (sobre un equipo existente, unido a una intervención).
function setTipoLinea(tipo) {
  tipo = ['Equipo', 'Servicio'].includes(tipo) ? tipo : 'Material';
  sv('linea-pedido-tipo', tipo);
  for (const t of ['Material', 'Equipo', 'Servicio'])
    document.getElementById('btn-ltipo-' + t.toLowerCase()).classList.toggle('active', t === tipo);
  const titulo = document.querySelector('#modal-nueva-linea .modal-title');
  if (titulo) titulo.textContent = { Material: 'Añadir línea al pedido', Equipo: 'Añadir equipo al pedido', Servicio: 'Añadir servicio al pedido' }[tipo];
  document.getElementById('linea-material-section').style.display = tipo === 'Material' ? '' : 'none';
  document.getElementById('linea-equipo-section').style.display = tipo === 'Equipo' ? '' : 'none';
  document.getElementById('linea-servicio-section').style.display = tipo === 'Servicio' ? '' : 'none';
  document.getElementById('linea-sin-inv-group').style.display = tipo === 'Material' ? '' : 'none';
  if (tipo !== 'Material' && !v('linea-cantidad')) sv('linea-cantidad', '1');
}

function openModalEstadoPedido(pedidoId) {
  sv('estado-pedido-id', pedidoId);
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  if (p) sv('estado-pedido-nuevo', p.Estado);
  sv('estado-num-presupuesto',''); sv('estado-num-factura','');
  const selEstado = document.getElementById('estado-pedido-nuevo');
  const actualizarCampos = () => {
    const est = selEstado.value;
    document.getElementById('grupo-num-presupuesto').style.display = est === 'Presupuesto solicitado' || est === 'Presupuesto aprobado' ? '' : 'none';
    document.getElementById('grupo-num-factura').style.display = 'none'; // El nº factura se rellena desde el generador de hoja
    document.getElementById('grupo-proveedor-estado').style.display = !p?.Proveedor ? '' : 'none';
  };
  selEstado.onchange = actualizarCampos; actualizarCampos();
  const selProv = document.getElementById('estado-proveedor');
  selProv.innerHTML = '<option value="">Sin cambios</option>' + DATA.proveedores.filter(x => x.Activo !== 'FALSE').map(x => `<option value="${x.Nombre_Proveedor}">${x.Nombre_Proveedor}</option>`).join('');
  openModal('modal-estado-pedido');
}

// Recibir albarán: salen todos los artículos pendientes SIN marcar y se van
// tocando de uno en uno los que figuran en el papel. Es una confirmación activa:
// nada se da por recibido porque sí (antes venían todos con la cantidad
// pendiente puesta y había que acordarse de poner 0 en lo que no venía).
// Líneas sin enlazar al catálogo a las que, en «Recibir albarán», se les ha dicho
// cuál es su material («🔗 Ya está en el catálogo»): ID_Linea → ID_Material. Se
// manda con la recepción y el servidor deja la línea enlazada.
let _recmasVinculos = {};
// Líneas del mismo material (y unidad) que se pidieron por separado —lo pedido y
// lo añadido después— salen en «Recibir albarán» como UN artículo, porque llegan
// juntas (2026-12-01). ID de la primera línea → IDs de todas las del grupo. Al
// guardar, lo recibido se reparte entre ellas (_repartirEntreLineas).
let _recmasGrupos = {};

function _recmasClaveGrupo(l) {
  if ((l.Tipo_Linea || 'Material') !== 'Material') return 'L:' + l.ID_Linea;
  const mat = _materialDeLinea(l);
  return (mat ? 'M:' + mat.ID_Material : 'N:' + claveNombreMaterial(l.Material)) + '|' + claveNombreMaterial(_unidadLineaPedido(l));
}

// Buscador del albarán: oculta los artículos que no coinciden (los marcados siguen marcados).
function _recmasFiltrar(q) {
  const palabras = _palabrasNombreMaterial(q);
  let visibles = 0;
  document.querySelectorAll('#recmas-tabla-contenedor .recmas-item').forEach(item => {
    const k = claveNombreMaterial(item.querySelector('.recmas-item-nombre')?.textContent || '');
    const ver = !palabras.length || palabras.every(w => k.includes(w));
    item.style.display = ver ? '' : 'none';
    if (ver) visibles++;
  });
  const nada = document.getElementById('recmas-sin-resultados');
  if (nada) nada.style.display = visibles ? 'none' : '';
}

function _recmasHtmlVincular(l) {
  const id = l.ID_Linea;
  const sug = sugerenciasMaterialPorNombre(l.Material);
  return `<div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">⚠ No está enlazado al catálogo. <strong>Si ya lo tienes inventariado</strong> (quizá con otro nombre), elígelo aquí; si es nuevo, al confirmar se te pedirá su ficha (o márcalo 🚫 Sin inventario).</div>
    ${sug.length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">${sug.map(m =>
      `<button type="button" class="btn btn-secondary" style="font-size:11px;padding:3px 8px" onclick="_recmasVincular('${id}','${m.ID_Material}')">🔗 ${_escAttr(m.Nombre)}</button>`).join('')}</div>` : ''}
    <div class="search-material-wrap">
      <span class="search-icon">🔍</span>
      <input type="text" placeholder="Ya está en el catálogo: buscarlo…" autocomplete="off" oninput="_recmasBuscarVinculo('${id}', this.value)">
      <div class="autocomplete-list" id="recmas-vinc-lista-${id}"></div>
    </div>`;
}

function _recmasBuscarVinculo(lineaId, q) {
  const list = document.getElementById('recmas-vinc-lista-' + lineaId);
  if (!list) return;
  const palabras = _palabrasNombreMaterial(q);
  if (!palabras.length) { list.classList.remove('open'); return; }
  const res = DATA.material.filter(m => {
    const k = claveNombreMaterial(m.Nombre);
    return palabras.every(w => k.includes(w));
  }).slice(0, 8);
  if (!res.length) { list.classList.remove('open'); return; }
  list.innerHTML = res.map(m => `<div class="autocomplete-item" onclick="_recmasVincular('${lineaId}','${m.ID_Material}')">
      <div><div class="autocomplete-item-name">${_escAttr(m.Nombre)}</div><div class="autocomplete-item-meta">${_escAttr(m.ID_Material)} · ${_escAttr(getStockLabel(m))}</div></div>
    </div>`).join('');
  list.classList.add('open');
}

function _recmasVincular(lineaId, matId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const wrap = document.getElementById('recmas-ubicwrap-' + lineaId);
  if (!l || !mat || !wrap) return;
  _recmasVinculos[lineaId] = matId;
  const sug = sugerenciaUbicacionEntrada(mat);   // el almacén (js/config.js)
  wrap.innerHTML = `<div style="font-size:12px;margin-bottom:6px;color:var(--accent)">🔗 Es «<strong>${_escAttr(mat.Nombre)}</strong>» del catálogo · <a href="#" onclick="event.preventDefault();_recmasDesvincular('${lineaId}')">cambiar</a></div>
    <div class="recmas-fila" style="margin-bottom:4px"><label>📍 ¿Dónde se guarda?</label></div>
    ${repartoHTML('recmas-' + lineaId, { totalId: 'recmas-cant-' + lineaId, matId: mat.ID_Material, unidad: _unidadLineaPedido(l), valor: sug.valor, lab: sug.lab })}`;
}

function _recmasDesvincular(lineaId) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  const wrap = document.getElementById('recmas-ubicwrap-' + lineaId);
  delete _recmasVinculos[lineaId];
  if (l && wrap) wrap.innerHTML = _recmasHtmlVincular(l);
}

function openModalRecepcionMasiva(pedidoId) {
  _recmasVinculos = {};
  _recmasGrupos = {};
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  // Los servicios unidos a una intervención se dan por realizados al cerrarla, y
  // un equipo sin ficha se recibe con 📥 en su línea (ahí se da de alta).
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId && l.Estado_Linea !== 'Recibido'
    && !(l.Tipo_Linea === 'Servicio' && l.ID_Intervencion)
    && !(l.Tipo_Linea === 'Equipo' && !DATA.equipos.some(e => e.ID_Activo === l.ID_Equipo)));
  sv('recmas-pedido-id', pedidoId);
  sv('recmas-albaran', '');
  const tituloEl = document.querySelector('#modal-recepcion-masiva .modal-title');
  if (tituloEl) tituloEl.textContent = `Recibir albarán — ${p?.Nombre_Lista || pedidoId}`;
  const cont = document.getElementById('recmas-tabla-contenedor');
  if (!lineas.length) {
    cont.innerHTML = `<div style="text-align:center;padding:24px;color:var(--text-muted)">No hay líneas pendientes de recepción</div>`;
    _recmasActualizarResumen();
    openModal('modal-recepcion-masiva');
    return;
  }
  const grupos = [];
  lineas.forEach(l => {
    const k = _recmasClaveGrupo(l);
    let g = grupos.find(x => x.k === k);
    if (!g) { g = { k, lineas: [] }; grupos.push(g); }
    g.lineas.push(l);
  });
  grupos.forEach(g => { _recmasGrupos[g.lineas[0].ID_Linea] = g.lineas.map(x => x.ID_Linea); });
  const num = x => parseFloat(x) || 0;
  cont.innerHTML = `<div class="search-input" style="margin-bottom:8px;width:100%"><span>🔍</span>
      <input type="search" id="recmas-buscar" placeholder="Buscar en el albarán…" autocomplete="off" oninput="_recmasFiltrar(this.value)" style="width:100%"></div>
    <div class="recmas-resumen" id="recmas-resumen"></div>
    <div id="recmas-sin-resultados" style="display:none;text-align:center;padding:16px;color:var(--text-muted);font-size:13px">Ningún artículo pendiente coincide con la búsqueda</div>` + grupos.map(g => {
    const l = g.lineas[0];
    const yaRec = g.lineas.reduce((t, x) => t + num(x.Cantidad_Recibida), 0);
    const pedida = g.lineas.reduce((t, x) => t + num(x.Cantidad_Pedida), 0);
    const pendiente = g.lineas.reduce((t, x) => t + Math.max(0, num(x.Cantidad_Pedida) - num(x.Cantidad_Recibida)), 0);
    const variasLineas = g.lineas.length > 1
      ? ` (${g.lineas.map(x => num(x.Cantidad_Pedida)).join(' + ')}, pedidas por separado)` : '';
    const unidad = _unidadLineaPedido(l);
    const mat = _materialDeLinea(l);
    const esServ = l.Tipo_Linea !== 'Material';
    const id = l.ID_Linea;
    let ubic = '';
    if (!esServ && mat) {
      const sug = sugerenciaUbicacionEntrada(mat);   // el almacén (js/config.js)
      ubic = `<div id="recmas-ubicwrap-${id}" style="margin-top:4px"><div class="recmas-fila" style="margin-bottom:4px"><label>📍 ¿Dónde se guarda?</label></div>${repartoHTML('recmas-' + id, { totalId: 'recmas-cant-' + id, matId: mat.ID_Material, unidad, valor: sug.valor, lab: sug.lab })}</div>`;
    } else if (!esServ) {
      ubic = `<div id="recmas-ubicwrap-${id}" style="margin-top:4px">${_recmasHtmlVincular(l)}</div>`;
    }
    const cantTxt = esServ ? (l.Tipo_Linea === 'Equipo' ? '🖥️ equipo' : '🔧 servicio')
      : `Pedido ${pedida} ${unidad}${variasLineas}${yaRec > 0 ? ` · ya llegaron ${yaRec} · faltan ${pendiente}` : ''}`;
    return `<div class="recmas-item" id="recmas-item-${id}" data-linea="${id}">
      <div class="recmas-item-cab" onclick="_recmasToggle('${id}')" role="checkbox" aria-checked="false" tabindex="0"
        onkeydown="if(event.key===' '||event.key==='Enter'){event.preventDefault();_recmasToggle('${id}')}">
        <span class="recmas-check">✓</span>
        <span class="recmas-item-nombre">${_escAttr(l.Material)}</span>
        <span class="recmas-item-cant">${_escAttr(cantTxt)}</span>
      </div>
      <div class="recmas-item-detalle">
        <div class="recmas-fila">
          ${esServ ? '' : `<label>Llegan en este albarán <input type="number" id="recmas-cant-${id}" min="0" step="0.01" value="${pendiente}" oninput="repartoActualizar('recmas-${id}')"> ${_escAttr(unidad || '')}</label>`}
          ${esServ ? '' : `<label title="Se registra como recibido pero no entra en el inventario"><input type="checkbox" id="recmas-sininv-${id}"${l.Sin_Inventario ? ' checked' : ''} onchange="_toggleRecmasSinInventario('${id}')"> 🚫 Sin inventario</label>`}
          <label>Obs. <input type="text" id="recmas-obs-${id}" placeholder="opcional"></label>
        </div>
        ${ubic}
      </div>
    </div>`;
  }).join('');
  grupos.forEach(g => _toggleRecmasSinInventario(g.lineas[0].ID_Linea));
  _recmasActualizarResumen();
  openModal('modal-recepcion-masiva');
}

function _recmasToggle(lineaId) {
  const item = document.getElementById('recmas-item-' + lineaId);
  if (!item) return;
  const marcado = item.classList.toggle('marcado');
  item.querySelector('.recmas-item-cab')?.setAttribute('aria-checked', marcado ? 'true' : 'false');
  _recmasActualizarResumen();
}

function _recmasMarcadas() {
  return [...document.querySelectorAll('#recmas-tabla-contenedor .recmas-item.marcado')].map(el => el.dataset.linea);
}

function _recmasActualizarResumen() {
  const total = document.querySelectorAll('#recmas-tabla-contenedor .recmas-item').length;
  const n = _recmasMarcadas().length;
  const res = document.getElementById('recmas-resumen');
  if (res) res.innerHTML = n
    ? `<b>${n}</b> de ${total} marcado${n === 1 ? '' : 's'} como llegado${n === 1 ? '' : 's'} en este albarán.`
    : `Toca cada artículo que figure en el albarán (${total} pendiente${total === 1 ? '' : 's'}).`;
  const btn = document.getElementById('btn-recmas-confirmar');
  if (btn) {
    btn.disabled = !n;
    btn.textContent = n ? `Confirmar ${n} artículo${n === 1 ? '' : 's'}` : 'Confirmar recepción';
  }
}

function openModalRecepcion(lineaId, pedidoId) {
  sv('rec-linea-id', lineaId); sv('rec-pedido-id', pedidoId); sv('rec-obs', ''); sv('rec-cantidad', '');
  const esServicio = (DATA.lineasPedido.find(x => x.ID_Linea === lineaId)?.Tipo_Linea || 'Material') !== 'Material'; // equipo o servicio: sin stock
  document.getElementById('rec-label-material').textContent = esServicio ? 'Servicio' : 'Material';
  document.getElementById('rec-grupo-cantidad-pedida').style.display = esServicio ? 'none' : '';
  document.getElementById('rec-grupo-cantidad').style.display = esServicio ? 'none' : '';
  document.getElementById('rec-ya-recibida-group').style.display = 'none';
  document.getElementById('btn-confirmar-recepcion').textContent = esServicio ? 'Confirmar realizado' : 'Confirmar recepción';
  const grupoUbic = document.getElementById('rec-ubicacion-group');
  const pickUbic = document.getElementById('rec-ubicacion-picker');
  grupoUbic.style.display = 'none';
  pickUbic.innerHTML = '';
  const l = DATA.lineasPedido.find(x => x.ID_Linea === lineaId);
  document.getElementById('rec-sin-inv-group').style.display = esServicio ? 'none' : '';
  document.getElementById('rec-sin-inventario').checked = !!l?.Sin_Inventario;
  if (l) {
    const unidad = esServicio ? '' : _unidadLineaPedido(l);
    document.getElementById('rec-material-nombre').textContent = l.Material + (unidad ? ' · ' + unidad : '');
    if (!esServicio) {
      document.getElementById('rec-cantidad-pedida').textContent = l.Cantidad_Pedida + (unidad ? ' ' + unidad : '');
      document.getElementById('rec-cantidad').placeholder = unidad ? '0 ' + unidad : '0';
      const yaRec = parseFloat(l.Cantidad_Recibida) || 0;
      if (yaRec > 0) {
        document.getElementById('rec-cantidad-ya-recibida').textContent = yaRec + (unidad ? ' ' + unidad : '');
        document.getElementById('rec-ya-recibida-group').style.display = '';
      }
      const mat = _materialDeLinea(l);   // enlace, nombre exacto o el mismo nombre escrito de otra forma
      if (mat) {
        const sug = sugerenciaUbicacionEntrada(mat);   // el almacén (js/config.js)
        pickUbic.innerHTML = repartoHTML('rec', { totalId: 'rec-cantidad', matId: mat.ID_Material, unidad, valor: sug.valor, lab: sug.lab });
        grupoUbic.style.display = '';
      }
    }
  }
  // Equipo: su ficha se da de alta ahora, al recibirlo (se ve el nº de serie).
  // Si la línea ya tiene ficha (las de antes de 2026-11-19), solo se confirma.
  const esEquipo = l?.Tipo_Linea === 'Equipo';
  const fichaYa = esEquipo && l.ID_Equipo && DATA.equipos.some(e => e.ID_Activo === l.ID_Equipo);
  document.getElementById('rec-equipo-group').style.display = esEquipo && !fichaYa ? '' : 'none';
  if (esEquipo) {
    document.getElementById('rec-label-material').textContent = 'Equipo';
    document.getElementById('btn-confirmar-recepcion').textContent = fichaYa ? 'Confirmar recibido' : 'Dar de alta y confirmar recibido';
    const pend = (parseFloat(l.Cantidad_Pedida) || 1) - (parseFloat(l.Cantidad_Recibida) || 0);
    if (pend > 1) document.getElementById('rec-material-nombre').textContent = `${l.Material} · faltan ${pend}`;
    if (fichaYa) document.getElementById('rec-material-nombre').textContent += ` · ficha ${l.ID_Equipo}`;
    // «Tipo · Marca · Modelo» al añadir la línea; si no, todo el texto como tipo.
    const partes = (l.Material || '').split(' · ');
    sv('rec-eq-id', ''); sv('rec-eq-serie', '');
    sv('rec-eq-tipo', partes[0] || ''); sv('rec-eq-marca', partes[1] || ''); sv('rec-eq-modelo', partes.slice(2).join(' · '));
    document.getElementById('rec-eq-ubicacion-picker').innerHTML = ubicPickerHTML('rec-eq-ubicacion', { permitirVacio: true });
    _ubicPicker['rec-eq-ubicacion'].abierto = false; // "Sin ubicar todavía" hasta que se elija
    _ubpPintar('rec-eq-ubicacion');
  }
  _toggleRecSinInventario();
  openModal('modal-recepcion-linea');
}

// Con "No incluir en el inventario" no hay dónde guardarlo: fuera la ubicación.
function _toggleRecSinInventario() {
  const sinInv = document.getElementById('rec-sin-inventario').checked;
  const grupoUbic = document.getElementById('rec-ubicacion-group');
  if (document.getElementById('rep-rec')) grupoUbic.style.display = sinInv ? 'none' : '';
}

function _toggleRecmasSinInventario(lineaId) {
  const sinInv = document.getElementById('recmas-sininv-' + lineaId)?.checked;
  const wrap = document.getElementById('recmas-ubicwrap-' + lineaId);
  if (wrap) wrap.style.display = sinInv ? 'none' : '';
}

// ============================================================
// REVISIÓN DEL PRESUPUESTO (2026-12-07)
// ============================================================
// Antes de aprobar el presupuesto de la casa comercial se comprueba, por cada
// línea del pedido:
//  · que esté en el presupuesto, y lo que el presupuesto trae de más (ni más
//    ni menos);
//  · las unidades: lo pedido frente a lo ofertado, también por envases (pedir
//    1000 bolsas sueltas cuando ofrecen 1 caja de 1000: el lío de las bolsas
//    ZIP, torniquete y asas de PEDNIYCOU3, que salió con la factura);
//  · el precio frente al último pagado en otro pedido (historico_precio):
//    avisos al 10 % y al 20 %, hacia arriba y hacia abajo.
// Al aprobarlo (aprobarPresupuesto), los precios marcados pasan a las líneas
// y al histórico. Precio de la línea = importe ofertado ÷ cantidad pedida,
// sin redondear (importeRenglon / precioSinRedondear, js/config.js).
let _revPresupuestoActual = null;

// Líneas de cada renglón del presupuesto, en su orden: una LISTA por renglón
// (vacía = sobra). Un renglón puede ir con varias líneas (un kit que cubre dos
// artículos) y una línea con varios renglones (2026-12-09). Manda la
// asignación a mano (asignar_renglones: una entrada por línea, mismo material
// y k; '__ninguna__' = sobra); si no, la de la IA (linea_por_item); si no, una
// línea que se llame igual (la añadida con «+ Añadir al pedido» lleva el texto
// del presupuesto).
function _lineasDeRenglonesPresupuesto(r, pedidoId) {
  const items = r?.items || [];
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const existe = id => lineas.some(l => l.ID_Linea === id);
  const porIA = Array.isArray(r?.linea_por_item) && r.linea_por_item.length === items.length ? r.linea_por_item : _lineasDeRenglones(r, pedidoId);
  const vistos = {};
  return items.map((it, n) => {
    const k = vistos[it.material] || 0; vistos[it.material] = k + 1;
    const gs = (r.asignaciones_manuales || []).filter(a => a.material === it.material && a.k === k);
    if (gs.length) return [...new Set(gs.map(g => g.id_linea).filter(existe))];
    if (porIA[n] && existe(porIA[n])) return [porIA[n]];
    const l = lineas.find(x => x.Material === it.material);
    return l ? [l.ID_Linea] : [];
  });
}

// Cuántas unidades sueltas había en cada unidad de una línea de OTRO pedido,
// según su factura (o presupuesto) leída: el renglón de esa línea dice «c/100
// uds» (unidades_por_envase). 100 si la línea contaba envases; 1 si ya
// contaba unidades sueltas; null si no se sabe. Sirve para comparar precios
// por unidad suelta: batas a 46,60 € la bolsa de 100 (Dasan) frente a 13,71 €
// la caja de 10 (Leboriz) no se comparan caja con caja (2026-12-07).
function _unidadesSueltasDeLineaPasada(idLinea, idPedido) {
  const l = DATA.lineasPedido.find(x => x.ID_Linea === idLinea);
  const C = parseFloat(l?.Cantidad_Pedida) || 0;
  if (!(C > 0)) return null;
  const casi = (a, b) => Math.abs(a - b) < 0.01;
  const docs = [facturaVigenteDe(idPedido), presupuestoVigenteDe(idPedido)].filter(d => (d?.Datos_Extraidos?.items || []).length);
  for (const d of docs) {
    const r = d.Datos_Extraidos;
    // En la factura, un renglón con varias líneas cuenta como compartido.
    const todasFactura = esPresupuestoDoc(d) ? null : _lineasDeRenglonesFactura(r, idPedido);
    const lineasDe = esPresupuestoDoc(d) ? _lineasDeRenglonesPresupuesto(r, idPedido)
      : (Array.isArray(r.linea_por_item) && r.linea_por_item.length === r.items.length ? r.linea_por_item : _lineasDeRenglones(r, idPedido))
        .map((id, n) => todasFactura[n]?.length > 1 ? todasFactura[n] : id ? [id] : []);
    const ns = r.items.map((_, n) => n).filter(n => lineasDe[n].includes(idLinea));
    if (!ns.length) continue;
    // Un renglón compartido con otras líneas (un kit) no dice cuántas traía esta.
    if (ns.some(n => lineasDe[n].length > 1)) return null;
    const its = ns.map(n => r.items[n]);
    const U = its.map(it => Number(it.unidades_por_envase)).find(u => u > 1);
    if (!U || its.some(it => it.cantidad == null)) return null;
    const Q = its.reduce((s, it) => s + Number(it.cantidad), 0);
    if (casi(Q, C)) return U;
    if (casi(Q * U, C)) return 1;
    return null;
  }
  return null;
}

// Cuántas unidades trae el envase según la ficha del material en el
// inventario: su unidad o sus observaciones («caja de 10», «500 uds por
// bolsa», «c/100 uds»). Es lo que se recibió la última vez, así que sirve
// para la referencia, no para la oferta nueva (otra casa puede traer otro
// envase). Las medidas no cuentan: «bote/s 500 g» no son 500 unidades.
function _unidadesPorEnvaseDeMaterial(idMat) {
  const m = idMat ? DATA.material.find(x => x.ID_Material === idMat) : null;
  if (!m) return null;
  const txt = `${m.Unidad || ''} · ${m.Observaciones || ''}`;
  const pats = [
    /\b(?:caja|bolsa|paquete|pack|envase|rollo|estuche|blister)s?\s*(?:de|c\/)\s*(\d+)\b(?!\s*(?:[mµu]?[lg]|kg|mm|cm|m)\b)/i,
    /\b(\d+)\s*(?:uds?|unidades|unds?|piezas|tubos|tiras)\.?\s*(?:por|\/|cada)\s*(?:caja|bolsa|paquete|pack|envase|rollo|estuche)/i,
    /\bc\/\s*(\d+)\s*(?:uds?|unidades|unds?)\b/i,
  ];
  for (const re of pats) { const n = parseInt((txt.match(re) || [])[1], 10); if (n > 1) return n; }
  return null;
}

// Con qué precio se compara: el último pagado en OTRO pedido, de la misma
// casa comercial si lo hay; y el último de cada otra casa, el más barato.
// Cada uno con su precio por unidad suelta, si se sabe (porSuelta).
function _referenciaPrecioLinea(linea, proveedor, pedidoId) {
  const norm = s => (s || '').normalize('NFC').trim().toLowerCase();
  const validos = (DATA.historicoPrecio || []).filter(h => h.ID_Pedido !== pedidoId && parseFloat(h.Precio_Unitario) > 0);
  const idMat = linea.ID_Material || (DATA.material.find(m => norm(m.Nombre) === norm(linea.Material))?.ID_Material || '');
  let hist = idMat ? validos.filter(h => h.ID_Material === idMat) : [];
  if (!hist.length) hist = validos.filter(h => norm(h.Nombre_Material) === norm(linea.Material));
  if (!hist.length) return null;
  const envaseInventario = _unidadesPorEnvaseDeMaterial(idMat);
  const obj = h => {
    const precio = parseFloat(h.Precio_Unitario);
    // Lo guardado en esa compra (verificado) manda; si no, su factura leída;
    // si no, como pista, lo apuntado al inventariar.
    let factor = h.Unidades_Por_Envase > 0 ? h.Unidades_Por_Envase : _unidadesSueltasDeLineaPasada(h.ID_Linea, h.ID_Pedido), delInventario = false;
    if (factor == null && envaseInventario) { factor = envaseInventario; delInventario = true; }
    return { idHistorico: h.ID_Historico, precio, fecha: h.Fecha, proveedor: h.Proveedor, factor, delInventario, porSuelta: factor ? precio / factor : null };
  };
  const porFecha = [...hist].sort((a, b) => String(b.Fecha).localeCompare(String(a.Fecha)));
  const mismo = porFecha.find(h => norm(h.Proveedor) === norm(proveedor));
  const ultimoDe = {};
  porFecha.forEach(h => { if (h.Proveedor && norm(h.Proveedor) !== norm(proveedor) && !ultimoDe[h.Proveedor]) ultimoDe[h.Proveedor] = obj(h); });
  const otros = Object.values(ultimoDe);
  // El más barato de otra casa: por unidad suelta si todos lo saben; si no, tal cual.
  const mejorOtro = otros.sort((a, b) => otros.every(o => o.porSuelta != null) ? a.porSuelta - b.porSuelta : a.precio - b.precio)[0] || null;
  return { ref: obj(mismo || porFecha[0]), mismaCasa: !!mismo, mejorOtro };
}

// Avisos de precio: al 10 % y al 20 %, en los dos sentidos (decisión de
// Paloma, 2026-12-07). Más de 4 veces, o menos de la cuarta parte, casi nunca
// es el precio: es otra unidad (caja frente a unidad suelta).
function _valoracionPrecio(precio, ref) {
  if (!(precio > 0) || !(ref?.precio > 0)) return null;
  const r = precio / ref.precio;
  if (r > 4 || r < 0.25) return { nivel: 'unidad', icono: '❓', color: '#92400e', texto: 'Muy distinto de la última vez', fin: ' ¿Es otra unidad (caja frente a unidad suelta)?' };
  const pct = (r - 1) * 100, n = Math.abs(Math.round(pct));
  if (pct >= 20)  return { nivel: 'muy-caro', icono: '🔴', color: '#b91c1c', texto: `Un ${n} % más caro que la última vez` };
  if (pct >= 10)  return { nivel: 'caro', icono: '🟠', color: '#c2410c', texto: `Un ${n} % más caro que la última vez` };
  if (pct <= -20) return { nivel: 'ganga', icono: '💚', color: '#15803d', texto: `Un ${n} % más barato que la última vez`, fin: ' ¡Ganga!' };
  if (pct <= -10) return { nivel: 'barato', icono: '🟢', color: '#16a34a', texto: `Un ${n} % más barato que la última vez` };
  return { nivel: 'igual', icono: '✓', color: 'var(--text-muted)', texto: n === 0 ? 'El mismo precio que la última vez' : `Precio parecido al de la última vez (${pct > 0 ? '+' : '−'}${n} %)` };
}

// Unidad de envase (caja, bolsa…): una línea que ya cuenta envases no
// necesita el aviso «cada uno trae N».
const _UNIDAD_ENVASE = /caja|bolsa|paquete|pack|envase|bote|blister|block|estuche|kit|lote|tubo de|rollo/i;

// Lo que dice el presupuesto de un GRUPO de líneas del mismo material (los
// guantes de una talla en dos líneas, 15 + 5, y un renglón de 20): se compara
// la suma. Una sola fila por grupo.
//   estado: 'falta' (no está) · 'sin-cantidad' · 'igual' · 'sueltas' (las
//   líneas cuentan unidades sueltas y el presupuesto envases: 1000 = 1 × 1000)
//   · 'distinta'. Con «Es lo mismo» (_revPresupuestoActual.mismas) Paloma dice
//   que cuadra aunque no lo parezca (1 caja de torniquete = 100 gomas).
//   Precio de cada línea = importe ofertado ÷ cantidad pedida, sin redondear,
//   solo si las cantidades cuadran.
function _gruposRevisionPresupuesto(pedidoId, r) {
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const items = r?.items || [];
  const lineaDe = _lineasDeRenglonesPresupuesto(r, pedidoId);
  const mismas = _revPresupuestoActual?.mismas || new Set();
  const norm = s => String(s || '').normalize('NFC').trim().toLowerCase();
  // Grupos: las líneas del mismo material, y además las que comparten un
  // renglón (un kit que cubre dos artículos, 2026-12-09). Unión de conjuntos.
  const lineasPed = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const matDe = l => l.ID_Material || 'n:' + norm(l.Material);
  const padre = {};
  const raiz = x => { while (padre[x] !== x) x = padre[x] = padre[padre[x]]; return x; };
  const unir = (a, b) => { padre[raiz(a)] = raiz(b); };
  lineasPed.forEach(l => { padre[l.ID_Linea] = l.ID_Linea; });
  const primeraDe = {};
  lineasPed.forEach(l => { const m = matDe(l); if (primeraDe[m]) unir(l.ID_Linea, primeraDe[m]); else primeraDe[m] = l.ID_Linea; });
  lineaDe.forEach(ids => ids.slice(1).forEach(id => unir(id, ids[0])));
  const grupos = new Map();
  lineasPed.forEach(l => { const k = raiz(l.ID_Linea); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l); });
  const casi = (a, b) => Math.abs(a - b) < 0.01;
  const filas = [...grupos.values()].map(ls => {
    const mats = [...new Set(ls.map(matDe))].sort();
    const clave = mats.join('|');
    const ids = new Set(ls.map(l => l.ID_Linea));
    const ns = lineaDe.map((lsIds, n) => lsIds.some(id => ids.has(id)) ? n : -1).filter(n => n !== -1);
    const C = ls.reduce((s, l) => s + (parseFloat(l.Cantidad_Pedida) || 0), 0);
    const f = { clave, ls, ns, C, estado: 'falta', Q: null, U: null, T: null, precio: null, val: null, ref: null, confirmada: false };
    if (!ns.length) return f;
    const its = ns.map(n => items[n]);
    if (mats.length > 1) return _repartoRevisionPresupuesto(f, its, p);
    f.Q = its.every(it => it.cantidad != null) ? its.reduce((s, it) => s + Number(it.cantidad), 0) : null;
    f.U = its.map(it => Number(it.unidades_por_envase)).find(u => u > 1) || null;
    f.T = its.every(it => it.cantidad != null && it.precio_unitario != null)
      ? its.reduce((s, it) => s + importeRenglon(it.precio_unitario, it.cantidad), 0) : null;
    if (f.Q == null) f.estado = 'sin-cantidad';
    else if (casi(f.Q, C)) f.estado = 'igual';
    else if (f.U && casi(f.Q * f.U, C)) f.estado = 'sueltas';
    else f.estado = 'distinta';
    f.confirmada = mismas.has(clave) && f.estado !== 'igual';
    f.cuadra = f.estado === 'igual' || f.estado === 'sueltas' || f.confirmada;
    if (f.T != null && C > 0 && f.cuadra) f.precio = precioSinRedondear(f.T / C);
    // Lo que Paloma corrige en la fila (vale para esta revisión): el precio y
    // cuántas unidades trae cada envase, aquí y la vez anterior.
    const precioEscrito = _revPresupuestoActual?.precios?.[clave];
    if (precioEscrito > 0) { f.precio = precioEscrito; f.precioEscrito = true; }
    const env = _revPresupuestoActual?.envases?.[clave] || {};
    f.ref = _referenciaPrecioLinea(ls[0], p?.Proveedor, pedidoId);
    // Unidades sueltas en cada unidad de la línea: si se saben aquí y en la
    // referencia, se compara por unidad suelta (cajas de 10 frente a 100).
    f.factor = env.aqui > 0 ? env.aqui : f.estado === 'sueltas' ? 1 : (f.estado === 'igual' && f.U ? f.U : null);
    f.porSuelta = f.precio != null && f.factor ? f.precio / f.factor : null;
    const ref = f.ref?.ref;
    f.porUnidad = !!(ref && f.porSuelta != null && ref.porSuelta != null && f.factor !== ref.factor);
    f.val = f.precio == null || !ref ? null
      : f.porUnidad ? _valoracionPrecio(f.porSuelta, { precio: ref.porSuelta })
      : _valoracionPrecio(f.precio, ref);
    // Sin saber cuántas traía uno de los dos, la comparación puede no valer.
    f.envaseDudoso = !!(ref && !f.porUnidad && ((f.factor > 1 && ref.factor == null) || (ref.factor > 1 && f.factor == null)));
    return f;
  });
  return { items, lineaDe, filas, avisoUnidades: f => !f.confirmada && ['sueltas', 'distinta', 'sin-cantidad'].includes(f.estado) };
}

// Un grupo con líneas de materiales distintos que comparten renglones (un kit
// que cubre dos artículos, o un renglón que es de dos líneas): las cantidades
// no se pueden comparar y el importe hay que repartirlo entre las líneas.
// Cada línea lleva su precio: el escrito por Paloma; si no, lo que queda del
// importe, repartido como el último precio pagado de cada una (si todas lo
// tienen), o entero a la única que falte. Se compara línea a línea con su
// último precio.
function _repartoRevisionPresupuesto(f, its, p) {
  f.estado = 'reparto';
  f.T = its.every(it => it.cantidad != null && it.precio_unitario != null)
    ? its.reduce((s, it) => s + importeRenglon(it.precio_unitario, it.cantidad), 0) : null;
  const escritos = _revPresupuestoActual?.preciosLinea || {};
  f.porLinea = f.ls.map(l => {
    const C = parseFloat(l.Cantidad_Pedida) || 0;
    const ref = _referenciaPrecioLinea(l, p?.Proveedor, p?.ID_Pedido);
    const escrito = escritos[l.ID_Linea] > 0 ? escritos[l.ID_Linea] : null;
    return { l, C, ref, precio: escrito, escrito: escrito != null, auto: false };
  });
  const faltan = f.porLinea.filter(x => x.precio == null && x.C > 0);
  if (f.T != null && faltan.length) {
    const resto = f.T - f.porLinea.reduce((s, x) => s + (x.precio != null ? x.precio * x.C : 0), 0);
    if (resto > 0) {
      if (faltan.length === 1) { faltan[0].precio = precioSinRedondear(resto / faltan[0].C); faltan[0].auto = 'resto'; }
      else if (faltan.every(x => x.ref?.ref?.precio > 0)) {
        const peso = faltan.reduce((s, x) => s + x.ref.ref.precio * x.C, 0);
        faltan.forEach(x => { x.precio = precioSinRedondear(resto * (x.ref.ref.precio * x.C / peso) / x.C); x.auto = 'historico'; });
      } else {
        const unidades = faltan.reduce((s, x) => s + x.C, 0);
        faltan.forEach(x => { x.precio = precioSinRedondear(resto / unidades); x.auto = 'iguales'; });
      }
    }
  }
  f.porLinea.forEach(x => { x.val = x.precio != null && x.ref?.ref ? _valoracionPrecio(x.precio, x.ref.ref) : null; });
  f.suma = f.porLinea.reduce((s, x) => s + (x.precio != null ? x.precio * x.C : 0), 0);
  f.cuadra = f.porLinea.every(x => x.precio != null);
  f.descuadre = f.cuadra && f.T != null && Math.abs(f.suma - f.T) >= 0.02 ? f.suma - f.T : 0;
  return f;
}

function abrirModalRevisionPresupuesto(idDocumento, pedidoId) {
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  _revPresupuestoActual = { idDocumento, pedidoId, cambiada: false, mismas: new Set(), precios: {}, preciosLinea: {}, envases: {} };
  openModal('modal-revision-presupuesto');
  _cargarVisorFactura(doc, 'revpres-visor', 'revpres-abrir-movil');
  _pintarRevisionPresupuesto();
}

function _pintarRevisionPresupuesto() {
  const { idDocumento, pedidoId } = _revPresupuestoActual || {};
  const cont = document.getElementById('revpres-contenido');
  const doc = DATA.documentosProveedor.find(d => d.ID_Documento === idDocumento);
  const p = DATA.pedidos.find(x => x.ID_Pedido === pedidoId);
  const r = doc?.Datos_Extraidos;
  if (!r || !p) { cont.innerHTML = `<div class="empty-state" style="padding:24px">Todavía no se ha leído este presupuesto${iaActivada() ? ': pulsa 🤖 en la ficha del pedido' : ''}.</div>`; return; }
  const { items, lineaDe, filas, avisoUnidades } = _gruposRevisionPresupuesto(pedidoId, r);
  const lineas = DATA.lineasPedido.filter(l => l.Pedido === pedidoId);
  const sobran = items.map((it, n) => lineaDe[n].length ? -1 : n).filter(n => n !== -1);
  const cuenta = c => filas.filter(c).length;
  const nFaltan = cuenta(f => f.estado === 'falta');
  const nUnidades = cuenta(avisoUnidades);
  const nivelesDe = f => f.porLinea ? f.porLinea.map(x => x.val?.nivel) : [f.val?.nivel];
  const nCaro = cuenta(f => nivelesDe(f).some(n => ['muy-caro', 'caro'].includes(n)));
  const nBarato = cuenta(f => nivelesDe(f).some(n => ['ganga', 'barato'].includes(n)));
  const totalPres = items.reduce((s, it) => s + (it.cantidad != null && it.precio_unitario != null ? importeRenglon(it.precio_unitario, it.cantidad) : 0), 0) + (Number(r.cargo_extra?.importe) || 0);
  const esc = _escAttr;
  const chip = (txt, color, bg) => `<span style="display:inline-block;padding:2px 10px;border-radius:12px;font-size:12px;font-weight:500;color:${color};background:${bg};margin:0 6px 6px 0">${txt}</span>`;

  const resumen = `<div style="margin-bottom:12px">
    <div style="font-size:13px;margin-bottom:8px">${r.numero_presupuesto ? `Presupuesto <strong>${esc(r.numero_presupuesto)}</strong>` : 'Presupuesto'}${r.fecha_presupuesto ? ` · ${formatDate(r.fecha_presupuesto)}` : ''} · ${items.length} renglón(es) · <strong>${totalPres.toFixed(2)} €</strong> sin IVA${r.cargo_extra?.importe ? ` (con ${esc(r.cargo_extra.concepto || 'portes')}: ${Number(r.cargo_extra.importe).toFixed(2)} €)` : ''}${r.aprobado_en ? ` · <span style="color:var(--success)">✓ aprobado el ${formatDate(String(r.aprobado_en).slice(0, 10))}</span>` : ''}</div>
    ${nFaltan ? chip(`❌ ${nFaltan} artículo(s) del pedido no están`, '#991b1b', '#fee2e2') : ''}${sobran.length ? chip(`➕ ${sobran.length} renglón(es) de más`, '#991b1b', '#fee2e2') : ''}${nUnidades ? chip(`⚠ ${nUnidades} con otras cantidades o unidades`, '#92400e', '#fef3c7') : ''}${nCaro ? chip(`🔴🟠 ${nCaro} más caro(s)`, '#b91c1c', '#fee2e2') : ''}${nBarato ? chip(`🟢💚 ${nBarato} más barato(s)`, '#15803d', '#dcfce7') : ''}${!nFaltan && !sobran.length && !nUnidades ? chip('✓ Está todo el pedido, ni más ni menos, con las mismas cantidades', '#15803d', '#dcfce7') : ''}
  </div>`;

  const btn = 'class="btn btn-secondary" style="font-size:11px;padding:1px 8px;margin:4px 4px 0 0"';
  // Los botones nombran el grupo por su posición, no por su clave (un
  // apóstrofo en el nombre del material rompería el onclick).
  _revPresupuestoActual.claves = filas.map(f => f.clave);
  const renglonesDe = f => f.ns.map(n => { const it = items[n]; return `<div style="font-size:12px;color:var(--text-muted)">📑 ${n + 1}. ${esc(it.material)} · ${it.cantidad ?? '?'}${it.unidad ? ' ' + esc(it.unidad) : ''} × ${it.precio_unitario != null ? fmtPrecioUnit(it.precio_unitario) + ' €' : '?'}${lineaDe[n].length > 1 ? ` <em>(con ${lineaDe[n].length} líneas)</em>` : ''}</div>`; }).join('');
  // Líneas de materiales distintos que comparten renglones: un precio por línea.
  const filaReparto = (f, i) => {
    const aviso = (color, html) => `<div style="font-size:12px;color:${color};margin-top:3px">${html}</div>`;
    const lineasHtml = f.porLinea.map(x => {
      const u = _unidadLineaPedido(x.l) || 'ud';
      const ref = x.ref?.ref;
      const v = x.val ? aviso(x.val.color, `${x.val.icono} ${x.val.texto}: ${fmtPrecioUnit(ref.precio)} €${x.ref.mismaCasa ? '' : ` en ${esc(ref.proveedor || 'otra casa')}`} (${formatDate(ref.fecha) || ref.fecha}).${x.val.fin || ''}`) : '';
      const nota = x.escrito ? 'escrito por ti' : x.auto === 'resto' ? 'lo que queda del importe' : x.auto === 'historico' ? 'repartido como la última vez' : x.auto === 'iguales' ? 'repartido a partes iguales' : '';
      return `<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;padding:6px 0;border-top:1px dashed var(--border)">
        <div><div style="font-weight:500;font-size:13px">${esc(x.l.Material)}</div><div style="font-size:12px;color:var(--text-muted)">pides ${x.C} ${esc(u)}${x.l.Precio_Unitario ? ` · ahora a ${fmtPrecioUnit(x.l.Precio_Unitario)} €` : ''}</div>${v}</div>
        <div style="text-align:right;white-space:nowrap"><input type="number" class="revpres-precio" data-id="${x.l.ID_Linea}" min="0" step="any" value="${x.precio ?? ''}" placeholder="¿precio?" style="width:90px;text-align:right;${x.precio == null ? 'border-color:#f59e0b' : ''}" onchange="_revpresPrecioLinea('${x.l.ID_Linea}', this.value)"> €/${esc(u)}<div style="font-size:11px;color:var(--text-muted)">${nota}</div></div>
      </div>`;
    }).join('');
    let estado;
    if (f.T == null) estado = aviso('#92400e', '⚠ Al presupuesto le falta la cantidad o el precio de algún renglón: escribe el precio de cada línea.');
    else if (!f.cuadra) estado = aviso('#92400e', `⚠ Estas líneas van juntas en el presupuesto: ${f.T.toFixed(2)} € en total. Escribe el precio de cada línea.`);
    else if (f.descuadre) estado = aviso('#92400e', `⚠ Con estos precios suman ${f.suma.toFixed(2)} € y el presupuesto dice ${f.T.toFixed(2)} € (${f.descuadre > 0 ? '+' : '−'}${Math.abs(f.descuadre).toFixed(2)} €).`);
    else estado = aviso('var(--success)', `✓ Las ${f.ls.length} líneas suman ${f.T.toFixed(2)} €, lo mismo que el presupuesto.`);
    return `<tr class="revpres-fila" style="border-bottom:1px solid var(--border)">
      <td colspan="2" style="padding:8px 6px;vertical-align:top">
        <div style="font-weight:500;font-size:13px">🔗 ${f.ls.length} líneas que van juntas en el presupuesto</div>
        ${renglonesDe(f)}${estado}${lineasHtml}</td>
    </tr>`;
  };
  const filaGrupo = (f, i) => {
    if (f.estado === 'reparto') return filaReparto(f, i);
    const l = f.ls[0], u = _unidadLineaPedido(l) || 'ud';
    const una = f.ls.length === 1;
    const pendiente = f.ls.every(x => x.Estado_Linea === 'Pendiente');
    const nombre = una ? esc(l.Material) : `${esc(l.Material)} <span style="font-weight:400;color:var(--text-muted)">(${f.ls.length} líneas)</span>`;
    const pides = una ? `${f.C} ${esc(u)}` : `${f.ls.map(x => x.Cantidad_Pedida).join(' + ')} = ${f.C} ${esc(u)}`;
    const renglones = renglonesDe(f);
    const esLoMismo = (txt) => `<button ${btn} onclick="_revpresEsLoMismo(${i})">${txt}</button>`;
    let unidades = '';
    const aviso = (color, html) => `<div style="font-size:12px;color:${color};margin-top:3px">${html}</div>`;
    if (f.estado === 'falta') unidades = aviso('#991b1b', '❌ No está en el presupuesto. Si es uno de los renglones de abajo, asígnaselo allí; si no, pídeselo a la casa comercial.');
    else if (f.confirmada) unidades = aviso('var(--success)', `✓ Dices que cuadra: ${f.C} ${esc(u)} = ${f.Q} del presupuesto.`);
    else if (f.estado === 'sin-cantidad') unidades = aviso('#92400e', '⚠ El presupuesto no dice la cantidad: compruébala en el documento.');
    else if (f.estado === 'sueltas') unidades = aviso('#92400e', `⚠ Pides ${f.C} ${esc(u)} sueltas y el presupuesto ofrece ${f.Q} envase(s) de ${f.U}. Si cuentas envases, la línea debería decir ${f.Q}.
        <div>${una && pendiente ? `<button ${btn} onclick="_revpresCantidadLinea('${l.ID_Linea}', ${f.Q}, 'caja/s', this)">Contar envases: ${f.Q} ${f.Q === 1 ? 'caja' : 'cajas'}</button>` : ''}${esLoMismo(`Está bien: cuento ${esc(u)} sueltas`)}</div>`);
    else if (f.estado === 'distinta') unidades = aviso('#92400e', `⚠ Pides ${pides} y el presupuesto ofrece ${f.Q}${f.U ? ` envase(s) de ${f.U} (${f.Q * f.U} en total)` : ''}${_unidadRenglonesPresupuesto(f, items)}. ¿Es otra forma de contar lo mismo, o hay que corregir algo?
        <div>${esLoMismo(`Es lo mismo: ${f.C} ${esc(u)} = ${f.Q}`)}${una && pendiente ? (() => { const uPres = f.U ? 'caja/s' : String(f.ns.map(n => items[n]?.unidad).find(Boolean) || '').replace(/['"\<>&]/g, ''); return `<button ${btn} onclick="_revpresCantidadLinea('${l.ID_Linea}', ${f.Q}, '${esc(uPres)}', this)">Poner la línea en ${f.Q}${uPres ? ' ' + esc(uPres) : ''}</button>`; })() : ''}</div>
        <div style="color:var(--text-muted)">${pendiente ? 'Si el presupuesto está mal, pídele a la casa comercial que lo corrija.' : 'La línea ya está recibida: su cantidad no se cambia desde aquí. Si cuadra, pulsa «Es lo mismo»; si no, escribe a la derecha el precio por ' + esc(u) + '.'}</div>`);
    else if (f.U && !_UNIDAD_ENVASE.test(u)) unidades = aviso('var(--text-muted)', `ℹ️ Cada una es un envase de ${f.U} (${f.Q * f.U} en total). Si querías ${f.C} ${esc(u)} sueltas, sobran.`);
    let precio = '';
    if (f.val) {
      const ref = f.ref.ref;
      const donde = `${f.ref.mismaCasa ? '' : ` en ${esc(ref.proveedor || 'otra casa')}`} (${formatDate(ref.fecha) || ref.fecha})`;
      precio = f.porUnidad
        ? aviso(f.val.color, `${f.val.icono} Por unidad suelta, ${f.val.texto.charAt(0).toLowerCase() + f.val.texto.slice(1)}: ${fmtPrecioUnit(ref.porSuelta)} € cada una (${fmtPrecioUnit(ref.precio)} € el envase de ${ref.factor}${f.ref.mismaCasa ? '' : `, ${esc(ref.proveedor || 'otra casa')}`}, ${formatDate(ref.fecha) || ref.fecha}). Ahora: ${fmtPrecioUnit(f.porSuelta)} € cada una (${fmtPrecioUnit(f.precio)} € el envase de ${f.factor}).${f.val.fin || ''}`)
        : aviso(f.val.color, `${f.val.icono} ${f.val.texto}: ${fmtPrecioUnit(ref.precio)} €${donde}.${f.val.fin || ''}`);
      if (f.envaseDudoso) precio += aviso('#92400e', `⚠ No sé cuántas unidades traía ${f.factor > 1 ? 'el envase de la última vez' : 'este envase'}: si son distintos, esta comparación no vale.`);
      // El más barato de otra casa, salvo que sea la misma compra con la que ya se compara.
      const mo = f.ref.mejorOtro && !(f.ref.mejorOtro.proveedor === ref.proveedor && f.ref.mejorOtro.fecha === ref.fecha) ? f.ref.mejorOtro : null;
      if (mo && f.porSuelta != null && mo.porSuelta != null) {
        if (mo.porSuelta < f.porSuelta * 0.95) precio += aviso('var(--text-muted)', `💡 En ${esc(mo.proveedor)} te salió a ${fmtPrecioUnit(mo.porSuelta)} € cada una (${fmtPrecioUnit(mo.precio)} € el envase de ${mo.factor}, ${formatDate(mo.fecha) || mo.fecha}).`);
      } else if (mo && mo.precio < f.precio * 0.95 && mo.factor == null && f.factor == null) {
        precio += aviso('var(--text-muted)', `💡 En ${esc(mo.proveedor)} lo pagaste a ${fmtPrecioUnit(mo.precio)} € (${formatDate(mo.fecha) || mo.fecha}).`);
      }
    } else if (f.precio != null) precio = aviso('var(--text-muted)', 'Sin precios anteriores con los que comparar.');
    if (f.ref && f.precio != null) {
      const rr = f.ref.ref;
      const inEnv = (cual, v) => `<input type="number" min="1" step="1" value="${v ?? ''}" placeholder="?" style="width:58px;font-size:12px;padding:1px 4px" onchange="_revpresEnvase(${i}, '${cual}', this.value)">`;
      precio += `<div style="font-size:12px;color:var(--text-muted);margin-top:5px;display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center" title="Si la IA no ha leído bien lo que trae este envase, corrígelo: la comparación se recalcula por unidad suelta. Lo de compras anteriores se corrige en el historial del material (🕐).">
        <span>📦 Cada ${esc(u)} trae ${inEnv('aqui', f.factor)} unidades</span>
        <span>· la vez anterior (${fmtPrecioUnit(rr.precio)} €${f.ref.mismaCasa ? '' : `, ${esc(rr.proveedor || 'otra casa')}`}), cada una traía ${rr.factor ? `<strong>${rr.factor}</strong>` : '¿?'}${rr.delInventario ? ' <em>(según lo apuntado al inventariar)</em>' : ''}</span></div>`;
    }
    const conPrecio = f.cuadra || f.precioEscrito;
    return `<tr class="revpres-fila" data-ids="${f.ls.map(x => x.ID_Linea).join(',')}" data-envase="${f.factor > 0 ? f.factor : ''}" style="border-bottom:1px solid var(--border);${f.estado === 'falta' ? 'background:#fef2f2' : ''}">
      <td style="padding:8px 6px;vertical-align:top"><div style="font-weight:500;font-size:13px">${nombre}</div>
        <div style="font-size:12px;color:var(--text-muted)">pides ${pides}${l.Precio_Unitario ? ` · ahora a ${fmtPrecioUnit(l.Precio_Unitario)} €` : ''}</div>
        ${renglones}${unidades}${precio}</td>
      <td style="padding:8px 6px;vertical-align:top;text-align:right;white-space:nowrap">${conPrecio ? `<input type="number" class="revpres-precio" min="0" step="any" value="${f.precio ?? ''}" style="width:90px;text-align:right" onchange="_revpresPrecio(${i}, this.value)"> €/${esc(u)}<div style="font-size:11px;color:var(--text-muted)">${f.precioEscrito ? `escrito por ti${f.T != null ? ` · el presupuesto suma ${f.T.toFixed(2)} €` : ''}` : f.T != null ? `${f.T.toFixed(2)} € en total` : ''}</div>` : f.estado === 'falta' ? '<span style="font-size:12px;color:var(--text-muted)">—</span>'
        : `<input type="number" class="revpres-precio" min="0" step="any" value="" placeholder="¿precio?" onchange="_revpresPrecio(${i}, this.value)" style="width:90px;text-align:right;border-color:#f59e0b"> €/${esc(u)}<div style="font-size:11px;color:#92400e;white-space:normal;max-width:170px;margin-left:auto">${f.T != null ? `El presupuesto suma ${f.T.toFixed(2)} €. ` : ''}Pulsa «Es lo mismo» o escribe tú el precio por ${esc(u)}.</div>`}</td>
    </tr>`;
  };

  // Cada renglón con sus líneas (una o varias, ✕ para quitarla) y un
  // desplegable para añadirle otra. Sin ninguna: sobra.
  const nombreLinea = l => `${esc(String(l.Material || '').slice(0, 60))} · ${esc(l.Cantidad_Pedida)}`;
  const filaRenglon = (it, n) => {
    const asignadas = lineaDe[n].map(id => lineas.find(l => l.ID_Linea === id)).filter(Boolean);
    const chips = asignadas.map(l => `<span style="display:inline-flex;align-items:center;gap:4px;padding:1px 4px 1px 8px;margin:0 4px 4px 0;border-radius:10px;background:var(--accent-light);font-size:12px">${nombreLinea(l)}<button class="icon-btn" style="font-size:11px;padding:0 4px" title="Quitar esta línea del renglón" onclick="_revpresQuitarLineaRenglon(${n}, '${l.ID_Linea}')">✕</button></span>`).join('');
    const libres = lineas.filter(l => !lineaDe[n].includes(l.ID_Linea));
    const selector = libres.length ? `<select style="font-size:12px;max-width:230px" onchange="if (this.value) _revpresAnadirLineaRenglon(${n}, this.value)"><option value="">${asignadas.length ? '+ Otra línea con este renglón…' : '— Sobra: no es de ninguna línea —'}</option>${libres.map(l => `<option value="${l.ID_Linea}">${nombreLinea(l)}</option>`).join('')}</select>` : '';
    return `<tr style="border-bottom:1px solid var(--border);${asignadas.length ? '' : 'background:#fef2f2'}">
      <td style="padding:6px;vertical-align:top;font-size:12px;color:var(--text-muted)">${n + 1}</td>
      <td style="padding:6px;vertical-align:top;font-size:12px">${esc(it.material)}<div style="color:var(--text-muted)">${it.cantidad ?? '?'}${it.unidad ? ' ' + esc(it.unidad) : ''} × ${it.precio_unitario != null ? fmtPrecioUnit(it.precio_unitario) + ' €' : '?'}</div></td>
      <td style="padding:6px;vertical-align:top">${chips ? `<div>${chips}</div>` : ''}${selector}
        ${asignadas.length ? '' : `<div><button ${btn} onclick="_revpresAnadirLinea(${n})">+ Añadir al pedido</button></div>`}</td>
    </tr>`;
  };

  cont.innerHTML = resumen + `
    <table style="width:100%;border-collapse:collapse">
      <thead><tr style="font-size:11px;color:var(--text-muted);text-align:left;border-bottom:1px solid var(--border)"><th style="padding:4px 6px">Pedido y lo que dice el presupuesto</th><th style="padding:4px 6px;text-align:right" title="Al aprobar, todos pasan a sus líneas y al histórico de precios">Precio (pasa a la línea)</th></tr></thead>
      <tbody>${filas.map(filaGrupo).join('')}</tbody>
    </table>
    <div style="font-weight:600;font-size:13px;margin:18px 0 6px">Renglones del presupuesto</div>
    <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">Cada renglón y las líneas con las que va. Un renglón puede ir con varias líneas (un kit que trae dos artículos del pedido) y una línea con varios renglones. Si la IA se ha equivocado, cámbialo aquí: se guarda al momento.</div>
    <table style="width:100%;border-collapse:collapse"><tbody>${items.map(filaRenglon).join('')}</tbody></table>`;
}

// Unidad del renglón para el aviso de cantidades distintas («100 unidad»).
function _unidadRenglonesPresupuesto(f, items) {
  const u = f.ns.map(n => items[n]?.unidad).find(Boolean);
  return u && !f.U ? ` ${_escAttr(u)}` : '';
}
