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

  const sinTablaCampos = DATA.configCamposDisponible === false;
  cont.innerHTML = capas + modulos + _htmlConfigCampos(e, sinTablaCampos) + _htmlConfigAcciones(e, sinTablaCampos);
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

// ── 3. Campos y botones (PFFP, 2026-11-30) ──────────────────
// Ocultar y renombrar campos (tabla config_campos) y ocultar botones (config_acciones).
// ⚠ Ocultar NO es prohibir: un campo oculto conserva su valor (sigue en el formulario,
// solo que no se ve) y un botón oculto sigue permitido en el servidor. Lo que haya que
// impedir es un permiso del servidor, no esto.
// Solo entran campos OPCIONALES (ninguno con *: si no, no se podría guardar) y los botones
// que cambian de un taller a otro. Las dos listas crecen a demanda. Los `id` son fijos.

// `input`: id del control del formulario; se oculta su .form-group entero.
// `renombrable: false` en las casillas, cuyo texto lleva un icono.
const CAMPOS_APP = [
  { entidad: 'equipo', id: 'numero_serie',               nombre: 'Nº de serie',                     input: 'eq-serie' },
  { entidad: 'equipo', id: 'modulos_responsables',       nombre: 'Módulo(s) responsable(s)',        input: 'eq-modulos-responsables' },
  { entidad: 'equipo', id: 'fecha_adquisicion',          nombre: 'Fecha adquisición',               input: 'eq-fecha-adq' },
  { entidad: 'equipo', id: 'coste',                      nombre: 'Coste (€, con IVA)',              input: 'eq-coste' },
  { entidad: 'equipo', id: 'origen_financiacion',        nombre: 'Origen financiación',             input: 'eq-financiacion' },
  { entidad: 'equipo', id: 'proveedor_compra',           nombre: 'Proveedor de compra',             input: 'eq-proveedor-compra' },
  { entidad: 'equipo', id: 'proveedor_servicio_tecnico', nombre: 'Proveedor servicio técnico',      input: 'eq-proveedor-sat' },
  { entidad: 'equipo', id: 'manual_ficha_tecnica',       nombre: 'Manual / instrucciones (PDF)',    input: 'eq-pdf-input' },
  { entidad: 'equipo', id: 'observaciones',              nombre: 'Observaciones',                   input: 'eq-observaciones' },
  { entidad: 'material', id: 'unidades_extra',           nombre: 'Unidades adicionales (opcional)', input: 'mat-unidades-extra' },
  { entidad: 'material', id: 'proveedor',                nombre: 'Proveedor habitual',              input: 'mat-proveedor' },
  { entidad: 'material', id: 'material_comun',           nombre: 'Material común del departamento', input: 'mat-comun', renombrable: false },
  { entidad: 'material', id: 'observaciones',            nombre: 'Observaciones',                   input: 'mat-observaciones' },
  { entidad: 'proveedor', id: 'persona_contacto',        nombre: 'Persona de contacto',             input: 'prov-contacto' },
  { entidad: 'proveedor', id: 'telefono',                nombre: 'Teléfono',                        input: 'prov-telefono' },
  { entidad: 'proveedor', id: 'web',                     nombre: 'Web',                             input: 'prov-web' },
  { entidad: 'proveedor', id: 'observaciones',           nombre: 'Observaciones',                   input: 'prov-observaciones' },
  { entidad: 'ubicacion', id: 'subzona',                 nombre: 'Uso / contenido',                 input: 'ubi-subzona' },
  { entidad: 'ubicacion', id: 'descripcion_completa',    nombre: 'Observaciones',                   input: 'ubi-desc' },
];
const ENTIDADES_CAMPOS = { equipo: 'Ficha de equipo', material: 'Ficha de material', proveedor: 'Ficha de proveedor', ubicacion: 'Ficha de ubicación' };

// Cada botón va marcado en su plantilla con data-accion="<id>". `capa`: además se oculta
// solo si esa capa del servidor está apagada (no funcionaría).
const ACCIONES_APP = [
  { id: 'mantenimiento.exportar-plan',       nombre: '📄 Exportar plan de mantenimiento', modulo: 'mantenimiento',
    que: 'Rellena el modelo de calidad MD84MAN01 del CIFP Manuel Antonio.' },
  { id: 'mantenimiento.exportar-inventario', nombre: '📋 Exportar inventario', modulo: 'mantenimiento',
    que: 'Rellena la plantilla de inventario del CIFP Manuel Antonio.' },
  { id: 'pedidos.link-proveedor',            nombre: '🔗 Link para proveedor', modulo: 'pedidos',
    que: 'Enlace para que la casa comercial suba su factura.' },
  { id: 'pedidos.email-proveedor',           nombre: '✉️ Email al proveedor', modulo: 'pedidos',
    que: 'Texto del pedido listo para copiar en un correo.' },
  { id: 'etiquetas.nfc',                     nombre: '🔗 Etiquetas NFC/QR',
    que: 'Los botones para grabar etiquetas de ubicaciones, contenedores, registros de uso y congeladores.' },
  { id: 'equipos.ubicar',                    nombre: '📍 Ubicar equipos',
    que: 'Que el alumnado proponga dónde está cada equipo.' },
  { id: 'material.inventariar',              nombre: '🧴 Inventariar material nuevo', modulo: 'material',
    que: 'Que el alumnado fotografíe y proponga el material que encuentra.' },
  { id: 'usuarios.importar-profesorado',     nombre: '📥 Importar profesorado', capa: 'importar_profesorado',
    que: 'Alta del profesorado desde Trebello.' },
];

const _cfgCampo = (entidad, id) => (DATA.configCampos || []).find(c => c.entidad === entidad && c.campo_id === id);
function campoVisible(entidad, id) { return _cfgCampo(entidad, id)?.activo !== false; }
/** Nombre propio del campo, o `porDefecto` (el texto de esa pantalla) si no lo tiene. */
function etiquetaCampo(entidad, id, porDefecto) { return _cfgCampo(entidad, id)?.nombre || porDefecto; }
function accionVisible(id) {
  const a = ACCIONES_APP.find(x => x.id === id);
  if (a?.capa && CAPAS_INSTALACION && CAPAS_INSTALACION[a.capa] === false) return false;
  return !(DATA.configAcciones || []).some(c => c.id_accion === id && c.visible === false);
}

/** Aplica campos y botones a toda la página. Ocultar va por CSS (una regla por cada cosa
 *  oculta), así vale también para lo que se pinte después sin repasar cada pantalla.
 *  Renombrar, sobre las etiquetas de los formularios (ya cargados). */
function aplicarCamposYBotones() {
  const reglas = [];
  CAMPOS_APP.forEach(c => {
    const clave = `${c.entidad}.${c.id}`;
    const grupo = document.getElementById(c.input)?.closest('.form-group');
    if (grupo) {
      grupo.dataset.campo = clave;
      const lab = c.renombrable === false ? null : grupo.querySelector('label');
      const txt = lab && [...lab.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
      if (txt) {
        if (lab.dataset.nombreOriginal === undefined) lab.dataset.nombreOriginal = txt.textContent.trim();
        txt.textContent = etiquetaCampo(c.entidad, c.id, lab.dataset.nombreOriginal) + ' ';
      }
    }
    if (!campoVisible(c.entidad, c.id)) reglas.push(`[data-campo="${clave}"]`);
  });
  ACCIONES_APP.forEach(a => { if (!accionVisible(a.id)) reglas.push(`[data-accion="${a.id}"]`); });
  let estilo = document.getElementById('estilo-configuracion');
  if (!estilo) { estilo = document.createElement('style'); estilo.id = 'estilo-configuracion'; document.head.appendChild(estilo); }
  estilo.textContent = reglas.length ? reglas.join(',\n') + ' { display: none !important; }' : '';
}

function _htmlConfigCampos(e, sinTabla) {
  const bloques = Object.entries(ENTIDADES_CAMPOS).map(([ent, titulo]) => {
    const filas = CAMPOS_APP.filter(c => c.entidad === ent).map(c => {
      const fila = _cfgCampo(c.entidad, c.id);
      const k = `${c.entidad}-${c.id}`;
      return `<tr>
        <td><strong>${e(c.nombre)}</strong></td>
        <td><label style="display:flex;align-items:center;gap:6px;white-space:nowrap;cursor:pointer">
          <input type="checkbox" id="cfgcampo-activo-${k}" ${fila?.activo !== false ? 'checked' : ''} ${sinTabla ? 'disabled' : ''}> Visible</label></td>
        <td>${c.renombrable === false ? '<span style="font-size:12px;color:var(--text-muted)">—</span>'
          : `<input class="form-input" style="max-width:240px" maxlength="60" id="cfgcampo-nombre-${k}" value="${e(fila?.nombre || '')}" placeholder="${e(c.nombre)}" ${sinTabla ? 'disabled' : ''}>`}</td>
        <td><button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarConfigCampo('${c.entidad}','${c.id}')" ${sinTabla ? 'disabled' : ''}>Guardar</button></td>
      </tr>`;
    }).join('');
    return `<tr><td colspan="4" style="background:var(--bg);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)">${e(titulo)}</td></tr>${filas}`;
  }).join('');
  return `<div class="card" style="margin-top:20px">
    <div class="card-header"><div class="card-title">Campos</div></div>
    <div style="padding:4px 18px 14px">
      <p style="font-size:13px;color:var(--text-soft);margin:8px 0 10px">Oculta los datos que tu taller no rellena y cambia cómo se llaman. <strong>Ocultar no borra</strong>: lo que ya estaba escrito se conserva y vuelve a verse al enseñarlo otra vez. Solo están los campos que no son obligatorios.</p>
      ${sinTabla ? '<p style="font-size:13px;color:var(--warning)">Falta actualizar la base de datos de esta instalación (tablas <code>config_campos</code> y <code>config_acciones</code>). Hasta entonces, todo se ve como siempre.</p>' : ''}
      <div style="overflow-x:auto"><table>
        <thead><tr><th>Campo</th><th>Estado</th><th>Nombre en pantalla</th><th></th></tr></thead>
        <tbody>${bloques}</tbody>
      </table></div>
    </div>
  </div>`;
}

function _htmlConfigAcciones(e, sinTabla) {
  const filas = ACCIONES_APP.map(a => {
    const oculto = (DATA.configAcciones || []).some(c => c.id_accion === a.id && c.visible === false);
    const notas = [];
    if (a.modulo && !moduloActivo(a.modulo)) notas.push(`su módulo, «${e(nombreModulo(a.modulo))}», está apagado`);
    if (a.capa && CAPAS_INSTALACION && CAPAS_INSTALACION[a.capa] === false) notas.push('esta instalación no tiene esa parte encendida');
    return `<tr>
      <td><strong>${e(a.nombre)}</strong><div style="font-size:12px;color:var(--text-muted)">${e(a.que)}</div>
        ${notas.length ? `<div style="font-size:11px;color:var(--text-muted)">Ahora no se ve: ${notas.join('; ')}.</div>` : ''}</td>
      <td><label style="display:flex;align-items:center;gap:6px;white-space:nowrap;cursor:pointer">
        <input type="checkbox" id="cfgaccion-${a.id.replace('.', '-')}" ${oculto ? '' : 'checked'} ${sinTabla ? 'disabled' : ''}> Visible</label></td>
      <td><button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarConfigAccion('${a.id}')" ${sinTabla ? 'disabled' : ''}>Guardar</button></td>
    </tr>`;
  }).join('');
  return `<div class="card" style="margin-top:20px">
    <div class="card-header"><div class="card-title">Botones</div></div>
    <div style="padding:4px 18px 14px">
      <p style="font-size:13px;color:var(--text-soft);margin:8px 0 10px">Oculta los botones que tu taller no usa. <strong>Ocultar no es prohibir</strong>: si algo no se debe poder hacer, es un permiso, y eso lo decide el servidor según el rol. Si echas en falta un botón en esta lista, pídelo y se añade.</p>
      <div style="overflow-x:auto"><table>
        <thead><tr><th>Botón</th><th>Estado</th><th></th></tr></thead>
        <tbody>${filas}</tbody>
      </table></div>
    </div>
  </div>`;
}

async function guardarConfigCampo(entidad, id) {
  const k = `${entidad}-${id}`;
  const activo = document.getElementById('cfgcampo-activo-' + k)?.checked !== false;
  const nombre = (document.getElementById('cfgcampo-nombre-' + k)?.value || '').trim();
  showLoading('Guardando...');
  try {
    const { campo } = await callEdgeFunction('gestionar-configuracion', { accion: 'guardar_campo', entidad, campo_id: id, activo, nombre });
    DATA.configCampos = (DATA.configCampos || []).filter(c => !(c.entidad === entidad && c.campo_id === id));
    if (campo) DATA.configCampos.push(campo);
    aplicarCamposYBotones();
    renderAll();
    renderConfiguracion();
    showToast('Guardado', 'success');
  } catch (e) {
    showToast(e.message || 'No se pudo guardar', 'error');
  }
  hideLoading();
}

async function guardarConfigAccion(id) {
  const visible = document.getElementById('cfgaccion-' + id.replace('.', '-'))?.checked !== false;
  showLoading('Guardando...');
  try {
    const { accion } = await callEdgeFunction('gestionar-configuracion', { accion: 'guardar_accion', id_accion: id, visible });
    DATA.configAcciones = (DATA.configAcciones || []).filter(c => c.id_accion !== id);
    if (accion) DATA.configAcciones.push(accion);
    aplicarCamposYBotones();
    renderConfiguracion();
    showToast('Guardado', 'success');
  } catch (e) {
    showToast(e.message || 'No se pudo guardar', 'error');
  }
  hideLoading();
}
