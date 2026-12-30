// ============================================================
// CARGA DINÁMICA DE MODALES
// ============================================================
// Reintenta un fetch varias veces antes de rendirse — los 503 de GitHub Pages
// suelen ser puntuales (CDN propagando un despliegue reciente) y desaparecen
// al segundo intento.
async function _fetchConReintentos(url, intentos = 3, esperaMs = 500) {
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i === intentos) throw e;
      await new Promise(res => setTimeout(res, esperaMs * i));
    }
  }
}

async function loadModales() {
  const archivos = [
    'html/modales-equipos.html',
    'html/modales-catalogo.html',
    'html/modales-material.html',
    'html/modales-pedidos.html',
    'html/modales-mantenimiento.html',
    'html/modales-residuos.html',
    'html/modales-reservas.html',
    'html/modales-registros.html',
    'html/modales-congelados.html',
    'html/modales-verif-pipetas.html',
    'html/modal-vista-previa.html'
  ];
  try {
    const htmls = await Promise.all(archivos.map(f => _fetchConReintentos(f)));
    document.getElementById('modales-container').innerHTML = textoConMarca(htmls.join('\n'));  // «GestionLab» → nombre de esta instalación
  } catch(e) {
    console.error('Error cargando modales:', e);
    throw e;  // Relanzar para que initAuth no arranque con DOM incompleto
  }
}

// ============================================================
// UI HELPERS
// ============================================================
function v(id)        { return document.getElementById(id)?.value?.trim() || ''; }
function setText(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function sv(id, val)  { const el = document.getElementById(id); if (el) el.value = val; }

function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); editingRow = null; }

// `nota`: segunda línea, más pequeña (p. ej., «puede tardar»). Se borra en cada llamada.
function showLoading(msg = 'Cargando...', nota = '') {
  document.getElementById('loading-text').textContent = msg;
  const n = document.getElementById('loading-nota');
  if (n) n.textContent = nota;
  document.getElementById('loading').classList.add('show');
}
function hideLoading() { document.getElementById('loading').classList.remove('show'); }

// `duracion` (ms) para avisos largos que hay que poder leer (por defecto, 3 s).
function showToast(msg, type = '', duracion = 3000) {
  const c = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), duracion);
}

function mostrarToastConAccion(msg, labelBtn, callback, duracion = 5000) {
  const c = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast success';
  t.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px';
  t.innerHTML = `<span>${msg}</span><button onclick="this.closest('.toast').remove();(${callback})()" style="background:rgba(255,255,255,0.25);border:1px solid rgba(255,255,255,0.4);color:inherit;padding:3px 10px;border-radius:4px;cursor:pointer;font-size:12px;white-space:nowrap">${labelBtn}</button>`;
  c.appendChild(t);
  setTimeout(() => t.remove(), duracion);
}

function formatDate(d) {
  if (!d) return '';
  try { return new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
  catch { return d; }
}

function updateBadges() {
  // El Profesor cuenta solo las incidencias que ve (las de sus equipos, las que reportó y,
  // si la tiene marcada, la zona común): las mismas que su lista.
  const abiertas = DATA.incidencias.filter(i => {
    if (i.Estado !== 'Abierta' && i.Estado !== 'En gestión') return false;
    if (getUserRole() !== 'Profesor') return true;
    const eq = DATA.equipos.find(e => i.Equipo && (i.Equipo === e.ID_Activo || i.Equipo.startsWith(e.ID_Activo + ' ')));
    return eq ? veIncidenciasDeEquipo(eq) : false;
  }).length;
  const badgeInc = document.getElementById('badge-incidencias');
  if (badgeInc) { badgeInc.textContent = abiertas; badgeInc.style.display = abiertas > 0 ? '' : 'none'; }

  const pendientes = solicitudesPendientesVisibles().length;
  const badgeSol = document.getElementById('badge-solicitudes');
  if (badgeSol) { badgeSol.textContent = pendientes; badgeSol.style.display = pendientes > 0 ? '' : 'none'; }

  // Facturas que ha subido el proveedor por el link público y aún no ha leído
  // nadie. Mismo criterio que el banner del dashboard (facturasProveedorSinLeer)
  // y misma restricción de rol: solo las gestiona quien gestiona pedidos.
  const badgePed = document.getElementById('badge-pedidos');
  if (badgePed) {
    const nFacturas = puedeHacer('gestionarPedidos') ? facturasProveedorSinLeer().length : 0;
    badgePed.textContent = nFacturas;
    badgePed.style.display = nFacturas > 0 ? '' : 'none';
  }
}

function _updateBadgeResiduos() {
  const badge = document.getElementById('badge-residuos');
  if (!badge) return;
  // Los "pendientes de recogida" (estado cerrado) solo cuentan para Gestor/Admin,
  // que son quienes los ven y gestionan; el Profesor solo ve los niveles altos.
  const verRecogida = ['Administrador', 'Gestor'].includes(getUserRole());
  const nContenedores = DATA.contenedoresResiduo.filter(c =>
    (verRecogida && c.Estado === 'cerrado') || c.Nivel === '75%' || c.Nivel === 'lleno'
  ).length;
  const nConsultas = verRecogida ? DATA.consultasResiduo.filter(c => c.Estado === 'Pendiente').length : 0;
  const n = nContenedores + nConsultas;
  badge.textContent = n;
  badge.style.display = n > 0 ? '' : 'none';
}

function _updateBadgeMantenimiento() {
  const badgeMant = document.getElementById('badge-mantenimiento');
  if (!badgeMant) return;
  const curso = getCursoAcademico();
  const esAlumno = getUserRole() === 'Alumno';
  let pendientes = 0;
  DATA.equipos.forEach(eq => {
    DATA.planesMantenimiento
      .filter(p => {
        if (p.ID_Equipo !== eq.ID_Activo || p.Activo === 'FALSE') return false;
        if (esAlumno && !planDelAlumnado(p)) return false;
        return true;
      })
      .forEach(plan => {
        getPeriodosEsperados(plan, eq, curso).forEach(periodo => {
          // estadoPeriodoMant, no getRegistroMant: lo registrado por alumnado a la
          // espera de firma ya está hecho y no debe volver a pedirse.
          const est = estadoPeriodoMant(plan.ID_Plan, curso, periodo);
          if (est.tipo === 'pendiente' || est.tipo === 'en_curso' || est.tipo === 'aplazado_vencido') pendientes++;
        });
      });
  });
  // Al profesorado le cuentan además los mantenimientos que esperan su visto bueno.
  const porFirmar = esAlumno ? 0 : DATA.registroMantenimientos
    .filter(r => r.Curso_Academico === curso && r.Estado === 'pendiente_vb').length;
  const n = pendientes + porFirmar;
  badgeMant.textContent = n;
  badgeMant.style.display = n > 0 ? '' : 'none';
}

// ============================================================
// PERMISOS POR ROL
// ============================================================
const PERMISOS = {
  Alumno: {
    nav: ['dashboard', 'equipos', 'equipo-detalle', 'ubicar-equipos', 'inventariar-material', 'material', 'ubicaciones', 'mantenimiento', 'verif-pipetas', 'residuos-guia', 'residuos-contenedores', 'reservas', 'registros-uso', 'congelados', 'perfil', 'ayuda'],
    verIntervenciones: false, editarEquipos: false, crearIntervenciones: false,
    // Ejecutar los mantenimientos internos que no sean "solo profesorado". NO incluye marcar
    // "no aplica"/aplazar (eso es crearIntervenciones), y lo que finalizan queda en
    // 'pendiente_vb' hasta que un docente lo firma — ver gestionar-mantenimiento.
    registrarMantenimiento: true,
    crearIncidencias: false,
    gestionarIncidencias: false, configuracion: false, usuarios: false, dashboard: true,
    verProveedores: false, verUbicaciones: true, crearProveedores: false,
    verMaterial: true, editarMaterial: false, registrarConsumo: true,
    verPedidos: false, gestionarPedidos: false, crearSolicitudes: false, verTareas: false,
    reservarEquipos: true, gestionarReservas: false, configurarReservas: false,
  },
  Profesor: {
    // Páginas visibles
    nav: ['dashboard', 'equipos', 'equipo-detalle', 'ubicar-equipos', 'inventariar-material', 'intervenciones', 'incidencias',
          'mantenimiento', 'verif-pipetas', 'material', 'solicitudes', 'reparto-stock', 'proveedores', 'proveedor-detalle',
          'ubicaciones', 'usuarios', 'residuos-guia', 'residuos-contenedores', 'reservas', 'registros-uso', 'congelados', 'perfil', 'ayuda'],
    // Equipos: ve todos, pero solo edita e interviene en los suyos (comprobado en render)
    editarEquipos: false,       // controla el botón "Nuevo equipo"
    crearIntervenciones: true,  // permitido, pero filtrado por esResponsableDeEquipo()
    registrarMantenimiento: true,
    crearIncidencias: true,
    verIntervenciones: true,
    // Incidencias: solo ve y crea las suyas (filtrado en renderIncidencias)
    gestionarIncidencias: false,
    // Material: ve todo, consume/traslada, no edita catálogo ni crea pedidos
    verMaterial: true, editarMaterial: false, registrarConsumo: true,
    verPedidos: false, gestionarPedidos: false, crearSolicitudes: true,
    // Proveedores: los consulta; dar de alta/editar es de Admin/Gestor (gestionar-proveedor)
    verProveedores: true, verUbicaciones: true, crearProveedores: false,
    // Usuarios: ve todos; edita/borra solo Alumnos (comprobado en ubicaciones.js)
    usuarios: true, crearUsuarios: false,
    configuracion: false, dashboard: true, verTareas: true,
    reservarEquipos: true, gestionarReservas: false, configurarReservas: false,
  },
  Gestor: {
    nav: ['dashboard', 'equipos', 'equipo-detalle', 'ubicar-equipos', 'inventariar-material', 'intervenciones', 'incidencias', 'material', 'solicitudes', 'reparto-stock', 'pedidos', 'pedido-detalle', 'proveedores', 'proveedor-detalle', 'ubicaciones', 'usuarios', 'contabilidad', 'mantenimiento', 'verif-pipetas', 'residuos-guia', 'residuos-contenedores', 'reservas', 'registros-uso', 'congelados', 'perfil', 'ayuda'],
    verIntervenciones: true, editarEquipos: true, crearIntervenciones: true, crearIncidencias: true,
    registrarMantenimiento: true,
    gestionarIncidencias: true, configuracion: true, usuarios: true, dashboard: true,
    verProveedores: true, verUbicaciones: true, crearProveedores: true,
    verMaterial: true, editarMaterial: true, registrarConsumo: true,
    verPedidos: true, gestionarPedidos: true, crearSolicitudes: true, verTareas: true,
    usuarios: true, crearUsuarios: true,
    reservarEquipos: true, gestionarReservas: true, configurarReservas: true,
  },
  Administrador: {
    nav: ['dashboard', 'equipos', 'equipo-detalle', 'ubicar-equipos', 'inventariar-material', 'intervenciones', 'incidencias', 'material', 'solicitudes', 'reparto-stock', 'pedidos', 'pedido-detalle', 'proveedores', 'proveedor-detalle', 'ubicaciones', 'usuarios', 'contabilidad', 'mantenimiento', 'verif-pipetas', 'residuos-guia', 'residuos-contenedores', 'reservas', 'registros-uso', 'congelados', 'perfil', 'ayuda', 'configuracion'],
    verIntervenciones: true, editarEquipos: true, crearIntervenciones: true, crearIncidencias: true,
    registrarMantenimiento: true,
    gestionarIncidencias: true, configuracion: true, usuarios: true, dashboard: true,
    verProveedores: true, verUbicaciones: true, crearProveedores: true,
    verMaterial: true, editarMaterial: true, registrarConsumo: true,
    verPedidos: true, gestionarPedidos: true, crearSolicitudes: true, verTareas: true,
    usuarios: true, crearUsuarios: true,
    reservarEquipos: true, gestionarReservas: true, configurarReservas: true,
    eliminarItems: true,
  }
};

function getPermisos() {
  let base = PERMISOS[getUserRole()] || PERMISOS.Alumno;
  // Módulos propios del taller (js/modulos-propios.js): sus páginas, según su lista de roles.
  const propias = typeof paginasPropias === 'function' ? paginasPropias(getUserRole()) : [];
  if (propias.length) base = { ...base, nav: [...base.nav, ...propias] };
  // Módulos apagados en la pantalla Configuración (js/configuracion.js): sus páginas
  // salen de `nav`, así que desaparecen del menú y no se abren. Solo oculta: los
  // permisos del servidor no cambian.
  const fuera = typeof paginasApagadas === 'function' ? paginasApagadas() : null;
  if (!fuera?.size) return base;
  return { ...base, nav: base.nav.filter(pg => !fuera.has(pg)) };
}
function puedeHacer(accion) { return getPermisos()[accion] === true; }

// ============================================================
// VISTA PREVIA DE ROL (solo Administrador)
// ============================================================
// Simula la app tal como la vería otro rol/usuario sin necesidad de otra
// cuenta. La sesión real de Supabase sigue siendo la del Administrador, así
// que las escrituras se bloquean mientras dure la vista previa (ver
// callEdgeFunction en sheets.js) — es un modo de solo lectura. No persiste
// entre recargas (variables en memoria, no sessionStorage): un F5 siempre
// vuelve a la vista real.
let previewRole = null;   // 'Alumno' | 'Profesor' | 'Gestor' | null
let previewUser = null;   // fila de DATA.usuarios simulada, o null

function getRealUserRole() {
  if (!currentUser?.email) return 'Alumno';
  const emailNorm = currentUser.email.toLowerCase().trim();
  const u = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  if (u) return u?.Rol || 'Alumno';
  const sbU = DATA.sbUsuarios?.find(u => (u.email || '').toLowerCase().trim() === emailNorm);
  return sbU?.role || 'Alumno';
}

function getUserRole() {
  if (previewRole) return previewRole;
  return getRealUserRole();
}

/** Identidad usada para filtrar "mis" datos (incidencias, reservas, tareas...): la
 *  simulada durante la vista previa, o la real en caso contrario. */
function getEffectiveUser() {
  if (previewUser) return { email: (previewUser.Email || '').toLowerCase().trim(), name: previewUser.Nombre || '' };
  return { email: currentUser?.email || '', name: currentUser?.name || '' };
}

function abrirVistaPrevia() {
  if (getRealUserRole() !== 'Administrador') return;
  const selRol = document.getElementById('vp-rol');
  if (selRol) selRol.value = '';
  _poblarUsuariosVistaPrevia();
  openModal('modal-vista-previa');
}

function _poblarUsuariosVistaPrevia() {
  const rol = v('vp-rol');
  const selU = document.getElementById('vp-usuario');
  if (!selU) return;
  if (!rol) { selU.innerHTML = '<option value="">Elige un rol primero</option>'; selU.disabled = true; return; }
  const candidatos = DATA.usuarios
    .filter(u => u.Rol === rol && u.Activo !== 'FALSE')
    .sort((a, b) => (a.Nombre || '').localeCompare(b.Nombre || ''));
  selU.disabled = false;
  selU.innerHTML = candidatos.length
    ? candidatos.map(u => `<option value="${u.ID_Usuario}">${u.Nombre}</option>`).join('')
    : '<option value="">No hay usuarios activos con ese rol</option>';
}

function activarVistaPrevia() {
  const rol = v('vp-rol');
  const idUsuario = v('vp-usuario');
  if (!rol || !idUsuario) { showToast('Elige un rol y un usuario', 'error'); return; }
  const usuario = DATA.usuarios.find(u => u.ID_Usuario === idUsuario);
  if (!usuario) { showToast('Usuario no encontrado', 'error'); return; }
  previewRole = rol;
  previewUser = usuario;
  closeModal('modal-vista-previa');
  showApp();
  renderAll();
  showToast(`Viendo la app como ${usuario.Nombre} (${rol})`, '');
}

function salirVistaPrevia() {
  previewRole = null;
  previewUser = null;
  showApp();
  renderAll();
  showToast('Vista previa desactivada', '');
}

function _actualizarBannerVistaPrevia() {
  const banner = document.getElementById('banner-vista-previa');
  const btnAbrir = document.getElementById('btn-vista-previa');
  if (btnAbrir) btnAbrir.style.display = getRealUserRole() === 'Administrador' ? '' : 'none';
  if (!banner) return;
  if (previewRole && previewUser) {
    banner.style.display = 'flex';
    banner.querySelector('#banner-vista-previa-texto').textContent =
      `👁 Vista previa: viendo la app como ${previewUser.Nombre} (${previewRole})`;
  } else {
    banner.style.display = 'none';
  }
}

function showPage(page, opts) {
  const p = getPermisos();
  if (!p.nav.includes(page)) {
    const apagada = typeof paginasApagadas === 'function' && paginasApagadas().has(page);
    showToast(apagada ? 'Esta sección está apagada en esta instalación' : 'No tienes permiso para acceder a esta sección', 'error');
    return;
  }
  document.querySelectorAll('.page').forEach(pg => pg.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  // Verificación de pipetas es una subsección de Mantenimiento sin entrada en el menú:
  // queda marcado «Mantenimiento».
  const navActivo = page === 'verif-pipetas' ? 'mantenimiento' : page;
  document.querySelector(`.nav-item[onclick="showPage('${navActivo}')"]`)?.classList.add('active');
  const titles = {
    dashboard: 'Panel principal', equipos: 'Inventario de equipos', 'equipo-detalle': 'Ficha de equipo',
    'ubicar-equipos': 'Ubicar equipos', 'inventariar-material': 'Inventariar material nuevo',
    intervenciones: 'Intervenciones',
    incidencias: 'Incidencias', material: 'Material fungible', movimientos: 'Movimientos de material',
    solicitudes: 'Solicitudes de material', 'reparto-stock': 'Reparto de stock', pedidos: 'Pedidos', 'pedido-detalle': 'Detalle del pedido',
    proveedores: 'Proveedores', 'proveedor-detalle': 'Ficha de proveedor', ubicaciones: 'Ubicaciones', usuarios: 'Usuarios',
    contabilidad: 'Contabilidad', mantenimiento: 'Mantenimiento preventivo', 'verif-pipetas': 'Mantenimiento › Verificación de micropipetas',
    'residuos-guia': 'Guía de residuos', 'residuos-contenedores': 'Contenedores de residuos',
    reservas: 'Reservas de equipos', 'registros-uso': 'Registros de uso', congelados: 'Muestras congeladas', perfil: 'Mi perfil', ayuda: 'Ayuda',
    configuracion: 'Configuración'
  };
  const titulo = titles[page] || page;
  document.getElementById('page-title').textContent = typeof tituloConModulo === 'function' ? tituloConModulo(page, titulo) : titulo;
  // El panel principal se repinta al entrar: muchas acciones de otras secciones
  // cambian DATA sin repintarlo, y si no se quedaba con los avisos de antes.
  if (page === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
  if (page === 'perfil' && typeof renderPerfil === 'function') renderPerfil();
  if (page === 'configuracion' && typeof renderConfiguracion === 'function') renderConfiguracion();
  if (page === 'reparto-stock' && typeof renderRepartoStock === 'function') renderRepartoStock();
  if (page === 'verif-pipetas' && typeof renderVerifPipetas === 'function') renderVerifPipetas();
  if (page === 'ayuda' && typeof renderAyuda === 'function') {
    if (!opts?.desdeBotonAyuda) _ayudaAlEntrarPorMenu();
    renderAyuda();
  }
  if (page === 'inventariar-material' && typeof _invMatAlEntrar === 'function') _invMatAlEntrar();
  if (page.startsWith('propio-') && typeof pintarPaginaPropia === 'function') pintarPaginaPropia(page);
  // Cada cambio de sección es una entrada del historial, para que el «atrás»
  // del móvil vuelva a la sección anterior en vez de salir de la app.
  if (!_navDesdeHistorial) {
    if (!history.state?.page) history.replaceState({ page }, '');
    else if (history.state.page !== page) history.pushState({ page }, '');
  }
}

// ============================================================
// BOTÓN «ATRÁS» DEL MÓVIL
// Orden: cierra la ventana abierta → cierra el menú lateral → vuelve a la
// sección anterior. Solo sale de la app desde la primera sección.
// ============================================================
let _navDesdeHistorial = false;

window.addEventListener('popstate', e => {
  const actual = document.querySelector('.page.active')?.id.replace(/^page-/, '');
  if (!actual) return;   // aún en login

  const modales = document.querySelectorAll('.modal-overlay.open');
  const menuAbierto = document.querySelector('.sidebar.open');
  if (modales.length || menuAbierto) {
    if (modales.length) {
      // El botón ✕ de cada modal ya sabe limpiar lo suyo (chat, hilo…)
      const m = modales[modales.length - 1];
      const cerrar = m.querySelector('.modal-close');
      if (cerrar) cerrar.click(); else m.classList.remove('open');
    } else {
      closeSidebar();
    }
    // Deshacer el retroceso: seguimos en la misma sección
    history.pushState({ page: actual }, '');
    return;
  }

  const destino = e.state?.page;
  if (!destino || destino === actual) return;
  _navDesdeHistorial = true;
  try { showPage(destino); } finally { _navDesdeHistorial = false; }
});

function showApp() {
  // ── Bloqueo estricto: email no registrado → pantalla no autorizado ──────
  const emailNorm = (currentUser?.email || '').toLowerCase().trim();
  const userInDb  = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm)
    || DATA.sbUsuarios?.find(u => (u.email || '').toLowerCase().trim() === emailNorm && u.is_active !== false);
  if (!userInDb) {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('app').style.display = 'none';
    let noAuthEl = document.getElementById('no-auth-screen');
    if (!noAuthEl) {
      noAuthEl = document.createElement('div');
      noAuthEl.id = 'no-auth-screen';
      noAuthEl.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:var(--bg);z-index:9999';
      document.body.appendChild(noAuthEl);
    }
    noAuthEl.style.display = 'flex';
    noAuthEl.innerHTML = `
      <div style="text-align:center;max-width:420px;padding:40px 24px">
        <div style="font-size:48px;margin-bottom:16px">🔒</div>
        <div style="font-size:22px;font-weight:700;color:var(--text);margin-bottom:8px">Acceso no autorizado</div>
        <div style="font-size:14px;color:var(--text-muted);margin-bottom:24px;line-height:1.6">
          Tu cuenta <strong>(${currentUser?.email||''})</strong> no está registrada en ${NOMBRE_APP}.<br>
          Contacta con el administrador del laboratorio para solicitar acceso.
        </div>
        <button class="btn btn-secondary" onclick="signOut()" style="font-size:14px">↩ Cerrar sesión</button>
      </div>`;
    return;
  }
  document.getElementById('auth-screen').style.display = 'none';
  const _rec = document.getElementById('recovery-screen'); if (_rec) _rec.style.display = 'none';
  document.getElementById('app').style.display = 'block';
  const rol = getUserRole();
  const p = PERMISOS[rol] || PERMISOS.Alumno;
  document.getElementById('user-name').textContent = currentUser?.name || currentUser?.email || 'Usuario';
  // Ojo: el chip de usuario siempre muestra el rol REAL (no el simulado en vista
  // previa) — quien está viendo la app sigue siendo el Administrador real.
  document.getElementById('user-role').textContent = getRealUserRole();
  const avatarEl = document.getElementById('user-avatar');
  avatarEl.style.display = currentUser?.picture ? '' : 'none';
  avatarEl.src = currentUser?.picture || '';
  _actualizarBannerVistaPrevia();
  aplicarMenuSegunRol();

  showPage(p.dashboard ? 'dashboard' : (p.nav[0] || 'equipos'));
  _checkPendingNfcAction();
  if (typeof _restaurarVentanasTrasSesion === 'function') _restaurarVentanasTrasSesion();
}

/** Menú lateral según el rol y los módulos encendidos. Se vuelve a llamar al guardar
 *  la configuración de un módulo. */
function aplicarMenuSegunRol() {
  const p = getPermisos();
  document.querySelectorAll('.nav-item').forEach(el => {
    const onclick = el.getAttribute('onclick') || '';
    const match = onclick.match(/showPage\('(\w[\w-]*)'\)/);
    if (match) el.style.display = p.nav.includes(match[1]) ? '' : 'none';
  });

  const labelCatalogo = document.getElementById('label-catalogo');
  if (labelCatalogo) labelCatalogo.style.display = (p.verProveedores || p.verUbicaciones) ? '' : 'none';

  const btnNuevoProv = document.querySelector('#page-proveedores .btn-primary');
  if (btnNuevoProv) btnNuevoProv.style.display = p.crearProveedores ? '' : 'none';

  const navPedidos = document.getElementById('nav-pedidos');
  if (navPedidos) navPedidos.style.display = (p.verPedidos && p.nav.includes('pedidos')) ? '' : 'none';

  const labelCompras = document.getElementById('label-compras');
  if (labelCompras) labelCompras.style.display = ((p.verPedidos && p.nav.includes('pedidos')) || p.nav.includes('contabilidad')) ? '' : 'none';

  // Nombres propios de los módulos y grupos del menú que se han quedado vacíos
  if (typeof aplicarModulosMenu === 'function') aplicarModulosMenu();
  // Campos ocultos o renombrados y botones ocultos (js/configuracion.js)
  if (typeof aplicarCamposYBotones === 'function') aplicarCamposYBotones();
}

function aplicarPermisosUI() {
  const p = getPermisos();
  const btnNuevoEquipo = document.querySelector('#page-equipos .btn-primary');
  if (btnNuevoEquipo) btnNuevoEquipo.style.display = p.editarEquipos ? '' : 'none';
  const btnNuevaInt = document.querySelector('#page-intervenciones .btn-primary');
  if (btnNuevaInt) btnNuevaInt.style.display = p.crearIntervenciones ? '' : 'none';
  const btnNuevoProv = document.querySelector('#page-proveedores .btn-primary');
  if (btnNuevoProv) btnNuevoProv.style.display = p.crearProveedores ? '' : 'none';
  const btnNuevoMat = document.querySelector('#page-material .btn-primary');
  if (btnNuevoMat) btnNuevoMat.style.display = p.editarMaterial ? '' : 'none';
  const btnConsumoMov = document.querySelector('#page-movimientos .btn-secondary');
  if (btnConsumoMov) btnConsumoMov.style.display = p.registrarConsumo ? '' : 'none';
  const btnEntradaMov = document.querySelector('#page-movimientos .btn-primary');
  if (btnEntradaMov) btnEntradaMov.style.display = p.editarMaterial ? '' : 'none';
  const btnNuevoPedido = document.querySelector('#page-pedidos .btn-primary');
  if (btnNuevoPedido) btnNuevoPedido.style.display = p.gestionarPedidos ? '' : 'none';
  const btnNuevoUser = document.querySelector('#page-usuarios .btn-primary');
  if (btnNuevoUser) btnNuevoUser.style.display = p.crearUsuarios ? '' : 'none';
  renderUbicaciones();
}

// ============================================================
// RENDER ALL
// ============================================================
function renderAll() {
  renderDashboard();
  renderTareas();
  renderEquipos();
  renderProximasVisitas();
  renderIntervenciones();
  renderIncidencias();
  renderProveedores();
  renderUbicaciones();
  renderUsuarios();
  renderMaterial();
  renderMovimientos();
  renderSolicitudes();
  if (typeof renderRepartoStock === 'function') renderRepartoStock();
  renderPedidos();
  renderContabilidad();
  poblarSelects();
  updateBadges();
  aplicarPermisosUI();
  renderMantenimiento();
  _updateBadgeMantenimiento();
  renderResiduosGuia();
  renderResiduosContenedores();
  _updateBadgeResiduos();
  renderReservas();
  _updateBadgeReservas();
  renderRegistrosUso();
  _updateBadgeRegistrosUso();
  renderCongelados();
  renderUbicarEquipos();
  _ubicRenderAviso();
  renderInventariarMaterial();
  _invMatRenderAviso();
  renderPerfil();
  _avisarSesionesAbiertasAntiguas();
}

// ============================================================
// POBLAR SELECTS
// ============================================================
function poblarSelects() {
  const setOptions = (id, opts) => {
    const el = document.getElementById(id);
    if (!el) return;
    const current = el.value;
    el.innerHTML = '<option value="">Seleccionar...</option>' + opts.map(o => `<option value="${o}">${o}</option>`).join('');
    if (current) el.value = current;
  };

  const ubicNames    = DATA.ubicaciones.filter(u => u.Activa !== 'FALSE').map(u => u.ID_Ubicacion + (u.Laboratorio_Aula ? ' – ' + u.Laboratorio_Aula : ''));
  const proveedoresNames = DATA.proveedores.filter(p => p.Activo !== 'FALSE').map(p => p.Nombre_Proveedor);

  // eq-ubicacion y eq-responsable son autocompletes, no selects estáticos
  ['eq-proveedor-compra', 'eq-proveedor-sat'].forEach(id => setOptions(id, proveedoresNames));
}

// ============================================================
// NFC — Detección de acción pendiente desde URL
// ============================================================
function _checkPendingNfcAction() {
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (!action) return;
  history.replaceState(history.state, '', window.location.pathname);

  if (action === 'transfer') {
    const armario = params.get('armario');
    if (!armario) return;
    setTimeout(() => {
      if (typeof openModalTransferenciaArmario === 'function') {
        openModalTransferenciaArmario(armario);
      }
    }, 400);
  }

  if (action === 'adicion') {
    const categoria = params.get('cont-cat');
    const lab       = params.get('cont-lab');
    if (!categoria || !lab) return;
    setTimeout(() => {
      if (typeof _abrirAdicionPorNfc === 'function') {
        _abrirAdicionPorNfc(categoria, lab);
      }
    }, 400);
  }

  if (action === 'congelados') {
    const caja = params.get('caja');
    const congelador = params.get('congelador');
    if (!caja && !congelador) return;
    setTimeout(() => {
      if (typeof _abrirCongeladosPorNfc === 'function') _abrirCongeladosPorNfc(caja, congelador);
    }, 400);
  }

  if (action === 'registro-uso') {
    const tipo   = params.get('tipo');
    const equipo = params.get('equipo');
    if (!tipo || !equipo) return;
    setTimeout(() => {
      if (typeof _abrirRegistroPorNfc === 'function') {
        _abrirRegistroPorNfc(tipo, equipo);
      }
    }, 400);
  }
}

