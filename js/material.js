// ============================================================
// MATERIAL FUNGIBLE — RENDER
// ============================================================
let _filtroMaterial = '', _filtroMaterialCat = '', _filtroMaterialStock = '', _filtroMaterialUbicacion = '';

/**
 * Devuelve la etiqueta de precio medio con IVA para mostrar en la tabla.
 * Usa getHistoricoMaterial (definido en contabilidad.js, mismo scope global).
 * IVA estándar ES: 21 %.
 */
function _precioMedioLabel(m) {
  if (typeof getHistoricoMaterial !== 'function') return '—';
  const hist = getHistoricoMaterial(m.Nombre, '', m.ID_Material);  // sin filtro de proveedor → media global
  if (!hist.count) return '<span style="color:var(--text-muted)">Sin datos</span>';
  const conIVA = hist.media * 1.21;
  return `${conIVA.toFixed(2)} € <span style="font-size:10px;color:var(--text-muted)">(n=${hist.count})</span>`;
}

// ============================================================
// REVISIONES DE INVENTARIO
// ============================================================

function _puedeRevisarInventario() {
  if (getUserRole() !== 'Alumno') return false;
  const emailNorm = getEffectiveUser().email;
  const u = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  return u?.Puede_Revisar_Inventario === 'TRUE';
}

function renderPanelRevisiones() {
  const contenedor = document.getElementById('panel-revisiones-inventario');
  if (!contenedor) return;
  const rol = getUserRole();
  const puedeVer = rol === 'Administrador' || rol === 'Gestor' || rol === 'Profesor';
  if (!puedeVer || !DATA.revisionesInventario.length) {
    contenedor.style.display = 'none';
    return;
  }
  contenedor.style.display = '';
  contenedor.innerHTML = `
    <div style="background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius);padding:14px 16px;margin-bottom:18px">
      <div style="font-size:13px;font-weight:600;margin-bottom:10px;display:flex;align-items:center;gap:8px">
        📋 Revisiones de inventario pendientes
        <span class="badge badge-orange" style="font-size:11px">${DATA.revisionesInventario.length}</span>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead>
          <tr style="color:var(--text-muted);text-align:left">
            <th style="padding:4px 8px">Fecha</th>
            <th style="padding:4px 8px">Material</th>
            <th style="padding:4px 8px">Ubicación</th>
            <th style="padding:4px 8px;text-align:center">App</th>
            <th style="padding:4px 8px;text-align:center">Real</th>
            <th style="padding:4px 8px;text-align:center">Dif.</th>
            <th style="padding:4px 8px">Alumno</th>
            <th style="padding:4px 8px">Obs.</th>
            <th style="padding:4px 8px"></th>
          </tr>
        </thead>
        <tbody>
          ${DATA.revisionesInventario.map(r => {
            const dif = parseFloat(r.Diferencia) || 0;
            const difColor = dif < 0 ? 'var(--danger)' : dif > 0 ? 'var(--warning)' : 'var(--success)';
            const mat = DATA.material.find(m => m.ID_Material === r.ID_Material);
            const unidad = mat?.Unidad || '';
            return `<tr style="border-top:1px solid var(--border)">
              <td style="padding:6px 8px;color:var(--text-muted)">${formatDate(r.Fecha)||r.Fecha||'—'}</td>
              <td style="padding:6px 8px;font-weight:500">${r.Nombre_Material||'—'}</td>
              <td style="padding:6px 8px">${r.ID_Ubicacion
                ? _esc(getNombreUbicacion(r.ID_Ubicacion)) + (r.ID_Lote ? '' : ' <span style="color:var(--text-muted);font-size:11px">(bote nuevo)</span>')
                : '<span style="color:var(--text-muted)">Total (recuento antiguo)</span>'}</td>
              <td style="padding:6px 8px;text-align:center">${r.Stock_App} ${unidad}</td>
              <td style="padding:6px 8px;text-align:center">${r.Stock_Real} ${unidad}</td>
              <td style="padding:6px 8px;text-align:center;font-weight:600;color:${difColor}">${dif > 0 ? '+' : ''}${dif}</td>
              <td style="padding:6px 8px;color:var(--text-soft)">${r.Usuario||'—'}</td>
              <td style="padding:6px 8px;color:var(--text-muted);font-style:italic">${r.Observaciones||'—'}</td>
              <td style="padding:6px 8px;white-space:nowrap">
                <button class="btn btn-primary" style="font-size:11px;padding:4px 10px" onclick="aplicarRevisionInventario('${r.ID_Revision}')">Aplicar</button>
                <button class="btn btn-secondary" style="font-size:11px;padding:4px 10px;margin-left:4px" onclick="descartarRevisionInventario('${r.ID_Revision}')">Descartar</button>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

// El recuento es de UNA ubicación: quien cuenta está delante de un armario y solo
// sabe lo que hay ahí. Se elige con el selector de ubicaciones (buscador por código y
// descripción, arriba los sitios donde ya hay botes). Valor que se envía: "lote:<ID>"
// (bote ya fichado ahí; si hay varios, p. ej. madre y alícuota, se elige cuál) o
// "ubic:<ID_Ubicacion>" (ahí no constaba nada, o el sitio de un ítem legacy sin botes).
function _contarLotesEn(matId, idUbicacion) {
  return getMatUbics(matId).filter(l => l.ID_Ubicacion === idUbicacion)
    .sort((x, y) => (x.ID_Lote_Padre ? 1 : 0) - (y.ID_Lote_Padre ? 1 : 0));
}

function _contarSitio() {
  const matId = document.getElementById('contar-mat-id').value;
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const ubic = document.getElementById('contar-ubic')?.value || '';
  if (!mat || !ubic) return null;
  const lotes = _contarLotesEn(matId, ubic);
  if (lotes.length) {
    const idLote = lotes.length > 1 ? document.getElementById('contar-lote-sel').value : String(lotes[0].ID);
    const l = lotes.find(x => String(x.ID) === idLote);
    if (!l) return null;
    return { valor: 'lote:' + l.ID, stock: parseFloat(l.Stock_Local) || 0, unidad: l.Unidad_Lote || mat.Unidad || '' };
  }
  // Ítem legacy: sin botes, su stock vive en el propio material, en su ubicación
  if (!getMatUbics(matId).length && mat.Ubicacion === ubic) {
    return { valor: 'ubic:' + ubic, stock: parseFloat(mat.Stock_Actual) || 0, unidad: mat.Unidad || '' };
  }
  return { valor: 'ubic:' + ubic, stock: 0, unidad: mat.Unidad || '' };
}

// Al elegir sitio: si ahí hay más de un bote (madre y alícuota), se pregunta cuál.
function _contarElegirUbic(_id, idUbicacion, idLote) {
  const matId = document.getElementById('contar-mat-id').value;
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const sel = document.getElementById('contar-lote-sel');
  const lotes = idUbicacion ? _contarLotesEn(matId, idUbicacion) : [];
  if (lotes.length > 1) {
    sel.innerHTML = lotes.map(l => `<option value="${_escAttr(String(l.ID))}">${l.ID_Lote_Padre ? 'Alícuota' : 'Bote'} — en la app: ${_esc(`${parseFloat(l.Stock_Local) || 0} ${l.Unidad_Lote || mat?.Unidad || ''}`.trim())}</option>`).join('');
    if (idLote && lotes.some(l => String(l.ID) === String(idLote))) sel.value = String(idLote);
    sel.style.display = '';
  } else {
    sel.innerHTML = '';
    sel.style.display = 'none';
  }
  _contarActualizarStockApp();
}

function openModalContarStock(matId, preseleccion) {
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  document.getElementById('contar-mat-id').value = matId;
  document.getElementById('contar-mat-nombre').textContent = mat.Nombre;
  const permitidas = getUserRole() === 'Alumno' ? getUbicacionesAlumno() : null;
  const sePuede = id => id && (!permitidas || permitidas.includes(id));
  // Sitio de partida: el del bote del 🔢 pulsado o, si el material solo está en un sitio, ese.
  let ubic = '', idLote = '';
  if (preseleccion?.startsWith('lote:')) {
    const l = getMatUbics(matId).find(x => String(x.ID) === preseleccion.slice(5));
    if (l && sePuede(l.ID_Ubicacion)) { ubic = l.ID_Ubicacion; idLote = String(l.ID); }
  } else if (preseleccion?.startsWith('ubic:') && sePuede(preseleccion.slice(5))) {
    ubic = preseleccion.slice(5);
  } else {
    const sitios = [...new Set(getMatUbics(matId).map(l => l.ID_Ubicacion))];
    if (!sitios.length && mat.Ubicacion) sitios.push(mat.Ubicacion);
    if (sitios.length === 1 && sePuede(sitios[0])) ubic = sitios[0];
  }
  document.getElementById('contar-ubic-picker').innerHTML = ubicPickerHTML('contar-ubic', {
    matId, unidad: mat.Unidad || '', valor: ubic, permitidas, onchange: '_contarElegirUbic',
  });
  _contarElegirUbic('contar-ubic', ubic, idLote);
  document.getElementById('contar-stock-real').value = '';
  document.getElementById('contar-obs').value = '';
  openModal('modal-contar-stock');
}

function _contarActualizarStockApp() {
  const o = _contarSitio();
  document.getElementById('contar-stock-app').textContent = o ? `${o.stock} ${o.unidad}`.trim() : '—';
}

async function guardarConteo() {
  const matId = document.getElementById('contar-mat-id').value;
  const realStr = document.getElementById('contar-stock-real').value;
  if (!matId) return;
  if (realStr === '' || isNaN(parseFloat(realStr)) || parseFloat(realStr) < 0) {
    showToast('Introduce la cantidad real que has contado', 'error'); return;
  }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  const sitio = _contarSitio()?.valor;
  if (!sitio) { showToast('Elige en qué ubicación has contado', 'error'); return; }
  const stockReal = parseFloat(realStr);
  const obs = document.getElementById('contar-obs').value;
  showLoading('Enviando revisión...');
  try {
    const { revision } = await callEdgeFunction('gestionar-material', {
      accion: 'revision_crear', id_material: matId, stock_real: stockReal, observaciones: obs, usuario: currentUser?.name || '',
      lote_id: sitio.startsWith('lote:') ? sitio.slice(5) : undefined,
      id_ubicacion: sitio.startsWith('ubic:') ? sitio.slice(5) : undefined,
    });
    DATA.revisionesInventario.push(_revisionInventarioSbToObj(revision));
    showToast('Revisión enviada. El profesor la revisará pronto.', 'success');
    closeModal('modal-contar-stock');
  } catch(e) { showToast(e.message || 'Error al enviar la revisión', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// CONTAR UN SITIO ENTERO (desde Ubicaciones)
// ============================================================
// El alumnado hace inventario armario por armario, no material por material: en
// Ubicaciones, «🔢 Contar» abre la lista de lo que la app cree que hay en ese sitio
// y se escribe lo que hay de verdad en cada línea. Cada línea que no coincide se
// envía como una revisión normal (revision_crear, la misma que el 🔢 de Material),
// así que el profesorado la aplica o la descarta desde el panel de siempre.
// Lo que coincide con la app no se envía: no hay nada que corregir.
let _cArm = null;   // { idUbicacion, filas: [{ idMat, nombre, valor, stock, unidad, alicuota, reutilizable, nuevo, real, obs, verObs }] }
const _ubiContadosSesion = new Set();  // sitios ya contados en esta sesión (marca en Ubicaciones)

/** ¿Puede este grupo contar en este sitio? Mismas reglas que el 🔢 de Material. */
function puedeContarSitio(idUbicacion) {
  if (!_puedeRevisarInventario()) return false;
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idUbicacion);
  if (!u || u.Activa === 'FALSE') return false;
  return getUbicacionesAlumno().includes(idUbicacion);
}

function openModalContarArmario(idUbicacion) {
  if (!puedeContarSitio(idUbicacion)) {
    showToast('Ese sitio no es de vuestros laboratorios ni del almacén, o tu grupo no tiene permiso para contar', 'error');
    return;
  }
  const { mats } = _ubiContenido(idUbicacion);
  _cArm = {
    idUbicacion,
    filas: mats.map(x => {
      const m = DATA.material.find(mm => mm.ID_Material === x.idMat);
      return { idMat: x.idMat, nombre: x.nombre, valor: x.loteId ? 'lote:' + x.loteId : 'ubic:' + idUbicacion,
        stock: x.stock, unidad: x.unidad, alicuota: x.alicuota, reutilizable: !!m?.Reutilizable,
        nuevo: false, real: '', obs: '', verObs: false };
    }),
  };
  document.getElementById('carm-ubic-nombre').textContent = getNombreUbicacion(idUbicacion);
  document.getElementById('carm-buscar').value = '';
  document.getElementById('carm-resultados').innerHTML = '';
  document.getElementById('carm-anadir').style.display = 'none';
  _cArmPintar();
  openModal('modal-contar-armario');
}

/** Revisión ya enviada y sin aplicar para esa línea (para no contar dos veces). */
function _cArmPendiente(f) {
  const idU = _cArm.idUbicacion;
  return DATA.revisionesInventario.find(r => r.ID_Material === f.idMat && (f.valor.startsWith('lote:')
    ? r.ID_Lote === f.valor.slice(5)
    : !r.ID_Lote && r.ID_Ubicacion === idU));
}

function _cArmPintar() {
  const cont = document.getElementById('carm-lista');
  if (!_cArm.filas.length) {
    cont.innerHTML = `<div class="carm-vacio">La app no tiene nada apuntado en este sitio. Si hay material, añádelo con «➕ Hay algo más aquí».</div>`;
  } else {
    cont.innerHTML = _cArm.filas.map((f, i) => {
      const pend = _cArmPendiente(f);
      const real = f.real === '' ? null : parseFloat(f.real);
      const estado = real === null || isNaN(real) ? '' : real === f.stock ? ' carm-ok' : ' carm-dif';
      const unidad = _esc(f.unidad);
      return `<div class="carm-fila${estado}" id="carm-fila-${i}">
        <div class="carm-linea">
          <div class="carm-nombre">
            <div>${_esc(f.nombre)}${f.alicuota ? ' <span class="ubi-item-tag">alícuota</span>' : ''}${f.reutilizable ? ' <span title="Reutilizable: se cuenta entero">♻️</span>' : ''}${f.nuevo ? ' <span class="ubi-item-tag">añadido</span>' : ''}</div>
            <div class="carm-sub">En la app: <b>${f.stock}</b> ${unidad}${pend ? ` · <span class="carm-pend" title="Ya se envió un recuento de esto y el profesorado aún no lo ha revisado">ya enviado: ${_esc(pend.Stock_Real)}, sin revisar</span>` : ''}</div>
          </div>
          <div class="carm-ctrl">
            <button type="button" class="carm-igual" onclick="_cArmCoincide(${i})" title="Hay lo mismo que dice la app">= ${f.stock}</button>
            <input type="number" class="carm-real" inputmode="decimal" min="0" step="any" placeholder="Hay…" aria-label="Cantidad real de ${_escAttr(f.nombre)}"
                   value="${_escAttr(f.real)}" oninput="_cArmValor(${i}, this.value)">
            <button type="button" class="icon-btn" onclick="_cArmVerObs(${i})" title="Añadir una observación">💬</button>
            ${f.nuevo ? `<button type="button" class="icon-btn" onclick="_cArmQuitar(${i})" title="Quitar de la lista">✕</button>` : ''}
          </div>
        </div>
        <input type="text" class="carm-obs" placeholder="Ej.: 2 cajas caducadas, 1 frasco roto…" value="${_escAttr(f.obs)}"
               oninput="_cArm.filas[${i}].obs = this.value" style="${f.verObs || f.obs ? '' : 'display:none'}">
      </div>`;
    }).join('');
  }
  _cArmResumen();
}

function _cArmValor(i, v) {
  _cArm.filas[i].real = v;
  const f = _cArm.filas[i], fila = document.getElementById('carm-fila-' + i);
  const real = v === '' ? null : parseFloat(v);
  if (fila) {
    fila.classList.toggle('carm-ok', real !== null && !isNaN(real) && real === f.stock);
    fila.classList.toggle('carm-dif', real !== null && !isNaN(real) && real !== f.stock);
  }
  _cArmResumen();
}

function _cArmCoincide(i) {
  _cArmValor(i, String(_cArm.filas[i].stock));
  const inp = document.querySelector(`#carm-fila-${i} .carm-real`);
  if (inp) inp.value = _cArm.filas[i].stock;
}

function _cArmVerObs(i) {
  _cArm.filas[i].verObs = true;
  const inp = document.querySelector(`#carm-fila-${i} .carm-obs`);
  if (inp) { inp.style.display = ''; inp.focus(); }
}

function _cArmQuitar(i) { _cArm.filas.splice(i, 1); _cArmPintar(); }

function _cArmResumen() {
  const contadas = _cArm.filas.filter(f => f.real !== '' && !isNaN(parseFloat(f.real)));
  const dif = contadas.filter(f => parseFloat(f.real) !== f.stock).length;
  const el = document.getElementById('carm-resumen');
  if (el) el.textContent = `${contadas.length} de ${_cArm.filas.length} contado${_cArm.filas.length === 1 ? '' : 's'}` +
    (contadas.length ? ` · ${dif} no coincide${dif === 1 ? '' : 'n'}` : '');
}

// ── «Hay algo más aquí»: material del catálogo que la app no tiene en este sitio ──
function _cArmAbrirAnadir() {
  const box = document.getElementById('carm-anadir');
  box.style.display = box.style.display === 'none' ? '' : 'none';
  if (box.style.display === '') document.getElementById('carm-buscar').focus();
}

function _cArmBuscar(txt) {
  const res = document.getElementById('carm-resultados');
  const palabras = _ubiNorm(txt).trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) { res.innerHTML = ''; return; }
  const ya = new Set(_cArm.filas.map(f => f.idMat));
  const hits = DATA.material
    .filter(m => !ya.has(m.ID_Material) && palabras.every(p => _ubiNorm(m.Nombre).includes(p)))
    .sort((a, b) => a.Nombre.localeCompare(b.Nombre, 'es')).slice(0, 8);
  res.innerHTML = hits.length
    ? hits.map(m => `<button type="button" class="carm-hit" onclick="_cArmAnadir('${_escAttr(m.ID_Material)}')">🧪 ${_esc(m.Nombre)} <span>${_esc(m.Unidad || '')}</span></button>`).join('')
    : `<div class="carm-sub" style="padding:6px 2px">No está en la app con ese nombre. Si no lo encuentras de otra forma, hay que inventariarlo (botón de abajo).</div>`;
}

function _cArmAnadir(idMat) {
  const m = DATA.material.find(x => x.ID_Material === idMat);
  if (!m) return;
  // Un ítem legacy (sin botes) que tiene este sitio en su ficha: su stock vive en el material
  const legacyAqui = !getMatUbics(idMat).length && m.Ubicacion === _cArm.idUbicacion;
  _cArm.filas.push({ idMat, nombre: m.Nombre, valor: 'ubic:' + _cArm.idUbicacion,
    stock: legacyAqui ? (parseFloat(m.Stock_Actual) || 0) : 0, unidad: m.Unidad || '', alicuota: false,
    reutilizable: !!m.Reutilizable, nuevo: true, real: '', obs: '', verObs: false });
  document.getElementById('carm-buscar').value = '';
  document.getElementById('carm-resultados').innerHTML = '';
  document.getElementById('carm-anadir').style.display = 'none';
  _cArmPintar();
  const i = _cArm.filas.length - 1;
  document.querySelector(`#carm-fila-${i} .carm-real`)?.focus();
}

/** Lo que no está en la app no se cuenta: se inventaría, con este sitio ya elegido. */
function _cArmIrAInventariar() {
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === _cArm.idUbicacion);
  closeModal('modal-contar-armario');
  if (typeof _invMatFijarSitio === 'function' && u) _invMatFijarSitio({ lab: u.Laboratorio_Aula || 'Otros', idUbicacion: u.ID_Ubicacion });
  showPage('inventariar-material');
}

async function guardarConteoArmario() {
  const contadas = _cArm.filas.map((f, i) => ({ f, i })).filter(({ f }) => f.real !== '');
  for (const { f } of contadas) {
    const n = parseFloat(f.real);
    if (isNaN(n) || n < 0) { showToast(`Revisa la cantidad de «${f.nombre}»`, 'error'); return; }
  }
  if (!contadas.length) { showToast('No has contado nada todavía: escribe lo que hay en cada línea', 'error'); return; }
  const aEnviar = contadas.filter(({ f }) => parseFloat(f.real) !== f.stock);
  const coinciden = contadas.length - aEnviar.length;
  if (!aEnviar.length) {
    _ubiContadosSesion.add(_cArm.idUbicacion);
    closeModal('modal-contar-armario');
    showToast(`Todo lo contado (${coinciden}) coincide con la app: no hay nada que corregir.`, 'success', 4500);
    if (typeof renderUbicaciones === 'function') renderUbicaciones();
    return;
  }
  showLoading(`Enviando ${aEnviar.length} recuento${aEnviar.length === 1 ? '' : 's'}…`);
  const enviados = new Set();
  let primerError = null;
  // De tres en tres: cada envío es una llamada al servidor
  const cola = [...aEnviar];
  const trabajador = async () => {
    while (cola.length) {
      const { f, i } = cola.shift();
      try {
        const { revision } = await callEdgeFunction('gestionar-material', {
          accion: 'revision_crear', id_material: f.idMat, stock_real: parseFloat(f.real),
          observaciones: f.obs || '', usuario: currentUser?.name || '',
          lote_id: f.valor.startsWith('lote:') ? f.valor.slice(5) : undefined,
          id_ubicacion: f.valor.startsWith('ubic:') ? f.valor.slice(5) : undefined,
        });
        DATA.revisionesInventario.push(_revisionInventarioSbToObj(revision));
        enviados.add(i);
      } catch (e) { primerError = primerError || e; console.error(e); }
    }
  };
  await Promise.all([trabajador(), trabajador(), trabajador()]);
  hideLoading();
  const fallidos = aEnviar.length - enviados.size;
  if (!fallidos) {
    _ubiContadosSesion.add(_cArm.idUbicacion);
    closeModal('modal-contar-armario');
    showToast(`Recuento enviado: ${enviados.size} línea${enviados.size === 1 ? '' : 's'} que no coincide${enviados.size === 1 ? '' : 'n'}, para que la revise el profesorado.` +
      (coinciden ? ` ${coinciden} coincide${coinciden === 1 ? '' : 'n'} con la app.` : ''), 'success', 5000);
    if (typeof renderUbicaciones === 'function') renderUbicaciones();
    return;
  }
  // Se quitan de la lista las ya enviadas y las que coincidían; se quedan las que fallaron
  _cArm.filas = _cArm.filas.filter((f, i) => !enviados.has(i) && !(f.real !== '' && parseFloat(f.real) === f.stock));
  _cArmPintar();
  showToast(`${enviados.size ? `Enviadas ${enviados.size}. ` : ''}No se ${fallidos === 1 ? 'pudo enviar 1 línea' : `pudieron enviar ${fallidos} líneas`}: ${primerError?.message || 'error al enviar'}. Siguen en la lista para volver a intentarlo.`, 'error', 6000);
}

async function aplicarRevisionInventario(revId) {
  const revIdx = DATA.revisionesInventario.findIndex(r => r.ID_Revision === revId);
  if (revIdx === -1) return;
  showLoading('Aplicando ajuste...');
  try {
    await callEdgeFunction('gestionar-material', { accion: 'revision_aplicar', id_revision: revId, usuario: currentUser?.name || '' });
    await loadAllData(); // refresca material, lotes, movimientos y revisiones
    showToast('Ajuste aplicado correctamente', 'success');
    renderPanelRevisiones(); renderMaterial();
  } catch(e) { showToast(e.message || 'Error aplicando el ajuste', 'error'); console.error(e); }
  hideLoading();
}

async function descartarRevisionInventario(revId) {
  const revIdx = DATA.revisionesInventario.findIndex(r => r.ID_Revision === revId);
  if (revIdx === -1) return;
  showLoading('Descartando...');
  try {
    await callEdgeFunction('gestionar-material', { accion: 'revision_descartar', id_revision: revId });
    DATA.revisionesInventario.splice(revIdx, 1);
    showToast('Revisión descartada', 'success');
    renderPanelRevisiones();
  } catch(e) { showToast('Error descartando la revisión', 'error'); console.error(e); }
  hideLoading();
}

function renderMaterial(filtro, cat, stockFiltro, ubicacion) {
  if (filtro    !== undefined) _filtroMaterial         = filtro;
  if (cat       !== undefined) _filtroMaterialCat      = cat;
  if (stockFiltro !== undefined) _filtroMaterialStock  = stockFiltro;
  if (ubicacion !== undefined) _filtroMaterialUbicacion = ubicacion;

  renderPanelRevisiones();

  const dlUbi = document.getElementById('ubicaciones-datalist');
  if (dlUbi) {
    dlUbi.innerHTML = DATA.ubicaciones.filter(u => u.Activa !== 'FALSE').map(u => {
      return `<option value="${u.ID_Ubicacion}">${getNombreUbicacion(u.ID_Ubicacion)}</option>`;
    }).join('');
  }

  const cats = [...new Set(DATA.material.map(m => m.Categoria).filter(Boolean))].sort();
  const filterCat = document.getElementById('filter-material-cat');
  if (filterCat) {
    const current = filterCat.value;
    filterCat.innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c => `<option value="${c}">${c.split(' — ')[0]}</option>`).join('');
    filterCat.value = current;
  }

  let items = DATA.material;

  if (_filtroMaterial) {
    items = items.filter(m => coincideBusqueda([m.Nombre, nombreCategoria(m.Categoria), m.ID_Material, m.Proveedor, m.Referencia_Proveedor], _filtroMaterial));
  }
  if (_filtroMaterialCat) items = items.filter(m => m.Categoria === _filtroMaterialCat);
  if (_filtroMaterialStock === 'bajo') items = items.filter(m => stockBajoMinimo(m));
  if (_filtroMaterialStock === 'ok')   items = items.filter(m => !stockBajoMinimo(m));

  if (_filtroMaterialUbicacion) {
    const q = _filtroMaterialUbicacion.toLowerCase();
    items = items.filter(m => {
      if ((m.Ubicacion||'').toLowerCase().includes(q)) return true;
      const ubi = DATA.ubicaciones.find(u => u.ID_Ubicacion === m.Ubicacion);
      if (ubi && ((ubi.Zona||'').toLowerCase().includes(q) || (ubi.Subzona||'').toLowerCase().includes(q) || (ubi.Descripcion_Completa||'').toLowerCase().includes(q) || (ubi.Laboratorio_Aula||'').toLowerCase().includes(q))) return true;
      return getMatUbics(m.ID_Material).some(l => (l.ID_Ubicacion||'').toLowerCase().includes(q) || getNombreUbicacion(l.ID_Ubicacion).toLowerCase().includes(q));
    });
  }

  const tbody = document.getElementById('tabla-material');
  if (!tbody) return;
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">🧴</div><div class="empty-state-title">Sin material registrado</div><div class="empty-state-text">Añade el primer ítem con el botón superior</div></div></td></tr>`;
    return;
  }

  tbody.innerHTML = items.map(m => renderFilaMaterial(m)).join('');
}

function renderFilaMaterial(m) {
  const lotes  = getMatUbics(m.ID_Material);
  // Barra de progreso: si el material tiene varios formatos con unidades
  // distintas (p.ej. botellas + goteros), se usa el peor caso — el formato
  // más cerca de agotarse — en vez de sumar cantidades de unidades distintas
  // en un solo porcentaje, que no informaría de nada real.
  const { pct, color } = gruposStockMaterial(m).map(g => {
    const p = g.optimo > 0 ? Math.min(100, Math.round(g.stock / g.optimo * 100)) : (g.minimo > 0 ? Math.min(100, Math.round(g.stock / g.minimo * 100)) : 100);
    const c = g.stock === 0 ? 'var(--danger)' : (g.minimo > 0 && g.stock <= g.minimo ? 'var(--warning)' : 'var(--success)');
    return { pct: p, color: c };
  }).reduce((peor, actual) => actual.pct < peor.pct ? actual : peor);
  const idx    = DATA.material.indexOf(m);
  const safeId = m.ID_Material.replace(/[^a-zA-Z0-9]/g, '-');

  const multiUbi = lotes.length > 0;
  // Nº de sitios físicos distintos, no de lotes — un bote madre subdividido
  // en goteros en el mismo estante son 2 lotes pero 1 sola ubicación.
  const ubiCount = lotes.length > 0 ? new Set(lotes.map(l => l.ID_Ubicacion)).size : (m.Ubicacion ? 1 : 0);
  const ubiLabel = ubiCount > 0
    ? `<span style="font-size:11px;color:var(--accent);font-weight:500">${ubiCount} ${ubiCount > 1 ? 'ubicaciones' : 'ubicación'}</span>`
    : `<span style="font-size:12px;color:var(--text-muted)">—</span>`;

  const rowId = `mat-row-${safeId}`;
  // Aviso visible sin desplegar: si CUALQUIER bote de este material exige
  // entorno estéril, se marca ya en la fila colapsada — no se puede depender
  // de que alguien despliegue la fila para enterarse.
  const avisoEsteril = lotes.some(l => l.Requiere_Esteril)
    ? `<span title="Tiene al menos un bote de uso ESTÉRIL — comprueba antes de abrir" style="margin-left:6px">☣️</span>` : '';

  // Fila principal: siempre expandable con el mismo estilo
  let html = `<tr class="equipo-row expandable" id="${rowId}" style="cursor:pointer" onclick="toggleMatUbics('${m.ID_Material}')">
    <td><strong>${m.ID_Material}</strong></td>
    <td>
      <span class="expand-icon" id="expand-mat-${safeId}">▶</span> ${m.Nombre}${avisoEsteril}
    </td>
    <td><span class="badge badge-gray">${m.Categoria ? m.Categoria.split(' — ')[0] : '—'}</span></td>
    <td>${ubiLabel}</td>
    <td>
      <div class="stock-bar-wrap">
        <div class="stock-bar"><div class="stock-bar-fill" style="width:${pct}%;background:${color}"></div></div>
        <span class="stock-val" style="color:${color}">${getStockLabel(m)}</span>
        ${m.Reutilizable ? `<span title="Reutilizable: no se gasta, no se apunta consumo" style="font-size:11px;color:var(--text-muted);white-space:nowrap">♻️ Reutilizable</span>` : ''}
      </div>
    </td>
    <td style="font-size:12px;color:var(--text-muted)">${getMinOptLabel(m)}</td>
    <td style="font-size:12px;color:var(--text-soft);text-align:right;padding-right:4px">${_precioMedioLabel(m)}</td>
    <td onclick="event.stopPropagation()"><div class="row-actions">
      ${puedeHacer('crearSolicitudes') ? `<button class="icon-btn" onclick="openModalSolicitudMaterial('${m.ID_Material}')" title="Solicitar">📋</button>` : ''}
      ${puedeHacer('editarMaterial') ? `<button class="icon-btn" onclick="editMaterial(${idx})" title="Editar">✏️</button>` : ''}
      ${_puedeRevisarInventario() ? `<button class="icon-btn" onclick="openModalContarStock('${m.ID_Material}')" title="Contar stock">🔢</button>` : ''}
      <button class="icon-btn" onclick="openModalHistorialMaterial('${m.ID_Material}')" title="Ver historial">🕐</button>
    </div></td>
  </tr>`;

  // Sub-filas por ubicación — siempre se generan (al menos una), ANTES del detalle
  if (multiUbi) {
    html += lotes.map((l, li) => {
      const sLocal  = parseFloat(l.Stock_Local)  || 0;
      const mnLocal = parseFloat(l.Stock_Minimo_Local) || 0;
      const opLocal = parseFloat(l.Stock_Optimo_Local) || 0;
      const pctL  = opLocal > 0 ? Math.min(100, Math.round(sLocal / opLocal * 100)) : (mnLocal > 0 ? Math.min(100, Math.round(sLocal / mnLocal * 100)) : 100);
      const colL  = sLocal === 0 ? 'var(--danger)' : (mnLocal > 0 && sLocal <= mnLocal ? 'var(--warning)' : 'var(--success)');
      const esMadre = lotes.some(o => o.ID_Lote_Padre === l.ID);
      const lotePadre = l.ID_Lote_Padre ? lotes.find(o => o.ID === l.ID_Lote_Padre) : null;
      const etiquetaLinaje = lotePadre
        ? `<span title="Subdividido de: ${getNombreUbicacion(lotePadre.ID_Ubicacion)}" style="margin-right:4px">↳🧪</span>`
        : (esMadre ? `<span title="Bote madre — tiene subdivisiones" style="margin-right:4px">🫙</span>` : '');
      const badgeEsteril = l.Requiere_Esteril
        ? `<span class="badge" style="background:var(--danger);color:#fff;font-size:10px;font-weight:700;margin-left:6px" title="Solo se puede abrir en zona estéril">☣️ ESTÉRIL</span>` : '';
      return `<tr class="mat-ubic-row" id="mat-ubic-${safeId}-${li}" style="display:none;background:var(--surface2)">
        <td></td>
        <td colspan="3" style="text-align:right;padding-right:16px;font-size:12px;color:var(--text-soft)">${etiquetaLinaje}📍 ${getNombreUbicacion(l.ID_Ubicacion)}${badgeEsteril}</td>
        <td>
          <div class="stock-bar-wrap">
            <div class="stock-bar"><div class="stock-bar-fill" style="width:${pctL}%;background:${colL}"></div></div>
            <span class="stock-val" style="color:${colL}">${sLocal} ${l.Unidad_Lote || m.Unidad || ''}</span>
          </div>
        </td>
        <td colspan="2" style="font-size:12px;color:var(--text-muted)">${mnLocal || '—'} / ${opLocal || '—'}</td>
        <td onclick="event.stopPropagation()"><div class="row-actions">
          ${gastoBloqueadoEnAlmacen(m, l.ID_Ubicacion) || m.Reutilizable ? '' : `<button class="icon-btn" onclick="openModalConsumoLote('${l.ID}')" title="Apuntar un envase abierto aquí">📦</button>`}
          ${_puedeRevisarInventario() ? `<button class="icon-btn" onclick="openModalContarStock('${m.ID_Material}','lote:${l.ID}')" title="Contar stock en esta ubicación">🔢</button>` : ''}
          ${puedeHacer('editarMaterial') ? `<button class="icon-btn" onclick="openModalEntradaLote('${l.ID}')" title="Entrada en esta ubicación">📥</button>` : ''}
          ${puedeHacer('editarMaterial') ? `<button class="icon-btn" onclick="openModalSubdividirLote('${l.ID}')" title="Subdividir/alicuotar">✂️</button>` : ''}
          ${puedeHacer('editarMaterial') ? `<button class="icon-btn" onclick="eliminarLoteDirecto('${l.ID}')" title="Eliminar este bote">🗑️</button>` : ''}
          ${puedoSacarDe(l.ID_Ubicacion) ? `<button class="icon-btn" onclick="openModalTrasladoLote('${l.ID}')" title="Trasladar a otra ubicación">🔀</button>` : ''}
        </div></td>
      </tr>`;
    }).join('');
  } else {
    // Ítem legacy (sin lotes en Material_Ubicaciones): sub-fila sintética
    const sLeg  = parseFloat(m.Stock_Actual) || 0;
    const mnLeg = parseFloat(m.Stock_Minimo) || 0;
    const opLeg = parseFloat(m.Stock_Optimo) || 0;
    const pctLeg = opLeg > 0 ? Math.min(100, Math.round(sLeg / opLeg * 100)) : (mnLeg > 0 ? Math.min(100, Math.round(sLeg / mnLeg * 100)) : 100);
    const colLeg = sLeg === 0 ? 'var(--danger)' : (mnLeg > 0 && sLeg <= mnLeg ? 'var(--warning)' : 'var(--success)');
    html += `<tr class="mat-ubic-row" id="mat-ubic-${safeId}-0" style="display:none;background:var(--surface2)">
      <td></td>
      <td colspan="3" style="text-align:right;padding-right:16px;font-size:12px;color:var(--text-soft)">📍 ${m.Ubicacion ? getNombreUbicacion(m.Ubicacion) : '—'}</td>
      <td>
        <div class="stock-bar-wrap">
          <div class="stock-bar"><div class="stock-bar-fill" style="width:${pctLeg}%;background:${colLeg}"></div></div>
          <span class="stock-val" style="color:${colLeg}">${sLeg} ${m.Unidad || ''}</span>
        </div>
      </td>
      <td colspan="2" style="font-size:12px;color:var(--text-muted)">${mnLeg || '—'} / ${opLeg || '—'}</td>
      <td onclick="event.stopPropagation()"><div class="row-actions">
        ${gastoBloqueadoEnAlmacen(m, m.Ubicacion) || m.Reutilizable ? '' : `<button class="icon-btn" onclick="openModalConsumoMaterial('${m.ID_Material}')" title="Apuntar un envase abierto">📦</button>`}
        ${puedeHacer('editarMaterial') ? `<button class="icon-btn" onclick="openModalEntradaMaterial('${m.ID_Material}')" title="Entrada">📥</button>` : ''}
        ${puedeHacer('editarMaterial') && m.Ubicacion ? `<button class="icon-btn" onclick="subdividirDesdeLegacy('${m.ID_Material}')" title="Subdividir/alicuotar">✂️</button>` : ''}
        ${m.Ubicacion && puedoSacarDe(m.Ubicacion) ? `<button class="icon-btn" onclick="trasladarDesdeLegacy('${m.ID_Material}')" title="Trasladar a otra ubicación">🔀</button>` : ''}
      </div></td>
    </tr>`;
  }

  // Antigüedad del stock: se despliega con la fila, junto a las ubicaciones.
  html += `<tr class="mat-ubic-row" id="mat-antig-${safeId}" style="display:none">
    <td></td>
    <td colspan="7" style="padding:6px 12px 8px;font-size:12px;color:var(--text-soft)">
      🗓 <span style="color:var(--text-muted)">Antigüedad:</span> ${_resumenAntiguedad(m)}
      <button class="btn-link" style="background:none;border:none;color:var(--accent);cursor:pointer;font-size:11px;text-decoration:underline;padding:0;margin-left:8px"
              onclick="event.stopPropagation();openModalHistorialMaterial('${m.ID_Material}')">ver historial</button>
    </td>
  </tr>`;

  // Fila de detalle (solo visible en móvil): categoría/precio — la ubicación ya está en la sub-fila
  const labelStyle = 'display:block;font-size:10px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.4px;margin-bottom:2px';
  html += `<tr class="mat-detail-row" id="mat-detail-${safeId}">
    <td colspan="8" style="padding:4px 12px 10px;background:var(--surface2)">
      <div style="display:flex;gap:16px;flex-wrap:wrap">
        <div style="font-size:11px"><span style="${labelStyle}">Categoría</span><strong>${m.Categoria ? m.Categoria.split(' — ')[0] : '—'}</strong></div>
        <div style="font-size:11px"><span style="${labelStyle}">Mín / Óptimo</span><strong>${getMinOptLabel(m)}</strong></div>
        <div style="font-size:11px"><span style="${labelStyle}">Precio medio</span><strong>${_precioMedioLabel(m)}</strong></div>
      </div>
    </td>
  </tr>`;

  return html;
}

// ============================================================
// TOGGLE EXPANSIÓN — ubicaciones y movimientos
// ============================================================
function toggleMatUbics(idMaterial) {
  const safeId    = idMaterial.replace(/[^a-zA-Z0-9]/g, '-');
  const expandIcon = document.getElementById(`expand-mat-${safeId}`);
  const lotes     = getMatUbics(idMaterial);
  const firstRow  = document.getElementById(`mat-ubic-${safeId}-0`);
  if (!firstRow) return;
  const isOpen = firstRow.style.display !== 'none';
  const numRows = Math.max(lotes.length, 1); // legacy items have 1 synthetic row
  for (let i = 0; i < numRows; i++) {
    const row = document.getElementById(`mat-ubic-${safeId}-${i}`);
    if (row) row.style.display = isOpen ? 'none' : '';
  }
  const antigRow = document.getElementById(`mat-antig-${safeId}`);
  if (antigRow) antigRow.style.display = isOpen ? 'none' : '';
  // Cerrar movimientos si estaban abiertos
  const movRow = document.getElementById(`mat-mov-${safeId}`);
  if (movRow && !isOpen === false) movRow.style.display = 'none';
  if (expandIcon) expandIcon.textContent = isOpen ? '▶' : '▼';
  toggleMatDetail(idMaterial, true); // sincronizar fila de detalle (skipIcon=true)
}

function toggleMatDetail(idMaterial, skipIcon = false) {
  const safeId = idMaterial.replace(/[^a-zA-Z0-9]/g, '-');
  const detail = document.getElementById(`mat-detail-${safeId}`);
  if (!detail) return;
  const isOpen = detail.classList.toggle('open');
  if (!skipIcon) {
    const icon = document.getElementById(`expand-mat-${safeId}`);
    if (icon) icon.textContent = isOpen ? '▼' : '▶';
  }
}


// ============================================================
// ANTIGÜEDAD DEL STOCK
// ============================================================
// "¿De cuándo son estas 8 cajas?" se responde con el historial de entradas, que
// ya se graba solo en cada recepción de pedido — no hay que pedirle la fecha a
// nadie. El stock sigue siendo UN número: no se le pone fecha, se reparte contra
// las entradas conocidas.
//
// Reparto: lo más viejo sale primero (FIFO). Es una suposición, no un hecho —
// sin etiquetar bote a bote es imposible saber cuál de las 8 cajas es de cuándo.
// La pantalla lo dice así de claro. Para lo que importa ("lo más antiguo que
// tengo entró hace dos años") la aproximación vale.

/** Movimientos de un material, por ID (estable ante renombrados) o por nombre si es antiguo. */
function getMovimientosMaterial(mat) {
  if (!mat) return [];
  const porId = DATA.movimientos.filter(mv => mv.ID_Material && mv.ID_Material === mat.ID_Material);
  const porNombre = DATA.movimientos.filter(mv => !mv.ID_Material && mv.Material === mat.Nombre);
  return [...porId, ...porNombre].sort((a, b) => new Date(b.Fecha) - new Date(a.Fecha));
}

/**
 * Desglose del stock actual por tanda de entrada, de la más reciente a la más
 * antigua, recortado al stock que queda. Devuelve también cuántas unidades no
 * se pueden atribuir a ninguna entrada (stock anterior a GestionLab).
 */
function getAntiguedadStock(mat) {
  const stock = getStockTotal(mat);
  const entradas = getMovimientosMaterial(mat)
    .filter(mv => mv.Tipo === 'Entrada')
    .sort((a, b) => new Date(b.Fecha) - new Date(a.Fecha));   // más reciente primero

  const tandas = [];
  let restante = stock;
  for (const e of entradas) {
    if (restante <= 0) break;
    const cant = Math.min(restante, parseFloat(e.Cantidad) || 0);
    if (cant <= 0) continue;
    tandas.push({ cantidad: cant, fecha: e.Fecha, motivo: e.Motivo || '' });
    restante -= cant;
  }
  return { stock, tandas, sinAtribuir: Math.max(0, restante), hayEntradas: entradas.length > 0 };
}

/** "sept 2026" a partir de una fecha ISO. */
function _mesAnyoStock(fechaIso) {
  if (!fechaIso) return '—';
  const d = new Date(fechaIso);
  if (isNaN(d.getTime())) return fechaIso;
  return d.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' });
}

/** Resumen de una línea para la fila desplegada del material.
 *  Agrupa por mes: dos recepciones del mismo mes se leen como una sola tanda
 *  ("jul 2026 (10 cajas)"), que es la granularidad útil de un vistazo. El desglose
 *  entrada a entrada está en el modal de historial. */
function _resumenAntiguedad(mat) {
  const { tandas, sinAtribuir, hayEntradas } = getAntiguedadStock(mat);
  const unidad = mat.Unidad || '';
  const porMes = [];
  tandas.forEach(t => {
    const mes = _mesAnyoStock(t.fecha);
    const ya = porMes.find(x => x.mes === mes);
    if (ya) ya.cantidad += t.cantidad; else porMes.push({ mes, cantidad: t.cantidad });
  });
  // Lo que interesa aquí es desde cuándo está el stock, no cuánto hay (eso ya
  // lo dice la barra de stock): el mes va delante y destacado, la cantidad
  // detrás y en gris. Con la unidad, para que no se lea "24 de oct" como fecha.
  const cant = n => `<span style="color:var(--text-muted)">(${`${n} ${unidad}`.trim()})</span>`;
  const partes = porMes.map(t => `<strong>${t.mes}</strong> ${cant(t.cantidad)}`);
  if (sinAtribuir > 0) {
    partes.push(hayEntradas
      ? `<strong>sin fecha de entrada</strong> ${cant(sinAtribuir)}`
      : `<strong>anterior a ${NOMBRE_APP}</strong> ${cant(sinAtribuir)}`);
  }
  if (!partes.length) return '<span style="color:var(--text-muted)">Sin stock</span>';
  return partes.join(' · ');
}

// Compras del material (2026-12-07): fecha · casa · precio del envase · lo
// que traía · precio por unidad. Lo que traía es de CADA compra (una vez
// cajas de 10, otra de 100): sale de su factura (o presupuesto) leída; si
// no, como pista, de lo apuntado al inventariar («caja de 10» en las
// observaciones), marcado como tal. Se enseña CON IVA (21 %), como el precio
// medio del inventario: aquí interesa cuánto cuestan las cosas. Se guarda sin IVA.
function _bloqueComprasMaterial(mat) {
  const norm = s => (s || '').normalize('NFC').trim().toLowerCase();
  let hist = (DATA.historicoPrecio || []).filter(h => h.ID_Material === mat.ID_Material && parseFloat(h.Precio_Unitario) > 0);
  if (!hist.length) hist = (DATA.historicoPrecio || []).filter(h => norm(h.Nombre_Material) === norm(mat.Nombre) && parseFloat(h.Precio_Unitario) > 0);
  if (!hist.length) return '';
  hist = [...hist].sort((a, b) => String(b.Fecha).localeCompare(String(a.Fecha)));
  const fmt = n => typeof fmtPrecioUnit === 'function' ? fmtPrecioUnit(n) : Number(n).toFixed(2);
  const fichaN = typeof _unidadesPorEnvaseDeMaterial === 'function' ? _unidadesPorEnvaseDeMaterial(mat.ID_Material) : null;
  const fichaU = 'ud';
  const puedeCorregir = ['Administrador', 'Gestor'].includes(getUserRole());
  const filas = hist.slice(0, 12).map(h => {
    const precio = parseFloat(h.Precio_Unitario) * 1.21;
    const l = DATA.lineasPedido.find(x => x.ID_Linea === h.ID_Linea);
    const uLinea = l && typeof _unidadLineaPedido === 'function' ? (_unidadLineaPedido(l) || '') : '';
    // Lo guardado en la compra (verificado) manda; si no, su factura leída;
    // si no, como pista, lo apuntado al inventariar.
    const guardado = h.Unidades_Por_Envase > 0 ? h.Unidades_Por_Envase : null;
    const deDoc = guardado || (h.ID_Linea && typeof _unidadesSueltasDeLineaPasada === 'function' ? _unidadesSueltasDeLineaPasada(h.ID_Linea, h.ID_Pedido) : null);
    const n = deDoc || fichaN || null;
    const pista = !deDoc && fichaN ? ` <span title="Sin factura leída: según lo apuntado al inventariar (observaciones de la ficha)" style="color:var(--text-muted)">(según el inventario)</span>` : '';
    const porUnidad = n ? `${fmt(precio / n)} €/${_esc(fichaU)}` : '';
    const trae = puedeCorregir
      ? `<input type="number" min="1" step="any" value="${n ?? ''}" placeholder="¿?" title="Cuántas unidades traía cada envase en esta compra (1 = se compraron sueltas). Se guarda en la compra." style="width:64px;font-size:12px;padding:1px 4px" onchange="guardarEnvaseCompra('${_esc(h.ID_Historico)}', this.value).then(() => openModalHistorialMaterial('${_esc(mat.ID_Material)}'))"> ud${pista}`
      : n ? `${n === 1 ? 'sueltas' : `${n} ud`}${pista}` : '<span style="color:var(--text-muted)">¿?</span>';
    return `<tr style="border-bottom:1px solid var(--border-light,#f0f0f0)">
      <td style="padding:5px 6px;color:var(--text-muted);white-space:nowrap">${formatDate(h.Fecha) || '—'}</td>
      <td style="padding:5px 6px">${_esc(h.Proveedor || '—')}</td>
      <td style="padding:5px 6px;text-align:right;white-space:nowrap">${precio.toFixed(2)} €${uLinea ? `<span style="color:var(--text-muted)">/${_esc(uLinea)}</span>` : ''}</td>
      <td style="padding:5px 6px;white-space:nowrap">${trae}</td>
      <td style="padding:5px 6px;text-align:right;white-space:nowrap;font-weight:500">${porUnidad}</td>
    </tr>`;
  }).join('');
  return `<div style="background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px 14px;margin-bottom:14px">
    <div style="font-size:12px;font-weight:600">🧾 Compras y precio por unidad${hist.length > 12 ? ` (las 12 últimas de ${hist.length})` : ''}</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px">
      <thead><tr style="color:var(--text-muted);font-size:11px;text-align:left"><th style="padding:4px 6px">Fecha</th><th style="padding:4px 6px">Casa</th><th style="padding:4px 6px;text-align:right">Precio</th><th style="padding:4px 6px">Cada envase trae</th><th style="padding:4px 6px;text-align:right">Por unidad</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <div style="font-size:11px;color:var(--text-muted);margin-top:6px">Con IVA (21 %). Lo que traía cada envase es de cada compra: lo guardado al aprobar el presupuesto o corregido aquí; si no, su factura leída; si no, lo apuntado al inventariar.</div>
  </div>`;
}

function openModalHistorialMaterial(idMaterial) {
  const mat = DATA.material.find(m => m.ID_Material === idMaterial);
  const nombre = mat?.Nombre || idMaterial;
  const movs = getMovimientosMaterial(mat);

  document.getElementById('historial-mat-titulo').textContent = `Historial — ${nombre}`;

  const { tandas, sinAtribuir, hayEntradas, stock } = getAntiguedadStock(mat || {});
  const unidad = mat?.Unidad || '';
  const bloqueAntiguedad = mat ? `
    <div style="background:var(--surface2);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px 14px;margin-bottom:14px">
      <div style="font-size:12px;font-weight:600;margin-bottom:8px">🗓 Antigüedad del stock — ${stock} ${unidad}</div>
      ${tandas.length ? `<div style="display:flex;flex-direction:column;gap:4px">
        ${tandas.map(t => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px">
          <span><strong>${t.cantidad}</strong> ${unidad} · ${_mesAnyoStock(t.fecha)}</span>
          <span style="color:var(--text-muted)">${t.motivo}</span>
        </div>`).join('')}
      </div>` : ''}
      ${sinAtribuir > 0 ? `<div style="font-size:12px;color:var(--text-muted);margin-top:${tandas.length ? '6px' : '0'}">
        <strong>${sinAtribuir}</strong> ${unidad} ${hayEntradas ? 'sin entrada registrada' : `anteriores a ${NOMBRE_APP} (nunca pasaron por un pedido)`}
      </div>` : ''}
      ${tandas.length > 1 ? `<div style="font-size:11px;color:var(--text-muted);margin-top:8px;line-height:1.5">
        Repartido suponiendo que se gasta primero lo más antiguo. Sin etiquetar bote a bote no se
        puede saber cuál es cuál, pero sí desde cuándo tienes lo más viejo.
      </div>` : ''}
    </div>` : '';
  const bloqueCompras = mat ? _bloqueComprasMaterial(mat) : '';

  const contenido = document.getElementById('historial-mat-contenido');
  if (!movs.length) {
    contenido.innerHTML = bloqueAntiguedad + bloqueCompras + `<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:13px">Sin movimientos registrados para este ítem.</div>`;
  } else {
    // Cada tipo con su etiqueta (antes todo lo que no era Entrada salía como «Salida», también
    // los traslados) y quién lo hizo: el grupo o el docente, como se guardó.
    const _e = t => _esc(String(t ?? ''));
    const etiqueta = t => ({
      Entrada: '<span class="badge badge-green" style="font-size:10px">📥 Entrada</span>',
      Salida: '<span class="badge badge-orange" style="font-size:10px">📦 Salida</span>',
      Traslado: '<span class="badge badge-blue" style="font-size:10px">🔀 Traslado</span>',
    })[t] || `<span class="badge badge-gray" style="font-size:10px">${_e(t || '—')}</span>`;
    contenido.innerHTML = bloqueAntiguedad + bloqueCompras + movs.map(m => `
      <div style="display:grid;grid-template-columns:90px 110px 48px 1fr;gap:8px;align-items:center;font-size:12px;padding:7px 0;border-bottom:1px solid var(--border-light,#f0f0f0)">
        <span style="color:var(--text-muted)">${formatDate(m.Fecha)||'—'}</span>
        <span>${etiqueta(m.Tipo)}</span>
        <strong>${m.Cantidad||'—'}</strong>
        <span style="color:var(--text-soft)">${_e(m.Motivo||'—')}${m.Usuario ? `<div style="font-size:11px;color:var(--text-muted)">${_e(m.Usuario)}</div>` : ''}</span>
      </div>`).join('');
  }
  openModal('modal-historial-material');
}

function filtrarMaterial(val)          { renderMaterial(val, undefined, undefined); }
function filtrarMaterialCategoria(val) { renderMaterial(undefined, val, undefined); }
function filtrarMaterialStock(val)     { renderMaterial(undefined, undefined, val); }
function filtrarMaterialUbicacion(val) { renderMaterial(undefined, undefined, undefined, val); }

// ============================================================
// RENDER MOVIMIENTOS (vista global)
// ============================================================
function renderMovimientos(filtroTipo = '') {
  const tbody = document.getElementById('tabla-movimientos');
  if (!tbody) return;
  let items = [...DATA.movimientos];
  if (filtroTipo) items = items.filter(m => m.Tipo === filtroTipo);
  items.sort((a, b) => new Date(b.Fecha) - new Date(a.Fecha));
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">📦</div><div class="empty-state-title">Sin movimientos registrados</div></div></td></tr>`;
    return;
  }
  tbody.innerHTML = items.map(m => `<tr>
    <td style="font-size:12px;color:var(--text-muted)">${formatDate(m.Fecha) || '—'}</td>
    <td>${m.Material || '—'}</td>
    <td>${m.Tipo === 'Entrada' ? '<span class="badge badge-green">📥 Entrada</span>' : '<span class="badge badge-orange">📦 Salida</span>'}</td>
    <td><strong>${m.Cantidad || '—'}</strong></td>
    <td style="font-size:12px">${m.Usuario || '—'}</td>
    <td style="font-size:12px">${m.Motivo || '—'}</td>
    <td style="font-size:12px;color:var(--text-muted)">${m.Observaciones || '—'}</td>
  </tr>`).join('');
}
function filtrarMovimientosTipo(val) { renderMovimientos(val); }

// ============================================================
// AUTOCOMPLETE MATERIAL
// ============================================================
// Busca sin tildes y palabra a palabra (coincideBusqueda, js/config.js).
// Devuelve cuántos encontró (-1 si aún no ha buscado), para que el formulario
// de solicitud sepa cuándo no hay nada.
function buscarMaterialGenerico(query, listId, hiddenId, selectedId) {
  const list = document.getElementById(listId);
  if (!list) return -1;
  if (!query || query.trim().length < 2) { list.classList.remove('open'); return -1; }
  const resultados = DATA.material.filter(m => coincideBusqueda([m.Nombre, m.ID_Material, nombreCategoria(m.Categoria)], query)).slice(0, 10);
  if (!resultados.length) { list.classList.remove('open'); return 0; }
  list.innerHTML = resultados.map(m => {
    const stock = getStockTotal(m);
    const min   = getStockMinTotal(m);
    const stockClass = stock === 0 || (min > 0 && stock <= min) ? 'low' : 'ok';
    return `<div class="autocomplete-item" onclick="seleccionarMaterial('${m.ID_Material}','${m.Nombre.replace(/'/g,"\\'")}','${listId}','${hiddenId}','${selectedId}')">
      <div><div class="autocomplete-item-name">${m.Nombre}</div><div class="autocomplete-item-meta">${m.Categoria || ''} · ${m.Ubicacion ? _esc(getNombreUbicacion(m.Ubicacion)) : ''}</div></div>
      <div class="autocomplete-item-stock ${stockClass}">${stock} ${m.Unidad || ''}</div>
    </div>`;
  }).join('');
  list.classList.add('open');
  return resultados.length;
}

function seleccionarMaterial(id, nombre, listId, hiddenId, selectedId) {
  document.getElementById(hiddenId).value = id;
  const mat = DATA.material.find(m => m.ID_Material === id);
  const stock = mat ? getStockTotal(mat) : 0;
  const sel = document.getElementById(selectedId);
  sel.textContent = mat ? nombre + ' · ' + (mat.Unidad || '') + ' · Stock: ' + stock + ' ' + (mat.Unidad || '') : nombre;
  sel.style.display = 'block';
  document.getElementById(listId).classList.remove('open');
  const wrap = document.getElementById(listId).closest('.search-material-wrap');
  if (wrap) wrap.querySelector('input[type="text"]').value = '';
  const unidadesField = document.getElementById(selectedId.replace('selected', 'unidades'));
  if (unidadesField && mat) unidadesField.value = mat.Unidad || '';
  if (hiddenId === 'consumo-material-id') _mostrarSelectorUbicConsumo(id);
  if (hiddenId === 'entrada-material-id') _mostrarSelectorUbicEntrada(id);
  if (hiddenId === 'linea-material-id') _mostrarSelectorUnidadLinea(mat);
}

function buscarMaterialSolicitud(val) { _materialSinResultados('sol',   val, buscarMaterialGenerico(val, 'sol-autocomplete',   'sol-material-id',   'sol-material-selected')); }
function buscarMaterialLinea(val)     { _materialSinResultados('linea', val, buscarMaterialGenerico(val, 'linea-autocomplete', 'linea-material-id', 'linea-material-selected')); }
function buscarMaterialConsumo(val)   { buscarMaterialGenerico(val, 'consumo-autocomplete','consumo-material-id', 'consumo-material-selected'); }
function buscarMaterialEntrada(val)   { buscarMaterialGenerico(val, 'entrada-autocomplete','entrada-material-id', 'entrada-material-selected'); }

// ============================================================
// AUTOCOMPLETE UBICACIONES (modal material)
// ============================================================
function buscarUbicacionMat(query) {
  const list = document.getElementById('mat-ubicacion-autocomplete');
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
  ).sort((a, b) => a.ID_Ubicacion.localeCompare(b.ID_Ubicacion, 'es', { numeric: true }))
   .slice(0, 15);
  if (!resultados.length) { list.classList.remove('open'); return; }
  list.innerHTML = resultados.map(u => {
    // Debajo del código: zona · localización · contenido (orden de getNombreUbicacion)
    const label = descripcionUbicacion(u) || (u.Laboratorio_Aula ? 'Lab ' + u.Laboratorio_Aula : '');
    return `<div class="autocomplete-item" onclick="seleccionarUbicacionMatLote('${u.ID_Ubicacion}','${label.replace(/'/g,"\\'")}')">
    <div><div class="autocomplete-item-name">${u.ID_Ubicacion}</div><div class="autocomplete-item-meta">${_esc(label)}</div></div>
  </div>`;
  }).join('');
  list.classList.add('open');
}

function seleccionarUbicacionMat(id, label) { seleccionarUbicacionMatLote(id, label); }

function clearUbicacionMat() {
  document.getElementById('mat-ubicacion').value = '';
  document.getElementById('mat-ubicacion-search').value = '';
  document.getElementById('mat-ubicacion-selected').style.display = 'none';
}

document.addEventListener('click', e => {
  if (!e.target.closest('.search-material-wrap') &&
      !e.target.closest('#mat-lotes-container') &&
      !e.target.closest('#responsable-field-wrap')) {
    document.querySelectorAll('.autocomplete-list').forEach(l => l.classList.remove('open'));
  }
});

// ============================================================
// GESTIÓN DE LOTES POR UBICACIÓN EN EL MODAL
// ============================================================
let _lotesTemp = [];
let _loteEditandoIdx = null;

/**
 * Unidades sugeridas para un bote: primero las que declara el propio material
 * (su Unidad y sus Unidades_Extra), después todas las que ya se usan en el resto
 * del catálogo y en otros botes.
 *
 * Antes esto era un <select> cerrado para que no aparecieran variantes tipo
 * "gotero"/"goteros" que luego no casan con nada. El problema es que dejaba fuera
 * cualquier unidad nueva: para alicuotar en "turulos" había que ir antes a
 * "Unidades adicionales" del material. Ahora es un combo (input + datalist): las
 * conocidas están a un toque —que es lo que de verdad evita la deriva— pero se
 * puede escribir cualquier cosa.
 */
function _unidadesSugeridas(unidadBase, unidadesExtra) {
  const delMaterial = [unidadBase, ...(unidadesExtra || [])].filter(Boolean);
  const delCatalogo = DATA.material.flatMap(m =>
    [m.Unidad, ...String(m.Unidades_Extra || '').split(',')].map(u => (u || '').trim()));
  const deLotes = DATA.materialUbicaciones.map(l => (l.Unidad_Lote || '').trim());
  return [...new Set([...delMaterial, ...delCatalogo, ...deLotes].map(unidadValida).filter(Boolean))];
}

function renderLotesModal() {
  const container = document.getElementById('mat-lotes-container');
  if (!container) return;
  if (!_lotesTemp.length) {
    container.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:8px 0">Sin ubicaciones asignadas. Usa el campo de abajo para añadir.</div>`;
    return;
  }
  // Unidad por lote: combo con sugerencias, ver _unidadesSugeridas(). Se muestra
  // siempre, también cuando el material declara una sola unidad — si no, no habría
  // forma de estrenar una unidad nueva (p. ej. alicuotar cajas en "turulos").
  const unidadBase = v('mat-unidad');
  const unidadesExtra = v('mat-unidades-extra').split(',').map(u => u.trim()).filter(Boolean);
  const opcionesUnidad = _unidadesSugeridas(unidadBase, unidadesExtra);
  const datalistUnidades = `<datalist id="lotes-unidades-list">${
    opcionesUnidad.map(u => `<option value="${_escAttr(u)}"></option>`).join('')}</datalist>`;
  container.innerHTML = datalistUnidades + _lotesTemp.map((l, i) => {
    const nombre   = getNombreUbicacion(l.ID_Ubicacion);
    const gestionOn = l.Gestion_Auto !== false && l.Gestion_Auto !== 'false';
    const checkId   = `lote-auto-${i}`;
    const camposId  = `lote-campos-${i}`;
    // Linaje madre/hija: se calcula dentro de los propios lotes que se están editando
    const esMadre   = l._loteId && _lotesTemp.some(o => o.ID_Lote_Padre === l._loteId);
    const lotePadre = l.ID_Lote_Padre ? _lotesTemp.find(o => o._loteId === l.ID_Lote_Padre) : null;
    const etiqueta  = lotePadre
      ? `<span title="Subdividido de: ${getNombreUbicacion(lotePadre.ID_Ubicacion)}" style="margin-right:4px">↳🧪</span>`
      : (esMadre ? `<span title="Bote madre — tiene subdivisiones" style="margin-right:4px">🫙</span>` : '');
    // Si el valor ya guardado no está entre las opciones declaradas (dato
    // suelto de antes de tener este selector), se añade igualmente como
    // opción para no cambiarlo en silencio al reabrir el material.
    const valorActual = (l.Unidad_Lote || '').trim();
    const selectorUnidad = `<label style="font-size:12px;color:var(--text-muted)">Unidad</label>
        <input list="lotes-unidades-list" style="width:160px" value="${_escAttr(valorActual)}"
          placeholder="${_escAttr(unidadBase ? '(la del material: ' + unidadBase + ')' : '(la del material)')}"
          onchange="_lotesTemp[${i}].Unidad_Lote=this.value.trim()"
          oninput="_lotesTemp[${i}].Unidad_Lote=this.value.trim()">`;
    return `<div class="lote-row" style="background:var(--surface2);border-radius:var(--radius-sm);margin-bottom:8px;overflow:hidden">
      <!-- Cabecera del lote -->
      <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;flex-wrap:wrap">
        <span style="flex:1;font-size:13px;font-weight:500;min-width:120px">${etiqueta}📍 ${nombre}</span>
        <label style="font-size:12px;color:var(--text-muted)">Stock actual</label>
        <input type="number" min="0" value="${l.Stock_Local||0}" style="width:70px"
          onchange="_lotesTemp[${i}].Stock_Local=this.value"
          oninput="_lotesTemp[${i}].Stock_Local=this.value">
        ${selectorUnidad}
        <!-- Checkbox gestión automática -->
        <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;margin-left:8px;white-space:nowrap">
          <input type="checkbox" id="${checkId}" ${gestionOn ? 'checked' : ''}
            onchange="_toggleLoteAuto(${i},this.checked)"
            style="width:14px;height:14px">
          Gestión automática
        </label>
        <!-- Checkbox estéril: exige entorno estéril para abrir/usar este bote -->
        <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;white-space:nowrap;color:var(--danger)">
          <input type="checkbox" ${l.Requiere_Esteril ? 'checked' : ''}
            onchange="_lotesTemp[${i}].Requiere_Esteril=this.checked"
            style="width:14px;height:14px">
          ☣️ Estéril
        </label>
        <button class="icon-btn" onclick="_eliminarLoteTemp(${i})"
          title="Quitar ubicación" style="color:var(--danger)">🗑</button>
      </div>
      <!-- Campos mín/ópt — visibles solo si gestión automática activa -->
      <div id="${camposId}" style="display:${gestionOn ? 'flex' : 'none'};align-items:center;gap:8px;padding:6px 12px 10px 32px;flex-wrap:wrap;border-top:1px solid var(--border)">
        <label style="font-size:11px;color:var(--text-muted)">Stock mínimo</label>
        <input type="number" min="0" value="${l.Stock_Minimo_Local||0}" style="width:70px"
          onchange="_lotesTemp[${i}].Stock_Minimo_Local=this.value"
          oninput="_lotesTemp[${i}].Stock_Minimo_Local=this.value">
        <label style="font-size:11px;color:var(--text-muted);margin-left:10px">Stock óptimo</label>
        <input type="number" min="0" value="${l.Stock_Optimo_Local||0}" style="width:70px"
          onchange="_lotesTemp[${i}].Stock_Optimo_Local=this.value"
          oninput="_lotesTemp[${i}].Stock_Optimo_Local=this.value">
      </div>
    </div>`;
  }).join('');
}

function _toggleLoteAuto(i, checked) {
  _lotesTemp[i].Gestion_Auto = checked;
  const camposEl = document.getElementById(`lote-campos-${i}`);
  if (camposEl) camposEl.style.display = checked ? 'flex' : 'none';
  // Limpiar mín/ópt si se desactiva
  if (!checked) {
    _lotesTemp[i].Stock_Minimo_Local = '0';
    _lotesTemp[i].Stock_Optimo_Local = '0';
  }
}

// Los lotes ya guardados (con _loteId) hay que borrarlos también en el
// servidor aquí mismo — si solo se quitaban del array local, guardarMaterial()
// nunca mandaba un DELETE (solo actualiza/crea los lotes presentes en
// _lotesTemp), así que el bote "eliminado" seguía en Material_Ubicaciones y
// reaparecía en la siguiente edición.
async function _eliminarLoteTemp(i) {
  const l = _lotesTemp[i];
  if (!l._loteId) { _lotesTemp.splice(i, 1); renderLotesModal(); return; }
  const stock = parseFloat(l.Stock_Local) || 0;
  const unidad = l.Unidad_Lote || v('mat-unidad') || '';
  const esMadre = _lotesTemp.some(o => o.ID_Lote_Padre === l._loteId);
  let msg = `¿Eliminar el bote de "${getNombreUbicacion(l.ID_Ubicacion)}"?`;
  if (stock > 0) msg += ` Tiene ${stock} ${unidad} registrado — se perderá del stock total.`;
  if (esMadre) msg += ' Tiene botes de uso subdivididos a partir de él; seguirán existiendo pero perderán la referencia a este bote madre.';
  if (!confirm(msg)) return;
  try {
    await callEdgeFunction('gestionar-material', { accion: 'eliminar_lote', lote_id: l._loteId });
    const idxGlobal = DATA.materialUbicaciones.findIndex(x => x.ID === l._loteId);
    if (idxGlobal !== -1) DATA.materialUbicaciones.splice(idxGlobal, 1);
    _lotesTemp.splice(i, 1);
    renderLotesModal();
  } catch(e) { showToast('Error al eliminar el bote', 'error'); console.error(e); }
}

function seleccionarUbicacionMatLote(id, label) {
  if (_lotesTemp.some(l => l.ID_Ubicacion === id)) {
    showToast('Esta ubicación ya está añadida', 'error');
    document.getElementById('mat-ubicacion-autocomplete').classList.remove('open');
    document.getElementById('mat-ubicacion-search').value = '';
    return;
  }
  _lotesTemp.push({ ID_Ubicacion: id, Stock_Local: '0', Stock_Minimo_Local: '0', Stock_Optimo_Local: '0', Gestion_Auto: true, _nuevo: true });
  document.getElementById('mat-ubicacion').value = id;
  document.getElementById('mat-ubicacion-search').value = '';
  document.getElementById('mat-ubicacion-autocomplete').classList.remove('open');
  renderLotesModal();
}

// ============================================================
// MODALES MATERIAL
// ============================================================
function openModalMaterial() {
  editingRow = null; _lotesTemp = [];
  _limpiarRecepcionPendiente();
  document.getElementById('modal-material-title').textContent = 'Nuevo material';
  const matIdField = document.getElementById('mat-id'); if (matIdField) matIdField.readOnly = false;
  ['mat-id','mat-nombre','mat-unidad','mat-unidades-extra','mat-ubicacion','mat-referencia','mat-observaciones','mat-ubicacion-search'].forEach(id => sv(id, ''));
  sv('mat-categoria', ''); sv('mat-stock', '0'); sv('mat-minimo', '0'); sv('mat-optimo', '0'); sv('mat-proveedor', '');
  const comunChkNuevo = document.getElementById('mat-comun'); if (comunChkNuevo) comunChkNuevo.checked = false;
  const reutChkNuevo = document.getElementById('mat-reutilizable'); if (reutChkNuevo) reutChkNuevo.checked = false;
  clearUbicacionMat();
  const sel = document.getElementById('mat-proveedor');
  if (sel) sel.innerHTML = '<option value="">Seleccionar...</option>' + DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">${p.Nombre_Proveedor}</option>`).join('');
  renderLotesModal();
  pintarCamposPropios('material', {});   // campos propios del centro (js/configuracion.js)
  const btnElimMat = document.getElementById('btn-eliminar-material');
  if (btnElimMat) btnElimMat.style.display = 'none';
  openModal('modal-material');
}

function openModalMaterialCatalogacion(nombreSugerido, unidadSugerida) {
  openModalMaterial();
  if (nombreSugerido) {
    const nombreLimpio = nombreSugerido.replace(/\s*\[.*?\]\s*$/, '').trim();
    sv('mat-nombre', nombreLimpio);
    autoIdMaterial(nombreLimpio);
  }
  if (unidadSugerida) sv('mat-unidad', unidadSugerida);
}

// Hay materiales guardados con la categoría corta ("Medio de cultivo") y otros
// con el texto entero de la opción ("Medio de cultivo — agares, …"). Con la
// corta el select se quedaba en blanco al editar y el guardado fallaba por
// "categoría obligatoria"; se busca la opción que empieza igual.
function _opcionCategoriaMaterial(cat) {
  const sel = document.getElementById('mat-categoria');
  if (!sel || !cat) return cat || '';
  const base = cat.split(' — ')[0].trim();
  const op = [...sel.options].find(o => o.value === cat)
          || [...sel.options].find(o => o.value.split(' — ')[0].trim() === base);
  return op ? op.value : cat;
}

function editMaterial(idx) {
  const m = DATA.material[idx];
  _limpiarRecepcionPendiente();
  editingRow = { sheet: 'Material', rowIndex: idx };
  _lotesTemp = getMatUbics(m.ID_Material).map((l, li) => ({
    ID_Ubicacion: l.ID_Ubicacion,
    Stock_Local: l.Stock_Local,
    Stock_Minimo_Local: l.Stock_Minimo_Local,
    Stock_Optimo_Local: l.Stock_Optimo_Local,
    Unidad_Lote: l.Unidad_Lote || '',
    ID_Lote_Padre: l.ID_Lote_Padre || '',
    Requiere_Esteril: !!l.Requiere_Esteril,
    _loteId: l.ID,
    Gestion_Auto: (parseFloat(l.Stock_Minimo_Local) > 0 || parseFloat(l.Stock_Optimo_Local) > 0),
    _nuevo: false,
    _loteIdx: DATA.materialUbicaciones.indexOf(l)
  }));
  // Si no tiene lotes pero sí Ubicacion legacy, pre-poblar para no perderla al añadir una segunda.
  // Se marca _esPrepoblado para NO crear el lote si el usuario no añade una segunda ubicación.
  if (_lotesTemp.length === 0 && m.Ubicacion) {
    _lotesTemp.push({
      ID_Ubicacion: m.Ubicacion,
      Stock_Local: m.Stock_Actual || '0',
      Stock_Minimo_Local: m.Stock_Minimo || '0',
      Stock_Optimo_Local: m.Stock_Optimo || '0',
      Gestion_Auto: m.Gestion_Automatica !== 'FALSE',
      _nuevo: true,
      _esPrepoblado: true
    });
  }
  document.getElementById('modal-material-title').textContent = 'Editar material';
  sv('mat-id', m.ID_Material); sv('mat-nombre', m.Nombre); sv('mat-categoria', _opcionCategoriaMaterial(m.Categoria));
  const matIdField = document.getElementById('mat-id'); if (matIdField) matIdField.readOnly = true;
  sv('mat-referencia', m.Referencia_Proveedor); sv('mat-unidad', m.Unidad); sv('mat-unidades-extra', m.Unidades_Extra);
  sv('mat-ubicacion', m.Ubicacion);
  sv('mat-stock', m.Stock_Actual); sv('mat-minimo', m.Stock_Minimo); sv('mat-optimo', m.Stock_Optimo);
  sv('mat-observaciones', m.Observaciones);
  pintarCamposPropios('material', m.Extra);   // campos propios del centro (js/configuracion.js)
  const comunChk = document.getElementById('mat-comun'); if (comunChk) comunChk.checked = m.Material_Comun === true;
  const reutChk = document.getElementById('mat-reutilizable'); if (reutChk) reutChk.checked = m.Reutilizable === true;
  if (m.Ubicacion) {
    document.getElementById('mat-ubicacion').value = m.Ubicacion;
  }
  clearUbicacionMat();
  sv('mat-ubicacion-search', '');
  const sel = document.getElementById('mat-proveedor');
  if (sel) {
    sel.innerHTML = '<option value="">Seleccionar...</option>' + DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => `<option value="${p.Nombre_Proveedor}">${p.Nombre_Proveedor}</option>`).join('');
    sel.value = m.Proveedor;
  }
  const gestionAutoChk = document.getElementById('mat-gestion-auto');
  if (gestionAutoChk) {
    const esAuto = m.Gestion_Automatica !== 'FALSE';
    gestionAutoChk.checked = esAuto;
    toggleGestionAutoStock(esAuto);
  }
  renderLotesModal();
  const btnElimEdit = document.getElementById('btn-eliminar-material');
  if (btnElimEdit) btnElimEdit.style.display = puedeHacer('eliminarItems') ? '' : 'none';
  openModal('modal-material');
}

async function eliminarMaterial() {
  const m = DATA.material[editingRow.rowIndex];
  if (!confirm(`¿Eliminar "${m.Nombre}" del inventario? Esta acción no se puede deshacer.`)) return;
  showLoading('Eliminando...');
  try {
    // Los lotes de Material_Ubicaciones caen en cascada (FK on delete cascade).
    await callEdgeFunction('gestionar-material', { accion: 'eliminar', id_material: m.ID_Material });
    DATA.materialUbicaciones = DATA.materialUbicaciones.filter(l => l.ID_Material !== m.ID_Material);
    DATA.material.splice(editingRow.rowIndex, 1);
    closeModal('modal-material');
    editingRow = null;
    renderMaterial(); renderDashboard(); updateBadges();
    showToast(`"${m.Nombre}" eliminado del inventario`, 'success');
  } catch(e) {
    showToast('Error al eliminar. Comprueba la consola.', 'error');
    console.error(e);
  }
  hideLoading();
}

// ============================================================
// ABRIR MODAL SOLICITUD CON MATERIAL PRE-CARGADO
// ============================================================
function openModalSolicitudMaterial(matId) {
  // Abrir modal de solicitud con el material ya fijado, sin mostrar el buscador
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) { openModalSolicitud(); return; }

  openModalSolicitud();
  setTimeout(() => {
    // Ocultar completamente ambas pestañas de fuente — el material ya está fijado
    const toggleSrc = document.getElementById('sol-source-toggle');
    if (toggleSrc) toggleSrc.style.display = 'none';
    const tipoGrp = document.getElementById('sol-tipo-group');
    if (tipoGrp) tipoGrp.style.display = 'none';
    const catGrp = document.getElementById('sol-catalogo-group');
    if (catGrp) catGrp.style.display = 'none';
    const nuevoGrp = document.getElementById('sol-nuevo-group');
    if (nuevoGrp) nuevoGrp.style.display = 'none';
    const unidadGrp = document.getElementById('sol-unidad-group');
    if (unidadGrp) unidadGrp.style.display = 'none';

    // Mostrar el material como seleccionado
    const hidden = document.getElementById('sol-material-id');
    if (hidden) hidden.value = matId;
    const sel = document.getElementById('sol-material-selected');
    if (sel) {
      sel.innerHTML = '<strong>' + mat.Nombre + '</strong> · Stock actual: ' + getStockTotal(mat) + ' ' + (mat.Unidad || '');
      sel.style.display = 'block';
    }
  }, 50);
}

// ============================================================
// MODALES CONSUMO / ENTRADA
// ============================================================
function openModalConsumo() {
  document.getElementById('consumo-material-id').value = '';
  document.getElementById('consumo-material-selected').style.display = 'none';
  document.getElementById('consumo-material-selected').textContent = '';
  document.getElementById('consumo-search').value = '';
  const grp = document.getElementById('consumo-search-group');
  if (grp) grp.style.display = '';
  // El gasto es el envase que se abre, entero (norma de Paloma, 2026-11-23): normalmente, 1.
  _prepararCantidadConsumo(null); sv('consumo-motivo', ''); sv('consumo-obs', '');
  const ubiGrp = document.getElementById('consumo-ubicacion-group');
  if (ubiGrp) ubiGrp.style.display = 'none';
  // Limpiar bote fijo (puede venir de openModalConsumoLote anterior)
  const fixedInput = document.getElementById('consumo-lote-fixed');
  if (fixedInput) fixedInput.value = '';
  openModal('modal-consumo');
}

function openModalConsumoMaterial(matId) {
  openModalConsumo();
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  document.getElementById('consumo-material-id').value = matId;
  const grp = document.getElementById('consumo-search-group');
  if (grp) grp.style.display = 'none';
  const stock = getStockTotal(mat);
  const sel = document.getElementById('consumo-material-selected');
  sel.textContent = mat.Nombre + ' · Stock actual: ' + stock + ' ' + (mat.Unidad || '');
  sel.style.display = 'block';
  _mostrarSelectorUbicConsumo(matId);
}

const MSG_GASTO_ALMACEN = 'La zona común es un almacén: desde allí no se apunta gasto. Lleva antes el envase a tu laboratorio (🔀 Trasladar) y apúntalo allí al abrirlo.';
const MSG_GASTO_REUTILIZABLE = 'Es material reutilizable: no se gasta, así que no se apunta consumo. Si se rompe o se pierde, avisa al profesorado.';

/** ¿Se cuenta por unidades sueltas («unidad/es», «ud/s»)? Entonces el gasto de un envase
 *  abierto son todas las unidades que traía, no «1». */
function _seCuentaPorUnidades(unidad) {
  return /^(unidad|ud\b|uds\b|ud\/)/i.test(String(unidad || '').trim());
}

/** Rótulo y valor de la cantidad según cómo se cuenta el material (2026-11-24). */
function _prepararCantidadConsumo(mat) {
  const porUnidades = _seCuentaPorUnidades(mat?.Unidad);
  const lab = document.getElementById('consumo-cantidad-label');
  const ayuda = document.getElementById('consumo-cantidad-ayuda');
  if (lab) lab.textContent = porUnidades ? 'Unidades del envase abierto *' : 'Envases abiertos *';
  if (ayuda) ayuda.textContent = porUnidades
    ? 'Este material se cuenta por unidades: apunta todas las que traía el envase que has abierto.'
    : 'Normalmente, 1. Lo que vas usando de un envase abierto no se apunta.';
  sv('consumo-cantidad', porUnidades ? '' : '1');
}

function openModalConsumoLote(loteId) {
  const lote = DATA.materialUbicaciones.find(l => l.ID === loteId);
  if (!lote) return;
  const matLote = DATA.material.find(m => m.ID_Material === lote.ID_Material);
  if (gastoBloqueadoEnAlmacen(matLote, lote.ID_Ubicacion)) { showToast(MSG_GASTO_ALMACEN, 'error'); return; }
  if (matLote?.Reutilizable) { showToast(MSG_GASTO_REUTILIZABLE, 'error'); return; }
  openModalConsumoMaterial(lote.ID_Material);
  // Guardar el LOTE fijo en un input hidden dedicado (no la ubicación: puede
  // haber más de un bote en la misma ubicación, p.ej. madre + alícuotas)
  let fixedInput = document.getElementById('consumo-lote-fixed');
  if (!fixedInput) {
    fixedInput = document.createElement('input');
    fixedInput.type = 'hidden';
    fixedInput.id = 'consumo-lote-fixed';
    document.getElementById('modal-consumo').appendChild(fixedInput);
  }
  fixedInput.value = loteId;
  // Ocultar el selector — el bote ya está fijado
  const ubiGrp = document.getElementById('consumo-ubicacion-group');
  if (ubiGrp) ubiGrp.style.display = 'none';
}

function _mostrarSelectorUbicConsumo(matId) {
  const ubiGrp = document.getElementById('consumo-ubicacion-group');
  if (!ubiGrp) return;
  // Vaciar lo que quedara de otro material: un material sin botes no rellena el select,
  // y guardarConsumo() leería de él un bote ajeno.
  const sel0 = document.getElementById('consumo-ubicacion-sel');
  if (sel0) sel0.innerHTML = '';
  const todos = getMatUbics(matId);
  const mat0 = DATA.material.find(m => m.ID_Material === matId);
  if (mat0?.Reutilizable) {
    showToast(MSG_GASTO_REUTILIZABLE, 'error');
    if (sel0) sel0.innerHTML = '<option value="">Reutilizable: no se apunta gasto</option>';
    ubiGrp.style.display = '';
    return;
  }
  _prepararCantidadConsumo(mat0);
  const noDisponible = (msg, opcion) => {
    showToast(msg, 'error');
    const sel = document.getElementById('consumo-ubicacion-sel');
    if (sel) sel.innerHTML = `<option value="">${opcion}</option>`;
    ubiGrp.style.display = '';
  };
  // Material sin botes (stock en la propia ficha) guardado en la zona común
  if (!todos.length && mat0 && gastoBloqueadoEnAlmacen(mat0, mat0.Ubicacion)) {
    noDisponible(MSG_GASTO_ALMACEN, 'Está en el almacén: trasládalo antes'); return;
  }
  // La zona común es un almacén: de allí no se apunta gasto, para ningún rol —
  // salvo el material común del departamento, que otros ciclos gastan desde allí.
  let lotes = todos.filter(l => !gastoBloqueadoEnAlmacen(mat0, l.ID_Ubicacion));
  // Alumno: además, solo los de sus laboratorios
  if (getUserRole() === 'Alumno') {
    const permitidas = getUbicacionesAlumno();
    lotes = lotes.filter(l => permitidas.includes(l.ID_Ubicacion));
  }
  if (todos.length && !lotes.length) {
    if (todos.some(l => esZonaComun(l.ID_Ubicacion))) {
      noDisponible('Este material solo está en el almacén (zona común): desde allí no se apunta gasto. Lleva antes el envase a tu laboratorio (🔀 Trasladar) y apúntalo allí al abrirlo.', 'Solo está en el almacén: trasládalo antes');
    } else {
      noDisponible('Este material no está disponible en tus ubicaciones asignadas', 'No disponible en tus ubicaciones');
    }
    return;
  }

  if (lotes.length <= 1) {
    // Pre-seleccionar silenciosamente si hay exactamente 1 lote
    const sel = document.getElementById('consumo-ubicacion-sel');
    if (sel && lotes.length === 1) {
      sel.innerHTML = `<option value="${lotes[0].ID}">${getNombreUbicacion(lotes[0].ID_Ubicacion)}</option>`;
    }
    ubiGrp.style.display = 'none';
    return;
  }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const sel = document.getElementById('consumo-ubicacion-sel');
  if (sel) {
    sel.innerHTML = lotes.map(l => {
      const s = parseFloat(l.Stock_Local) || 0;
      const u = l.Unidad_Lote || mat?.Unidad || '';
      const aviso = l.Requiere_Esteril ? '☣️ ESTÉRIL — ' : '';
      return `<option value="${l.ID}">${aviso}${getNombreUbicacion(l.ID_Ubicacion)} (stock: ${s} ${u})</option>`;
    }).join('');
  }
  ubiGrp.style.display = '';
}

function openModalEntrada() {
  document.getElementById('entrada-material-id').value = '';
  document.getElementById('entrada-material-selected').style.display = 'none';
  document.getElementById('entrada-material-selected').textContent = '';
  document.getElementById('entrada-search').value = '';
  sv('entrada-cantidad', ''); sv('entrada-obs', '');
  const ubiGrp = document.getElementById('entrada-ubicacion-group');
  if (ubiGrp) ubiGrp.style.display = 'none';
  // Limpiar bote fijo (puede venir de openModalEntradaLote anterior)
  const fixedInput = document.getElementById('entrada-lote-fixed');
  if (fixedInput) fixedInput.value = '';
  openModal('modal-entrada');
}

function openModalEntradaMaterial(matId) {
  openModalEntrada();
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  document.getElementById('entrada-material-id').value = matId;
  const sel = document.getElementById('entrada-material-selected');
  sel.textContent = mat.Nombre;
  sel.style.display = 'block';
  _mostrarSelectorUbicEntrada(matId);
}

function openModalEntradaLote(loteId) {
  const lote = DATA.materialUbicaciones.find(l => l.ID === loteId);
  if (!lote) return;
  openModalEntradaMaterial(lote.ID_Material);
  // Bote fijo (no ubicación: puede haber más de un bote en la misma ubicación)
  let fixedInput = document.getElementById('entrada-lote-fixed');
  if (!fixedInput) {
    fixedInput = document.createElement('input');
    fixedInput.type = 'hidden';
    fixedInput.id = 'entrada-lote-fixed';
    document.getElementById('modal-entrada').appendChild(fixedInput);
  }
  fixedInput.value = loteId;
  const ubiGrp = document.getElementById('entrada-ubicacion-group');
  if (ubiGrp) ubiGrp.style.display = 'none';
}

function _mostrarSelectorUbicEntrada(matId) {
  const ubiGrp = document.getElementById('entrada-ubicacion-group');
  if (!ubiGrp) return;
  const lotes = getMatUbics(matId);
  if (lotes.length <= 1) {
    const sel = document.getElementById('entrada-ubicacion-sel');
    if (sel && lotes.length === 1) {
      sel.innerHTML = `<option value="${lotes[0].ID}">${getNombreUbicacion(lotes[0].ID_Ubicacion)}</option>`;
    }
    ubiGrp.style.display = 'none';
    return;
  }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const sel = document.getElementById('entrada-ubicacion-sel');
  if (sel) {
    sel.innerHTML = lotes.map(l => {
      const s = parseFloat(l.Stock_Local) || 0;
      const u = l.Unidad_Lote || mat?.Unidad || '';
      const aviso = l.Requiere_Esteril ? '☣️ ESTÉRIL — ' : '';
      return `<option value="${l.ID}">${aviso}${getNombreUbicacion(l.ID_Ubicacion)} (stock: ${s} ${u})</option>`;
    }).join('');
  }
  ubiGrp.style.display = '';
}

// ============================================================
// GUARDAR MATERIAL (con lotes)
// ============================================================
function autoIdMaterial(nombre) {
  const idField = document.getElementById('mat-id'); if (!idField) return;
  // Al editar, el ID no cambia aunque se cambie el nombre: si se regenerase
  // (PIP-01 → PIP-02), "actualizar" buscaría un material que no existe.
  if (idField.readOnly || (editingRow && editingRow.sheet === 'Material')) return;
  const currentVal = idField.value;
  const autoPattern = /^[A-Z]{2,3}-\d{2,}$/;
  if (currentVal && !autoPattern.test(currentVal)) return;
  idField.value = generarIdMaterial(nombre);
}

function generarIdMaterial(nombre) {
  if (!nombre) return '';
  const stopWords = ['de','del','la','las','los','el','en','y','a','con','para','por'];
  const palabras = nombre.split(/\s+/).filter(p => p.length > 1 && !stopWords.includes(p.toLowerCase()));
  let prefix = '';
  if (palabras.length >= 2)       prefix = (palabras[0].slice(0, 2) + palabras[1].slice(0, 1)).toUpperCase();
  else if (palabras.length === 1) prefix = palabras[0].slice(0, 3).toUpperCase();
  else                            prefix = nombre.slice(0, 3).toUpperCase();
  const existing = DATA.material.map(m => m.ID_Material).filter(id => id.startsWith(prefix + '-')).map(id => parseInt(id.split('-')[1]) || 0);
  const nextNum  = existing.length > 0 ? Math.max(...existing) + 1 : 1;
  return prefix + '-' + String(nextNum).padStart(2, '0');
}

async function guardarMaterial() {
  const nombre = v('mat-nombre'), cat = v('mat-categoria'), unidad = v('mat-unidad');
  if (!nombre || !cat || !unidad) { showToast('Nombre, categoría y unidad son obligatorios', 'error'); return; }
  if (!unidadValida(unidad) || _lotesTemp.some(l => (l.Unidad_Lote || '').trim() && !unidadValida(l.Unidad_Lote))) {
    showToast(MSG_UNIDAD_NUMERICA, 'error'); return;
  }
  const id = (editingRow && editingRow.sheet === 'Material')
    ? (DATA.material[editingRow.rowIndex]?.ID_Material || v('mat-id'))
    : generarIdMaterial(nombre);
  const gestionAuto = document.getElementById('mat-gestion-auto') ? document.getElementById('mat-gestion-auto').checked : true;

  const stockGlobal = _lotesTemp.length
    ? String(_lotesTemp.reduce((s, l) => s + (parseFloat(l.Stock_Local) || 0), 0))
    : (v('mat-stock') || '0');
  const minStock = _lotesTemp.length
    ? String(_lotesTemp.reduce((s, l) => s + (parseFloat(l.Stock_Minimo_Local) || 0), 0))
    : (gestionAuto ? (v('mat-minimo') || '0') : '0');
  const optStock = _lotesTemp.length
    ? String(_lotesTemp.reduce((s, l) => s + (parseFloat(l.Stock_Optimo_Local) || 0), 0))
    : (gestionAuto ? (v('mat-optimo') || '0') : '0');

  const ubicPrincipal = _lotesTemp.length ? _lotesTemp[0].ID_Ubicacion : v('mat-ubicacion');

  const lotesBody = _lotesTemp
    .filter(l => !(l._esPrepoblado && !_lotesTemp.some(x => x._nuevo && !x._esPrepoblado)))
    .map(l => ({
      id: l._nuevo ? undefined : l._loteId,
      id_ubicacion: l.ID_Ubicacion, stock_local: l.Stock_Local,
      stock_minimo_local: l.Stock_Minimo_Local, stock_optimo_local: l.Stock_Optimo_Local,
      unidad_lote: (l.Unidad_Lote || '').trim(),
      requiere_esteril: !!l.Requiere_Esteril,
    }));

  showLoading('Guardando...');
  try {
    const esEdicion = editingRow && editingRow.sheet === 'Material';
    if (!esEdicion && DATA.material.find(m => m.ID_Material === id)) { showToast('Ese ID ya existe', 'error'); hideLoading(); return; }

    const { material, lotes } = await callEdgeFunction('gestionar-material', {
      accion: esEdicion ? 'actualizar' : 'crear', id_material: id, nombre, categoria: cat,
      referencia_proveedor: v('mat-referencia'), proveedor: v('mat-proveedor'), unidad, unidades_extra: v('mat-unidades-extra'), ubicacion: ubicPrincipal,
      stock_actual: stockGlobal, stock_minimo: minStock, stock_optimo: optStock,
      observaciones: v('mat-observaciones'), gestion_automatica: gestionAuto, lotes: lotesBody,
      material_comun: !!document.getElementById('mat-comun')?.checked,
      reutilizable: !!document.getElementById('mat-reutilizable')?.checked,
      extra: leerCamposPropios('material', esEdicion ? DATA.material[editingRow.rowIndex]?.Extra : {}),
    });

    if (esEdicion) DATA.material[editingRow.rowIndex] = _materialSbToObj(material);
    else DATA.material.push(_materialSbToObj(material));
    for (const l of lotes) {
      const idx = DATA.materialUbicaciones.findIndex(x => x.ID === l.id);
      if (idx !== -1) DATA.materialUbicaciones[idx] = _materialUbicacionSbToObj(l);
      else DATA.materialUbicaciones.push(_materialUbicacionSbToObj(l));
    }

    showToast(editingRow ? 'Material actualizado' : 'Material guardado', 'success');
    const aviso = document.getElementById('aviso-recepcion-pendiente');
    if (aviso) aviso.remove();
    closeModal('modal-material'); editingRow = null; _lotesTemp = [];

    if (_pendingRecepcion) {
      // Se recibe contra el material que se acaba de guardar, no contra el
      // nombre de la línea: al catalogarlo se le puede haber corregido el
      // nombre (se pidió un tamaño que no existe) y entonces no coincidiría.
      const pend = _pendingRecepcion;
      _pendingRecepcion = null;
      await _recepcionTrasCatalogar(pend, material.id_material);
    } else {
      renderAll();
    }
  } catch(e) { showToast(e.message || 'Error guardando', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// GUARDAR CONSUMO / ENTRADA
// ============================================================
// Mete en DATA lo que devuelve `consumo` de gestionar-material (material, bote y movimiento).
function _aplicarConsumoLocal(res) {
  if (res?.material) {
    const obj = _materialSbToObj(res.material);
    const i = DATA.material.findIndex(m => m.ID_Material === obj.ID_Material);
    if (i !== -1) DATA.material[i] = obj; else DATA.material.push(obj);
  }
  if (res?.lote) {
    const obj = _materialUbicacionSbToObj(res.lote);
    const i = DATA.materialUbicaciones.findIndex(l => l.ID === obj.ID);
    if (i !== -1) DATA.materialUbicaciones[i] = obj; else DATA.materialUbicaciones.push(obj);
  }
  if (res?.movimiento) DATA.movimientos.push(_movimientoSbToObj(res.movimiento));
}

async function guardarConsumo() {
  const matId   = document.getElementById('consumo-material-id').value;
  const cantStr = v('consumo-cantidad');
  if (!matId)  { showToast('Selecciona un material', 'error'); return; }
  if (!cantStr || parseFloat(cantStr) <= 0) { showToast('Introduce una cantidad válida', 'error'); return; }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) { showToast('Material no encontrado', 'error'); return; }
  const cantidad = parseFloat(cantStr);
  const lotes    = getMatUbics(matId);
  // Primero: bote fijo (viene de openModalConsumoLote). Si no, el del selector. Ambos son ID de lote, no de ubicación.
  const loteFijo = document.getElementById('consumo-lote-fixed')?.value || '';
  const loteSel  = loteFijo || document.getElementById('consumo-ubicacion-sel')?.value || '';
  const loteElegido = loteSel ? DATA.materialUbicaciones.find(l => l.ID === loteSel) : null;

  if (mat.Reutilizable) { showToast(MSG_GASTO_REUTILIZABLE, 'error'); return; }
  // La zona común es un almacén: de allí no se apunta gasto, salvo material común (lo comprueba también el servidor)
  if ((loteElegido && gastoBloqueadoEnAlmacen(mat, loteElegido.ID_Ubicacion)) || (!lotes.length && gastoBloqueadoEnAlmacen(mat, mat.Ubicacion))) {
    showToast(MSG_GASTO_ALMACEN, 'error'); return;
  }
  if (lotes.length > 0 && !loteElegido) { showToast('Elige de dónde has cogido el envase', 'error'); return; }

  // Alumno: validar que la ubicación del bote elegido sea de las permitidas
  if (getUserRole() === 'Alumno') {
    const permitidas = getUbicacionesAlumno();
    if (lotes.length > 0 && !loteElegido) {
      showToast('Selecciona una ubicación', 'error'); return;
    }
    if (loteElegido && !permitidas.includes(loteElegido.ID_Ubicacion)) {
      showToast('No tienes permiso para consumir de esa ubicación', 'error'); return;
    }
  }

  showLoading('Registrando...');
  try {
    const res = await callEdgeFunction('gestionar-material', {
      accion: 'consumo', id_material: matId, cantidad, lote_id: loteElegido?.ID || undefined,
      motivo: v('consumo-motivo') || 'Consumo', observaciones: v('consumo-obs'), usuario: currentUser?.name || 'Usuario',
    });
    // Solo cambian el material, su bote y un movimiento: se actualizan esas filas en vez de
    // recargar las ~40 tablas de la app con loadAllData(), que era casi toda la espera.
    _aplicarConsumoLocal(res);
    const matFinal = DATA.material.find(m => m.ID_Material === matId);
    showToast(`Gasto apuntado. Stock: ${getStockTotal(matFinal)} ${matFinal?.Unidad || ''}`, 'success');
    closeModal('modal-consumo'); renderAll();
  } catch(e) { showToast(e.message || 'Error registrando consumo', 'error'); console.error(e); }
  hideLoading();
}

async function guardarEntrada() {
  const matId   = document.getElementById('entrada-material-id').value;
  const cantStr = v('entrada-cantidad');
  if (!matId)  { showToast('Selecciona un material', 'error'); return; }
  if (!cantStr || parseFloat(cantStr) <= 0) { showToast('Introduce una cantidad válida', 'error'); return; }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) { showToast('Material no encontrado', 'error'); return; }
  const cantidad = parseFloat(cantStr);
  // Bote fijo (viene de openModalEntradaLote). Si no, el del selector. Ambos son ID de lote, no de ubicación.
  const loteFijo = document.getElementById('entrada-lote-fixed')?.value || '';
  const loteSel  = loteFijo || document.getElementById('entrada-ubicacion-sel')?.value || '';

  showLoading('Registrando...');
  try {
    await callEdgeFunction('gestionar-material', {
      accion: 'entrada', id_material: matId, cantidad, lote_id: loteSel || undefined,
      motivo: v('entrada-motivo'), observaciones: v('entrada-obs'), usuario: currentUser?.name || 'Usuario',
    });
    await loadAllData();
    const matFinal = DATA.material.find(m => m.ID_Material === matId);
    showToast(`Entrada registrada. Stock: ${getStockTotal(matFinal)} ${matFinal?.Unidad || ''}`, 'success');
    closeModal('modal-entrada'); renderAll();
  } catch(e) { showToast('Error registrando entrada', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// GESTIÓN AUTOMÁTICA DE STOCK
// ============================================================
// toggleGestionAutoStock eliminado — gestión por lote

// ============================================================
// TRANSFERENCIA DESDE ARMARIO — modal NFC
// ============================================================
function openModalTransferenciaArmario(ubicacionId) {
  const ubi = DATA.ubicaciones.find(u => u.ID_Ubicacion === ubicacionId);
  if (!ubi) { showToast(`Armario "${ubicacionId}" no encontrado en la base de datos`, 'error'); return; }
  // Solo se saca material de la zona común o de los laboratorios propios (puedoSacarDe).
  if (!puedoSacarDe(ubicacionId)) {
    showToast('Este armario es de otro laboratorio: de aquí no puedes llevarte material. Si lo necesitas, pídeselo a Gestión.', 'error');
    return;
  }
  sv('nfc-transfer-origen-id', ubicacionId);
  document.getElementById('nfc-transfer-nombre-ubi').textContent = getNombreUbicacion(ubicacionId);
  const itemsLote = DATA.materialUbicaciones
    .filter(l => l.ID_Ubicacion === ubicacionId && (parseFloat(l.Stock_Local) || 0) > 0)
    .map(l => {
      const mat = DATA.material.find(m => m.ID_Material === l.ID_Material);
      return mat ? { mat, stockOrigen: parseFloat(l.Stock_Local) || 0, isLote: true } : null;
    }).filter(Boolean);
  const idsConLote = new Set(itemsLote.map(i => i.mat.ID_Material));
  const itemsSingle = DATA.material
    .filter(m => m.Ubicacion === ubicacionId && !idsConLote.has(m.ID_Material) &&
      getMatUbics(m.ID_Material).length === 0 && (parseFloat(m.Stock_Actual) || 0) > 0)
    .map(m => ({ mat: m, stockOrigen: parseFloat(m.Stock_Actual) || 0, isLote: false }));
  const todos = [...itemsLote, ...itemsSingle];
  const container = document.getElementById('nfc-transfer-items');
  if (!todos.length) {
    container.innerHTML = `<div style="text-align:center;padding:28px 16px;color:var(--text-muted);font-size:13px">
      🈳 Este armario no tiene material con stock disponible en este momento.</div>`;
  } else {
    container.innerHTML = todos.map(({ mat, stockOrigen, isLote }) => `
      <div class="nfc-item-row"
           data-mat-id="${mat.ID_Material}" data-is-lote="${isLote}" data-stock-origen="${stockOrigen}"
           style="display:flex;align-items:center;gap:12px;padding:11px 14px;border-bottom:1px solid var(--border);flex-wrap:wrap">
        <div style="flex:1;min-width:130px">
          <div style="font-size:13px;font-weight:500;line-height:1.3">${mat.Nombre}</div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:3px">
            <span class="badge badge-gray" style="font-size:10px">${(mat.Categoria || '—').split(' — ')[0]}</span>&nbsp;
            Disponible: <strong>${stockOrigen}</strong> ${mat.Unidad || ''}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
          <div class="stepper">
            <button type="button" aria-label="Uno menos" disabled onclick="_pasoCant(this,-1)">−</button>
            <input type="number" class="nfc-item-cant" inputmode="numeric"
                   min="0" max="${stockOrigen}" step="1" value="0"
                   oninput="_validarCantNfc(this,${stockOrigen}); _actualizarSugerenciasNfc()">
            <button type="button" aria-label="Uno más" onclick="_pasoCant(this,1)">+</button>
          </div>
          <span style="font-size:12px;color:var(--text-muted);min-width:32px">${mat.Unidad || ''}</span>
        </div>
      </div>`).join('');
  }
  _rellenarDestinoUbic('nfc-transfer-destino', ubicacionId, undefined, []);
  openModal('modal-nfc-transfer');
}

/**
 * Destino de un traslado en dos pasos: primero el laboratorio (`<id>-lab`) y,
 * dentro, el armario/cajón/estante agrupado por zona (`<id>`). Con decenas de
 * ubicaciones por laboratorio, una lista plana de IDs es inmanejable.
 * Sin `lab`, arranca en el laboratorio del origen (lo más habitual).
 */
// Materiales que se están trasladando, por select de destino — para sugerir los
// sitios donde ya tienen bote. Se guarda aparte porque el onchange del select de
// laboratorio vuelve a llamar a _rellenarDestinoUbic solo con (id, origen, lab).
const _destinoMatIds = {};

/** ¿Se puede llevar a `u` lo que sale de `idOrigen`? Nunca al mismo sitio, y lo que
 *  sale de la zona común va a un laboratorio, no a otro hueco de la zona común. */
function _destinoValido(u, idOrigen) {
  if (!u || u.Activa === 'FALSE' || u.ID_Ubicacion === idOrigen) return false;
  return !(esZonaComun(idOrigen) && esZonaComun(u.ID_Ubicacion));
}

/** Sitios a los que se puede llevar (ver _destinoValido) donde ya hay bote de alguno de `matIds` → Map(idUbic → [nombres]). */
function _ubicsConMaterial(matIds, idOrigen) {
  const res = new Map();
  const add = (idUbic, matId) => {
    if (!idUbic) return;
    const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idUbic);
    if (!_destinoValido(u, idOrigen)) return;
    const nombre = DATA.material.find(m => m.ID_Material === matId)?.Nombre || matId;
    if (!res.has(idUbic)) res.set(idUbic, []);
    if (!res.get(idUbic).includes(nombre)) res.get(idUbic).push(nombre);
  };
  (matIds || []).forEach(matId => {
    const lotes = getMatUbics(matId);
    if (lotes.length) lotes.forEach(l => add(l.ID_Ubicacion, matId));
    else add(DATA.material.find(m => m.ID_Material === matId)?.Ubicacion, matId);  // legacy
  });
  return res;
}

function _rellenarDestinoUbic(idSelect, idOrigen, lab, matIds) {
  if (matIds !== undefined) _destinoMatIds[idSelect] = matIds;
  if (lab === undefined) _destinoManual[idSelect] = false;
  const selLab  = document.getElementById(idSelect + '-lab');
  const selDest = document.getElementById(idSelect);
  const activas = DATA.ubicaciones.filter(u => _destinoValido(u, idOrigen));
  const labDe   = u => u.Laboratorio_Aula || 'Otros';
  const labs    = [...new Set(activas.map(labDe))].sort();
  if (lab === undefined) {
    const uOrigen = DATA.ubicaciones.find(u => u.ID_Ubicacion === idOrigen);
    lab = uOrigen && labs.includes(labDe(uOrigen)) ? labDe(uOrigen) : '';
  }
  selLab.innerHTML = '<option value="">Laboratorio…</option>' +
    labs.map(l => `<option value="${_escAttr(l)}" ${l === lab ? 'selected' : ''}>${_esc(l)}</option>`).join('');

  const yaHay  = _ubicsConMaterial(_destinoMatIds[idSelect], idOrigen);
  // En "★ Ya hay de este material" no hay optgroup de zona: el texto va entero.
  const opt    = (u, conZona) => `<option value="${_escAttr(u.ID_Ubicacion)}">${_esc(conZona ? getNombreUbicacion(u.ID_Ubicacion) : nombreHuecoUbicacion(u))}</option>`;
  const porId  = (a, b) => a.ID_Ubicacion.localeCompare(b.ID_Ubicacion, 'es', { numeric: true });
  const ubics  = activas.filter(u => labDe(u) === lab);
  const conMat = ubics.filter(u => yaHay.has(u.ID_Ubicacion)).sort(porId);
  const resto  = ubics.filter(u => !yaHay.has(u.ID_Ubicacion));
  const zonas  = ordenarZonas(lab, new Set(resto.map(u => zonaUbicacion(u) || 'Sin zona')));
  selDest.disabled = !lab;
  selDest.innerHTML = `<option value="">${lab ? 'Sitio…' : '← Elige laboratorio'}</option>` +
    (conMat.length ? `<optgroup label="★ Ya hay de este material">${conMat.map(u => opt(u, true)).join('')}</optgroup>` : '') +
    zonas.map(z => `<optgroup label="${_escAttr(z)}">` +
      resto.filter(u => (zonaUbicacion(u) || 'Sin zona') === z).sort(porId).map(u => opt(u)).join('') + '</optgroup>').join('');

  _pintarSugerencias(idSelect, idOrigen);
}

// Si hay sitios con ese material, son lo principal: botones grandes, y los
// desplegables quedan plegados tras «Otro sitio…» (lo que el usuario abrió se recuerda
// hasta que se vuelve a abrir el modal).
const _destinoManual = {};

function _pintarSugerencias(idSelect, idOrigen) {
  const cont   = document.getElementById(idSelect + '-sugerencias');
  const manual = document.getElementById(idSelect + '-manual');
  if (!cont) return;
  const labDe  = u => u.Laboratorio_Aula || 'Otros';
  const porId  = (a, b) => a.ID_Ubicacion.localeCompare(b.ID_Ubicacion, 'es', { numeric: true });
  const yaHay  = _ubicsConMaterial(_destinoMatIds[idSelect], idOrigen);
  const varios = (_destinoMatIds[idSelect] || []).length > 1;
  const elegido = v(idSelect);
  const chips = [...yaHay.entries()]
    .map(([id, nombres]) => ({ u: DATA.ubicaciones.find(x => x.ID_Ubicacion === id), nombres }))
    .sort((a, b) => labDe(a.u).localeCompare(labDe(b.u), 'es', { numeric: true }) || porId(a.u, b.u));
  const verManual = !chips.length || _destinoManual[idSelect];
  if (manual) manual.style.display = verManual ? 'grid' : 'none';
  cont.style.display = chips.length ? '' : 'none';
  if (!chips.length) { cont.innerHTML = ''; return; }
  cont.innerHTML = `<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">📍 Donde ya hay — toca para elegirlo</div>
    <div style="display:flex;flex-direction:column;gap:6px">${chips.map(({ u, nombres }) => {
      const sel = u.ID_Ubicacion === elegido;
      return `<button type="button" class="btn btn-secondary"
              style="width:100%;justify-content:flex-start;text-align:left;line-height:1.3;padding:10px 12px;font-size:14px;${sel ? 'border:2px solid var(--accent);background:var(--accent-light);color:var(--accent)' : ''}"
              title="${_escAttr(nombres.join(', '))}"
              data-origen="${_escAttr(idOrigen)}" data-ubic="${_escAttr(u.ID_Ubicacion)}"
              onclick="_elegirDestinoSugerido('${idSelect}', this.dataset.origen, this.dataset.ubic)">
        <span>${sel ? '✓ ' : ''}<strong>${_esc(u.ID_Ubicacion)}</strong> – ${_esc(descripcionUbicacion(u) || labDe(u))}
        ${varios ? `<span style="display:block;font-size:11px;color:var(--text-muted);font-weight:400">${_esc(nombres.join(', '))}</span>` : ''}</span>
      </button>`; }).join('')}</div>
    ${verManual
      ? `<div style="font-size:11px;color:var(--text-muted);margin-top:10px">O elige otro sitio — si ahí aún no había, se crea el bote con lo que lleves:</div>`
      : `<button type="button" data-origen="${_escAttr(idOrigen)}"
              onclick="_destinoManual['${idSelect}']=true; _pintarSugerencias('${idSelect}', this.dataset.origen)"
              style="background:none;border:none;padding:8px 0 0;font-size:12px;color:var(--text-muted);text-decoration:underline;cursor:pointer">
          ➕ Otro sitio (donde aún no hay)</button>`}`;
}

function _elegirDestinoSugerido(idSelect, idOrigen, idUbic) {
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idUbic);
  if (!u) return;
  _destinoManual[idSelect] = false;
  if (idSelect === 'traslado-destino') _marcarDestinoMadre(false);
  _rellenarDestinoUbic(idSelect, idOrigen, u.Laboratorio_Aula || 'Otros');
  sv(idSelect, idUbic);
  _pintarSugerencias(idSelect, idOrigen);
}

/** Traslado masivo: sugerir solo los sitios de lo que de verdad se lleva (cantidad > 0). */
function _actualizarSugerenciasNfc() {
  const matIds = [...document.querySelectorAll('#nfc-transfer-items .nfc-item-row')]
    .filter(r => (parseFloat(r.querySelector('.nfc-item-cant').value) || 0) > 0)
    .map(r => r.dataset.matId);
  const elegido = v('nfc-transfer-destino');
  _rellenarDestinoUbic('nfc-transfer-destino', v('nfc-transfer-origen-id'), v('nfc-transfer-destino-lab'), matIds);
  if (elegido) { sv('nfc-transfer-destino', elegido); _pintarSugerencias('nfc-transfer-destino', v('nfc-transfer-origen-id')); }
}

function _validarCantNfc(input, max) {
  const val = parseFloat(input.value);
  if (isNaN(val) || val < 0) input.value = 0;
  else if (val > max) input.value = max;
  _estadoStepper(input);
}

/** Botones − / + de un `.stepper`: suben o bajan 1 sin salirse de min/max del input. */
function _pasoCant(btn, delta) {
  const input = btn.parentElement.querySelector('input');
  const min = parseFloat(input.min) || 0, max = parseFloat(input.max);
  let val = (parseFloat(input.value) || 0) + delta;
  if (val < min) val = min;
  if (!isNaN(max) && val > max) val = max;
  input.value = val;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  _estadoStepper(input);
}

function _estadoStepper(input) {
  const [menos, mas] = input.parentElement.querySelectorAll('button');
  if (!menos || !mas) return;
  const val = parseFloat(input.value) || 0, max = parseFloat(input.max);
  menos.disabled = val <= (parseFloat(input.min) || 0);
  mas.disabled = !isNaN(max) && val >= max;
}

async function confirmarTransferenciaArmario() {
  const destino = v('nfc-transfer-destino');
  if (!destino) { showToast('Selecciona el destino', 'error'); return; }
  const origen = document.getElementById('nfc-transfer-origen-id').value;
  if (!_destinoValido(DATA.ubicaciones.find(u => u.ID_Ubicacion === destino), origen)) {
    showToast('Desde la zona común solo se puede llevar a un laboratorio', 'error'); return;
  }
  const items = [];
  document.querySelectorAll('#nfc-transfer-items .nfc-item-row').forEach(row => {
    const cant = parseFloat(row.querySelector('.nfc-item-cant').value) || 0;
    if (cant <= 0) return;
    const stockOrigen = parseFloat(row.dataset.stockOrigen) || 0;
    if (cant > stockOrigen) return;
    items.push({ matId: row.dataset.matId, cant, isLote: row.dataset.isLote === 'true', stockOrigen });
  });
  if (!items.length) { showToast('Introduce la cantidad de al menos un material', 'error'); return; }
  showLoading('Trasladando...');
  try {
    const { procesados } = await callEdgeFunction('gestionar-material', {
      accion: 'transferencia_masiva', id_origen_ubicacion: origen, id_destino_ubicacion: destino,
      usuario: currentUser?.name || 'Usuario',
      items: items.map(item => ({ id_material: item.matId, cantidad: item.cant, es_lote: item.isLote })),
    });
    await loadAllData();
    showToast(`${procesados} ítem${procesados>1?'s':''} trasladado${procesados>1?'s':''} → ${getNombreUbicacion(destino)}`, 'success');
    closeModal('modal-nfc-transfer');
    renderMaterial(); renderDashboard(); updateBadges();
  } catch(e) { showToast(e.message || 'Error en el traslado', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// TRASLADO entre ubicaciones (zona común → laboratorio y viceversa)
// ============================================================
function openModalTrasladoLote(loteId) {
  const loteOrigen = DATA.materialUbicaciones.find(l => l.ID === loteId);
  if (!loteOrigen) return;
  const matId = loteOrigen.ID_Material;
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  sv('traslado-mat-id', matId);
  sv('traslado-lote-origen-id', loteId);
  sv('traslado-origen', loteOrigen.ID_Ubicacion);
  const inpCant = document.getElementById('traslado-cantidad');
  const stockLote = parseFloat(loteOrigen.Stock_Local) || 0;
  inpCant.max = stockLote;
  inpCant.value = Math.min(1, stockLote);
  _estadoStepper(inpCant);
  document.getElementById('traslado-mat-nombre').textContent = mat.Nombre;
  document.getElementById('traslado-stock-origen').textContent =
    (parseFloat(loteOrigen.Stock_Local) || 0) + ' ' + (loteOrigen.Unidad_Lote || mat.Unidad || '');
  document.getElementById('traslado-origen-label').textContent = getNombreUbicacion(loteOrigen.ID_Ubicacion);

  // Una alícuota (bote hija) puede ir a cualquier sitio, como cualquier bote, o
  // devolverse a su madre con el botón ↩︎ — que apunta al bote madre por su ID
  // (no por ubicación: si hija y madre viven en el mismo sitio, buscar por
  // ubicación sería ambiguo entre las dos).
  const madre   = loteOrigen.ID_Lote_Padre ? DATA.materialUbicaciones.find(l => l.ID === loteOrigen.ID_Lote_Padre) : null;
  const btnMadre = document.getElementById('traslado-destino-madre');
  btnMadre.style.display = madre ? '' : 'none';
  btnMadre.dataset.loteId = madre ? madre.ID : '';
  btnMadre.dataset.ubic   = madre ? madre.ID_Ubicacion : '';
  document.getElementById('traslado-destino-madre-label').textContent = madre ? getNombreUbicacion(madre.ID_Ubicacion) : '';
  _rellenarDestinoUbic('traslado-destino', loteOrigen.ID_Ubicacion, undefined, [matId]);
  _marcarDestinoMadre(false);
  openModal('modal-traslado');
}

/** Elegir (o dejar de elegir) «devolver al bote madre» como destino de una alícuota. */
function _marcarDestinoMadre(on) {
  const btn = document.getElementById('traslado-destino-madre');
  const activo = on && !!btn.dataset.loteId;
  sv('traslado-destino-lote-id', activo ? btn.dataset.loteId : '');
  btn.style.border     = activo ? '2px solid var(--accent)' : '';
  btn.style.background = activo ? 'var(--accent-light)' : '';
  btn.style.color      = activo ? 'var(--accent)' : '';
  if (activo) {
    sv('traslado-destino', '');
    _pintarSugerencias('traslado-destino', v('traslado-origen'));
  }
}

async function guardarTraslado() {
  const matId          = v('traslado-mat-id');
  const loteOrigenId   = v('traslado-lote-origen-id');
  const destinoLoteId  = v('traslado-destino-lote-id');   // vuelta a la madre
  const idDestino      = destinoLoteId ? document.getElementById('traslado-destino-madre').dataset.ubic : v('traslado-destino');
  const cant           = parseFloat(v('traslado-cantidad'));
  if (!idDestino) { showToast('Selecciona el destino', 'error'); return; }
  if (!cant || cant <= 0) { showToast('Indica una cantidad válida', 'error'); return; }
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  const loteOrigenIdx  = DATA.materialUbicaciones.findIndex(l => l.ID === loteOrigenId);
  if (loteOrigenIdx === -1) { showToast('Error: bote de origen no encontrado', 'error'); return; }
  const idOrigen = DATA.materialUbicaciones[loteOrigenIdx].ID_Ubicacion;
  const unidadOrigen = DATA.materialUbicaciones[loteOrigenIdx].Unidad_Lote || mat.Unidad || '';
  const stockOrigen = parseFloat(DATA.materialUbicaciones[loteOrigenIdx].Stock_Local) || 0;
  if (cant > stockOrigen) { showToast(`Stock insuficiente en origen (${stockOrigen} ${unidadOrigen})`, 'error'); return; }
  // La vuelta de un bote hija a su madre va al bote madre, esté donde esté
  if (!destinoLoteId && !_destinoValido(DATA.ubicaciones.find(u => u.ID_Ubicacion === idDestino), idOrigen)) {
    showToast('Desde la zona común solo se puede llevar a un laboratorio', 'error'); return;
  }
  showLoading('Trasladando...');
  try {
    // Si el destino es un bote concreto (vuelta a la madre), se apunta por ID — sin ambigüedad
    // aunque comparta ubicación con el origen. Si no, se busca/crea por ubicación server-side.
    await callEdgeFunction('gestionar-material', {
      accion: 'traslado', id_material: matId, lote_origen_id: loteOrigenId, cantidad: cant,
      lote_destino_id: destinoLoteId || undefined, id_destino_ubicacion: destinoLoteId ? undefined : idDestino,
      motivo: `De: ${getNombreUbicacion(idOrigen)} → ${getNombreUbicacion(idDestino)}`, usuario: currentUser?.name || 'Usuario',
    });
    await loadAllData();
    showToast(`Traslado registrado: ${cant} ${unidadOrigen} → ${getNombreUbicacion(idDestino)}`, 'success');
    closeModal('modal-traslado'); renderMaterial();
    renderDashboard();
    updateBadges();
  } catch(e) { showToast(e.message || 'Error en el traslado', 'error'); console.error(e); }
  hideLoading();
}

// ============================================================
// MIGRAR ÍTEM LEGACY A LOTE (bajo demanda, desde 🔀/✂️ en la sub-fila legacy)
// ============================================================
// Un ítem "legacy" (sin filas en Material_Ubicaciones, solo la col Ubicacion de Material)
// no tiene ningún lote sobre el que trasladar/subdividir. Al usar esas acciones se crea
// el lote reflejando exactamente lo que ya había (misma ubicación, mismo stock/mín/óptimo),
// y a partir de ahí el ítem pasa a funcionar en modo lote como cualquier otro.
async function _asegurarLoteLegacy(matId) {
  const lotesExistentes = getMatUbics(matId);
  if (lotesExistentes.length > 0) return lotesExistentes[0].ID;
  showLoading('Preparando...');
  let lote;
  try {
    const { lote: loteCreado } = await callEdgeFunction('gestionar-material', { accion: 'asegurar_lote_legacy', id_material: matId });
    lote = _materialUbicacionSbToObj(loteCreado);
    if (!DATA.materialUbicaciones.some(l => l.ID === lote.ID)) DATA.materialUbicaciones.push(lote);
  } catch(e) { hideLoading(); showToast(e.message || 'Error al preparar el ítem', 'error'); console.error(e); return null; }
  hideLoading();
  return lote.ID;
}

async function subdividirDesdeLegacy(matId) {
  const loteId = await _asegurarLoteLegacy(matId);
  if (loteId) openModalSubdividirLote(loteId);
}

async function trasladarDesdeLegacy(matId) {
  const loteId = await _asegurarLoteLegacy(matId);
  if (loteId) openModalTrasladoLote(loteId);
}

// ============================================================
// SUBDIVIDIR LOTE — bote madre repartido en botes de uso
// ============================================================
let _subdivTemp = [];

function openModalSubdividirLote(loteId) {
  const loteOrigen = DATA.materialUbicaciones.find(l => l.ID === loteId);
  if (!loteOrigen) return;
  const matId = loteOrigen.ID_Material;
  const mat = DATA.material.find(m => m.ID_Material === matId);
  if (!mat) return;
  sv('subdiv-mat-id', matId);
  sv('subdiv-lote-origen-id', loteOrigen.ID);
  document.getElementById('subdiv-mat-nombre').textContent = mat.Nombre;
  document.getElementById('subdiv-origen-label').textContent = getNombreUbicacion(loteOrigen.ID_Ubicacion);
  const stockOrigen = parseFloat(loteOrigen.Stock_Local) || 0;
  const unidadOrigen = loteOrigen.Unidad_Lote || mat.Unidad || '';
  document.getElementById('subdiv-stock-origen').textContent = stockOrigen + ' ' + unidadOrigen;
  // Por defecto se decanta el bote madre entero (comportamiento de siempre); la usuaria puede
  // bajarlo si solo alicuota una parte. Ya no limita las cantidades de los botes de uso.
  sv('subdiv-descontar', stockOrigen);
  document.getElementById('subdiv-descontar-unidad').textContent = unidadOrigen;
  _subdivTemp = [{ idUbicacion: '', cantidad: '', unidad: '', stockMin: '', stockOpt: '', esteril: false }];
  renderSubdivModal();
  openModal('modal-subdividir-lote');
}

function renderSubdivModal() {
  const cont = document.getElementById('subdiv-filas');
  // Mismo combo que el selector de unidad por lote (ver _unidadesSugeridas):
  // sugerencias a un toque para no acabar con "gotero" y "goteros" como dos
  // unidades distintas, pero sin cerrar la puerta a una unidad nueva.
  const mat = DATA.material.find(m => m.ID_Material === v('subdiv-mat-id'));
  const opcionesUnidad = _unidadesSugeridas(
    mat?.Unidad, (mat?.Unidades_Extra || '').split(',').map(u => u.trim()).filter(Boolean));
  const datalistUnidades = `<datalist id="subdiv-unidades-list">${
    opcionesUnidad.map(u => `<option value="${_escAttr(u)}"></option>`).join('')}</datalist>`;
  cont.innerHTML = datalistUnidades + _subdivTemp.map((f, i) => `
    <div style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px;margin-bottom:8px">
      <div style="margin-bottom:8px">
        ${f.idUbicacion ? `
          <div style="padding:6px 10px;background:var(--accent-light);border-radius:var(--radius-sm);font-size:12px;color:var(--accent);display:flex;align-items:center;justify-content:space-between">
            <span>📍 ${getNombreUbicacion(f.idUbicacion)}</span>
            <span style="cursor:pointer;color:var(--text-muted)" onclick="limpiarDestinoSubdiv(${i})">✕</span>
          </div>` : `
          <div class="search-material-wrap">
            <span class="search-icon">🔍</span>
            <input type="text" placeholder="Buscar ubicación..." autocomplete="off" oninput="buscarDestinoSubdiv(${i}, this.value)">
            <div class="autocomplete-list" id="subdiv-destino-autocomplete-${i}"></div>
          </div>`}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input type="number" min="0" step="0.01" placeholder="Cantidad" value="${f.cantidad}"
          style="width:90px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm)"
          oninput="_subdivTemp[${i}].cantidad=this.value">
        <input list="subdiv-unidades-list" placeholder="Unidad (turulos...)" value="${_escAttr(f.unidad)}"
          style="width:120px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm)"
          onchange="_subdivTemp[${i}].unidad=this.value.trim()"
          oninput="_subdivTemp[${i}].unidad=this.value.trim()">
        <input type="number" min="0" step="0.01" placeholder="Mínimo" value="${f.stockMin}"
          style="width:80px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm)"
          oninput="_subdivTemp[${i}].stockMin=this.value">
        <input type="number" min="0" step="0.01" placeholder="Óptimo" value="${f.stockOpt}"
          style="width:80px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm)"
          oninput="_subdivTemp[${i}].stockOpt=this.value">
        <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;white-space:nowrap;color:var(--danger)">
          <input type="checkbox" ${f.esteril ? 'checked' : ''}
            onchange="_subdivTemp[${i}].esteril=this.checked" style="width:14px;height:14px">
          ☣️ Estéril
        </label>
        <button class="icon-btn" onclick="_subdivTemp.splice(${i},1);renderSubdivModal()" title="Quitar destino" style="margin-left:auto">🗑️</button>
      </div>
    </div>`).join('');
}

function buscarDestinoSubdiv(i, query) {
  const list = document.getElementById('subdiv-destino-autocomplete-' + i);
  if (!list) return;
  if (!query || query.length < 1) { list.classList.remove('open'); return; }
  // Sin excluir la ubicación de origen: el bote de uso puede guardarse en el mismo sitio
  // que la madre (caso habitual — alícuotas guardadas junto al bote grande).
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
    const label = descripcionUbicacion(u) || (u.Laboratorio_Aula ? 'Lab ' + u.Laboratorio_Aula : '');
    return `<div class="autocomplete-item" onclick="seleccionarDestinoSubdiv(${i},'${u.ID_Ubicacion}')">
      <div><div class="autocomplete-item-name">${u.ID_Ubicacion}</div><div class="autocomplete-item-meta">${label}</div></div>
    </div>`;
  }).join('');
  list.classList.add('open');
}

function seleccionarDestinoSubdiv(i, id) {
  if (!_subdivTemp[i]) return;
  _subdivTemp[i].idUbicacion = id;
  renderSubdivModal();
}

function limpiarDestinoSubdiv(i) {
  if (!_subdivTemp[i]) return;
  _subdivTemp[i].idUbicacion = '';
  renderSubdivModal();
}

function _subdivAddFila() { _subdivTemp.push({ idUbicacion: '', cantidad: '', unidad: '', stockMin: '', stockOpt: '', esteril: false }); renderSubdivModal(); }

async function guardarSubdivision() {
  const matId = v('subdiv-mat-id');
  const loteOrigenId = v('subdiv-lote-origen-id');
  const mat = DATA.material.find(m => m.ID_Material === matId);
  const loteOrigenIdx = DATA.materialUbicaciones.findIndex(l => l.ID === loteOrigenId);
  if (!mat || loteOrigenIdx === -1) { showToast('No se encontró el bote de origen', 'error'); return; }
  // Filas a medio rellenar (ubicación sin cantidad, o cantidad sin ubicación) se bloquean en
  // vez de descartarse en silencio — si no, la usuaria ve "repartido en 2" sin saber que una
  // tercera fila que sí había rellenado a medias se ignoró.
  const incompletas = _subdivTemp.filter(f => Boolean(f.idUbicacion) !== (parseFloat(f.cantidad) > 0));
  if (incompletas.length) { showToast('Completa o quita los destinos con ubicación pero sin cantidad (o viceversa)', 'error'); return; }
  const filas = _subdivTemp.filter(f => f.idUbicacion && parseFloat(f.cantidad) > 0);
  if (!filas.length) { showToast('Añade al menos un destino con cantidad', 'error'); return; }
  const loteOrigen = DATA.materialUbicaciones[loteOrigenIdx];
  const idOrigen = loteOrigen.ID_Ubicacion;
  const unidadOrigen = loteOrigen.Unidad_Lote || mat.Unidad || '';
  const stockOrigen = parseFloat(loteOrigen.Stock_Local) || 0;
  // Las cantidades de los botes de uso ya no se comparan con el stock de la madre: al alicuotar
  // "1 bote → 10 goteros" no son magnitudes comparables. Lo que se resta de la madre lo fija
  // la usuaria en su propio campo.
  const descontarMadre = parseFloat(v('subdiv-descontar'));
  if (!(descontarMadre >= 0)) { showToast('Indica cuánto se descuenta del bote madre', 'error'); return; }
  if (descontarMadre > stockOrigen) { showToast(`No puedes descontar más de lo que hay en el bote madre (${stockOrigen} ${unidadOrigen})`, 'error'); return; }
  showLoading('Subdividiendo...');
  try {
    // Siempre se crea un bote nuevo por destino (nunca se fusiona con uno existente): evita
    // elegir a ciegas entre varios botes que pudiera haber ya en esa misma ubicación.
    await callEdgeFunction('gestionar-material', {
      accion: 'subdivision', id_material: matId, lote_origen_id: loteOrigenId, usuario: currentUser?.name || 'Usuario',
      descontar_madre: descontarMadre,
      destinos: filas.map(f => ({ id_ubicacion: f.idUbicacion, cantidad: f.cantidad, unidad: f.unidad.trim(), stock_min: f.stockMin, stock_opt: f.stockOpt, esteril: !!f.esteril })),
    });
    await loadAllData();
    showToast(`Repartido en ${filas.length} ${filas.length > 1 ? 'ubicaciones' : 'ubicación'}`, 'success');
    closeModal('modal-subdividir-lote');
    renderMaterial(); renderDashboard(); updateBadges();
  } catch(e) { showToast(e.message || 'Error al subdividir', 'error'); console.error(e); }
  hideLoading();
}

async function eliminarLoteDirecto(loteId) {
  const lote = DATA.materialUbicaciones.find(l => l.ID === loteId);
  if (!lote) return;
  const mat = DATA.material.find(m => m.ID_Material === lote.ID_Material);
  const lotes = getMatUbics(lote.ID_Material);
  if (!mat) return;
  const stock = parseFloat(lote.Stock_Local) || 0;
  const unidad = lote.Unidad_Lote || mat.Unidad || '';
  const esMadre = lotes.some(o => o.ID_Lote_Padre === lote.ID);
  let msg = `¿Eliminar el bote de "${getNombreUbicacion(lote.ID_Ubicacion)}"?`;
  if (stock > 0) msg += ` Tiene ${stock} ${unidad} registrado — se perderá del stock total.`;
  if (esMadre) msg += ' Tiene botes de uso subdivididos a partir de él; seguirán existiendo pero perderán la referencia a este bote madre.';
  if (!confirm(msg)) return;
  showLoading('Eliminando...');
  try {
    await callEdgeFunction('gestionar-material', { accion: 'eliminar_lote', lote_id: loteId });
    const idx = DATA.materialUbicaciones.indexOf(lote);
    if (idx !== -1) DATA.materialUbicaciones.splice(idx, 1);
    showToast('Bote eliminado', 'success');
    renderMaterial(); renderDashboard(); updateBadges();
  } catch(e) { showToast('Error al eliminar', 'error'); console.error(e); }
  hideLoading();
}

