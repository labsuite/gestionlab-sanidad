// ============================================================
// USUARIOS → CICLOS Y MÓDULOS (propuesta 3 del PFFP, 2026-11-30)
// ============================================================
// Los ciclos formativos y sus módulos (con su laboratorio de teoría y de prácticas)
// salen en las fichas de usuario, en los grupos de alumnado, en la ficha del equipo
// («módulos responsables») y en la hoja de pedido.
//
// · Sin Trebello: se guardan en las tablas propias (ciclos, modulos, modulo_ciclo) y
//   se editan aquí (Admin/Gestor; gestionar-usuario: guardar_ciclo, eliminar_ciclo,
//   guardar_modulo_ciclo, eliminar_modulo_ciclo).
// · Con Trebello: vienen de allí y aquí solo se ven. Cada dato se edita en un solo
//   sitio: si se pudiera aquí también, la siguiente actualización desde Trebello
//   borraría lo cambiado a mano (decisión de Paloma, 28/11). El botón «Actualizar desde
//   Trebello» llegará con su «puerta pequeña» (propuesta 4).
//
// Renombrar arrastra el nombre a las fichas que lo usan; borrar algo que se usa se
// rechaza (lo comprueba el servidor).

const _cmEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function _cmCiclosDeModulo(idModulo) {
  return (DATA.moduloCicloLista || []).filter(mc => mc.modulo_id === idModulo).map(mc => mc.ciclo_id);
}

function renderCiclosModulos(rolActual) {
  const ciclos = [...(DATA.ciclosLista || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const modulos = [...(DATA.modulosLista || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const deTrebello = !!DATA.ciclosDeTrebello;
  const edita = !deTrebello && (rolActual === 'Administrador' || rolActual === 'Gestor');
  const labs = _labsConocidos([]);
  const nombreCiclo = id => ciclos.find(c => c.id === id)?.nombre || '';

  const aviso = deTrebello
    ? `<div class="alert-banner" style="margin-bottom:16px"><div class="alert-icon">🔗</div><div class="alert-content">
        <div class="alert-title">Vienen de Trebello</div>
        <div class="alert-text">Esta instalación toma los ciclos y los módulos de Trebello, así que se cambian allí. Aquí solo se consultan.</div></div></div>`
    : `<p style="font-size:13px;color:var(--text-soft);margin:0 0 16px">Los ciclos formativos de tu taller y sus módulos. Salen en las fichas de usuario, en los grupos de alumnado y en los equipos. ${edita ? 'Al cambiar un nombre, se cambia también en las fichas que lo usan.' : ''}</p>`;

  const selLab = (idSel, valor) => `<select class="form-input" id="${idSel}" ${edita ? '' : 'disabled'} style="min-width:90px">
      <option value="">—</option>
      ${[...new Set([...labs, valor].filter(Boolean))].map(l => `<option value="${_cmEsc(l)}" ${l === valor ? 'selected' : ''}>${_cmEsc(_etiquetaLab(l))}</option>`).join('')}
    </select>`;

  // ── Ciclos ──
  const filasCiclos = ciclos.map(c => {
    const nMod = (DATA.moduloCicloLista || []).filter(mc => mc.ciclo_id === c.id).length;
    return `<tr>
      <td>${edita ? `<input class="form-input" id="cm-ciclo-${c.id}" value="${_cmEsc(c.nombre)}" maxlength="120" style="width:100%">` : `<strong>${_cmEsc(c.nombre)}</strong>`}</td>
      <td style="white-space:nowrap;color:var(--text-muted)">${nMod} módulo(s)</td>
      <td style="white-space:nowrap">${edita ? `<button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarCicloPropio('${c.id}')">Guardar</button>
        <button class="btn btn-secondary" style="padding:4px 10px" onclick="eliminarCicloPropio('${c.id}')">Borrar</button>` : ''}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="3" style="font-size:13px;color:var(--text-muted)">Todavía no hay ningún ciclo.</td></tr>`;

  const tarjetaCiclos = `<div class="card" style="margin-bottom:20px">
    <div class="card-header"><div class="card-title">Ciclos formativos <span style="font-weight:400;color:var(--text-muted)">(${ciclos.length})</span></div></div>
    <div style="overflow-x:auto"><table><thead><tr><th>Nombre</th><th></th><th></th></tr></thead><tbody>${filasCiclos}</tbody></table></div>
    ${edita ? `<div style="display:flex;gap:8px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid var(--border)">
      <input class="form-input" id="cm-ciclo-nuevo" maxlength="120" placeholder="Ej.: CS Laboratorio Clínico e Biomédico" style="flex:1;min-width:220px">
      <button class="btn btn-primary" onclick="guardarCicloPropio('')">+ Añadir ciclo</button></div>` : ''}
  </div>`;

  // ── Módulos ──
  const casillasCiclos = (prefijo, marcados) => ciclos.length
    ? ciclos.map(c => `<label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;white-space:nowrap">
        <input type="checkbox" class="${prefijo}" value="${c.id}" ${marcados.includes(c.id) ? 'checked' : ''} ${edita ? '' : 'disabled'}> ${_cmEsc(c.nombre)}</label>`).join('')
    : '<span style="font-size:12px;color:var(--text-muted)">Añade antes algún ciclo.</span>';

  const filasModulos = modulos.map(m => {
    const susCiclos = _cmCiclosDeModulo(m.id);
    if (!edita) {
      return `<tr><td><strong>${_cmEsc(m.nombre)}</strong></td>
        <td>${susCiclos.map(nombreCiclo).filter(Boolean).map(_cmEsc).join('<br>') || '—'}</td>
        <td>${m.lab_teoria ? _cmEsc(_etiquetaLab(m.lab_teoria)) : '—'}</td><td>${m.lab_practicas ? _cmEsc(_etiquetaLab(m.lab_practicas)) : '—'}</td><td></td></tr>`;
    }
    return `<tr>
      <td><input class="form-input" id="cm-mod-nombre-${m.id}" value="${_cmEsc(m.nombre)}" maxlength="120" style="width:100%;min-width:180px"></td>
      <td><div style="display:flex;flex-direction:column;gap:3px">${casillasCiclos('cm-mod-ciclo-' + m.id, susCiclos)}</div></td>
      <td>${selLab('cm-mod-teoria-' + m.id, m.lab_teoria || '')}</td>
      <td>${selLab('cm-mod-practicas-' + m.id, m.lab_practicas || '')}</td>
      <td style="white-space:nowrap"><button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarModuloPropio('${m.id}')">Guardar</button>
        <button class="btn btn-secondary" style="padding:4px 10px" onclick="eliminarModuloPropio('${m.id}')">Borrar</button></td>
    </tr>`;
  }).join('') || `<tr><td colspan="5" style="font-size:13px;color:var(--text-muted)">Todavía no hay ningún módulo.</td></tr>`;

  const tarjetaModulos = `<div class="card">
    <div class="card-header"><div class="card-title">Módulos <span style="font-weight:400;color:var(--text-muted)">(${modulos.length})</span></div></div>
    <div style="overflow-x:auto"><table><thead><tr><th>Módulo</th><th>Ciclo(s)</th><th>Lab. teoría</th><th>Lab. prácticas</th><th></th></tr></thead><tbody>${filasModulos}</tbody></table></div>
    ${edita ? `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start;padding:12px 18px;border-top:1px solid var(--border)">
      <input class="form-input" id="cm-mod-nombre-nuevo" maxlength="120" placeholder="Nombre del módulo" style="flex:1;min-width:200px">
      <div style="display:flex;flex-direction:column;gap:3px">${casillasCiclos('cm-mod-ciclo-nuevo', [])}</div>
      <div><div style="font-size:11px;color:var(--text-muted)">Teoría</div>${selLab('cm-mod-teoria-nuevo', '')}</div>
      <div><div style="font-size:11px;color:var(--text-muted)">Prácticas</div>${selLab('cm-mod-practicas-nuevo', '')}</div>
      <button class="btn btn-primary" onclick="guardarModuloPropio('')">+ Añadir módulo</button></div>` : ''}
  </div>`;

  return aviso + tarjetaCiclos + tarjetaModulos;
}

// Tras guardar, se vuelve a leer todo: los nombres cambiados se arrastran a usuarios y
// equipos, y así la pantalla enseña lo que de verdad ha quedado.
async function _cmTrasGuardar(mensaje) {
  await loadAllData();
  renderAll();
  switchUsuariosTab('ciclos');
  showToast(mensaje, 'success');
}

async function guardarCicloPropio(id) {
  const nombre = (document.getElementById(id ? 'cm-ciclo-' + id : 'cm-ciclo-nuevo')?.value || '').trim();
  if (!nombre) { showToast('Escribe el nombre del ciclo', 'error'); return; }
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-usuario', { accion: 'guardar_ciclo', id, nombre });
    await _cmTrasGuardar(id ? 'Ciclo guardado' : 'Ciclo añadido');
  } catch (e) { showToast(e.message || 'No se pudo guardar', 'error'); }
  hideLoading();
}

async function eliminarCicloPropio(id) {
  const c = (DATA.ciclosLista || []).find(x => x.id === id);
  if (!confirm(`¿Borrar el ciclo «${c?.nombre || ''}»? Sus módulos se quedan, sin este ciclo.`)) return;
  showLoading('Borrando...');
  try {
    await callEdgeFunction('gestionar-usuario', { accion: 'eliminar_ciclo', id });
    await _cmTrasGuardar('Ciclo borrado');
  } catch (e) { showToast(e.message || 'No se pudo borrar', 'error'); }
  hideLoading();
}

async function guardarModuloPropio(id) {
  const k = id || 'nuevo';
  const nombre = (document.getElementById('cm-mod-nombre-' + k)?.value || '').trim();
  if (!nombre) { showToast('Escribe el nombre del módulo', 'error'); return; }
  if (nombre.includes(',')) { showToast('El nombre del módulo no puede llevar comas', 'error'); return; }
  const ciclos = [...document.querySelectorAll(`.cm-mod-ciclo-${k}:checked`)].map(c => c.value);
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-usuario', {
      accion: 'guardar_modulo_ciclo', id, nombre, ciclos,
      lab_teoria: document.getElementById('cm-mod-teoria-' + k)?.value || '',
      lab_practicas: document.getElementById('cm-mod-practicas-' + k)?.value || '',
    });
    await _cmTrasGuardar(id ? 'Módulo guardado' : 'Módulo añadido');
  } catch (e) { showToast(e.message || 'No se pudo guardar', 'error'); }
  hideLoading();
}

async function eliminarModuloPropio(id) {
  const m = (DATA.modulosLista || []).find(x => x.id === id);
  if (!confirm(`¿Borrar el módulo «${m?.nombre || ''}»?`)) return;
  showLoading('Borrando...');
  try {
    await callEdgeFunction('gestionar-usuario', { accion: 'eliminar_modulo_ciclo', id });
    await _cmTrasGuardar('Módulo borrado');
  } catch (e) { showToast(e.message || 'No se pudo borrar', 'error'); }
  hideLoading();
}
