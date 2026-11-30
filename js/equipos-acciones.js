// ============================================================
// VARIABLE DE ESTADO — intervención pendiente de archivo
// ============================================================
let _pendingActFileBase64 = null;  // para modal-registrar-actuacion

// ============================================================
// MULTI-TAG — RESPONSABLE(S) DEL EQUIPO
// Almacena nombres en array y sincroniza con el input oculto #eq-responsable
// ============================================================
let _responsablesSelec = [];

const _ROLES_RESPONSABLE = ['Administrador', 'Gestor', 'Profesor'];

function _syncResponsablesHidden() {
  const hidden = document.getElementById('eq-responsable');
  if (hidden) hidden.value = _responsablesSelec.join(', ');
}

function _renderResponsableTags() {
  const container = document.getElementById('responsable-tags');
  if (!container) return;
  container.innerHTML = _responsablesSelec.map(nombre =>
    `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:var(--accent-light);color:var(--accent);border-radius:20px;font-size:12px;font-weight:500">
      ${nombre}
      <span style="cursor:pointer;font-size:14px;line-height:1" onclick="_quitarResponsable('${nombre.replace(/'/g, "\\'")}')">×</span>
    </span>`
  ).join('');
  _syncResponsablesHidden();
}

function _quitarResponsable(nombre) {
  _responsablesSelec = _responsablesSelec.filter(n => n !== nombre);
  _renderResponsableTags();
}

function _agregarResponsable(nombre) {
  if (!_responsablesSelec.includes(nombre)) {
    _responsablesSelec.push(nombre);
    _renderResponsableTags();
  }
  const srch = document.getElementById('responsable-search');
  if (srch) { srch.value = ''; }
  const ac = document.getElementById('responsable-autocomplete');
  if (ac) ac.classList.remove('open');
}

function filtrarResponsables(val) {
  const ac = document.getElementById('responsable-autocomplete');
  if (!ac) return;
  const q = (val || '').toLowerCase().trim();
  const candidatos = DATA.usuarios.filter(u =>
    u.Activo !== 'FALSE' &&
    _ROLES_RESPONSABLE.includes(u.Rol) &&
    !_responsablesSelec.includes(u.Nombre) &&
    (!q || (u.Nombre || '').toLowerCase().includes(q))
  );
  if (!candidatos.length) { ac.classList.remove('open'); return; }
  ac.innerHTML = candidatos.map(u =>
    `<div class="autocomplete-item" onclick="_agregarResponsable('${u.Nombre.replace(/'/g, "\\'")}')">
      <div>
        <div class="autocomplete-item-name">${u.Nombre}</div>
        <div class="autocomplete-item-meta">${u.Rol}</div>
      </div>
    </div>`
  ).join('');
  ac.classList.add('open');
}

function _initResponsables(valor) {
  _responsablesSelec = (valor || '').split(',').map(s => s.trim()).filter(Boolean);
  _renderResponsableTags();
  const srch = document.getElementById('responsable-search');
  if (srch) srch.value = '';
}

// ============================================================
// MULTI-TAG — MÓDULO(S) RESPONSABLE(S) DEL EQUIPO
// Mismo patrón que Responsable(s), pero de qué módulo(s) depende el equipo
// (para premarcar responsables al importar profesorado, ver _pasoDosImportarProfesores).
// Almacena nombres de módulo en array y sincroniza con el input oculto #eq-modulos-responsables
// ============================================================
let _modulosResponsablesSelec = [];

function _syncModulosResponsablesHidden() {
  const hidden = document.getElementById('eq-modulos-responsables');
  if (hidden) hidden.value = _modulosResponsablesSelec.join(', ');
}

function _renderModulosResponsablesTags() {
  const container = document.getElementById('modulos-tags');
  if (!container) return;
  container.innerHTML = _modulosResponsablesSelec.map(nombre =>
    `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;background:var(--accent-light);color:var(--accent);border-radius:20px;font-size:12px;font-weight:500">
      ${nombre}
      <span style="cursor:pointer;font-size:14px;line-height:1" onclick="_quitarModuloResponsable('${nombre.replace(/'/g, "\\'")}')">×</span>
    </span>`
  ).join('');
  _syncModulosResponsablesHidden();
}

function _quitarModuloResponsable(nombre) {
  _modulosResponsablesSelec = _modulosResponsablesSelec.filter(n => n !== nombre);
  _renderModulosResponsablesTags();
}

function _agregarModuloResponsable(nombre) {
  if (!_modulosResponsablesSelec.includes(nombre)) {
    _modulosResponsablesSelec.push(nombre);
    _renderModulosResponsablesTags();
  }
  const srch = document.getElementById('modulos-search');
  if (srch) { srch.value = ''; }
  const ac = document.getElementById('modulos-autocomplete');
  if (ac) ac.classList.remove('open');
}

function filtrarModulosResponsables(val) {
  const ac = document.getElementById('modulos-autocomplete');
  if (!ac) return;
  const q = (val || '').toLowerCase().trim();
  const nombresModulo = [...new Set((DATA.ciclosModulos || []).map(cm => cm.Modulo).filter(Boolean))].sort();
  const candidatos = nombresModulo.filter(m =>
    !_modulosResponsablesSelec.includes(m) &&
    (!q || m.toLowerCase().includes(q))
  );
  if (!candidatos.length) { ac.classList.remove('open'); return; }
  ac.innerHTML = candidatos.map(m =>
    `<div class="autocomplete-item" onclick="_agregarModuloResponsable('${m.replace(/'/g, "\\'")}')">
      <div class="autocomplete-item-name">${m}</div>
    </div>`
  ).join('');
  ac.classList.add('open');
}

function _initModulosResponsables(valor) {
  _modulosResponsablesSelec = (valor || '').split(',').map(s => s.trim()).filter(Boolean);
  _renderModulosResponsablesTags();
  const srch = document.getElementById('modulos-search');
  if (srch) srch.value = '';
}



// ============================================================
// HELPER — Actualiza Estado_Operativo del equipo en Sheets y DATA
// equipoStr: string del campo Equipo ("ID – Nombre" o solo "ID")
// nuevoEstado: 'Operativo' | 'En mantenimiento' | 'Averiado' | 'Fuera de servicio'
// ============================================================
async function actualizarEstadoEquipo(equipoStr, nuevoEstado) {
  const equipoId = (equipoStr || '').split(' – ')[0].trim();
  const eqIdx = DATA.equipos.findIndex(e => e.ID_Activo === equipoId);
  if (eqIdx === -1) return;
  const eq = DATA.equipos[eqIdx];
  if (eq.Estado_Operativo === nuevoEstado) return; // sin cambios
  eq.Estado_Operativo = nuevoEstado;
  await callEdgeFunction('gestionar-equipo', { accion: 'actualizar_estado', id_activo: eq.ID_Activo, estado_operativo: nuevoEstado });
}

// ============================================================
// MODALES EQUIPOS
// ============================================================
function openModalEquipo() {
  editingRow = null; pendingEqFileBase64 = null;
  document.getElementById('modal-equipo-title').textContent = 'Nuevo equipo';
  const idFieldN = document.getElementById('eq-id');
  idFieldN.value = ''; idFieldN.readOnly = false; idFieldN.style.opacity = ''; idFieldN.dataset.original = '';
  const btnDesbloquearIdN = document.getElementById('btn-desbloquear-eq-id');
  if (btnDesbloquearIdN) btnDesbloquearIdN.style.display = 'none';
  ['eq-marca','eq-modelo','eq-serie','eq-fecha-adq','eq-coste','eq-observaciones'].forEach(id => sv(id,''));
  ['eq-tipo','eq-financiacion','eq-proveedor-compra','eq-proveedor-sat'].forEach(id => sv(id,''));
  _initResponsables(''); // limpia tags responsable
  _initModulosResponsables(''); // limpia tags módulos responsables
  sv('eq-estado','Operativo'); sv('eq-pdf-url','');
  sv('eq-protocolo-uso','');
  const _taProtoN = document.getElementById('eq-protocolo-uso');
  if (_taProtoN) { _taProtoN.disabled = false; _taProtoN.placeholder = _taProtoN.dataset.placeholderOriginal ?? _taProtoN.placeholder; }
  document.getElementById('eq-pdf-preview').style.display = 'none';
  document.getElementById('eq-pdf-name').textContent = '';
  if (document.getElementById('eq-pdf-input')) document.getElementById('eq-pdf-input').value = '';
  // Limpiar autocomplete ubicación
  clearUbicacionEquipo();
  pintarCamposPropios('equipo', {});   // campos propios del centro (js/configuracion.js)
  poblarSelects(); openModal('modal-equipo');
}

async function editEquipo(idx) {
  const e = DATA.equipos[idx];
  // El protocolo de uso no llega en la carga general: se pide antes de abrir la ficha. Si
  // falla, el campo queda bloqueado y guardarEquipo no lo manda (así no se borra).
  if (e.Protocolo_Uso === undefined) {
    showLoading('Abriendo la ficha...');
    try { await cargarProtocoloEquipo(e.ID_Activo); } catch (err) { console.warn(err); }
    hideLoading();
  }
  editingRow = { sheet: 'Equipos', rowIndex: idx };
  pendingEqFileBase64 = null;
  document.getElementById('modal-equipo-title').textContent = 'Editar equipo';
  poblarSelects();
  const idField = document.getElementById('eq-id');
  idField.value = e.ID_Activo;
  idField.dataset.original = e.ID_Activo;
  idField.readOnly = true;
  idField.style.opacity = '0.6';
  const btnDesbloquearId = document.getElementById('btn-desbloquear-eq-id');
  if (btnDesbloquearId) btnDesbloquearId.style.display = puedeHacer('editarEquipos') ? '' : 'none';
  sv('eq-tipo',e.Tipo_Equipo); sv('eq-marca',e.Marca);
  sv('eq-modelo',e.Modelo); sv('eq-serie',e.Numero_Serie); sv('eq-ubicacion',e.Ubicacion);
  _initResponsables(e.Responsable); _initModulosResponsables(e.Modulos_Responsables); sv('eq-fecha-adq',e.Fecha_Adquisicion);
  sv('eq-financiacion',e.Origen_Financiacion); sv('eq-proveedor-compra',e.Proveedor_Compra);
  sv('eq-proveedor-sat',e.Proveedor_Servicio_Tecnico); sv('eq-estado',e.Estado_Operativo);
  sv('eq-observaciones',e.Observaciones);
  pintarCamposPropios('equipo', e.Extra);   // campos propios del centro (js/configuracion.js)
  sv('eq-coste', e.Coste||'');
  sv('eq-pdf-url', e.Manual_Ficha_Tecnica||'');
  sv('eq-protocolo-uso', e.Protocolo_Uso||'');
  const _taProto = document.getElementById('eq-protocolo-uso');
  if (_taProto) {
    if (_taProto.dataset.placeholderOriginal === undefined) _taProto.dataset.placeholderOriginal = _taProto.placeholder;
    _taProto.disabled = e.Protocolo_Uso === undefined;
    _taProto.placeholder = _taProto.dataset.placeholderOriginal;
    if (_taProto.disabled) _taProto.placeholder = 'No se ha podido cargar el protocolo: se guardará sin tocarlo.';
  }
  // Restaurar autocomplete de ubicación
  document.getElementById('eq-ubicacion').value = e.Ubicacion || '';
  document.getElementById('eq-ubicacion-search').value = '';
  const selUbi = document.getElementById('eq-ubicacion-selected');
  const txtUbi = document.getElementById('eq-ubicacion-selected-text');
  if (e.Ubicacion) {
    if (selUbi) selUbi.style.display = 'flex';
    if (txtUbi) txtUbi.textContent = getNombreUbicacion(e.Ubicacion);
  } else {
    if (selUbi) selUbi.style.display = 'none';
  }
  if (e.Manual_Ficha_Tecnica) { document.getElementById('eq-pdf-preview').style.display = 'flex'; document.getElementById('eq-pdf-name').textContent = 'Manual adjunto (ver 📄)'; }
  else document.getElementById('eq-pdf-preview').style.display = 'none';
  openModal('modal-equipo');
}

function desbloquearEqId() {
  if (!confirm('Cambiar el ID de este equipo también actualiza sus incidencias, intervenciones, planes de mantenimiento, reservas y líneas de pedido ya asociadas a él. ¿Continuar?')) return;
  const idField = document.getElementById('eq-id');
  idField.readOnly = false;
  idField.style.opacity = '';
  idField.focus();
}

// Los equipos NO se borran (decisión 2026-11-23): borrar uno se llevaba en cascada sus
// incidencias, intervenciones, mantenimientos, reservas y registros de uso, que son el
// registro de calidad. Para retirarlo: estado «Dado de baja». gestionar-equipo lo rechaza.

// ============================================================
// MODAL INCIDENCIA
// ============================================================
function openModalIncidencia() {
  editingRow = null;
  sv('inc-equipo',''); sv('inc-descripcion',''); sv('inc-relacionada','');
  sv('inc-impacto','No bloquea'); sv('inc-urgencia','Normal');
  const srch = document.getElementById('inc-equipo-search'); if (srch) srch.value = '';
  const sel  = document.getElementById('inc-equipo-selected'); if (sel) sel.style.display = 'none';
  const ac   = document.getElementById('inc-equipo-autocomplete'); if (ac) ac.classList.remove('open');
  const grp  = document.getElementById('inc-equipo-group');
  if (grp) grp.style.display = '';
  poblarIncidenciasRelacionadas('');
  openModal('modal-incidencia');
  setTimeout(() => document.getElementById('inc-equipo-search')?.focus(), 100);
}

// ============================================================
// SELECT — incidencias resueltas/descartadas del mismo equipo,
// para enlazar una reapertura sin reabrir el hilo original
// ============================================================
function poblarIncidenciasRelacionadas(equipoId) {
  const sel = document.getElementById('inc-relacionada');
  if (!sel) return;
  const previas = DATA.incidencias.filter(i =>
    equipoId && i.Equipo && i.Equipo.startsWith(equipoId) &&
    (i.Estado === 'Resuelta' || i.Estado === 'Descartada')
  );
  sel.innerHTML = '<option value="">Ninguna (incidencia nueva)</option>' +
    previas.map(i => `<option value="${i.ID_Incidencia}">${i.ID_Incidencia} · ${formatDate(i.Fecha_Hora)||''} · ${(i.Descripcion_Problema||'').slice(0,40)}</option>`).join('');
}

function openModalIncidenciaEquipo(equipoId) {
  openModalIncidencia();
  setTimeout(() => {
    const eq = DATA.equipos.find(e => e.ID_Activo === equipoId);
    if (!eq) return;
    const label = [eq.Tipo_Equipo, eq.Marca, eq.Modelo].filter(Boolean).join(' ');
    seleccionarEquipoIncidencia(equipoId, label);
    const grp = document.getElementById('inc-equipo-group');
    if (grp) grp.style.display = 'none';
  }, 50);
}

// ============================================================
// FLUJO PASO 1 — Planificar desde incidencia
// ============================================================
function abrirPlanificacion(incId, equipo, origenIntId) {
  _marcarOrigenHilo();
  sv('plan-inc-id', incId);
  sv('plan-equipo', equipo);
  sv('plan-origen-int', origenIntId || '');
  sv('plan-int-idx', '');
  const label = document.getElementById('plan-inc-label');
  if (label) label.textContent = incId + ' (' + equipo + ')';
  const intro = document.getElementById('plan-intro-texto');
  const titulo = document.getElementById('plan-modal-title');
  const ayuda  = document.getElementById('plan-ayuda-texto');
  const pendWrap  = document.getElementById('plan-pendientes-wrap');
  const pendLista = document.getElementById('plan-pendientes-lista');
  if (origenIntId) {
    if (intro) intro.textContent = 'Programando una nueva actuación de seguimiento sobre la incidencia';
    if (titulo) titulo.textContent = '📅 Planificar próxima actuación';
    if (ayuda) ayuda.innerHTML = 'Esta incidencia sigue abierta y hace falta volver otro día. Toca abajo lo pendiente que corresponda a esta actuación — puede que no sea todo (p.ej. si hay tareas para especialistas distintos).';
    const sinResolver = t => ['Pendiente', 'Resuelto parcialmente', 'No resuelto'].includes(t.Resultado);
    const pendientes = getTareasIntervencion(origenIntId).filter(sinResolver);
    if (pendWrap && pendLista) {
      if (pendientes.length) {
        pendWrap.style.display = '';
        pendLista.innerHTML = pendientes.map(t => `<button type="button" class="btn btn-secondary plan-sugerencia-btn" data-desc="${t.Descripcion.replace(/"/g, '&quot;')}" style="text-align:left;font-size:12px" onclick="agregarTareaPrevista(this.dataset.desc, this)">
          ➜ ${t.Descripcion} <span class="badge ${_RESULTADO_BADGE[t.Resultado]||'badge-gray'}" style="font-size:10px;margin-left:6px">${t.Resultado}</span>
        </button>`).join('');
      } else {
        pendWrap.style.display = 'none';
        pendLista.innerHTML = '';
      }
    }
  } else {
    if (intro) intro.textContent = 'Creando intervención en respuesta a la incidencia';
    if (titulo) titulo.textContent = '🗓 Responder a la incidencia';
    if (ayuda) ayuda.innerHTML = 'Esto solo deja anotado "esto se va a atender" — no hace falta que ya sepas cuándo. Cuando la actuación ocurra, la registrarás como una <strong>Intervención</strong> con sus <strong>Tareas</strong> desde "Ejecutar", en "Próximas actuaciones".';
    if (pendWrap) pendWrap.style.display = 'none';
    if (pendLista) pendLista.innerHTML = '';
  }
  sv('plan-tipo', 'Correctivo');
  sv('plan-fecha', '');
  sv('plan-descripcion', '');
  sv('plan-nueva-tarea', '');
  const tareasListaEl = document.getElementById('plan-tareas-lista');
  if (tareasListaEl) tareasListaEl.innerHTML = '<div style="font-size:12px;color:var(--text-muted)">Aún no hay tareas previstas.</div>';

  // Quién la va a hacer (opcional, se puede confirmar/cambiar al ejecutar)
  sv('plan-realizado-por', '');
  sv('plan-proveedor-ext', '');
  const selUserPlan = document.getElementById('plan-realizado-por');
  if (selUserPlan) {
    selUserPlan.innerHTML = '<option value="">Seleccionar usuario...</option>' +
      DATA.usuarios.filter(u => u.Activo !== 'FALSE').map(u => `<option value="${u.Nombre}">${u.Nombre}</option>`).join('');
  }
  const listProvPlan = document.getElementById('plan-proveedor-ext-list');
  if (listProvPlan) {
    listProvPlan.innerHTML = DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">`).join('');
  }
  const radInternaPlan = document.getElementById('plan-ejec-interna');
  if (radInternaPlan) { radInternaPlan.checked = true; _toggleEjecucionPlan('Interna'); }

  const btnCrear = document.getElementById('plan-btn-crear');
  if (btnCrear) btnCrear.textContent = 'Crear intervención planificada';

  openModal('modal-planificar-intervencion');
}

// Editar una actuación que sigue planificada: por el camino a veces se decide
// hacer otra cosa (otro tipo, otra fecha, otro técnico, otras tareas). Reutiliza
// el modal de planificar ya apuntando a la intervención existente (plan-int-idx),
// así que "Guardar" actualiza en vez de crear.
function editarPlanificacion(intIdx) {
  const i = DATA.intervenciones[intIdx];
  if (!i) return;
  const chainIds = getChainIntervencion(i.ID_Intervencion).map(c => c.ID_Intervencion);
  const inc = DATA.incidencias.find(x => chainIds.includes(x.Intervencion_Generada));
  abrirPlanificacion(inc ? inc.ID_Incidencia : '', i.Equipo || '');
  sv('plan-int-idx', String(intIdx));

  const titulo = document.getElementById('plan-modal-title');
  if (titulo) titulo.textContent = '✏️ Editar planificación';
  const intro = document.getElementById('plan-intro-texto');
  if (intro) intro.textContent = 'Editando la actuación planificada';
  const label = document.getElementById('plan-inc-label');
  if (label) label.textContent = i.ID_Intervencion + (inc ? ' · ' + inc.ID_Incidencia : '') + ' (' + (i.Equipo || '') + ')';
  const ayuda = document.getElementById('plan-ayuda-texto');
  if (ayuda) ayuda.innerHTML = 'Cambia lo que haga falta si el plan ha cambiado: tipo, fecha, quién la hace o las tareas previstas. Cuando la actuación ocurra, regístrala desde <strong>🔧 Ejecutar</strong>.';

  sv('plan-tipo', i.Tipo || 'Correctivo');
  sv('plan-fecha', i.Fecha_Planificada ? String(i.Fecha_Planificada).slice(0, 10) : '');
  sv('plan-descripcion', i.Descripcion_Actuacion || '');

  const externa = !!i.Proveedor && !i.Realizado_Por;
  const rad = document.getElementById(externa ? 'plan-ejec-externa' : 'plan-ejec-interna');
  if (rad) { rad.checked = true; _toggleEjecucionPlan(externa ? 'Externa' : 'Interna'); }
  if (externa) {
    sv('plan-proveedor-ext', i.Proveedor);
  } else if (i.Realizado_Por) {
    const sel = document.getElementById('plan-realizado-por');
    // Quien estaba asignado puede haber causado baja: se mantiene igualmente.
    if (sel && ![...sel.options].some(o => o.value === i.Realizado_Por))
      sel.insertAdjacentHTML('beforeend', `<option value="${i.Realizado_Por.replace(/"/g, '&quot;')}">${i.Realizado_Por}</option>`);
    sv('plan-realizado-por', i.Realizado_Por);
  }

  _renderTareasPrevistasEnModal(i.ID_Intervencion);
  const btnCrear = document.getElementById('plan-btn-crear');
  if (btnCrear) btnCrear.textContent = 'Guardar cambios';
}

function _toggleEjecucionPlan(tipo) {
  const intGrp = document.getElementById('plan-interna-group');
  const extGrp = document.getElementById('plan-externa-group');
  if (intGrp) intGrp.style.display = tipo === 'Interna' ? '' : 'none';
  if (extGrp) extGrp.style.display = tipo === 'Externa' ? '' : 'none';
  _prepararCasillaPedido('plan');
}

// ============================================================
// HILO DE LA INCIDENCIA — todas sus visitas (planificadas y ejecutadas) en un
// solo sitio, para no tener que ir a buscarlas por separado en "Próximas
// visitas" y en la tabla de intervenciones.
// ============================================================
// Incidencia cuyo hilo se está mirando. Los modales que se abren DESDE el hilo
// (ejecutar actuación, ficha, factura) lo consultan para volver al hilo al
// terminar, en vez de dejar a la usuaria en la pantalla de fondo.
let _hiloIncidenciaActiva = null;

// Vuelve al hilo desde el que se abrió el modal actual, si lo hubo.
function volverAlHilo() {
  if (!_hiloIncidenciaActiva) return false;
  abrirHiloIncidencia(_hiloIncidenciaActiva);
  return true;
}

// Cierra el modal indicado y vuelve al hilo si se venía de él.
function cerrarYVolverAlHilo(modalId) {
  closeModal(modalId);
  volverAlHilo();
}

// Cierra el hilo del todo (botón Cerrar / ✕): ya no hay hilo al que volver.
function cerrarHiloIncidencia() {
  _hiloIncidenciaActiva = null;
  closeModal('modal-hilo-incidencia');
}

// Lo llaman los modales que pueden abrirse desde el hilo o desde cualquier otra
// pantalla. Si el hilo NO está abierto en ese momento, es que se viene de otro
// sitio y no hay que volver a él al cerrar. Por eso los botones del hilo abren
// el modal ANTES de cerrarse a sí mismos.
function _marcarOrigenHilo() {
  const hilo = document.getElementById('modal-hilo-incidencia');
  if (!hilo || !hilo.classList.contains('open')) _hiloIncidenciaActiva = null;
}

function abrirHiloIncidencia(incId) {
  const inc = DATA.incidencias.find(x => x.ID_Incidencia === incId);
  if (!inc) return;
  _hiloIncidenciaActiva = incId;
  const label = document.getElementById('hilo-inc-label');
  if (label) label.textContent = `${inc.ID_Incidencia} · ${_equipoConUbicacion(inc.Equipo)} · ${inc.Estado}`;

  const cont = document.getElementById('hilo-lista');
  if (!cont) return;

  const pieCierre = document.getElementById('hilo-cierre');
  if (pieCierre) pieCierre.innerHTML = '';
  const pieAcciones = document.getElementById('hilo-acciones');
  if (pieAcciones) pieAcciones.innerHTML = '';

  if (!inc.Intervencion_Generada) {
    // Dos caminos, nunca uno impuesto: la actuación puede registrarse tal cual se
    // hizo, o planificarse para más adelante.
    const eqId = (inc.Equipo || '').split(' – ')[0].trim();
    const botones = puedeActuarEnEquipo(eqId)
      ? `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
          <button class="btn btn-primary" style="font-size:12px;padding:5px 10px" onclick="openModalRegistrarActuacionDirecta('${eqId}', {incId:'${inc.ID_Incidencia}'});closeModal('modal-hilo-incidencia')">🔧 Registrar actuación</button>
          <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="abrirPlanificacion('${inc.ID_Incidencia}','${inc.Equipo}');closeModal('modal-hilo-incidencia')">📅 Planificar actuación</button>
        </div>`
      : '';
    cont.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🗓</div><div class="empty-state-title">Aún sin actuaciones</div><div class="empty-state-text">Regístrala si ya se ha hecho algo, o planíficala si toca más adelante.</div>${botones}</div>`;
    // Micropipeta: estado de su verificación extraordinaria tras la reparación.
    if (pieCierre && botones && typeof vpHtmlExtraordinariaHilo === 'function') pieCierre.innerHTML = vpHtmlExtraordinariaHilo(inc);
    openModal('modal-hilo-incidencia');
    return;
  }

  const chain = getChainIntervencion(inc.Intervencion_Generada);
  const puedeActuar = puedeActuarEnEquipo(inc.Equipo || '');
  const estadoBadge = {'Planificada':'badge-blue','En gestión':'badge-orange','Cerrada':'badge-green','Pendiente factura':'badge-red'};
  cont.innerHTML = chain.map((c, idx) => {
    const cIdx = DATA.intervenciones.indexOf(c);
    const esActiva = c.ID_Intervencion === inc.Intervencion_Generada;
    const tareas = getTareasIntervencion(c.ID_Intervencion);
    const resumenTareas = tareas.length
      ? `${tareas.filter(t => t.Resultado === 'Resuelto' || t.Resultado === 'Descartado').length}/${tareas.length} tareas`
      : 'sin tareas aún';
    const quien = c.Realizado_Por || c.Proveedor || '—';
    const fechaTxt = c.Fecha_Realizacion
      ? formatDate(c.Fecha_Realizacion)
      : (c.Fecha_Planificada ? formatDate(c.Fecha_Planificada) + ' (planificada)' : 'Por concretar');

    // Dónde se hizo: solo se menciona si el equipo salió del centro (lo habitual
    // es que el técnico venga aquí, y decirlo en cada línea sería ruido).
    let lineaLugar = '';
    if (c.Lugar_Intervencion === 'Equipo retirado') {
      const desde = c.Fecha_Retirada ? formatDate(c.Fecha_Retirada) : '';
      lineaLugar = c.Fecha_Devolucion
        ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px">📦 Equipo retirado${desde ? ' el ' + desde : ''} · devuelto el ${formatDate(c.Fecha_Devolucion)}</div>`
        : `<div style="font-size:11px;color:var(--text-muted);margin-top:2px">📦 <strong>Equipo fuera del centro</strong>${desde ? ' desde el ' + desde : ''} · sin devolver</div>`;
    }

    let accion = '';
    if (c.Lugar_Intervencion === 'Equipo retirado' && !c.Fecha_Devolucion && puedeActuar)
      accion += `<button class="btn btn-secondary" style="font-size:12px;padding:4px 10px" onclick="closeModal('modal-hilo-incidencia');registrarDevolucionEquipo('${c.ID_Intervencion}')">📦 Devuelto</button>`;
    if (esActiva && puedeActuar) {
      if (c.Estado === 'Planificada')
        accion += `<button class="btn btn-secondary" style="font-size:12px;padding:4px 10px" onclick="editarPlanificacion(${cIdx});closeModal('modal-hilo-incidencia')">✏️ Editar planificación</button>
          <button class="btn btn-primary" style="font-size:12px;padding:4px 10px" onclick="openModalActuacionDerivada(${cIdx});closeModal('modal-hilo-incidencia')">🔧 Ejecutar</button>`;
      else if (c.Estado === 'En gestión')
        accion += `<button class="btn btn-primary" style="font-size:12px;padding:4px 10px" onclick="openModalActuacionDerivada(${cIdx});closeModal('modal-hilo-incidencia')">✏️ Editar intervención</button>`;
      else if (c.Estado === 'Pendiente factura')
        accion += `<button class="btn btn-primary" style="font-size:12px;padding:4px 10px" onclick="openModalAdjuntarFactura(${cIdx});closeModal('modal-hilo-incidencia')">📎 Factura</button>`;
    }

    return `<div style="display:flex;align-items:flex-start;gap:10px;padding:10px 0;${idx < chain.length-1 ? 'border-bottom:1px solid var(--border);' : ''}">
      <div style="width:22px;height:22px;border-radius:50%;background:${esActiva ? 'var(--accent)' : 'var(--border)'};color:${esActiva ? '#fff' : 'var(--text-muted)'};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;flex-shrink:0">${idx + 1}</div>
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px">
          <strong style="font-size:13px">${c.ID_Intervencion}</strong>
          <span class="badge ${estadoBadge[c.Estado]||'badge-gray'}" style="font-size:10px">${c.Estado||'—'}</span>
          ${esActiva ? '<span class="badge badge-blue" style="font-size:9px">actuación activa</span>' : ''}
        </div>
        <div style="font-size:12px;color:var(--text-soft)">${fechaTxt} · ${quien} · ${resumenTareas}</div>
        ${lineaLugar}
      </div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">
        <button class="icon-btn" onclick="openFichaIntervencion(${cIdx});closeModal('modal-hilo-incidencia')" title="Ver ficha">🔍</button>
        ${accion}
      </div>
    </div>`;
  }).join('');

  _renderAccionesHilo(inc, chain);
  _renderCierreHilo(inc);
  openModal('modal-hilo-incidencia');
}

// Acciones que hacen crecer el HILO, no la actuación concreta desde la que se
// pulsan: registrar otra actuación (ya hecha, sin avisar) o planificarla. Antes
// colgaban de la fila de la actuación activa y parecía que creaban algo dentro
// de ella; van al pie de la lista, que es a lo que de verdad se añaden.
function _renderAccionesHilo(inc, chain) {
  const cont = document.getElementById('hilo-acciones');
  if (!cont) return;
  cont.innerHTML = '';
  if (!puedeActuarEnEquipo(inc.Equipo || '')) return;
  const activa = chain.find(c => c.ID_Intervencion === inc.Intervencion_Generada);
  // Aunque la activa esté cerrada (p.ej. cerrada con una tarea "No resuelto")
  // puede hacer falta otra actuación; solo se ocultan con la incidencia cerrada.
  if (!activa || ['Resuelta', 'Descartada'].includes(inc.Estado)) return;
  const eqId  = (inc.Equipo || '').split(' – ')[0].trim();
  const cIdx  = DATA.intervenciones.indexOf(activa);
  // Con una actuación ya planificada, lo normal es ejecutarla, no registrar otra:
  // se ofrece eso en lugar de «Registrar otra actuación».
  if (activa.Estado === 'Planificada' && activa.Actuacion_Finalizada !== 'Sí') {
    const fecha = activa.Fecha_Planificada ? ' para el ' + formatDate(activa.Fecha_Planificada) : '';
    cont.innerHTML = `<div style="padding:12px 0 2px;border-top:1px solid var(--border);margin-top:6px">
      <div style="font-size:12px;color:var(--text-soft);margin-bottom:8px">Ya hay una actuación planificada (<strong>${activa.ID_Intervencion}</strong>${fecha}). Cuando se haga, regístrala ejecutándola.</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-primary" style="font-size:12px;padding:5px 10px" onclick="openModalActuacionDerivada(${cIdx});closeModal('modal-hilo-incidencia')">🔧 Ejecutar lo planificado</button>
        <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="programarOtraVisita(${cIdx});closeModal('modal-hilo-incidencia')">📅 Planificar otra actuación</button>
      </div>
    </div>`;
    return;
  }
  cont.innerHTML = `<div style="display:flex;gap:8px;flex-wrap:wrap;padding:12px 0 2px;border-top:1px solid var(--border);margin-top:6px">
    <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="openModalRegistrarActuacionDirecta('${eqId}', {incId:'${inc.ID_Incidencia}', origenIntId:'${activa.ID_Intervencion}'});closeModal('modal-hilo-incidencia')">🔧 Registrar otra actuación</button>
    <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="programarOtraVisita(${cIdx});closeModal('modal-hilo-incidencia')">📅 Planificar otra actuación</button>
  </div>`;
}

// Pie del hilo: aquí (y solo aquí) se da la incidencia por resuelta o descartada
// y se decide con qué estado operativo queda el equipo. Ni completar las tareas
// de una actuación ni adjuntar la factura cierran nada por su cuenta.
function _renderCierreHilo(inc) {
  const cont = document.getElementById('hilo-cierre');
  if (!cont) return;
  const equipoId = (inc.Equipo || '').split(' – ')[0].trim();
  const equipo   = DATA.equipos.find(e => e.ID_Activo === equipoId);
  const estadoEq = equipo ? (equipo.Estado_Operativo || '—') : '—';
  const cerrada  = ['Resuelta', 'Descartada'].includes(inc.Estado);

  if (!puedeActuarEnEquipo(equipo)) {
    cont.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding-top:10px;border-top:1px solid var(--border)">Estado del equipo: <strong>${estadoEq}</strong></div>`;
    return;
  }

  if (cerrada) {
    cont.innerHTML = `<div style="padding:12px 0 2px;border-top:1px solid var(--border);margin-top:6px">
      <div style="font-size:12px;color:var(--text-soft);margin-bottom:8px">
        Incidencia <strong>${inc.Estado}</strong>. Estado actual del equipo: <strong>${estadoEq}</strong>.
      </div>
      <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="reabrirIncidenciaDesdeHilo()">↩︎ Reabrir incidencia</button>
    </div>`;
    return;
  }

  // Cerrar la incidencia solo tiene sentido cuando ya no queda trabajo vivo: si
  // alguna actuación del hilo sigue planificada, en gestión o esperando factura,
  // en vez de los botones se explica qué falta.
  // Una actuación anterior que quedó "Resuelto parcialmente"/"No resuelto" y ya
  // tiene seguimiento es historia, no trabajo vivo: lo que faltaba pasó a la
  // siguiente. Solo bloquean la actuación activa sin cerrar, las planificadas y
  // las que aún tienen alguna tarea sin resultado.
  const chain     = inc.Intervencion_Generada ? getChainIntervencion(inc.Intervencion_Generada) : [];
  const sinCerrar = chain.filter(c => c.Estado !== 'Cerrada' && (
    c.ID_Intervencion === inc.Intervencion_Generada || c.Estado === 'Planificada' ||
    getTareasIntervencion(c.ID_Intervencion).some(t => t.Resultado === 'Pendiente')));
  if (sinCerrar.length) {
    const detalle = sinCerrar.map(c => `${c.ID_Intervencion} · ${c.Estado || 'sin estado'}`).join(', ');
    cont.innerHTML = `<div style="padding:12px 0 2px;border-top:1px solid var(--border);margin-top:6px;font-size:12px;color:var(--text-soft)">
      Para poder cerrar la incidencia ${sinCerrar.length === 1 ? 'queda' : 'quedan'}
      ${sinCerrar.length === 1 ? 'una actuación' : sinCerrar.length + ' actuaciones'} sin cerrar: <strong>${detalle}</strong>.
    </div>${typeof vpHtmlExtraordinariaHilo === 'function' ? vpHtmlExtraordinariaHilo(inc) : ''}`;
    return;
  }

  // Todas las actuaciones cerradas: se propone "Operativo", salvo que alguna
  // tarea del hilo dejara constancia de que el equipo NO quedó operativo.
  const tareas    = chain.flatMap(c => getTareasIntervencion(c.ID_Intervencion));
  const algunaNo  = tareas.some(t => t.Operativo === 'No');
  // Micropipeta fuera de servicio: solo vuelve a «Operativo» con una verificación extraordinaria
  // OK de esta incidencia (lo exige también gestionar-incidencia). Mientras, se propone su estado.
  const faltaExtra = typeof vpFaltaExtraordinariaOK === 'function' && vpFaltaExtraordinariaOK(inc);
  const propuesto = faltaExtra ? estadoEq : (!algunaNo || estadoEq === '—') ? 'Operativo' : estadoEq;
  const ESTADOS   = ['Operativo', 'Operativo con fallos', 'En revisión', 'Revisión planificada', 'No operativo', 'Averiado', 'Fuera de servicio'];

  cont.innerHTML = `<div style="padding:12px 0 2px;border-top:1px solid var(--border);margin-top:6px">
    <div style="font-size:12px;font-weight:600;margin-bottom:6px">Cerrar la incidencia</div>
    <div style="font-size:12px;color:var(--text-soft);margin-bottom:8px">
      El equipo está ahora como <strong>${estadoEq}</strong>. Elige con qué estado queda al cerrar.
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <select id="hilo-estado-equipo" style="font-size:12px;padding:5px 8px">
        ${ESTADOS.map(e => `<option${e === propuesto ? ' selected' : ''}>${e}</option>`).join('')}
      </select>
      <button class="btn btn-primary" style="font-size:12px;padding:5px 10px" onclick="cerrarIncidenciaDesdeHilo('Resuelta')">✅ Marcar resuelta</button>
      <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" onclick="cerrarIncidenciaDesdeHilo('Descartada')">🚫 Descartar</button>
    </div>
    ${typeof vpHtmlExtraordinariaHilo === 'function' ? vpHtmlExtraordinariaHilo(inc) : ''}
  </div>`;
}

// Cierra la incidencia del hilo con el estado elegido y fija a propósito el
// estado operativo del equipo.
async function cerrarIncidenciaDesdeHilo(estado) {
  const incId = _hiloIncidenciaActiva;
  const inc = DATA.incidencias.find(x => x.ID_Incidencia === incId);
  if (!inc) { showToast('Incidencia no encontrada', 'error'); return; }
  const estadoEquipo = v('hilo-estado-equipo') || '';
  const equipoId = (inc.Equipo || '').split(' – ')[0].trim();
  if (!confirm(`La incidencia ${incId} quedará como ${estado} y el equipo ${equipoId} como «${estadoEquipo}». ¿Continuar?`)) return;

  showLoading('Cerrando incidencia...');
  try {
    const { incidencia } = await callEdgeFunction('gestionar-incidencia', {
      accion: 'cerrar', id_incidencia: incId, estado, estado_equipo: estadoEquipo,
    });
    const idx = DATA.incidencias.findIndex(x => x.ID_Incidencia === incId);
    if (idx !== -1) DATA.incidencias[idx] = _incidenciaSbToObj(incidencia);
    const eq = DATA.equipos.find(e => e.ID_Activo === equipoId);
    if (eq && estadoEquipo) eq.Estado_Operativo = estadoEquipo;
    closeModal('modal-hilo-incidencia');
    _hiloIncidenciaActiva = null;
    showToast(`Incidencia ${estado.toLowerCase()}. Equipo → ${estadoEquipo}`, 'success');
    renderAll();
  } catch(e) { showToast(e.message || 'Error cerrando la incidencia', 'error'); console.error(e); }
  hideLoading();
}

// Vuelve a dejar la incidencia en gestión. No toca el estado del equipo: si hay
// que cambiarlo, se hace al volver a cerrarla o desde la ficha del equipo.
async function reabrirIncidenciaDesdeHilo() {
  const incId = _hiloIncidenciaActiva;
  if (!incId) return;
  if (!confirm(`Vas a reabrir la incidencia ${incId}. Volverá a la lista de incidencias en gestión. ¿Continuar?`)) return;
  showLoading('Reabriendo...');
  try {
    const { incidencia } = await callEdgeFunction('gestionar-incidencia', {
      accion: 'cerrar', id_incidencia: incId, estado: 'En gestión',
    });
    const idx = DATA.incidencias.findIndex(x => x.ID_Incidencia === incId);
    if (idx !== -1) DATA.incidencias[idx] = _incidenciaSbToObj(incidencia);
    showToast('Incidencia reabierta', 'success');
    abrirHiloIncidencia(incId);
    renderEquipos(); renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
  } catch(e) { showToast('Error reabriendo la incidencia', 'error'); console.error(e); }
  hideLoading();
}

// Programar una NUEVA visita (otro día, posiblemente otro técnico) sobre una incidencia
// ya en curso — distinto de añadir otra tarea a la visita actual (ver guardarActuacion).
function programarOtraVisita(intIdx) {
  const i = DATA.intervenciones[intIdx];
  if (!i) return;
  const chainIds = getChainIntervencion(i.ID_Intervencion).map(c => c.ID_Intervencion);
  const inc = DATA.incidencias.find(x => chainIds.includes(x.Intervencion_Generada));
  if (!inc) { showToast('No se encontró la incidencia vinculada', 'error'); return; }
  abrirPlanificacion(inc.ID_Incidencia, i.Equipo, i.ID_Intervencion);
}

// Crea la fila de Intervención la primera vez que hace falta guardar algo (botón
// "Guardar sin cerrar", "Crear intervención planificada", o al añadir la primera
// tarea prevista) y devuelve su índice en DATA.intervenciones. Si ya se creó en
// esta misma sesión del modal, simplemente devuelve ese índice.
async function _asegurarIntervencionPlanificada() {
  const idxExistente = v('plan-int-idx');
  if (idxExistente !== '') return parseInt(idxExistente);

  const incId  = v('plan-inc-id');
  const equipo = v('plan-equipo');
  const fecha  = v('plan-fecha');
  const origenIntId = v('plan-origen-int');
  const tipoEjecPlan = document.querySelector('input[name="plan-tipo-ejec"]:checked')?.value || 'Interna';
  const realizadoPorPlan = tipoEjecPlan === 'Interna' ? v('plan-realizado-por') : '';
  const proveedorPlan    = tipoEjecPlan === 'Externa' ? v('plan-proveedor-ext') : '';

  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'crear',
      id_equipo: (equipo || '').split(' – ')[0].trim(),
      tipo: v('plan-tipo'),
      origen: origenIntId ? ('Seguimiento de ' + origenIntId) : 'Incidencia reportada',
      fecha_planificada: fecha,
      realizado_por: realizadoPorPlan,
      proveedor: proveedorPlan,
      descripcion_actuacion: v('plan-descripcion'),
      estado: 'Planificada',
      incidencia_id: incId || undefined,
      estado_equipo: 'Revisión planificada',
    });
    DATA.intervenciones.push(_intervencionSbToObj(intervencion));
    const intIdx = DATA.intervenciones.length - 1;
    sv('plan-int-idx', String(intIdx));
    const btnCrear = document.getElementById('plan-btn-crear');
    if (btnCrear) btnCrear.textContent = 'Guardar y cerrar';

    // Reflejar en memoria el cambio que la Edge Function ya hizo en la incidencia
    // (Estado → En gestión, Intervencion_Generada → esta intervención).
    const incIdx = DATA.incidencias.findIndex(x => x.ID_Incidencia === incId);
    if (incIdx !== -1) {
      DATA.incidencias[incIdx].Estado = 'En gestión';
      DATA.incidencias[incIdx].Intervencion_Generada = intervencion.id_intervencion;
    }

    return intIdx;
  } catch(e) { showToast('Error guardando', 'error'); console.error(e); return null; }
}

function _renderTareasPrevistasEnModal(intId) {
  const cont = document.getElementById('plan-tareas-lista');
  if (!cont) return;
  const tareas = getTareasIntervencion(intId);
  if (!tareas.length) { cont.innerHTML = '<div style="font-size:12px;color:var(--text-muted)">Aún no hay tareas previstas.</div>'; return; }
  // Lo previsto se puede reescribir o quitar mientras la actuación no se ha hecho:
  // si el plan cambia por el camino, no tiene sentido arrastrar tareas que ya no van.
  cont.innerHTML = tareas.map(t => {
    const editable = t.Resultado === 'Pendiente';
    return `<div id="plan-tarea-${t.ID_Tarea}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:12px">
    <span style="flex:1">${t.Descripcion}</span>
    <span class="badge ${_RESULTADO_BADGE[t.Resultado]||'badge-gray'}" style="font-size:10px">${t.Resultado}</span>
    ${editable ? `<button type="button" class="icon-btn" title="Cambiar el texto" onclick="_editarTareaPrevista('${t.ID_Tarea}')">✏️</button>
    <button type="button" class="icon-btn" title="Quitar esta tarea prevista" onclick="_quitarTareaPrevista('${t.ID_Tarea}')">🗑</button>` : ''}
  </div>`;
  }).join('');
}

function _editarTareaPrevista(idTarea) {
  const t = DATA.tareasIntervencion.find(x => x.ID_Tarea === idTarea);
  const fila = document.getElementById('plan-tarea-' + idTarea);
  if (!t || !fila) return;
  fila.innerHTML = `<input type="text" id="plan-tarea-edit-${idTarea}" style="flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:12px"
      onkeydown="if(event.key==='Enter'){event.preventDefault();_guardarTextoTareaPrevista('${idTarea}');}else if(event.key==='Escape'){event.preventDefault();_renderTareasPrevistasEnModal('${t.ID_Intervencion}');}">
    <button type="button" class="btn btn-primary" style="font-size:11px;padding:3px 8px" onclick="_guardarTextoTareaPrevista('${idTarea}')">Guardar</button>
    <button type="button" class="btn btn-secondary" style="font-size:11px;padding:3px 8px" onclick="_renderTareasPrevistasEnModal('${t.ID_Intervencion}')">Cancelar</button>`;
  const inp = document.getElementById('plan-tarea-edit-' + idTarea);
  inp.value = t.Descripcion || '';
  inp.focus();
}

async function _guardarTextoTareaPrevista(idTarea) {
  const t = DATA.tareasIntervencion.find(x => x.ID_Tarea === idTarea);
  if (!t) return;
  const desc = (document.getElementById('plan-tarea-edit-' + idTarea)?.value || '').trim();
  if (!desc) { showToast('Escribe la tarea (o quítala con 🗑)', 'error'); return; }
  if (desc === t.Descripcion) { _renderTareasPrevistasEnModal(t.ID_Intervencion); return; }
  showLoading('Guardando...');
  try {
    await _guardarTareaIntervencion(t.ID_Intervencion, desc, t.Resultado || 'Pendiente', t.Operativo, t.Observaciones, idTarea);
    _renderTareasPrevistasEnModal(t.ID_Intervencion);
    renderProximasVisitas();
  } catch(e) { showToast(e.message || 'Error guardando la tarea', 'error'); console.error(e); }
  hideLoading();
}

async function _quitarTareaPrevista(idTarea) {
  const t = DATA.tareasIntervencion.find(x => x.ID_Tarea === idTarea);
  if (!t) return;
  if (!confirm(`¿Quitar la tarea prevista "${t.Descripcion}"?`)) return;
  showLoading('Quitando...');
  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', { accion: 'eliminar_tarea', id_tarea: idTarea });
    DATA.tareasIntervencion = DATA.tareasIntervencion.filter(x => x.ID_Tarea !== idTarea);
    const intIdx = DATA.intervenciones.findIndex(x => x.ID_Intervencion === t.ID_Intervencion);
    if (intIdx !== -1 && intervencion) DATA.intervenciones[intIdx] = _intervencionSbToObj(intervencion);
    _renderTareasPrevistasEnModal(t.ID_Intervencion);
    renderProximasVisitas();
  } catch(e) { showToast(e.message || 'Error quitando la tarea', 'error'); console.error(e); }
  hideLoading();
}

// Añade una tarea prevista de inmediato (crea la intervención planificada si aún
// no existe). btnSugerencia: si viene de "Pendiente de la visita anterior", se
// desactiva ese botón tras usarlo para no añadirla dos veces.
async function agregarTareaPrevista(descPredefinida, btnSugerencia) {
  const desc = descPredefinida || v('plan-nueva-tarea');
  if (!desc) { showToast('Escribe una tarea', 'error'); return; }
  showLoading('Guardando...');
  const intIdx = await _asegurarIntervencionPlanificada();
  if (intIdx === null) { hideLoading(); return; }
  const i = DATA.intervenciones[intIdx];
  try {
    await _guardarTareaIntervencion(i.ID_Intervencion, desc, 'Pendiente', '', '');
    if (!descPredefinida) sv('plan-nueva-tarea', '');
    if (btnSugerencia) { btnSugerencia.disabled = true; btnSugerencia.style.opacity = '0.4'; }
    _renderTareasPrevistasEnModal(i.ID_Intervencion);
    renderProximasVisitas();
  } catch(e) { showToast('Error guardando', 'error'); console.error(e); }
  hideLoading();
}

async function guardarPlanificacion(finalizar) {
  showLoading('Guardando...');
  const intIdx = await _asegurarIntervencionPlanificada();
  if (intIdx === null) { hideLoading(); return; }
  const i = DATA.intervenciones[intIdx];

  const tipoEjecPlan = document.querySelector('input[name="plan-tipo-ejec"]:checked')?.value || 'Interna';
  const realizadoPorPlan = tipoEjecPlan === 'Interna' ? v('plan-realizado-por') : '';
  const proveedorPlan    = tipoEjecPlan === 'Externa' ? v('plan-proveedor-ext') : '';
  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'actualizar', id_intervencion: i.ID_Intervencion,
      tipo: v('plan-tipo'), fecha_planificada: v('plan-fecha'),
      realizado_por: realizadoPorPlan, proveedor: proveedorPlan,
      descripcion_actuacion: v('plan-descripcion'), estado: 'Planificada',
    });
    DATA.intervenciones[intIdx] = _intervencionSbToObj(intervencion);
    _ofrecerPedidoServicio(i.ID_Intervencion, 'plan');

    if (finalizar) {
      closeModal('modal-planificar-intervencion');
      showToast('Intervención planificada guardada', 'success');
      renderAll();
      volverAlHilo();
    } else {
      showToast('Guardado. Puedes seguir añadiendo tareas previstas o cerrar cuando quieras.', 'success');
      renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
    }
  } catch(e) { showToast('Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// TAREAS DE INTERVENCIÓN — helpers de agregación
// Una Intervención es una visita; cada Tarea es una acción concreta
// dentro de esa visita, con su propio resultado.
// ============================================================
function getTareasIntervencion(intId) {
  return DATA.tareasIntervencion.filter(t => t.ID_Intervencion === intId);
}

// tareaOrigenId: si se pasa, actualiza esa fila de Tareas_Intervencion en vez de
// crear una nueva — lo usa marcarResultadoTarea() para fijar el resultado de una
// tarea ya guardada (p.ej. una prevista al planificar, ver plan-tareas-previstas).
// Crea o actualiza una tarea. La Edge Function recalcula en el mismo golpe
// el Resultado/Estado agregados de la intervención y los propaga al estado
// del equipo y de la incidencia vinculada (antes era _sincronizarIntervencion,
// una llamada aparte que había que acordarse de hacer después).
async function _guardarTareaIntervencion(intId, descripcion, resultado, operativo, observaciones, tareaOrigenId) {
  const resp = await callEdgeFunction('gestionar-intervencion', {
    accion: 'guardar_tarea', id_intervencion: intId, id_tarea: tareaOrigenId || undefined,
    descripcion, resultado, operativo, observaciones: observaciones || '',
  });
  const idx = DATA.tareasIntervencion.findIndex(t => t.ID_Tarea === resp.tarea.id_tarea);
  const obj = _tareaSbToObj(resp.tarea);
  if (idx !== -1) DATA.tareasIntervencion[idx] = obj; else DATA.tareasIntervencion.push(obj);
  const intIdx = DATA.intervenciones.findIndex(x => x.ID_Intervencion === intId);
  if (intIdx !== -1) DATA.intervenciones[intIdx] = _intervencionSbToObj(resp.intervencion);
  return resp;
}

const _RESULTADO_BADGE = {'Resuelto':'badge-green','Resuelto parcialmente':'badge-orange','Pendiente':'badge-blue','No resuelto':'badge-red','Descartado':'badge-gray'};

function _renderTareasEnModal(intId) {
  const cont = document.getElementById('act-tareas-lista');
  if (!cont) return;
  // Volver una tarea a "Pendiente" reabre la actuación en el servidor: los
  // botones del pie (Cerrar / Guardar cambios / Reabrir) se ajustan a eso.
  const intMod = DATA.intervenciones.find(x => x.ID_Intervencion === intId);
  if (intMod) _aplicarModoModalActuacion(intMod);
  const tareas = getTareasIntervencion(intId);
  if (!tareas.length) {
    // Sin tareas no se puede finalizar (lo impide también la Edge Function): se
    // avisa aquí, antes de pulsar el botón, no solo con un error al intentarlo.
    cont.innerHTML = '<div style="font-size:12px;color:var(--warning,#c17f3a);padding:4px 0">Aún no hay tareas en esta actuación. Añade al menos una para poder cerrarla — son las que dicen qué se hizo y cómo quedó.</div>';
    return;
  }
  // Toda tarea es editable, esté como esté: marcar un resultado no es una decisión
  // irreversible (se registra sobre la marcha y a veces hay que corregirla), y el
  // texto tampoco — antes, en cuanto una tarea dejaba de estar Pendiente, la fila
  // se quedaba en una etiqueta muerta sin forma de tocarla.
  const _OPCIONES_RESULTADO = ['Resuelto', 'Resuelto parcialmente', 'No resuelto', 'Descartado', 'Pendiente'];
  cont.innerHTML = tareas.map(t => {
    const sinResolver = !t.Resultado || t.Resultado === 'Pendiente';
    const otras = _OPCIONES_RESULTADO.filter(r => r !== (t.Resultado || 'Pendiente'));
    const selectResultado = `<select style="font-size:11px;padding:3px 6px" onchange="if(this.value) marcarResultadoTarea('${t.ID_Tarea}', this.value); this.value=''">
            <option value="">${sinResolver ? 'Otro resultado…' : 'Cambiar resultado…'}</option>
            ${otras.map(r => `<option value="${r}">${r}</option>`).join('')}
          </select>`;
    const controles = `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
          <button type="button" class="icon-btn" style="font-size:11px" title="Editar el texto de la tarea" onclick="editarDescripcionTarea('${t.ID_Tarea}')">✏️</button>
          ${sinResolver
            ? `<button type="button" class="btn btn-secondary" style="padding:3px 8px;font-size:11px" onclick="marcarResultadoTarea('${t.ID_Tarea}','Resuelto')">✓ Resuelto</button>`
            : `<span class="badge ${_RESULTADO_BADGE[t.Resultado]||'badge-gray'}" style="font-size:10px">${t.Resultado}</span>`}
          ${selectResultado}
        </div>`;
    return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:12px">
      <span style="flex:1;min-width:120px">${t.Descripcion}</span>
      ${controles}
    </div>`;
  }).join('');
}

// ============================================================
// FLUJO PASO 2 — Registrar actuación (tareas de una visita)
// ============================================================
function openModalRegistrarActuacion(intIdx) {
  _marcarOrigenHilo();
  _pendingActFileBase64 = null;
  removeActFile();
  sv('act-equipo-directo', '');
  sv('act-inc-id', '');
  sv('act-origen-int', '');
  const tipoGrp = document.getElementById('act-tipo-int-group');
  if (tipoGrp) tipoGrp.style.display = 'none';
  const i = DATA.intervenciones[intIdx];
  sv('act-int-id',  i.ID_Intervencion);
  sv('act-int-idx', String(intIdx));
  const label  = document.getElementById('act-int-label');
  const eqLbl  = document.getElementById('act-equipo-label');
  if (label) label.textContent = i.ID_Intervencion;
  if (eqLbl) eqLbl.textContent = i.Equipo || '—';

  // Campos de la nueva tarea — siempre en blanco
  _resetCamposTarea();
  sv('act-pdf-url', '');

  poblarSelects();
  const selUser = document.getElementById('act-realizado-por');
  if (selUser) {
    selUser.innerHTML = '<option value="">Seleccionar usuario...</option>' +
      DATA.usuarios.filter(u => u.Activo !== 'FALSE').map(u => `<option value="${u.Nombre}">${u.Nombre}</option>`).join('');
  }
  const listProv = document.getElementById('act-proveedor-ext-list');
  if (listProv) {
    listProv.innerHTML = DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">`).join('');
  }
  sv('act-proveedor-ext', ''); // es un input de texto, no se limpia solo al repoblar el datalist

  // Los campos de visita (fecha, ejecución, quién, coste) se precargan con lo que
  // ya hubiera (de una tarea anterior o de la planificación), pero se quedan
  // siempre editables — por si hace falta corregirlos más adelante.
  sv('act-fecha-real', i.Fecha_Realizacion || new Date().toISOString().split('T')[0]);
  sv('act-coste', i.Coste_Intervencion || '');
  {
    const lineaPed = DATA.lineasPedido.find(l => l.ID_Intervencion === i.ID_Intervencion);
    const inp = document.getElementById('act-coste');
    inp.readOnly = !!lineaPed;
    inp.title = lineaPed ? 'Sale del precio de su línea en el pedido (el de la factura). Cámbialo allí.' : '';
    inp.style.background = lineaPed ? 'var(--bg, #f5f5f4)' : '';
  }
  const esExterna = !!i.Proveedor;
  const radInterna = document.getElementById('act-ejec-interna');
  const radExterna = document.getElementById('act-ejec-externa');
  if (esExterna) { if (radExterna) radExterna.checked = true; sv('act-proveedor-ext', i.Proveedor); }
  else { if (radInterna) radInterna.checked = true; if (i.Realizado_Por) sv('act-realizado-por', i.Realizado_Por); }
  sv('act-lugar', i.Lugar_Intervencion || 'En el centro');
  sv('act-fecha-retirada',   i.Fecha_Retirada   || '');
  sv('act-fecha-devolucion', i.Fecha_Devolucion || '');
  // Va después del lugar: decide si "¿Dónde se hace?" se enseña (solo con SAT) y,
  // si la actuación es interna, lo deja en "En el centro".
  toggleActEjecucion(esExterna ? 'Externa' : 'Interna');

  _aplicarModoModalActuacion(i);
  _renderTareasEnModal(i.ID_Intervencion);
  openModal('modal-registrar-actuacion');
}

// Ajusta el modal de actuación según si se está CREANDO una actuación nueva
// (i == null, o intervención sin fecha de realización) o EDITANDO una ya
// registrada / finalizada — para que quede claro que no se crea una nueva.
function _aplicarModoModalActuacion(i) {
  const titulo  = document.getElementById('act-modal-title');
  const bEditar = document.getElementById('act-modo-editar-banner');
  const bNueva  = document.getElementById('act-modo-nueva-banner');
  const btnReab = document.getElementById('act-btn-reabrir');
  const btnFin  = document.getElementById('act-btn-finalizar');
  const avisoPlan = document.getElementById('act-planificada-aviso');
  if (avisoPlan) avisoPlan.style.display = 'none';

  const finalizada   = !!i && i.Actuacion_Finalizada === 'Sí';
  const yaRegistrada = !!i && !!i.Fecha_Realizacion;
  const fechaTxt     = (i && i.Fecha_Realizacion) ? ' del ' + formatDate(i.Fecha_Realizacion) : '';

  if (btnReab) btnReab.style.display = finalizada ? '' : 'none';
  if (btnFin)  btnFin.textContent = finalizada ? 'Guardar cambios' : '🔒 Cerrar actuación';

  if (finalizada || yaRegistrada) {
    // Mismo nombre que el botón que abre este modal ("✏️ Editar intervención"),
    // para que no parezca que se ha llegado a otra pantalla.
    if (titulo) titulo.textContent = `✏️ Editar intervención ${i.ID_Intervencion}`;
    if (bNueva) bNueva.style.display = 'none';
    if (bEditar) {
      bEditar.style.display = '';
      if (finalizada) {
        bEditar.style.background = 'var(--warning-light,#fdf3e7)';
        bEditar.style.border     = '1px solid var(--warning,#c17f3a)';
        bEditar.style.color      = 'var(--warning,#c17f3a)';
        bEditar.innerHTML = `Estás <strong>editando una actuación ya cerrada</strong>${fechaTxt}. Los cambios se guardan sobre <strong>${i.ID_Intervencion}</strong> — <strong>no se crea una actuación nueva</strong>. Para registrar una actuación distinta, cierra esto y usa «📅 Planificar otra actuación» en el hilo de la incidencia.`;
      } else {
        bEditar.style.background = 'var(--accent-light)';
        bEditar.style.border     = 'none';
        bEditar.style.color      = 'var(--accent)';
        bEditar.innerHTML = `Estás <strong>añadiendo a la actuación ${i.ID_Intervencion}</strong>${fechaTxt}, ya registrada. Puedes sumar tareas, corregir las ya registradas o cambiar sus datos; no se crea una actuación nueva.`;
      }
    }
  } else {
    if (titulo) titulo.textContent = '🔧 Registrar actuación';
    if (bEditar) bEditar.style.display = 'none';
    if (bNueva)  bNueva.style.display = '';
  }
}

// Reabre una actuación finalizada para poder seguir trabajando en ella.
async function reabrirActuacion() {
  const intIdx = parseInt(v('act-int-idx'));
  const i = DATA.intervenciones[intIdx];
  if (!i) { showToast('Intervención no encontrada', 'error'); return; }
  if (!confirm(`Vas a reabrir la actuación ${i.ID_Intervencion}. Volverá a quedar «En gestión» y podrás cerrarla otra vez cuando termines. ¿Continuar?`)) return;
  showLoading('Reabriendo...');
  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'actualizar', id_intervencion: i.ID_Intervencion, actuacion_finalizada: false,
    });
    DATA.intervenciones[intIdx] = _intervencionSbToObj(intervencion);
    // Su servicio en el pedido vuelve a pendiente (lo hace el servidor).
    if (DATA.lineasPedido.some(l => l.ID_Intervencion === i.ID_Intervencion)) await _refrescarIntervencion(i.ID_Intervencion);
    _aplicarModoModalActuacion(DATA.intervenciones[intIdx]);
    showToast('Actuación reabierta', 'success');
    renderEquipos(); renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
  } catch(e) { showToast('Error al reabrir', 'error'); console.error(e); }
  hideLoading();
}

// Marca que el equipo retirado por el SAT ya ha vuelto al centro — con eso
// desaparece el cartel "Fuera del centro" del inventario y de las incidencias.
// (La fecha también se puede corregir luego desde el modal de la actuación.)
async function registrarDevolucionEquipo(intId) {
  const idx = DATA.intervenciones.findIndex(x => x.ID_Intervencion === intId);
  const i = DATA.intervenciones[idx];
  if (!i) { showToast('Intervención no encontrada', 'error'); return; }
  const hoy = new Date().toISOString().split('T')[0];
  const fecha = prompt(`¿Qué día volvió el equipo al centro? (AAAA-MM-DD)`, hoy);
  if (fecha === null) return;
  const f = (fecha || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { showToast('Fecha no válida (usa AAAA-MM-DD)', 'error'); return; }
  if (i.Fecha_Retirada && f < i.Fecha_Retirada) { showToast('La devolución no puede ser anterior a la retirada', 'error'); return; }
  showLoading('Registrando devolución...');
  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'actualizar', id_intervencion: i.ID_Intervencion, fecha_devolucion: f,
    });
    DATA.intervenciones[idx] = _intervencionSbToObj(intervencion);
    showToast('Equipo de vuelta en el centro', 'success');
    renderAll();
  } catch(e) { showToast('Error al registrar la devolución', 'error'); console.error(e); }
  hideLoading();
}

function toggleActEjecucion(tipo) {
  const intGrp   = document.getElementById('act-interna-group');
  const extGrp   = document.getElementById('act-externa-group');
  const costeGrp = document.getElementById('act-coste-group');
  const lugarGrp = document.getElementById('act-lugar-group');
  if (intGrp)   intGrp.style.display   = tipo === 'Interna' ? '' : 'none';
  if (extGrp)   extGrp.style.display   = tipo === 'Externa' ? '' : 'none';
  if (costeGrp) costeGrp.style.display = tipo === 'Externa' ? '' : 'none';
  _prepararCasillaPedido('act');
  // "¿Dónde se hace?" solo tiene sentido con un SAT: quien se puede llevar el
  // equipo a su taller es el técnico externo. Una actuación interna es siempre
  // aquí, así que ni se pregunta — se fija "En el centro" y se oculta.
  if (lugarGrp) lugarGrp.style.display = tipo === 'Externa' ? '' : 'none';
  if (tipo !== 'Externa') {
    sv('act-lugar', 'En el centro');
    sv('act-fecha-retirada', '');
    sv('act-fecha-devolucion', '');
  }
  toggleActLugar();
}

// El SAT puede actuar en el propio centro o llevarse el equipo a su taller.
// Si se lo lleva, hacen falta las fechas de retirada y (cuando vuelva) devolución:
// mientras no haya devolución, el equipo se marca "fuera del centro" en toda la app.
function toggleActLugar() {
  const retirado = v('act-lugar') === 'Equipo retirado';
  const gRet = document.getElementById('act-fecha-retirada-group');
  const gDev = document.getElementById('act-fecha-devolucion-group');
  if (gRet) gRet.style.display = retirado ? '' : 'none';
  if (gDev) gDev.style.display = retirado ? '' : 'none';
  // Al marcar "retirado" sin fecha aún, proponer la de la actuación
  if (retirado && !v('act-fecha-retirada')) sv('act-fecha-retirada', v('act-fecha-real') || new Date().toISOString().split('T')[0]);
}

// Vuelve a poner el bloque "Nueva tarea" en su estado inicial.
function _resetCamposTarea() {
  sv('act-descripcion', '');
  sv('act-observaciones', '');
}

// Resultado por defecto según el botón/opción elegida en la lista de tareas
// (se puede corregir el estado operativo del equipo a mano desde la ficha del equipo).
const _OPERATIVO_POR_DEFECTO = { 'Resuelto': 'Sí', 'Descartado': 'Sí', 'No resuelto': 'No', 'Resuelto parcialmente': 'Sí', 'Pendiente': 'Sí' };

// Marca el resultado de una tarea YA guardada, desde su botón en la lista.
// La sincronización (Resultado/Estado agregados, equipo, incidencia) ahora
// la hace la Edge Function dentro de _guardarTareaIntervencion.
// Corrige el texto de una tarea ya guardada sin tocar su resultado. Se reenvían
// resultado, operativo y observaciones tal cual estaban: la Edge Function reescribe
// la fila entera, así que omitirlos los borraría.
async function editarDescripcionTarea(tareaId) {
  const tarea = DATA.tareasIntervencion.find(t => t.ID_Tarea === tareaId);
  if (!tarea) { showToast('Tarea no encontrada', 'error'); return; }
  const nueva = prompt('Descripción de la tarea:', tarea.Descripcion || '');
  if (nueva === null) return;
  const desc = nueva.trim();
  if (!desc) { showToast('La descripción no puede quedar vacía', 'error'); return; }
  if (desc === tarea.Descripcion) return;
  showLoading('Guardando...');
  try {
    await _guardarTareaIntervencion(tarea.ID_Intervencion, desc, tarea.Resultado || 'Pendiente', tarea.Operativo, tarea.Observaciones, tareaId);
    _renderTareasEnModal(tarea.ID_Intervencion);
    showToast('Tarea actualizada', 'success');
    renderEquipos(); renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
  } catch(e) { showToast('Error al guardar la tarea', 'error'); console.error(e); }
  hideLoading();
}

async function marcarResultadoTarea(tareaId, resultado) {
  const tarea = DATA.tareasIntervencion.find(t => t.ID_Tarea === tareaId);
  if (!tarea) return;
  const operativo = _OPERATIVO_POR_DEFECTO[resultado] || 'Sí';
  showLoading('Actualizando...');
  try {
    const { estadoAgg } = await _guardarTareaIntervencion(tarea.ID_Intervencion, tarea.Descripcion, resultado, operativo, tarea.Observaciones, tareaId);
    _renderTareasEnModal(tarea.ID_Intervencion);
    // La incidencia NO se cierra sola al resolverse las tareas: hay que darla por
    // resuelta en su hilo, eligiendo ahí el estado operativo del equipo.
    showToast(estadoAgg === 'Cerrada'
      ? `Tarea → ${resultado}. Actuación → Cerrada. Da la incidencia por resuelta desde su hilo cuando proceda.`
      : `Tarea → ${resultado}. Actuación → ${estadoAgg}`, 'success');
    renderEquipos(); renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
  } catch(e) { showToast('Error actualizando la tarea', 'error'); console.error(e); }
  hideLoading();
}

// Lee los campos de "¿dónde se hace?" del modal de actuación. Devuelve null si
// falta la fecha de retirada (obligatoria cuando el equipo sale del centro).
function _datosLugarActuacion() {
  // Una actuación interna se hace siempre aquí (ni se pregunta, ver toggleActEjecucion):
  // el equipo solo sale del centro si se lo lleva un SAT.
  const esExterna = document.querySelector('input[name="act-tipo-ejec"]:checked')?.value === 'Externa';
  const lugar = esExterna ? (v('act-lugar') || 'En el centro') : 'En el centro';
  if (lugar !== 'Equipo retirado') {
    return { lugar_intervencion: lugar, fecha_retirada: '', fecha_devolucion: '' };
  }
  const fRet = v('act-fecha-retirada');
  if (!fRet) { showToast('Indica la fecha en que se llevaron el equipo', 'error'); return null; }
  const fDev = v('act-fecha-devolucion');
  if (fDev && fDev < fRet) { showToast('La devolución no puede ser anterior a la retirada', 'error'); return null; }
  return { lugar_intervencion: lugar, fecha_retirada: fRet, fecha_devolucion: fDev || '' };
}

async function guardarActuacion(finalizar) {
  const equipoDirecto = v('act-equipo-directo');
  const desc = v('act-descripcion');

  // ── MODO DIRECTO: crear nueva intervención + primera tarea (Pendiente) ───
  // Aquí sí hace falta una tarea: sin ella no hay nada que crear todavía.
  if (equipoDirecto) {
    if (!desc) { showToast('Escribe la descripción de la tarea', 'error'); return; }
    const fechaReal = v('act-fecha-real');
    if (!fechaReal) { showToast('La fecha de realización es obligatoria', 'error'); return; }
    const tipoEjec     = document.querySelector('input[name="act-tipo-ejec"]:checked')?.value || 'Interna';
    const realizadoPor = tipoEjec === 'Interna' ? v('act-realizado-por') : '';
    const proveedorExt = tipoEjec === 'Externa' ? v('act-proveedor-ext') : '';
    const coste        = tipoEjec === 'Externa' ? (v('act-coste') || '') : '';
    const tipoInt = v('act-tipo-int') || 'Correctivo';
    const lugarDatos = _datosLugarActuacion();
    if (!lugarDatos) return;
    // Contexto del hilo, si la actuación se registró sin planificarla antes: se
    // engancha a la incidencia (pasa a ser su actuación activa) y a la cadena.
    const incVinc = v('act-inc-id');
    const origenIntVinc = v('act-origen-int');
    const origenAct = origenIntVinc ? ('Seguimiento de ' + origenIntVinc)
      : (incVinc ? 'Incidencia reportada' : 'Manual');
    showLoading('Guardando intervención...');
    let intervencion;
    try {
      let incidenciaVinculada;
      ({ intervencion, incidencia: incidenciaVinculada } = await callEdgeFunction('gestionar-intervencion', {
        accion: 'crear', id_equipo: equipoDirecto, tipo: tipoInt, origen: origenAct,
        ...(incVinc ? { incidencia_id: incVinc } : {}),
        fecha_realizacion: fechaReal, realizado_por: realizadoPor, proveedor: proveedorExt,
        coste_intervencion: coste, estado: 'Planificada',
        ...lugarDatos,
      }));
      DATA.intervenciones.push(_intervencionSbToObj(intervencion));
      // Al vincularla, la incidencia apunta ya a esta actuación como la activa:
      // sin refrescarla en DATA, el hilo seguiría señalando a la anterior.
      if (incidenciaVinculada) {
        const idxInc = DATA.incidencias.findIndex(x => x.ID_Incidencia === incidenciaVinculada.id_incidencia);
        if (idxInc !== -1) DATA.incidencias[idxInc] = _incidenciaSbToObj(incidenciaVinculada);
      }
    } catch(e) { showToast('Error guardando', 'error'); console.error(e); hideLoading(); return; }

    // El adjunto se sube DESPUÉS de crear la intervención: la ruta de Storage
    // se organiza por ID_Intervencion, que hasta aquí no existía todavía.
    if (_pendingActFileBase64) {
      showLoading('Subiendo documento...');
      try {
        const path = await subirDocumento('actuacion', intervencion.id_intervencion, _pendingActFileBase64.data, _pendingActFileBase64.name, _pendingActFileBase64.type);
        const { intervencion: actualizada } = await callEdgeFunction('gestionar-intervencion', {
          accion: 'actualizar', id_intervencion: intervencion.id_intervencion,
          url_adjunto: path, nombre_adjunto: _pendingActFileBase64.name,
        });
        DATA.intervenciones[DATA.intervenciones.length - 1] = _intervencionSbToObj(actualizada);
      } catch(e) { showToast('Intervención guardada, pero el documento no se pudo subir', 'error'); }
      _pendingActFileBase64 = null;
    }

    showLoading('Guardando...');
    try {
      await _guardarTareaIntervencion(intervencion.id_intervencion, desc, 'Pendiente', '', v('act-observaciones'));
      _ofrecerPedidoServicio(intervencion.id_intervencion, 'act');
      // La tarea nace "Pendiente" y una actuación no se cierra con tareas sin
      // resultado: en vez de salir, el modal se reabre sobre la actuación recién
      // creada para marcar el resultado y, entonces sí, «🔒 Cerrar actuación».
      closeModal('modal-registrar-actuacion');
      renderAll();
      const hilo = _hiloIncidenciaActiva;
      const idxNueva = DATA.intervenciones.findIndex(x => x.ID_Intervencion === intervencion.id_intervencion);
      if (idxNueva !== -1) {
        openModalRegistrarActuacion(idxNueva);
        _hiloIncidenciaActiva = hilo;
      }
      showToast(`Actuación ${intervencion.id_intervencion} registrada. Marca el resultado de la tarea${finalizar ? ' y vuelve a pulsar «🔒 Cerrar actuación»' : ''}.`, 'success');
    } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
    hideLoading();
    return;
  }

  // ── MODO VINCULADO: añadir una tarea a una intervención existente ────────
  const intIdx = parseInt(v('act-int-idx'));
  const i = DATA.intervenciones[intIdx];
  if (!i) { showToast('Intervención no encontrada', 'error'); return; }

  // Las tareas son las que dan sentido y cierre a la actuación: no se finaliza sin
  // ninguna. Cuenta también la que se esté escribiendo ahora mismo (se guarda en
  // este mismo golpe). Una actuación ya finalizada se puede seguir corrigiendo
  // aunque no tenga tareas — es de antes de esta regla, y el botón dice "Guardar
  // cambios", no "finalizar".
  const yaCerrada = i.Actuacion_Finalizada === 'Sí';
  if (finalizar && !yaCerrada) {
    const tareasInt  = getTareasIntervencion(i.ID_Intervencion);
    const pendientes = tareasInt.filter(t => t.Resultado === 'Pendiente').length;
    // Cerrada = terminada: ninguna tarea puede quedar sin resultado. La que se
    // está escribiendo nacería "Pendiente", así que primero hay que añadirla.
    if (desc) {
      showToast('Antes de cerrar, añade la tarea que estás escribiendo («➕ Añadir tarea a la lista») y marca su resultado.', 'error');
      return;
    }
    if (!tareasInt.length) { showToast('Añade al menos una tarea antes de cerrar la actuación', 'error'); return; }
    if (pendientes) {
      showToast(`Queda${pendientes > 1 ? 'n' : ''} ${pendientes} tarea${pendientes > 1 ? 's' : ''} sin resultado: márcala${pendientes > 1 ? 's' : ''} (✓ Resuelto o el desplegable) antes de cerrar la actuación.`, 'error');
      return;
    }
  }

  // Los campos de visita se leen y se guardan siempre (no solo la primera vez),
  // ya que se quedan editables para poder corregirlos más adelante si hiciera falta.
  const fechaReal = v('act-fecha-real');
  if (!fechaReal) { showToast('La fecha de realización es obligatoria', 'error'); return; }
  const tipoEjec     = document.querySelector('input[name="act-tipo-ejec"]:checked')?.value || 'Interna';
  const realizadoPor = tipoEjec === 'Interna' ? v('act-realizado-por') : '';
  const proveedorExt = tipoEjec === 'Externa' ? v('act-proveedor-ext') : '';
  const coste        = tipoEjec === 'Externa' ? (v('act-coste') || '') : '';
  const lugarDatos   = _datosLugarActuacion();
  if (!lugarDatos) return;
  showLoading('Guardando...');

  let urlAdjunto, nombreAdjunto;
  if (_pendingActFileBase64) {
    showLoading('Subiendo documento...');
    try {
      urlAdjunto    = await subirDocumento('actuacion', i.ID_Intervencion, _pendingActFileBase64.data, _pendingActFileBase64.name, _pendingActFileBase64.type);
      nombreAdjunto = _pendingActFileBase64.name;
    } catch(e) { showToast('Error subiendo el PDF', 'error'); hideLoading(); return; }
    _pendingActFileBase64 = null;
  }

  try {
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'actualizar', id_intervencion: i.ID_Intervencion,
      fecha_realizacion: fechaReal, realizado_por: realizadoPor, proveedor: proveedorExt,
      coste_intervencion: coste, ...lugarDatos,
      ...(urlAdjunto ? { url_adjunto: urlAdjunto, nombre_adjunto: nombreAdjunto } : {}),
    });
    DATA.intervenciones[intIdx] = _intervencionSbToObj(intervencion);
    _ofrecerPedidoServicio(i.ID_Intervencion, 'act');
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); hideLoading(); return; }

  // La tarea nueva es opcional para "Guardar sin cerrar": los datos de la visita
  // (fecha, ejecución, observaciones, adjunto) se guardan igual, y para añadir
  // tareas está el botón aparte. Para FINALIZAR sí hace falta al menos una — se
  // comprobó arriba, y el servidor lo vuelve a comprobar.
  showLoading(desc ? 'Guardando tarea...' : 'Guardando...');
  try {
    if (desc) await _guardarTareaIntervencion(i.ID_Intervencion, desc, 'Pendiente', '', v('act-observaciones'));

    if (finalizar) {
      // Con la actuación ya cerrada ("Guardar cambios"), una tarea nueva nace
      // Pendiente y el servidor la reabre: no se vuelve a cerrar aquí.
      if (!(yaCerrada && desc)) {
        const { intervencion: finalizada } = await callEdgeFunction('gestionar-intervencion', {
          accion: 'actualizar', id_intervencion: i.ID_Intervencion, actuacion_finalizada: true,
        });
        DATA.intervenciones[intIdx] = _intervencionSbToObj(finalizada);
      }
      // Su servicio en el pedido queda realizado / pendiente (lo hace el servidor).
      if (DATA.lineasPedido.some(l => l.ID_Intervencion === i.ID_Intervencion)) await _refrescarIntervencion(i.ID_Intervencion);

      closeModal('modal-registrar-actuacion');
      showToast(desc
        ? 'Tarea añadida como Pendiente: la actuación vuelve a quedar «En gestión» hasta que marques su resultado y la cierres.'
        : (yaCerrada ? 'Cambios guardados.' : 'Actuación cerrada.'), 'success');
      renderAll();
      // Se vino del hilo de una incidencia: se vuelve a él para poder darla por
      // resuelta (o no) a propósito, en vez de salir a la pantalla de fondo.
      volverAlHilo();
    } else {
      if (desc) _resetCamposTarea();
      _renderTareasEnModal(i.ID_Intervencion);
      showToast(desc ? 'Tarea añadida como Pendiente. Márcala con ✓ cuando sepas el resultado.' : 'Datos de la actuación guardados', 'success');
      renderEquipos(); renderProximasVisitas(); renderIntervenciones(); renderIncidencias(); renderDashboard(); updateBadges();
    }
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// ADJUNTOS — REGISTRAR ACTUACIÓN
// ============================================================
function handleActFileSelect(input) {
  const file = input.files[0]; if (!file) return;
  document.getElementById('act-pdf-name').textContent = file.name;
  document.getElementById('act-pdf-preview').style.display = 'flex';
  const reader = new FileReader();
  reader.onload = e => { _pendingActFileBase64 = { name: file.name, type: file.type, data: e.target.result.split(',')[1] }; };
  reader.readAsDataURL(file);
}
function removeActFile() {
  _pendingActFileBase64 = null;
  const preview = document.getElementById('act-pdf-preview');
  const name    = document.getElementById('act-pdf-name');
  const input   = document.getElementById('act-pdf-input');
  const url     = document.getElementById('act-pdf-url');
  if (preview) preview.style.display = 'none';
  if (name)    name.textContent = '';
  if (input)   input.value = '';
  if (url)     url.value = '';
}

// ============================================================
// ADJUNTOS — EQUIPOS
// ============================================================
function handleEqFileSelect(input) {
  const file = input.files[0]; if (!file) return;
  document.getElementById('eq-pdf-name').textContent = file.name;
  document.getElementById('eq-pdf-preview').style.display = 'flex';
  const reader = new FileReader();
  reader.onload = e => { pendingEqFileBase64 = { name: file.name, type: file.type, data: e.target.result.split(',')[1] }; };
  reader.readAsDataURL(file);
}
function removeEqFile() {
  pendingEqFileBase64 = null;
  document.getElementById('eq-pdf-preview').style.display = 'none';
  document.getElementById('eq-pdf-name').textContent = '';
  document.getElementById('eq-pdf-input').value = '';
  document.getElementById('eq-pdf-url').value = '';
}

// ============================================================
// TIPO DE EQUIPO — campo libre ("Otro")
// Definido aquí para garantizar que siempre esté disponible
// (equipos.js ya no se carga como módulo independiente)
// ============================================================
function toggleTipoEquipoLibre(val) {
  const group = document.getElementById('eq-tipo-libre-group');
  if (group) group.style.display = val === 'Otro' ? '' : 'none';
  if (val !== 'Otro') sv('eq-tipo-libre', '');
}

// ============================================================
// AUTO-ID EQUIPOS
// Genera un ID automático a partir del tipo de equipo,
// siguiendo la misma lógica que autoIdMaterial.
// Solo actúa si el campo ID está vacío o contiene un valor
// que parece auto-generado (patrón PREFIX-NN).
// Si el equipo ya tiene un ID manual, no lo toca.
// ============================================================
function generarIdEquipo(tipo) {
  if (!tipo || tipo === 'Otro') return '';
  const stopWords = ['de','del','la','las','los','el','en','y','a','con','para','por'];
  const palabras = tipo.split(/[\s/]+/).filter(p => p.length > 1 && !stopWords.includes(p.toLowerCase()));
  let prefix = '';
  if (palabras.length >= 2)       prefix = (palabras[0].slice(0, 2) + palabras[1].slice(0, 1)).toUpperCase();
  else if (palabras.length === 1) prefix = palabras[0].slice(0, 3).toUpperCase();
  else                            prefix = tipo.slice(0, 3).toUpperCase();

  const existing = DATA.equipos
    .map(e => e.ID_Activo)
    .filter(id => id && id.startsWith(prefix + '-'))
    .map(id => parseInt(id.split('-')[1]) || 0);
  const nextNum = existing.length > 0 ? Math.max(...existing) + 1 : 1;
  return prefix + '-' + String(nextNum).padStart(2, '0');
}

function autoIdEquipo(tipo) {
  const idField = document.getElementById('eq-id');
  if (!idField) return;
  const currentVal = idField.value;
  // Solo sobreescribir si está vacío o si el valor actual parece auto-generado
  const autoPattern = /^[A-Z]{2,4}-\d{2,}$/;
  if (currentVal && !autoPattern.test(currentVal)) return;
  const newId = generarIdEquipo(tipo);
  if (newId) idField.value = newId;
}

// ============================================================
// VALIDACIÓN DE FORMATO DE ID DE EQUIPO
// ============================================================
const _ID_DIGITOS = {
  2: ['CEN','CAB','REF','PLA','FOT','BAT','EST','PHM','OSM'],
  3: ['BAL','WAT','PIP','PIPR','AUT','AUTC','MICR','PRO']
};

function _validarFormatoIdEquipo(id) {
  const match = (id || '').match(/^([A-Za-z]+)-(\d+)$/);
  if (!match) return null;
  const prefix = match[1].toUpperCase();
  const nDigits = match[2].length;
  for (const [esperados, prefijos] of Object.entries(_ID_DIGITOS)) {
    if (prefijos.includes(prefix) && nDigits !== parseInt(esperados)) {
      return `El ID "${id}" debería tener ${esperados} dígitos para la serie ${prefix} (ej: ${prefix}-${'0'.repeat(parseInt(esperados))}). ¿Guardarlo de todas formas?`;
    }
  }
  return null;
}

// ============================================================
// GUARDAR EQUIPO
// ============================================================
async function guardarEquipo() {
  let id = v('eq-id');
  const idOriginal = document.getElementById('eq-id').dataset.original || '';
  const tipo  = v('eq-tipo');
  const marca = v('eq-marca');
  if (!tipo)  { showToast('El tipo de equipo es obligatorio', 'error'); return; }
  if (!marca) { showToast('La marca es obligatoria', 'error'); return; }
  if (!id && !editingRow) {
    id = generarIdEquipo(tipo);
    if (!id) { showToast('No se pudo generar ID automático. Indícalo manualmente.', 'error'); return; }
    sv('eq-id', id);
  }
  if (!id) { showToast('El ID del equipo es obligatorio', 'error'); return; }

  if (!editingRow) {
    const aviso = _validarFormatoIdEquipo(id);
    if (aviso && !confirm(aviso)) return;
  }

  let manualUrl = v('eq-pdf-url') || '';
  if (pendingEqFileBase64) {
    showLoading('Subiendo manual...');
    try { manualUrl = await subirDocumento('manual', id, pendingEqFileBase64.data, pendingEqFileBase64.name, pendingEqFileBase64.type); }
    catch(e) { showToast('Error subiendo el PDF. Guardando sin él.', 'error'); }
    pendingEqFileBase64 = null;
  }

  // Periodicidad_Mantenimiento/Periodicidad_Custom/Fecha_Ultimo_Preventivo/Fecha_Proximo_Preventivo
  // (legado) gestionadas ahora por Planes_Mantenimiento + Registro_Mantenimientos — no se envían.
  // Tipo_Mantenimiento eliminado del modal — tampoco se envía, se queda vacío.
  // Mes_Inicio_Temporada / Mes_Fin_Temporada: sin uso desde 2026-10-26. La temporada
  // sale de Evaluaciones_Uso, que se marca con su propio botón en la ficha
  // (openModalEvaluacionesEquipo) — gestionar-equipo no toca ninguno de los dos.
  const datos = {
    id_activo: id, tipo_equipo: tipo, marca,
    modelo: v('eq-modelo'), numero_serie: v('eq-serie'), ubicacion: v('eq-ubicacion'),
    responsable: v('eq-responsable'), modulos_responsables: v('eq-modulos-responsables'), fecha_adquisicion: v('eq-fecha-adq'),
    origen_financiacion: v('eq-financiacion'), proveedor_compra: v('eq-proveedor-compra'),
    proveedor_servicio_tecnico: v('eq-proveedor-sat'), estado_operativo: v('eq-estado'),
    manual_ficha_tecnica: manualUrl, observaciones: v('eq-observaciones'),
    coste: v('eq-coste'),
    // Campo bloqueado = el protocolo no se pudo cargar: no se manda y el servidor lo deja como está
    protocolo_uso: document.getElementById('eq-protocolo-uso')?.disabled ? undefined : v('eq-protocolo-uso'),
    // Campos propios del centro: undefined (no se manda) si la instalación no tiene
    extra: leerCamposPropios('equipo', editingRow && editingRow.sheet === 'Equipos' ? DATA.equipos[editingRow.rowIndex]?.Extra : {}),
  };

  const cambioId = editingRow && editingRow.sheet === 'Equipos' && idOriginal && id !== idOriginal;

  showLoading('Guardando...');
  try {
    if (cambioId) {
      await callEdgeFunction('gestionar-equipo', { accion: 'cambiar_id', id_activo: idOriginal, nuevo_id_activo: id });
    }
    if (editingRow && editingRow.sheet === 'Equipos') {
      const { equipo } = await callEdgeFunction('gestionar-equipo', { accion: 'actualizar', ...datos });
      if (cambioId) {
        // El ID cambió en varias tablas relacionadas (incidencias, intervenciones,
        // mantenimiento, reservas, líneas de pedido) — recargar todo en vez de
        // parchear DATA.equipos a mano, para no dejar esos arrays con el ID viejo.
        showToast('Equipo actualizado, ID cambiado', 'success');
        closeModal('modal-equipo'); editingRow = null;
        await loadAllData(); renderAll();
        hideLoading();
        return;
      }
      DATA.equipos[editingRow.rowIndex] = _equipoSbToObj(equipo);
      showToast('Equipo actualizado', 'success');
    } else {
      const { equipo } = await callEdgeFunction('gestionar-equipo', { accion: 'crear', ...datos });
      DATA.equipos.push(_equipoSbToObj(equipo));
      showToast('Equipo guardado', 'success');
    }
    closeModal('modal-equipo'); renderAll();
  } catch(e) { showToast('Error guardando: ' + e.message, 'error'); console.error(e); }
  hideLoading(); editingRow = null;
}

// ============================================================
// GUARDAR INCIDENCIA
// ============================================================
async function guardarIncidencia() {
  const equipo = v('inc-equipo'); const desc = v('inc-descripcion');
  if (!equipo || !desc) { showToast('Equipo y descripción son obligatorios', 'error'); return; }
  const emailNorm = (currentUser?.email || '').toLowerCase().trim();
  const usuarioApp = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  // Nombre y primer apellido, como consta el profesorado en los registros; el
  // servidor lo recalcula igualmente (autorRegistro en _shared/auth.ts).
  const reportadoPor = _nombreCorto(usuarioApp?.Nombre || currentUser?.name || 'Usuario');
  showLoading('Guardando...');
  try {
    const { incidencia } = await callEdgeFunction('gestionar-incidencia', {
      accion: 'crear',
      id_equipo: (equipo || '').split(' – ')[0].trim(),
      reportado_por: reportadoPor, descripcion_problema: desc,
      impacto: v('inc-impacto'), urgencia: v('inc-urgencia'),
      relacionada_con: v('inc-relacionada') || undefined,
    });
    DATA.incidencias.push(_incidenciaSbToObj(incidencia));
    const estadoXImpacto = v('inc-impacto') === 'Equipo fuera de servicio' ? 'En revisión' : 'Operativo con fallos';
    try { await actualizarEstadoEquipo(equipo, estadoXImpacto); } catch(e) { console.warn('No se pudo actualizar estado equipo', e); }
    showToast('Incidencia reportada', 'success');
    closeModal('modal-incidencia'); renderAll();
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

async function eliminarIncidencia(incId) {
  const idx = DATA.incidencias.findIndex(i => i.ID_Incidencia === incId);
  if (idx === -1) return;
  const inc = DATA.incidencias[idx];
  const msg = inc.Intervencion_Generada
    ? `¿Eliminar la incidencia "${incId}"?\n\nAtención: tiene la intervención ${inc.Intervencion_Generada} vinculada, que NO se eliminará.`
    : `¿Eliminar la incidencia "${incId}"? Esta acción no se puede deshacer.`;
  if (!confirm(msg)) return;
  showLoading('Eliminando...');
  try {
    await callEdgeFunction('gestionar-incidencia', { accion: 'eliminar', id_incidencia: incId });
    DATA.incidencias.splice(idx, 1);
    showToast('Incidencia eliminada', 'success');
    renderIncidencias();
  } catch(e) { showToast('Error eliminando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// ALIAS
// ============================================================
function openModalActuacionDerivada(intIdx) { openModalRegistrarActuacion(intIdx); }

// ctx (opcional): { incId, origenIntId } — cuando la actuación se registra desde el
// hilo de una incidencia sin haberla planificado antes. La intervención no se crea
// hasta guardar, así que cancelar no deja nada a medias.
function openModalRegistrarActuacionDirecta(equipoId, ctx) {
  _marcarOrigenHilo();
  _pendingActFileBase64 = null;
  removeActFile();
  sv('act-inc-id', (ctx && ctx.incId) || '');
  sv('act-origen-int', (ctx && ctx.origenIntId) || '');

  const e = DATA.equipos.find(eq => eq.ID_Activo === equipoId);
  const eqLabel = e ? [e.Tipo_Equipo, e.Marca, e.Modelo].filter(Boolean).join(' ') : equipoId;

  sv('act-equipo-directo', equipoId);
  sv('act-int-id',  '');
  sv('act-int-idx', '');

  const label = document.getElementById('act-int-label');
  const eqLbl = document.getElementById('act-equipo-label');
  if (label) label.textContent = '(nueva)';
  if (eqLbl) eqLbl.textContent = eqLabel;

  const tipoGrp = document.getElementById('act-tipo-int-group');
  if (tipoGrp) tipoGrp.style.display = '';
  // Reactivar los campos de visita (una llamada previa a openModalRegistrarActuacion
  // pudo haberlos dejado bloqueados tras registrar una tarea sobre otra intervención)
  ['act-fecha-real','act-ejec-interna','act-ejec-externa','act-realizado-por','act-proveedor-ext','act-coste'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = false; });
  const tareasLista = document.getElementById('act-tareas-lista');
  if (tareasLista) tareasLista.innerHTML = '';

  sv('act-fecha-real',    new Date().toISOString().split('T')[0]);
  _resetCamposTarea();
  sv('act-coste',         '');
  { const inp = document.getElementById('act-coste'); inp.readOnly = false; inp.title = ''; inp.style.background = ''; }
  sv('act-pdf-url',       '');

  poblarSelects();
  const selUser = document.getElementById('act-realizado-por');
  if (selUser) {
    selUser.innerHTML = '<option value="">Seleccionar usuario...</option>' +
      DATA.usuarios.filter(u => u.Activo !== 'FALSE').map(u => `<option value="${u.Nombre}">${u.Nombre}</option>`).join('');
  }
  const listProv = document.getElementById('act-proveedor-ext-list');
  if (listProv) {
    listProv.innerHTML = DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">`).join('');
  }
  sv('act-proveedor-ext', '');

  sv('act-lugar', 'En el centro');
  sv('act-fecha-retirada',   '');
  sv('act-fecha-devolucion', '');
  const radInterna = document.getElementById('act-ejec-interna');
  if (radInterna) radInterna.checked = true;
  toggleActEjecucion('Interna');

  _aplicarModoModalActuacion(null);
  _avisarActuacionPlanificada(equipoId);
  openModal('modal-registrar-actuacion');
}

// Si el equipo ya tiene una actuación planificada sin ejecutar, lo más probable es
// que lo que se va a registrar sea ESA: se avisa y se ofrece ejecutarla, para no
// acabar con una intervención duplicada y la planificada colgando.
function _avisarActuacionPlanificada(equipoId) {
  const aviso = document.getElementById('act-planificada-aviso');
  if (!aviso) return;
  const planificadas = DATA.intervenciones.filter(x =>
    (x.Equipo || '').split(' – ')[0].trim() === equipoId &&
    x.Estado === 'Planificada' && x.Actuacion_Finalizada !== 'Sí');
  if (!planificadas.length) { aviso.style.display = 'none'; return; }
  aviso.innerHTML = `<strong>Este equipo ya tiene ${planificadas.length === 1 ? 'una actuación planificada' : 'actuaciones planificadas'}.</strong> Si lo que vas a registrar es eso, ejecútala en vez de crear una nueva:` +
    planificadas.map(x => {
      const idx = DATA.intervenciones.indexOf(x);
      const fecha = x.Fecha_Planificada ? formatDate(x.Fecha_Planificada) : 'sin fecha';
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px">
        <span><strong>${x.ID_Intervencion}</strong> · ${x.Tipo || '—'} · ${fecha}</span>
        <button type="button" class="btn btn-primary btn-sm" onclick="closeModal('modal-registrar-actuacion');openModalActuacionDerivada(${idx})">🔧 Ejecutar lo planificado</button>
      </div>`;
    }).join('');
  aviso.style.display = '';
}

// ============================================================
// ADJUNTAR FACTURA Y CERRAR (intervenciones "Pendiente factura")
// ============================================================
let _pendingFacturaBase64 = null;

function openModalAdjuntarFactura(intIdx) {
  _marcarOrigenHilo();
  _pendingFacturaBase64 = null;
  sv('factura-int-idx', String(intIdx));
  sv('factura-pdf-url', '');
  document.getElementById('factura-pdf-preview').style.display = 'none';
  const inp = document.getElementById('factura-pdf-input');
  if (inp) inp.value = '';
  openModal('modal-adjuntar-factura');
}

function handleFacturaFileSelect(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    _pendingFacturaBase64 = { data: e.target.result.split(',')[1], name: file.name, type: file.type };
    document.getElementById('factura-pdf-preview').style.display = 'flex';
    document.getElementById('factura-pdf-name').textContent = file.name;
  };
  reader.readAsDataURL(file);
}

function removeFacturaFile() {
  _pendingFacturaBase64 = null;
  sv('factura-pdf-url', '');
  document.getElementById('factura-pdf-preview').style.display = 'none';
  const inp = document.getElementById('factura-pdf-input');
  if (inp) inp.value = '';
}

async function guardarFactura() {
  const intIdx = parseInt(v('factura-int-idx'));
  const i = DATA.intervenciones[intIdx];
  if (!i) { showToast('Intervención no encontrada', 'error'); return; }

  let urlAdjunto = i.URL_Adjunto || '', nombreAdjunto = i.Nombre_Adjunto || '';
  if (_pendingFacturaBase64) {
    showLoading('Subiendo factura...');
    try {
      urlAdjunto    = await subirDocumento('actuacion', i.ID_Intervencion, _pendingFacturaBase64.data, _pendingFacturaBase64.name, _pendingFacturaBase64.type);
      nombreAdjunto = _pendingFacturaBase64.name;
    } catch(e) { showToast('Error subiendo la factura', 'error'); hideLoading(); return; }
    _pendingFacturaBase64 = null;
  }

  showLoading('Cerrando intervención...');
  try {
    // Se cierra la INTERVENCIÓN. La incidencia vinculada y el estado operativo del
    // equipo no se tocan aquí: se marcan a propósito desde el hilo de la incidencia.
    const operativo = i.Equipo_Operativo_Tras_Intervencion;
    const { intervencion } = await callEdgeFunction('gestionar-intervencion', {
      accion: 'actualizar', id_intervencion: i.ID_Intervencion,
      url_adjunto: urlAdjunto, nombre_adjunto: nombreAdjunto, estado: 'Cerrada',
      ...(operativo === 'No' ? { estado_equipo: 'No operativo' } : {}),
    });
    DATA.intervenciones[intIdx] = _intervencionSbToObj(intervencion);

    closeModal('modal-adjuntar-factura');
    showToast('Intervención cerrada. Factura adjunta. Cierra la incidencia desde su hilo cuando proceda.', 'success');
    renderAll();
    volverAlHilo();
  } catch(e) { showToast('Error cerrando la intervención', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// AUTOCOMPLETE UBICACIÓN — MODAL EQUIPO
// ============================================================
function buscarUbicacionEquipo(query) {
  const list = document.getElementById('eq-ubicacion-autocomplete');
  if (!list) return;
  if (!query || query.length < 1) { list.classList.remove('open'); return; }
  const q = query.toLowerCase();
  const resultados = DATA.ubicaciones.filter(u =>
    u.Activa !== 'FALSE' &&
    (u.ID_Ubicacion.toLowerCase().includes(q) ||
     (u.Laboratorio_Aula || '').toLowerCase().includes(q) ||
     (u.Zona || '').toLowerCase().includes(q) ||
     (u.Subzona || '').toLowerCase().includes(q) ||
     (u.Descripcion_Completa || '').toLowerCase().includes(q))
  ).slice(0, 8);
  if (!resultados.length) { list.classList.remove('open'); return; }
  list.innerHTML = resultados.map(u => {
    // Debajo del código: zona · localización · contenido (orden de getNombreUbicacion)
    const label = descripcionUbicacion(u) || (u.Laboratorio_Aula ? 'Lab ' + u.Laboratorio_Aula : '');
    return `<div class="autocomplete-item" onclick="seleccionarUbicacionEquipo('${u.ID_Ubicacion}','${label.replace(/'/g,"\\'")}')">
      <div><div class="autocomplete-item-name">${u.ID_Ubicacion}</div><div class="autocomplete-item-meta">${label}</div></div>
    </div>`;
  }).join('');
  list.classList.add('open');
}

function seleccionarUbicacionEquipo(id, label) {
  document.getElementById('eq-ubicacion').value = id;
  document.getElementById('eq-ubicacion-search').value = '';
  const sel = document.getElementById('eq-ubicacion-selected');
  const txt = document.getElementById('eq-ubicacion-selected-text');
  if (sel) sel.style.display = 'flex';
  if (txt) txt.textContent = id + (label ? ' – ' + label : '');
  const list = document.getElementById('eq-ubicacion-autocomplete');
  if (list) list.classList.remove('open');
}

function clearUbicacionEquipo() {
  document.getElementById('eq-ubicacion').value = '';
  document.getElementById('eq-ubicacion-search').value = '';
  const sel = document.getElementById('eq-ubicacion-selected');
  if (sel) sel.style.display = 'none';
}

// ============================================================
// AUTOCOMPLETE EQUIPO EN INCIDENCIA
// ============================================================
function buscarEquipoIncidencia(query) {
  const list = document.getElementById('inc-equipo-autocomplete');
  if (!list) return;
  if (!query || query.length < 1) { list.classList.remove('open'); return; }
  const resultados = DATA.equipos.filter(e =>
    coincideBusqueda([e.ID_Activo, e.Tipo_Equipo, e.Marca, e.Modelo, e.Ubicacion], query)
  ).slice(0, 8);
  if (!resultados.length) { list.classList.remove('open'); return; }
  list.innerHTML = resultados.map(e => {
    const label = [e.Tipo_Equipo, e.Marca, e.Modelo].filter(Boolean).join(' ');
    const meta  = e.Ubicacion ? getNombreUbicacion(e.Ubicacion) : '';
    return `<div class="autocomplete-item" onclick="seleccionarEquipoIncidencia('${e.ID_Activo}','${label.replace(/'/g,"\\'")}')">
      <div>
        <div class="autocomplete-item-name">${e.ID_Activo} – ${label}</div>
        ${meta ? `<div class="autocomplete-item-meta">${meta}</div>` : ''}
      </div>
    </div>`;
  }).join('');
  list.classList.add('open');
}

function seleccionarEquipoIncidencia(id, label) {
  document.getElementById('inc-equipo').value = id + (label ? ' – ' + label : '');
  const srch = document.getElementById('inc-equipo-search'); if (srch) srch.value = '';
  const sel  = document.getElementById('inc-equipo-selected');
  const txt  = document.getElementById('inc-equipo-selected-text');
  if (sel) sel.style.display = 'flex';
  if (txt) txt.textContent = _equipoConUbicacion(id + (label ? ' – ' + label : ''));
  const list = document.getElementById('inc-equipo-autocomplete');
  if (list) list.classList.remove('open');
  poblarIncidenciasRelacionadas(id);
}

function limpiarEquipoIncidencia() {
  sv('inc-equipo', '');
  const srch = document.getElementById('inc-equipo-search'); if (srch) srch.value = '';
  const sel  = document.getElementById('inc-equipo-selected'); if (sel) sel.style.display = 'none';
  const list = document.getElementById('inc-equipo-autocomplete'); if (list) list.classList.remove('open');
  document.getElementById('inc-equipo-search')?.focus();
}

// ============================================================
// AVISO DE ALUMNO — notificación de problema con equipo
// ============================================================
let _avisoExistente = null;   // incidencia abierta a la que se añade (modo «Añadir al aviso abierto»)

function openModalAvisoAlumno(equipoId) {
  _avisoExistente = null;
  document.getElementById('aviso-titulo').textContent = 'Notificar aviso';
  document.getElementById('aviso-existente-grupo').style.display = 'none';
  document.getElementById('aviso-otro-problema').style.display = 'none';
  document.getElementById('aviso-descripcion-label').textContent = 'Descripción del problema *';
  document.getElementById('aviso-btn-enviar').textContent = 'Enviar aviso';
  document.querySelectorAll('input[name="aviso-uso"]').forEach(r => { r.disabled = false; });
  const e = DATA.equipos.find(eq => eq.ID_Activo === equipoId);
  document.getElementById('aviso-equipo-id').value = equipoId;
  const label = e ? [e.ID_Activo, e.Tipo_Equipo, e.Marca, e.Modelo].filter(Boolean).join(' · ') : equipoId;
  document.getElementById('aviso-equipo-label').textContent = label;
  // Reset form
  document.querySelectorAll('input[name="aviso-uso"]').forEach(r => { r.checked = false; });
  sv('aviso-descripcion', '');
  openModal('modal-aviso-alumno');
}

/** 🚨 del alumnado. Si el equipo ya tiene un aviso abierto, lo que se escribe se añade a ese
 *  aviso en vez de abrir otro por lo mismo (guion INC-1, 2026-11-25); si es un problema
 *  distinto, «Es otro problema: abrir un aviso nuevo» deja la ventana como aviso nuevo. */
function abrirAvisoAlumno(equipoId) {
  const abierto = avisosAbiertosEquipo(equipoId)[0];
  if (!abierto) return openModalAvisoAlumno(equipoId);
  openModalAnadirAviso(equipoId, abierto, '');
  document.getElementById('aviso-otro-problema').style.display = '';
}

/** Lo visto en un mantenimiento, a un aviso que ya está abierto en el equipo (no se abre otro).
 *  Se puede subir la gravedad del aviso, nunca bajarla: decir que ya está bien es del profesorado. */
function openModalAnadirAviso(equipoId, incidencia, texto) {
  openModalAvisoAlumno(equipoId);
  _avisoExistente = incidencia;
  document.getElementById('aviso-titulo').textContent = 'Añadir al aviso abierto';
  const grupo = document.getElementById('aviso-existente-grupo');
  grupo.style.display = '';
  document.getElementById('aviso-existente').innerHTML = htmlAvisoEquipo(equipoId);
  document.getElementById('aviso-descripcion-label').textContent = 'Qué añades al aviso *';
  document.getElementById('aviso-btn-enviar').textContent = 'Añadir al aviso';
  const orden = ['No bloquea', 'Uso limitado', 'Equipo fuera de servicio'];
  const actual = orden.indexOf(incidencia.Impacto);
  document.querySelectorAll('input[name="aviso-uso"]').forEach(r => {
    const i = orden.indexOf(r.value);
    r.disabled = actual >= 0 && i < actual;
    r.checked = r.value === incidencia.Impacto;
  });
  sv('aviso-descripcion', texto || '');
}

async function guardarAvisoAlumno() {
  if (_avisoExistente) return _guardarAnadirAviso();
  const equipoId  = document.getElementById('aviso-equipo-id').value;
  const impacto   = document.querySelector('input[name="aviso-uso"]:checked')?.value;
  const desc      = v('aviso-descripcion');
  if (!impacto) { showToast('Indica cómo afecta al uso del equipo', 'error'); return; }
  if (!desc)    { showToast('Describe el problema', 'error'); return; }

  showLoading('Enviando aviso...');
  try {
    const { incidencia } = await callEdgeFunction('gestionar-incidencia', {
      accion: 'crear', id_equipo: equipoId,
      reportado_por: currentUser?.name || 'Usuario',
      descripcion_problema: desc, impacto, urgencia: 'Normal',
    });
    DATA.incidencias.push(_incidenciaSbToObj(incidencia));
    // Lo que pasa de verdad: no se manda ningún correo; el aviso aparece en GestionLab.
    const eqAviso = DATA.equipos.find(x => x.ID_Activo === equipoId);
    // El alumnado no lee la lista del profesorado (RLS por rol), así que no puede saber si
    // el responsable tiene ficha: para él, el mensaje general.
    const quien = getUserRole() === 'Alumno'
      ? 'al profesorado responsable del equipo (o, si no tiene, a la gestión del laboratorio)'
      : equipoTieneResponsableActivo(eqAviso) ? 'al profesorado responsable del equipo' : 'a la gestión del laboratorio';
    showToast(`Aviso enviado. Le aparece en ${NOMBRE_APP} ${quien}, y quien abra el equipo verá el aviso. No se manda ningún correo: díselo también en persona.`, 'success');
    closeModal('modal-aviso-alumno');
    renderIncidencias();
    renderDashboard();
    updateBadges();
  } catch(e) { showToast(e.message || 'Error enviando el aviso', 'error'); console.error(e); }
  hideLoading();
}

async function _guardarAnadirAviso() {
  const inc = _avisoExistente;
  const impacto = document.querySelector('input[name="aviso-uso"]:checked')?.value;
  const texto = v('aviso-descripcion');
  if (!texto) { showToast('Escribe qué añades al aviso', 'error'); return; }
  showLoading('Añadiendo al aviso...');
  try {
    const { incidencia } = await callEdgeFunction('gestionar-incidencia', {
      accion: 'anadir_a_aviso', id_incidencia: inc.ID_Incidencia, texto, impacto,
    });
    const i = DATA.incidencias.findIndex(x => x.ID_Incidencia === inc.ID_Incidencia);
    if (i >= 0) DATA.incidencias[i] = _incidenciaSbToObj(incidencia);
    _avisoExistente = null;
    closeModal('modal-aviso-alumno');
    showToast('Añadido al aviso abierto del equipo. No se manda ningún correo: díselo también en persona.', 'success');
    renderIncidencias(); renderEquipos(); renderDashboard(); updateBadges();
  } catch (e) { showToast(e.message || 'No se pudo añadir al aviso', 'error'); console.error(e); }
  hideLoading();
}

// ── Intervención externa → pedido a la casa comercial (2026-11-19) ──────
// En los modales de planificar y de actuación, al elegir ejecución externa sale
// la casilla «💶 Pedírsela a la casa comercial» (solo a quien gestiona pedidos).
// Marcada, al guardar se abre «Pedir a la casa comercial» (openModalPedirServicio
// en pedidos-acciones.js), salvo que la intervención ya esté en un pedido.
function _prepararCasillaPedido(prefijo) {
  const wrap = document.getElementById(prefijo + '-pedir-casa-wrap');
  if (!wrap) return;
  wrap.style.display = puedeHacer('gestionarPedidos') ? 'flex' : 'none';
}

function _ofrecerPedidoServicio(idIntervencion, prefijo) {
  const chk = document.getElementById(prefijo + '-pedir-casa');
  if (!chk || !chk.checked) return;
  chk.checked = false;
  if (!puedeHacer('gestionarPedidos')) return;
  if (DATA.lineasPedido.some(l => l.ID_Intervencion === idIntervencion)) return; // ya pedida
  // Después de que el modal de origen se cierre o se reabra.
  setTimeout(() => openModalPedirServicio(idIntervencion), 500);
}
