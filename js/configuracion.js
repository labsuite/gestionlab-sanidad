// ============================================================
// CONFIGURACIÓN DE LA INSTALACIÓN (PFFP, 2026-11-30)
// ============================================================
// Dos cosas que cada centro adapta sin tocar código:
//
// 1. CAPAS: qué partes opcionales tiene encendidas el servidor (la IA de Gemini, la
//    conexión con Trebello…). Lo dice la Edge Function `gestionar-configuracion`
//    (acción `estado`), que solo responde sí o no, nunca el valor de un secreto. Sin IA,
//    la app oculta sus botones en vez de fallar al pulsarlos. Mientras no se sabe (o si
//    la función aún no está publicada), todo se da por encendido: así una instalación
//    que sí la tiene no pierde nada.
//
// 2. MÓDULOS: encender, apagar y renombrar las secciones del menú. Se guarda en la tabla
//    `config_modulos` (solo lo que el centro ha cambiado; vacía = como viene de fábrica).
//    ⚠ Apagar solo OCULTA: el módulo desaparece del menú, del panel principal y de la
//    Ayuda, y su página no se abre. No borra datos ni cambia ningún permiso del servidor.
//    Los identificadores (`id`) son fijos: nunca se cambian, porque es lo que se guarda.

// ── 1. Capas ────────────────────────────────────────────────
let CAPAS_INSTALACION = null;   // null = sin comprobar → todo encendido

function iaActivada() { return CAPAS_INSTALACION?.ia !== false; }

/** Pregunta al servidor qué capas tiene encendidas. Nunca lanza: si falla, se queda como estaba. */
async function comprobarEstadoInstalacion() {
  try {
    const { data: { session } } = await _sbMigracion.auth.getSession();
    if (!session?.access_token) return;
    // fetch directo y no callEdgeFunction: un fallo aquí no debe sacar a nadie de la
    // sesión ni enseñar errores (p. ej., si la función aún no está publicada).
    const r = await fetch(`${SUPABASE_MIGRACION_URL}/functions/v1/gestionar-configuracion`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'estado' }),
    });
    if (!r.ok) return;
    const d = await r.json();
    if (d?.capas) CAPAS_INSTALACION = d.capas;
  } catch (e) { /* sin red o sin función: todo encendido */ }
}

/** Aviso en lugar de un botón de IA cuando la instalación no la tiene. */
function avisoSinIa(que) {
  return `<div style="font-size:12px;color:var(--text-muted)">🤖 ${que} usa IA, y esta instalación no la tiene activada.</div>`;
}

// ── 2. Módulos ──────────────────────────────────────────────
// `paginas`: las que se ocultan al apagarlo. `menu`: dónde se pone el nombre propio
// ('entrada' = su línea del menú; 'seccion' = el título de su grupo del menú).
// El panel principal, el inventario de equipos, el catálogo (proveedores, ubicaciones,
// usuarios), Mi cuenta, la Ayuda y esta pantalla no se apagan: son el núcleo de la app.
const MODULOS_APP = [
  { id: 'incidencias',    nombre: 'Incidencias',            menu: 'entrada', paginas: ['incidencias'],
    que: 'Avisos de avería de los equipos y su seguimiento.' },
  { id: 'intervenciones', nombre: 'Intervenciones',         menu: 'entrada', paginas: ['intervenciones'],
    que: 'Lista de reparaciones y visitas del servicio técnico.' },
  { id: 'mantenimiento',  nombre: 'Mantenimiento',          menu: 'entrada', paginas: ['mantenimiento', 'verif-pipetas'],
    que: 'Mantenimiento preventivo de los equipos (y la verificación de micropipetas).' },
  { id: 'verif-pipetas',  nombre: 'Verificación de micropipetas', menu: null, paginas: ['verif-pipetas'], dentroDe: 'mantenimiento',
    que: 'Pestaña dentro de Mantenimiento.' },
  { id: 'material',       nombre: 'Material fungible',      menu: 'seccion', paginas: ['material', 'movimientos', 'solicitudes', 'inventariar-material'],
    que: 'Inventario del material que se gasta, consumos y recuentos.' },
  { id: 'solicitudes',    nombre: 'Solicitudes',            menu: 'entrada', paginas: ['solicitudes'], dentroDe: 'material',
    que: 'Peticiones de compra de material del profesorado.' },
  { id: 'reservas',       nombre: 'Reservas',               menu: 'entrada', paginas: ['reservas'],
    que: 'Reservar equipos para una práctica.' },
  { id: 'registros-uso',  nombre: 'Registros de uso',       menu: 'entrada', paginas: ['registros-uso'],
    que: 'Hojas de uso de cabina, autoclave y vitrina de gases.' },
  { id: 'congelados',     nombre: 'Muestras congeladas',    menu: 'entrada', paginas: ['congelados'],
    que: 'Congeladores, cajas y muestras.' },
  { id: 'pedidos',        nombre: 'Pedidos',                menu: 'entrada', paginas: ['pedidos', 'pedido-detalle'],
    que: 'Pedidos a proveedores, facturas y recepción.' },
  { id: 'contabilidad',   nombre: 'Contabilidad',           menu: 'entrada', paginas: ['contabilidad'],
    que: 'Gasto por ciclo y precios históricos.' },
  { id: 'residuos',       nombre: 'Residuos',               menu: 'seccion', paginas: ['residuos-guia', 'residuos-contenedores'],
    que: 'Guía de residuos y contenedores.' },
];

function _filaConfigModulo(id) { return (DATA.configModulos || []).find(c => c.id_modulo === id); }

function moduloActivo(id) {
  const m = MODULOS_APP.find(x => x.id === id);
  if (!m) return true;
  if (m.dentroDe && !moduloActivo(m.dentroDe)) return false;
  return _filaConfigModulo(id)?.activo !== false;
}

function nombreModulo(id) {
  const m = MODULOS_APP.find(x => x.id === id);
  return _filaConfigModulo(id)?.nombre || m?.nombre || id;
}

/** Páginas que no se pueden abrir porque su módulo está apagado. */
function paginasApagadas() {
  const fuera = new Set();
  MODULOS_APP.forEach(m => { if (!moduloActivo(m.id)) m.paginas.forEach(p => fuera.add(p)); });
  return fuera;
}

/** Oculta del menú lo apagado, pone los nombres propios y esconde los grupos vacíos.
 *  Se llama después de aplicar los permisos del rol (showApp). */
function aplicarModulosMenu() {
  MODULOS_APP.forEach(m => {
    if (m.menu === 'entrada') {
      const el = document.querySelector(`.nav-item[onclick="showPage('${m.paginas[0]}')"]`);
      const txt = el && [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
      if (txt) txt.textContent = ' ' + nombreModulo(m.id) + ' ';
    } else if (m.menu === 'seccion') {
      const lab = document.querySelector(`.nav-section-label[data-modulo="${m.id}"]`);
      if (lab) lab.textContent = nombreModulo(m.id);
    }
  });
  // Un título de grupo sin ninguna línea visible debajo, fuera.
  document.querySelectorAll('.sidebar-nav .nav-section-label').forEach(lab => {
    let el = lab.nextElementSibling, alguna = false;
    while (el && !el.classList.contains('nav-section-label')) {
      if (el.classList.contains('nav-item') && el.style.display !== 'none') { alguna = true; break; }
      el = el.nextElementSibling;
    }
    lab.style.display = alguna ? '' : 'none';
  });
}

/** Título de la página: el nombre propio si su módulo lo tiene. */
function tituloConModulo(pagina, tituloPorDefecto) {
  const m = MODULOS_APP.find(x => x.paginas[0] === pagina && x.menu === 'entrada' && _filaConfigModulo(x.id)?.nombre);
  return m ? nombreModulo(m.id) : tituloPorDefecto;
}

// ── Pantalla «Configuración» (solo Administrador) ───────────
function renderConfiguracion() {
  const cont = document.getElementById('page-configuracion');
  if (!cont) return;
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const capa = (encendida, nombre, explica) => `<tr>
      <td style="white-space:nowrap">${encendida === null ? '❔' : encendida ? '✅' : '⛔'}</td>
      <td><strong>${nombre}</strong><div style="font-size:12px;color:var(--text-muted)">${explica}</div></td>
    </tr>`;
  const c = CAPAS_INSTALACION;
  const v = k => c ? !!c[k] : null;
  const capas = `<div class="card" style="margin-bottom:20px">
    <div class="card-header"><div class="card-title">Partes de la instalación</div></div>
    <div style="padding:4px 18px 14px">
      <p style="font-size:13px;color:var(--text-soft);margin:8px 0 10px">Lo que está encendido en el servidor de esta instalación. Las partes apagadas no rompen nada: sus botones no aparecen. Se encienden poniendo su clave en Supabase (Edge Functions → Secrets).</p>
      ${c ? '' : '<p style="font-size:13px;color:var(--warning)">No se ha podido comprobar: la función <code>gestionar-configuracion</code> aún no está publicada en este servidor. Mientras tanto, la app lo da todo por encendido.</p>'}
      <table><tbody>
        ${capa(v('grupos'), 'Contraseñas de las cuentas de grupo', 'Que el profesorado pueda consultar la contraseña de sus grupos (<code>GRUPO_PASSWORD_KEY</code>).')}
        ${capa(v('ia'), 'Inteligencia artificial (Gemini)', 'Consultorio y comprobación de residuos, lectura de etiquetas y de facturas (<code>GEMINI_API_KEY</code>).')}
        ${capa(v('enviar_a_trebello'), 'Enviar pedidos a Trebello', 'Para sacar la hoja de pedido desde Trebello.')}
        ${capa(v('importar_profesorado'), 'Importar profesorado desde Trebello', 'Alta del profesorado con sus módulos.')}
      </tbody></table>
    </div>
  </div>`;

  const sinTabla = DATA.configModulosDisponible === false;
  const filas = MODULOS_APP.map(m => {
    const fila = _filaConfigModulo(m.id);
    const encendido = fila?.activo !== false;
    const padreApagado = m.dentroDe && !moduloActivo(m.dentroDe);
    const dentro = m.dentroDe ? `<div style="font-size:11px;color:var(--text-muted)">Dentro de «${e(nombreModulo(m.dentroDe))}»${padreApagado ? ', que está apagado' : ''}</div>` : '';
    const nombre = m.menu
      ? `<input class="form-input" style="max-width:220px" maxlength="40" id="cfgmod-nombre-${m.id}" value="${e(fila?.nombre || '')}" placeholder="${e(m.nombre)}" ${sinTabla ? 'disabled' : ''}>`
      : '<span style="font-size:12px;color:var(--text-muted)">—</span>';
    return `<tr>
      <td><strong>${e(m.nombre)}</strong>${dentro}<div style="font-size:12px;color:var(--text-muted)">${e(m.que)}</div></td>
      <td><label style="display:flex;align-items:center;gap:6px;white-space:nowrap;cursor:pointer">
        <input type="checkbox" id="cfgmod-activo-${m.id}" ${encendido ? 'checked' : ''} ${sinTabla ? 'disabled' : ''}> Encendido</label></td>
      <td>${nombre}</td>
      <td><button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarConfigModulo('${m.id}')" ${sinTabla ? 'disabled' : ''}>Guardar</button></td>
    </tr>`;
  }).join('');

  const modulos = `<div class="card">
    <div class="card-header"><div class="card-title">Módulos</div></div>
    <div style="padding:4px 18px 14px">
      <p style="font-size:13px;color:var(--text-soft);margin:8px 0 10px">Apaga lo que tu taller no usa y cambia el nombre con el que sale en el menú. <strong>Apagar solo oculta</strong>: no borra ningún dato, y al volver a encenderlo todo sigue ahí. El nombre vacío deja el de siempre.</p>
      ${sinTabla ? '<p style="font-size:13px;color:var(--warning)">Falta actualizar la base de datos de esta instalación (tabla <code>config_modulos</code>). Hasta entonces, todos los módulos están encendidos y con su nombre de siempre.</p>' : ''}
      <div style="overflow-x:auto"><table>
        <thead><tr><th>Módulo</th><th>Estado</th><th>Nombre en el menú</th><th></th></tr></thead>
        <tbody>${filas}</tbody>
      </table></div>
    </div>
  </div>`;

  cont.innerHTML = capas + modulos;
}

async function guardarConfigModulo(id) {
  const activo = document.getElementById('cfgmod-activo-' + id)?.checked !== false;
  const nombre = (document.getElementById('cfgmod-nombre-' + id)?.value || '').trim();
  showLoading('Guardando...');
  try {
    const { modulo } = await callEdgeFunction('gestionar-configuracion', { accion: 'guardar_modulo', id_modulo: id, activo, nombre });
    DATA.configModulos = (DATA.configModulos || []).filter(c => c.id_modulo !== id);
    if (modulo) DATA.configModulos.push(modulo);
    showToast('Guardado', 'success');
    aplicarMenuSegunRol();       // menú con lo nuevo…
    renderAll();                 // …panel principal y demás pantallas…
    showPage('configuracion');   // …y se queda en esta pantalla
  } catch (e) {
    showToast(e.message || 'No se pudo guardar', 'error');
  }
  hideLoading();
}

/** Oculta, dentro de `raiz`, lo marcado con data-modulo-requerido="<id>" si ese módulo
 *  está apagado, y lo vuelve a enseñar si se enciende. Las cifras de todo el centro
 *  (data-cifra-centro) las enseña o esconde antes _renderEquiposAvisoGrupo según la
 *  cuenta, así que a esas solo se les quita, nunca se les devuelve, la visibilidad. */
function ocultarModulosApagados(raiz) {
  (raiz || document).querySelectorAll('[data-modulo-requerido]').forEach(el => {
    if (!moduloActivo(el.dataset.moduloRequerido)) el.style.display = 'none';
    else if (!el.hasAttribute('data-cifra-centro')) el.style.display = '';
  });
}

/** Ayuda: una tarea se esconde si TODAS las pantallas de módulos por las que pasa están
 *  apagadas. Las del núcleo (panel, equipos, perfil…) no cuentan: una tarea de
 *  ['equipos', 'mantenimiento'] es de mantenimiento y se va con él. */
function tareaAyudaVisible(pantallas) {
  const fuera = paginasApagadas();
  if (!fuera.size) return true;
  const deModulo = pantallas.filter(p => MODULOS_APP.some(m => m.paginas.includes(p)));
  return !deModulo.length || deModulo.some(p => !fuera.has(p));
}
