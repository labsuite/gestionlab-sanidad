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
  { id: 'material',       nombre: 'Material fungible',      menu: 'seccion', paginas: ['material', 'movimientos', 'solicitudes', 'reparto-stock', 'inventariar-material'],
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
  const m = MODULOS_APP.find(x => x.paginas[0] === pagina && x.menu === 'entrada' && (x.propio || _filaConfigModulo(x.id)?.nombre));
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
  cont.innerHTML = capas + (typeof htmlModulosPropiosFallidos === 'function' ? htmlModulosPropiosFallidos() : '') + modulos + _htmlConfigCampos(e, sinTablaCampos) + _htmlConfigAcciones(e, sinTablaCampos) + _htmlConfigCamposPropios(e);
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

// `input`: id del control del formulario (o lista de ids, si el mismo campo sale en
// varios formularios); se oculta su .form-group entero.
// `renombrable: false` en las casillas, cuyo texto lleva un icono.
// Fuera, a propósito: lo obligatorio (*), lo que decide permisos o cálculos (responsables,
// estado operativo, evaluaciones, formato del contenedor…) y «Supervisado por» del
// mantenimiento, que es la firma del profesorado sobre lo que hace el alumnado.
const CAMPOS_APP = [
  { entidad: 'equipo', id: 'modelo',                     nombre: 'Modelo',                          input: 'eq-modelo' },
  { entidad: 'equipo', id: 'numero_serie',               nombre: 'Nº de serie',                     input: 'eq-serie' },
  { entidad: 'equipo', id: 'modulos_responsables',       nombre: 'Módulo(s) responsable(s)',        input: 'eq-modulos-responsables' },
  { entidad: 'equipo', id: 'fecha_adquisicion',          nombre: 'Fecha adquisición',               input: 'eq-fecha-adq' },
  { entidad: 'equipo', id: 'coste',                      nombre: 'Coste (€, con IVA)',              input: 'eq-coste' },
  { entidad: 'equipo', id: 'origen_financiacion',        nombre: 'Origen financiación',             input: 'eq-financiacion' },
  { entidad: 'equipo', id: 'proveedor_compra',           nombre: 'Proveedor de compra',             input: 'eq-proveedor-compra' },
  { entidad: 'equipo', id: 'proveedor_servicio_tecnico', nombre: 'Proveedor servicio técnico',      input: 'eq-proveedor-sat' },
  { entidad: 'equipo', id: 'protocolo_uso',              nombre: 'Protocolo de uso',                input: 'eq-protocolo-uso' },
  { entidad: 'equipo', id: 'manual_ficha_tecnica',       nombre: 'Manual / instrucciones (PDF)',    input: 'eq-pdf-input' },
  { entidad: 'equipo', id: 'observaciones',              nombre: 'Observaciones',                   input: 'eq-observaciones' },
  { entidad: 'incidencia', id: 'urgencia',               nombre: 'Urgencia',                        input: 'inc-urgencia' },
  { entidad: 'incidencia', id: 'relacionada',            nombre: '¿Reaparece un problema ya resuelto?', input: 'inc-relacionada' },
  { entidad: 'intervencion', id: 'descripcion',          nombre: 'Descripción de la tarea',         input: 'act-descripcion' },
  { entidad: 'intervencion', id: 'coste',                nombre: 'Coste (€, sin IVA)',              input: 'act-coste' },
  { entidad: 'intervencion', id: 'observaciones',        nombre: 'Observaciones',                   input: 'act-observaciones' },
  { entidad: 'intervencion', id: 'adjunto',              nombre: 'Documento adjunto (factura, informe técnico…)', input: 'act-pdf-input' },
  { entidad: 'mantenimiento', id: 'observaciones',       nombre: 'Observaciones',                   input: 'mant-observaciones' },
  { entidad: 'material', id: 'unidades_extra',           nombre: 'Unidades adicionales (opcional)', input: 'mat-unidades-extra' },
  { entidad: 'material', id: 'proveedor',                nombre: 'Proveedor habitual',              input: 'mat-proveedor' },
  { entidad: 'material', id: 'material_comun',           nombre: 'Material común del departamento', input: 'mat-comun', renombrable: false },
  { entidad: 'material', id: 'reutilizable',             nombre: 'Reutilizable',                    input: 'mat-reutilizable', renombrable: false },
  { entidad: 'material', id: 'observaciones',            nombre: 'Observaciones',                   input: 'mat-observaciones' },
  { entidad: 'movimiento', id: 'motivo',                 nombre: 'Motivo',                          input: ['consumo-motivo', 'entrada-motivo'] },
  { entidad: 'movimiento', id: 'observaciones',          nombre: 'Observaciones',                   input: ['consumo-obs', 'entrada-obs'] },
  { entidad: 'solicitud', id: 'urgencia',                nombre: 'Urgencia',                        input: ['sol-urgencia', 'edit-sol-urgencia'] },
  { entidad: 'solicitud', id: 'fecha_necesidad',         nombre: 'Fecha en que se necesita',        input: 'sol-fecha-necesidad' },
  { entidad: 'solicitud', id: 'proveedor',               nombre: 'Proveedor requerido',             input: ['sol-proveedor', 'edit-sol-proveedor'] },
  { entidad: 'solicitud', id: 'motivo',                  nombre: 'Motivo / para qué práctica',      input: ['sol-motivo', 'edit-sol-motivo'] },
  { entidad: 'solicitud', id: 'observaciones',           nombre: 'Observaciones',                   input: ['sol-obs', 'edit-sol-obs'] },
  { entidad: 'pedido', id: 'observaciones',              nombre: 'Observaciones',                   input: 'ped-obs' },
  { entidad: 'pedido', id: 'observaciones_linea',        nombre: 'Observaciones de cada línea',     input: ['linea-obs', 'edlinea-obs'] },
  { entidad: 'proveedor', id: 'persona_contacto',        nombre: 'Persona de contacto',             input: 'prov-contacto' },
  { entidad: 'proveedor', id: 'email',                   nombre: 'Email',                           input: 'prov-email' },
  { entidad: 'proveedor', id: 'telefono',                nombre: 'Teléfono',                        input: 'prov-telefono' },
  { entidad: 'proveedor', id: 'web',                     nombre: 'Web',                             input: 'prov-web' },
  { entidad: 'proveedor', id: 'observaciones',           nombre: 'Observaciones',                   input: 'prov-observaciones' },
  { entidad: 'ubicacion', id: 'zona',                    nombre: 'Localización (zona y posición)',  input: ['ubi-zona-sel', 'ubi-posicion'], renombrable: false },
  { entidad: 'ubicacion', id: 'subzona',                 nombre: 'Uso / contenido',                 input: 'ubi-subzona' },
  { entidad: 'ubicacion', id: 'descripcion_completa',    nombre: 'Observaciones',                   input: 'ubi-desc' },
  { entidad: 'congelados', id: 'compartimento',          nombre: 'Estante / rack / cajón',          input: 'caja-compartimento' },
  { entidad: 'congelados', id: 'descripcion_caja',       nombre: 'Descripción de la caja',          input: 'caja-descripcion' },
  { entidad: 'congelados', id: 'material',               nombre: 'Material del inventario',         input: 'muestra-material' },
  { entidad: 'congelados', id: 'abreviatura',            nombre: 'Abreviatura (para la casilla)',   input: 'muestra-abreviatura' },
  { entidad: 'congelados', id: 'pase',                   nombre: 'Pase',                            input: 'muestra-pase' },
  { entidad: 'congelados', id: 'fecha_congelacion',      nombre: 'Fecha de congelación',            input: 'muestra-fecha' },
  { entidad: 'congelados', id: 'caducidad',              nombre: 'Caducidad',                       input: 'muestra-caducidad' },
  { entidad: 'congelados', id: 'observaciones',          nombre: 'Observaciones de la muestra',     input: 'muestra-observaciones' },
  { entidad: 'residuos', id: 'zona',                     nombre: 'Zona del contenedor',             input: 'cont-zona' },
  { entidad: 'residuos', id: 'observaciones',            nombre: 'Observaciones al echar un residuo', input: 'adic-observaciones' },
];
// Orden y título de cada grupo en la pantalla; `modulo`: si está apagado, se avisa.
const ENTIDADES_CAMPOS = {
  equipo:        { titulo: 'Ficha de equipo' },
  incidencia:    { titulo: 'Aviso de avería (incidencia)', modulo: 'incidencias' },
  intervencion:  { titulo: 'Reparación o visita del servicio técnico', modulo: 'intervenciones' },
  mantenimiento: { titulo: 'Registro de un mantenimiento', modulo: 'mantenimiento' },
  material:      { titulo: 'Ficha de material', modulo: 'material' },
  movimiento:    { titulo: 'Consumo y entrada de material', modulo: 'material' },
  solicitud:     { titulo: 'Solicitud de material', modulo: 'solicitudes' },
  pedido:        { titulo: 'Pedido', modulo: 'pedidos' },
  proveedor:     { titulo: 'Ficha de proveedor' },
  ubicacion:     { titulo: 'Ficha de ubicación' },
  congelados:    { titulo: 'Cajas y muestras congeladas', modulo: 'congelados' },
  residuos:      { titulo: 'Residuos', modulo: 'residuos' },
};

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
    [].concat(c.input).forEach(idInput => {
    const grupo = document.getElementById(idInput)?.closest('.form-group');
    if (grupo) {
      grupo.dataset.campo = clave;
      const lab = c.renombrable === false ? null : grupo.querySelector('label');
      const txt = lab && [...lab.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
      if (txt) {
        if (lab.dataset.nombreOriginal === undefined) lab.dataset.nombreOriginal = txt.textContent.trim();
        txt.textContent = etiquetaCampo(c.entidad, c.id, lab.dataset.nombreOriginal) + ' ';
      }
    }
    });
    if (!campoVisible(c.entidad, c.id)) reglas.push(`[data-campo="${clave}"]`);
  });
  ACCIONES_APP.forEach(a => { if (!accionVisible(a.id)) reglas.push(`[data-accion="${a.id}"]`); });
  let estilo = document.getElementById('estilo-configuracion');
  if (!estilo) { estilo = document.createElement('style'); estilo.id = 'estilo-configuracion'; document.head.appendChild(estilo); }
  estilo.textContent = reglas.length ? reglas.join(',\n') + ' { display: none !important; }' : '';
}

function _htmlConfigCampos(e, sinTabla) {
  const bloques = Object.entries(ENTIDADES_CAMPOS).map(([ent, info]) => {
    const apagado = info.modulo && !moduloActivo(info.modulo)
      ? ` <span style="text-transform:none;font-weight:400;letter-spacing:0">· su módulo, «${e(nombreModulo(info.modulo))}», está apagado</span>` : '';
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
    return `<tr><td colspan="4" style="background:var(--bg);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)">${e(info.titulo)}${apagado}</td></tr>${filas}`;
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


// ── 4. Campos propios del centro (PFFP, 2026-11-30) ─────────
// Cada centro AÑADE campos a sus equipos, su material y sus ubicaciones, de una lista
// cerrada de tipos (texto, número, fecha, sí/no, lista). Definición en la tabla
// `campos_propios`; valores en la columna `extra` (jsonb) de cada ficha, así que un campo
// nuevo nunca es un cambio de esquema. El identificador (`campo_id`) lo saca el servidor
// del nombre al crearlo y ya no cambia: renombrar solo cambia la etiqueta.
// Quitar un campo no borra lo escrito: se queda en `extra`, sin verse.
const ENTIDADES_PROPIAS = {
  equipo:    { titulo: 'Equipos',     modal: 'modal-equipo' },
  material:  { titulo: 'Material',    modal: 'modal-material' },
  ubicacion: { titulo: 'Ubicaciones', modal: 'modal-ubicacion' },
};
const TIPOS_CAMPO_PROPIO = { texto: 'Texto', numero: 'Número', fecha: 'Fecha', booleano: 'Sí / no', lista: 'Lista de opciones' };
const _escCfg = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function camposPropiosDe(entidad) {
  return (DATA.camposPropios || []).filter(c => c.entidad === entidad)
    .sort((a, b) => (a.orden - b.orden) || String(a.etiqueta).localeCompare(String(b.etiqueta), 'es'));
}

/** Texto para enseñar un valor guardado. */
function textoCampoPropio(c, v) {
  if (v === undefined || v === null || v === '') return '';
  if (c.tipo === 'booleano') return v ? 'Sí' : '';
  if (c.tipo === 'fecha') return typeof formatDate === 'function' ? formatDate(v) : String(v);
  if (c.tipo === 'numero') return Number(v).toLocaleString('es-ES');
  return String(v);
}

function _controlCampoPropio(entidad, c, valor) {
  const id = `cp-${entidad}-${c.campo_id}`;
  const val = valor ?? '';
  if (c.tipo === 'booleano') {
    return `<div class="form-group"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:normal">
      <input type="checkbox" id="${id}" ${valor ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent)"> ${_escCfg(c.etiqueta)}</label></div>`;
  }
  let control;
  if (c.tipo === 'lista') {
    const opciones = [...(c.opciones || [])];
    // Si lo guardado ya no está entre las opciones, se ofrece igual para no perderlo
    if (val !== '' && !opciones.includes(val)) opciones.push(val);
    control = `<select id="${id}"><option value="">Seleccionar...</option>${opciones.map(o =>
      `<option value="${_escCfg(o)}" ${o === val ? 'selected' : ''}>${_escCfg(o)}</option>`).join('')}</select>`;
  } else {
    const tipo = c.tipo === 'numero' ? 'number" step="any' : c.tipo === 'fecha' ? 'date' : 'text" maxlength="1000';
    control = `<input type="${tipo}" id="${id}" value="${_escCfg(val)}">`;
  }
  return `<div class="form-group"><label for="${id}">${_escCfg(c.etiqueta)}</label>${control}</div>`;
}

/** Pinta los campos propios en el formulario de esa ficha (al abrirlo). */
function pintarCamposPropios(entidad, extra) {
  const ent = ENTIDADES_PROPIAS[entidad];
  if (!ent) return;
  let cont = document.getElementById('campos-propios-' + entidad);
  if (!cont) {
    const rejilla = document.querySelector(`#${ent.modal} .modal-body .form-grid`);
    if (!rejilla) return;
    cont = document.createElement('div');
    cont.className = 'form-group full';
    cont.id = 'campos-propios-' + entidad;
    rejilla.appendChild(cont);
  }
  const campos = DATA.camposPropiosDisponible === false ? [] : camposPropiosDe(entidad);
  cont.style.display = campos.length ? '' : 'none';
  cont.innerHTML = campos.length
    ? `<div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted);margin:6px 0 8px;padding-top:10px;border-top:1px solid var(--border)">Campos propios</div>
       <div class="form-grid form-grid-2">${campos.map(c => _controlCampoPropio(entidad, c, (extra || {})[c.campo_id])).join('')}</div>`
    : '';
}

/** Valores para guardar: lo que ya había (incluidos campos quitados) más lo del
 *  formulario. undefined si la instalación no tiene campos propios: entonces la ficha
 *  se guarda sin `extra` y el servidor no la toca. */
function leerCamposPropios(entidad, extraPrevio) {
  const campos = camposPropiosDe(entidad);
  if (!campos.length || DATA.camposPropiosDisponible === false) return undefined;
  const r = { ...(extraPrevio || {}) };
  campos.forEach(c => {
    const el = document.getElementById(`cp-${entidad}-${c.campo_id}`);
    if (!el) return;
    let v;
    if (c.tipo === 'booleano') v = el.checked ? true : null;
    else if (c.tipo === 'numero') v = el.value === '' ? null : Number(el.value);
    else v = el.value.trim();
    if (v === null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) delete r[c.campo_id];
    else r[c.campo_id] = v;
  });
  return r;
}

/** Los campos propios como casillas de la ficha (misma función `detalle` de la pantalla). */
function htmlCamposPropiosFicha(entidad, extra, detalle) {
  return camposPropiosDe(entidad).map(c => detalle(_escCfg(c.etiqueta), _escCfg(textoCampoPropio(c, (extra || {})[c.campo_id])))).join('');
}

function _htmlConfigCamposPropios(e) {
  const sinTabla = DATA.camposPropiosDisponible === false;
  const dis = sinTabla ? 'disabled' : '';
  const bloques = Object.entries(ENTIDADES_PROPIAS).map(([ent, info]) => {
    const filas = camposPropiosDe(ent).map(c => {
      const k = `${ent}-${c.campo_id}`;
      return `<tr>
        <td><input class="form-input" style="max-width:220px" maxlength="60" id="cpcfg-etiqueta-${k}" value="${e(c.etiqueta)}" ${dis}></td>
        <td style="white-space:nowrap">${e(TIPOS_CAMPO_PROPIO[c.tipo] || c.tipo)}</td>
        <td>${c.tipo === 'lista' ? `<input class="form-input" style="max-width:260px" id="cpcfg-opciones-${k}" value="${e((c.opciones || []).join(', '))}" placeholder="Separadas por comas" ${dis}>` : '<span style="font-size:12px;color:var(--text-muted)">—</span>'}</td>
        <td><input class="form-input" type="number" style="width:70px" id="cpcfg-orden-${k}" value="${Number(c.orden) || 0}" ${dis}></td>
        <td style="white-space:nowrap">
          <button class="btn btn-secondary" style="padding:4px 12px" onclick="guardarCampoPropio('${ent}','${c.campo_id}','${c.tipo}')" ${dis}>Guardar</button>
          <button class="btn btn-secondary" style="padding:4px 10px" title="Quitar el campo" onclick="quitarCampoPropio('${ent}','${c.campo_id}')" ${dis}>Quitar</button>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="5" style="font-size:12px;color:var(--text-muted)">Ninguno todavía.</td></tr>`;
    return `<tr><td colspan="5" style="background:var(--bg);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)">${e(info.titulo)}</td></tr>${filas}`;
  }).join('');
  return `<div class="card" style="margin-top:20px">
    <div class="card-header"><div class="card-title">Campos propios</div></div>
    <div style="padding:4px 18px 14px">
      <p style="font-size:13px;color:var(--text-soft);margin:8px 0 10px">Añade los datos que tu taller necesita y la app no trae (por ejemplo, «Tipo de aguja» en las máquinas de coser). Salen al final del formulario de cada ficha y, en los equipos, también en su ficha. El tipo no se puede cambiar después. <strong>Quitar un campo no borra lo escrito</strong>: deja de verse.</p>
      ${sinTabla ? '<p style="font-size:13px;color:var(--warning)">Falta actualizar la base de datos de esta instalación (tabla <code>campos_propios</code> y columna <code>extra</code>). Hasta entonces no se pueden añadir.</p>' : ''}
      <div style="overflow-x:auto"><table>
        <thead><tr><th>Nombre</th><th>Tipo</th><th>Opciones</th><th>Orden</th><th></th></tr></thead>
        <tbody>${bloques}</tbody>
      </table></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
        <div><div style="font-size:12px;color:var(--text-muted);margin-bottom:3px">Ficha</div>
          <select class="form-input" id="cpnuevo-entidad" ${dis}>${Object.entries(ENTIDADES_PROPIAS).map(([k, i]) => `<option value="${k}">${e(i.titulo)}</option>`).join('')}</select></div>
        <div><div style="font-size:12px;color:var(--text-muted);margin-bottom:3px">Nombre</div>
          <input class="form-input" id="cpnuevo-etiqueta" maxlength="60" placeholder="Ej.: Tipo de aguja" ${dis}></div>
        <div><div style="font-size:12px;color:var(--text-muted);margin-bottom:3px">Tipo</div>
          <select class="form-input" id="cpnuevo-tipo" onchange="document.getElementById('cpnuevo-opciones-caja').style.display = this.value === 'lista' ? '' : 'none'" ${dis}>
            ${Object.entries(TIPOS_CAMPO_PROPIO).map(([k, t]) => `<option value="${k}">${e(t)}</option>`).join('')}</select></div>
        <div id="cpnuevo-opciones-caja" style="display:none"><div style="font-size:12px;color:var(--text-muted);margin-bottom:3px">Opciones</div>
          <input class="form-input" id="cpnuevo-opciones" placeholder="Separadas por comas" ${dis}></div>
        <button class="btn btn-primary" onclick="crearCampoPropio()" ${dis}>+ Añadir campo</button>
      </div>
    </div>
  </div>`;
}

const _listaOpciones = t => String(t || '').split(',').map(s => s.trim()).filter(Boolean);

async function _trasCambiarCampoPropio(campo, quitar) {
  if (quitar) DATA.camposPropios = (DATA.camposPropios || []).filter(c => !(c.entidad === quitar.entidad && c.campo_id === quitar.campo_id));
  if (campo) {
    DATA.camposPropios = (DATA.camposPropios || []).filter(c => !(c.entidad === campo.entidad && c.campo_id === campo.campo_id));
    DATA.camposPropios.push(campo);
  }
  renderAll();
  renderConfiguracion();
  showToast('Guardado', 'success');
}

async function crearCampoPropio() {
  const entidad = document.getElementById('cpnuevo-entidad')?.value;
  const etiqueta = (document.getElementById('cpnuevo-etiqueta')?.value || '').trim();
  const tipo = document.getElementById('cpnuevo-tipo')?.value;
  const opciones = _listaOpciones(document.getElementById('cpnuevo-opciones')?.value);
  if (!etiqueta) { showToast('Escribe el nombre del campo', 'error'); return; }
  if (tipo === 'lista' && !opciones.length) { showToast('Escribe las opciones, separadas por comas', 'error'); return; }
  const orden = camposPropiosDe(entidad).reduce((m, c) => Math.max(m, Number(c.orden) || 0), 0) + 1;
  showLoading('Guardando...');
  try {
    const { campo_propio } = await callEdgeFunction('gestionar-configuracion', { accion: 'crear_campo_propio', entidad, etiqueta, tipo, opciones, orden });
    await _trasCambiarCampoPropio(campo_propio);
  } catch (e) { showToast(e.message || 'No se pudo guardar', 'error'); }
  hideLoading();
}

async function guardarCampoPropio(entidad, campoId, tipo) {
  const k = `${entidad}-${campoId}`;
  const etiqueta = (document.getElementById('cpcfg-etiqueta-' + k)?.value || '').trim();
  const opciones = _listaOpciones(document.getElementById('cpcfg-opciones-' + k)?.value);
  const orden = Number(document.getElementById('cpcfg-orden-' + k)?.value) || 0;
  showLoading('Guardando...');
  try {
    const { campo_propio } = await callEdgeFunction('gestionar-configuracion', { accion: 'actualizar_campo_propio', entidad, campo_id: campoId, etiqueta, tipo, opciones, orden });
    await _trasCambiarCampoPropio(campo_propio);
  } catch (e) { showToast(e.message || 'No se pudo guardar', 'error'); }
  hideLoading();
}

async function quitarCampoPropio(entidad, campoId) {
  const c = camposPropiosDe(entidad).find(x => x.campo_id === campoId);
  if (!confirm(`¿Quitar el campo «${c?.etiqueta || campoId}»? Lo que ya esté escrito no se borra: deja de verse, y vuelve si se crea otra vez un campo con el mismo nombre.`)) return;
  showLoading('Guardando...');
  try {
    await callEdgeFunction('gestionar-configuracion', { accion: 'eliminar_campo_propio', entidad, campo_id: campoId });
    await _trasCambiarCampoPropio(null, { entidad, campo_id: campoId });
  } catch (e) { showToast(e.message || 'No se pudo quitar', 'error'); }
  hideLoading();
}
