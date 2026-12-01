// ============================================================
// REPARTO DE STOCK (2026-12-01) — Material fungible › 🔄 Reparto de stock
// ============================================================
// Lo que se resuelve SIN comprar: un sitio bajo su mínimo cuando en otro sobra
// del mismo formato (traslado), y las alícuotas bajo mínimo (se preparan del
// bote madre). Todo se calcula en directo desde el stock: al trasladar o
// subdividir, la sugerencia desaparece sola. Ver docs/modulo-reparto-stock.md.
//
// Quién ve qué (decisión de Paloma): el profesorado solo ve traslados DE LA
// ZONA COMÚN (el almacén) a SUS laboratorios, o entre dos sitios de un mismo
// laboratorio suyo; los de un laboratorio a otro solo los ve Gestión, que decide. El servidor además impide sacar material de un
// laboratorio ajeno (traslado en gestionar-material; puedoSacarDe() aquí).

let _pestanaReparto = 'traslados';

function _esGestionReparto() {
  const r = getUserRole();
  return r === 'Gestor' || r === 'Administrador';
}

function _labDeUbicacion(idUbicacion) {
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idUbicacion);
  return ((u?.Laboratorio_Aula || '').match(/\b(\d{3})\b/) || String(idUbicacion || '').match(/\b(\d{3})\b/) || [])[1] || '';
}

/**
 * Traslados que cubren un sitio bajo su mínimo con lo que sobra en otro.
 * - Destino: un bote con mínimo local y stock ≤ mínimo, que NO esté en la zona
 *   común (el almacén se repone comprando, no vaciando laboratorios).
 * - Origen: mismo formato (unidad), otro sitio. La ZONA COMÚN da todo lo que
 *   tenga, aunque se quede bajo su mínimo: está para surtir a los laboratorios,
 *   y su reposición la cubre la compra. Un laboratorio solo da lo que le sobra
 *   (lo que pasa de su óptimo local, o de su mínimo si no tiene óptimo; sin
 *   ninguno de los dos, todo su stock) y si no está él mismo bajo mínimo.
 * - Si en la zona común hay de ese formato, NO se sugiere sacarlo de otro
 *   laboratorio (decisión de Paloma, 2026-12-01): se va al almacén. Dentro del
 *   mismo laboratorio sí, después de la zona común.
 * - Cantidad: hasta el óptimo del destino (o lo justo para superar su mínimo),
 *   sin pasar de lo que sobra en el origen.
 * La zona común solo envía a laboratorios, como exige el servidor.
 */
function trasladosSugeridos() {
  const gestion = _esGestionReparto();
  const misLabs = gestion ? null : labsDelAlumno();
  const num = x => parseFloat(x) || 0;
  const bajo = l => num(l.Stock_Minimo_Local) > 0 && num(l.Stock_Local) <= num(l.Stock_Minimo_Local);
  const res = [];
  DATA.material.forEach(mat => {
    const lotes = getMatUbics(mat.ID_Material);
    if (lotes.length < 2) return;
    const formato = l => (l.Unidad_Lote || mat.Unidad || '').trim();
    const sobra = {};
    lotes.forEach(l => {
      const umbral = esZonaComun(l.ID_Ubicacion) ? 0
        : (num(l.Stock_Optimo_Local) > 0 ? num(l.Stock_Optimo_Local) : num(l.Stock_Minimo_Local));
      sobra[l.ID] = num(l.Stock_Local) - umbral;
    });
    lotes.filter(l => bajo(l) && !esZonaComun(l.ID_Ubicacion)).forEach(dest => {
      if (!gestion && !misLabs.includes(_labDeUbicacion(dest.ID_Ubicacion))) return;
      const objetivo = num(dest.Stock_Optimo_Local) > num(dest.Stock_Minimo_Local)
        ? num(dest.Stock_Optimo_Local) : num(dest.Stock_Minimo_Local) + 1;
      let falta = Math.ceil(objetivo - num(dest.Stock_Local));
      const labDest = _labDeUbicacion(dest.ID_Ubicacion);
      const hayEnAlmacen = lotes.some(o => esZonaComun(o.ID_Ubicacion) && formato(o) === formato(dest) && num(o.Stock_Local) > 0);
      const donantes = lotes
        .filter(o => o.ID_Ubicacion !== dest.ID_Ubicacion && formato(o) === formato(dest) && sobra[o.ID] >= 1)
        .filter(o => esZonaComun(o.ID_Ubicacion) || !bajo(o))
        // Con material en la zona común, nada de otro laboratorio.
        .filter(o => !hayEnAlmacen || esZonaComun(o.ID_Ubicacion) || _labDeUbicacion(o.ID_Ubicacion) === labDest)
        // El profesorado: desde la zona común o dentro del mismo laboratorio (suyo).
        .filter(o => gestion || esZonaComun(o.ID_Ubicacion) || _labDeUbicacion(o.ID_Ubicacion) === _labDeUbicacion(dest.ID_Ubicacion))
        .sort((a, b) => (esZonaComun(b.ID_Ubicacion) - esZonaComun(a.ID_Ubicacion)) || (sobra[b.ID] - sobra[a.ID]));
      for (const o of donantes) {
        if (falta <= 0) break;
        const cant = Math.floor(Math.min(falta, sobra[o.ID]));
        if (cant <= 0) continue;
        sobra[o.ID] -= cant; falta -= cant;
        res.push({ mat, origen: o, destino: dest, cantidad: cant,
          entreLabs: !esZonaComun(o.ID_Ubicacion) && _labDeUbicacion(o.ID_Ubicacion) !== _labDeUbicacion(dest.ID_Ubicacion) });
      }
    });
  });
  return res.sort((a, b) => (num(a.destino.Stock_Local) === 0 ? 0 : 1) - (num(b.destino.Stock_Local) === 0 ? 0 : 1));
}

/** Alícuotas por preparar que ve quien mira: Gestión, todas; el resto, las de sus laboratorios. */
function alicuotasPorPrepararVisibles() {
  const items = alicuotasBajoMinimo();
  if (_esGestionReparto()) return items;
  const misLabs = labsDelAlumno();
  return items.filter(it => it.alicuotas.some(l => esZonaComun(l.ID_Ubicacion) || misLabs.includes(_labDeUbicacion(l.ID_Ubicacion))));
}

function cambiarPestanaReparto(p) {
  _pestanaReparto = p;
  renderRepartoStock();
}

function verRepartoStock(pestana) {
  _pestanaReparto = pestana || 'traslados';
  showPage('reparto-stock');
  renderRepartoStock();
}
// Nombre de antes (avisos y enlaces que llevaban a la pestaña de Solicitudes).
function verAlicuotasPorPreparar() { verRepartoStock('alicuotas'); }

function renderRepartoStock() {
  const cont = document.getElementById('reparto-contenido');
  if (!cont) return;
  const traslados = trasladosSugeridos();
  const alicuotas = alicuotasPorPrepararVisibles();
  const badge = (n) => n ? ` <span class="badge badge-orange" style="font-size:10px;margin-left:4px">${n}</span>` : '';
  document.getElementById('reparto-tab-traslados').innerHTML = `🔀 Traslados sugeridos${badge(traslados.length)}`;
  document.getElementById('reparto-tab-alicuotas').innerHTML = `🧪 Alícuotas por preparar${badge(alicuotas.length)}`;
  document.querySelectorAll('#reparto-tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.pestana === _pestanaReparto));
  const navBadge = document.getElementById('badge-reparto');
  if (navBadge) { navBadge.textContent = traslados.length + alicuotas.length; navBadge.style.display = traslados.length + alicuotas.length ? '' : 'none'; }
  cont.innerHTML = _pestanaReparto === 'alicuotas' ? _htmlAlicuotas(alicuotas) : _htmlTraslados(traslados);
}

function _htmlTraslados(items) {
  const gestion = _esGestionReparto();
  const intro = gestion
    ? 'Sitios bajo su mínimo que se pueden cubrir con lo que sobra en otro. Primero desde la zona común; las de un laboratorio a otro (🏷️) solo las ves tú: decide si se mueve.'
    : 'Sitios de tus laboratorios bajo su mínimo que se pueden cubrir desde la zona común o desde otro sitio del mismo laboratorio. Si hace falta algo de otro laboratorio, pídeselo a Gestión.';
  const cab = `<div style="padding:12px 16px;font-size:12px;color:var(--text-muted)">${intro}</div>`;
  if (!items.length) return cab + `<div style="padding:24px 16px 32px"><div class="empty-state"><div class="empty-state-icon">🔀</div><div class="empty-state-title">Nada que repartir</div></div></div>`;
  return cab + items.map(({ mat, origen: o, destino: d, cantidad, entreLabs }) => {
    const u = _escAttr(d.Unidad_Lote || mat.Unidad || '');
    const stockD = parseFloat(d.Stock_Local) || 0;
    const btn = puedoSacarDe(o.ID_Ubicacion)
      ? `<button class="btn btn-primary" style="font-size:12px;padding:4px 12px;white-space:nowrap" onclick="prepararTraslado('${o.ID}','${encodeURIComponent(d.ID_Ubicacion)}',${cantidad})">🔀 Trasladar ${cantidad}</button>`
      : '';
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--border)">
      <div style="min-width:0">
        <div style="font-weight:600;font-size:13px">${stockD === 0 ? '🔴 ' : ''}${_escAttr(mat.Nombre)} · ${u}${entreLabs ? ' <span class="badge badge-gray" style="font-size:10px">🏷️ entre laboratorios</span>' : ''}</div>
        <div style="font-size:12px;color:var(--text-soft);margin-top:2px">Llevar <strong>${cantidad} ${u}</strong> a ${_escAttr(getNombreUbicacion(d.ID_Ubicacion))} (quedan ${stockD}, mínimo ${parseFloat(d.Stock_Minimo_Local) || 0})</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px">Desde ${_escAttr(getNombreUbicacion(o.ID_Ubicacion))} (hay ${parseFloat(o.Stock_Local) || 0})</div>
      </div>
      ${btn}
    </div>`;
  }).join('');
}

function _htmlAlicuotas(items) {
  const cab = `<div style="padding:12px 16px;font-size:12px;color:var(--text-muted)">Formatos de uso (goteros, alícuotas…) bajo su mínimo. No se compran: se preparan del bote madre con ✂️, y salen solos de la lista.</div>`;
  if (!items.length) return cab + `<div style="padding:24px 16px 32px"><div class="empty-state"><div class="empty-state-icon">🧪</div><div class="empty-state-title">Ninguna alícuota bajo mínimo</div></div></div>`;
  const puedePreparar = puedeHacer('editarMaterial');
  return cab + items.map(({ mat, grupo: g, falta, alicuotas, madres }) => {
    const u = _escAttr(g.unidad);
    const sitios = [...new Set(alicuotas.map(l => getNombreUbicacion(l.ID_Ubicacion)))].map(_escAttr).join(' · ');
    const madre = madres[0];
    const solMadre = DATA.solicitudes.find(sx => sx.Material === mat.Nombre && ['Pendiente', 'Añadida a pedido', 'En espera de recepción'].includes(sx.Estado));
    const origen = madre
      ? `De: ${_escAttr(getNombreUbicacion(madre.ID_Ubicacion))} (${parseFloat(madre.Stock_Local) || 0} ${_escAttr(madre.Unidad_Lote || mat.Unidad || '')})`
      : `<span style="color:var(--danger,#dc2626)">⚠️ No queda bote madre${solMadre ? ` · ya solicitado (${_escAttr(solMadre.Estado)})` : ': hay que pedirlo'}</span>`;
    const btn = puedePreparar && madre
      ? `<button class="btn btn-primary" style="font-size:12px;padding:4px 12px;white-space:nowrap" onclick="prepararAlicuota('${mat.ID_Material}','${encodeURIComponent(g.unidad)}',${falta})">✂️ Preparar ${falta} ${u}</button>`
      : '';
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--border)">
      <div style="min-width:0">
        <div style="font-weight:600;font-size:13px">${g.stock === 0 ? '🔴 ' : ''}${_escAttr(mat.Nombre)} · ${u}</div>
        <div style="font-size:12px;color:var(--text-soft);margin-top:2px">Quedan ${g.stock} ${u} (mínimo ${g.minimo}${g.optimo > g.minimo ? ', óptimo ' + g.optimo : ''}) · faltan <strong>${falta}</strong>${sitios ? ' · 📍 ' + sitios : ''}</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${origen}</div>
      </div>
      ${btn}
    </div>`;
  }).join('');
}

// El 🔀 de siempre, ya relleno con el destino y la cantidad sugeridos.
function prepararTraslado(loteOrigenId, idDestinoCod, cantidad) {
  const idDestino = decodeURIComponent(idDestinoCod);
  openModalTrasladoLote(loteOrigenId);
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idDestino);
  const origen = v('traslado-origen');
  _rellenarDestinoUbic('traslado-destino', origen, u ? (u.Laboratorio_Aula || 'Otros') : '');
  sv('traslado-destino', idDestino);
  _pintarSugerencias('traslado-destino', origen);
  const inp = document.getElementById('traslado-cantidad');
  inp.value = cantidad;
  _estadoStepper(inp);
}

// Abre el ✂️ de siempre sobre el bote madre, ya relleno con el sitio de las
// alícuotas, la cantidad que falta y su unidad. Mínimo y óptimo, vacíos: los
// del formato ya están en el bote existente, y se suman por formato.
function prepararAlicuota(matId, unidadCod, falta) {
  const unidad = decodeURIComponent(unidadCod);
  const item = alicuotasBajoMinimo().find(x => x.mat.ID_Material === matId && x.grupo.unidad === unidad);
  if (!item || !item.madres.length) { showToast('No queda bote madre del que prepararla', 'error'); return; }
  openModalSubdividirLote(item.madres[0].ID);
  const destino = item.alicuotas.find(l => l.ID_Lote_Padre === item.madres[0].ID) || item.alicuotas[0];
  _subdivTemp = [{ idUbicacion: destino ? destino.ID_Ubicacion : '', cantidad: String(falta), unidad, stockMin: '', stockOpt: '', esteril: !!(destino && destino.Requiere_Esteril === true) }];
  renderSubdivModal();
}
