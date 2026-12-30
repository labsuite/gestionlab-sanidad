// ============================================================
// MÓDULOS PROPIOS DEL TALLER (PFFP, 2026-12-30)
// ============================================================
// Cada instalación puede añadir sus módulos sin tocar el código común: viven en
// modulos-propios/<id>/modulo.js y se encienden en su archivo de configuración,
//   modulosPropios: ['temperaturas'],
// Este archivo los carga, los pone en el menú y les da su página. Las actualizaciones
// del código común no tocan ni esa carpeta ni ese archivo: nunca hay conflictos.
// Un módulo que falle no puede tumbar la app: se avisa y lo demás sigue funcionando.
//
// ⚠ `TALLER` es lo ÚNICO que usan los módulos propios. Es un compromiso con otros talleres:
// se le pueden añadir cosas, pero no quitar ni cambiar lo que ya hace. Lista completa y
// normas: docs/modulos-propios.md.

const MODULOS_PROPIOS = [];           // los registrados: { id, nombre, icono, que, roles, pintar, alSalir }
const MODULOS_PROPIOS_FALLIDOS = [];  // { id, motivo }: se enseñan en Configuración
let _moduloPropioCargando = null;     // id de la carpeta que se está leyendo

const _RE_ID_MODULO_PROPIO = /^[a-z][a-z0-9-]{1,30}$/;
const _ROLES_MODULO_PROPIO = ['Alumno', 'Profesor', 'Gestor', 'Administrador'];
const _paginaPropia = id => 'propio-' + id;
const _escPropio = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function _falloModuloPropio(id, motivo) {
  console.error(`Módulo propio «${id}»: ${motivo}`);
  if (!MODULOS_PROPIOS_FALLIDOS.some(f => f.id === id)) MODULOS_PROPIOS_FALLIDOS.push({ id, motivo });
}

/** Tablas propias: solo las que empiezan por local_. Lo común se lee con TALLER.datos. */
function _tablaPropia(tabla) {
  if (!/^local_[a-z0-9_]{1,50}$/.test(String(tabla))) {
    throw new Error(`«${tabla}» no es una tabla propia: su nombre tiene que empezar por local_`);
  }
  return _sbMigracion.from(tabla);
}

async function _leerFilas(tablaBase, { donde = {}, orden = null, ascendente = true, limite = 1000 } = {}) {
  let q = tablaBase.select('*');
  Object.entries(donde).forEach(([col, val]) => { q = val === null ? q.is(col, null) : q.eq(col, val); });
  if (orden) q = q.order(orden, { ascending: ascendente });
  const { data, error } = await q.limit(limite);
  if (error) throw new Error(_mensajeErrorPropio(error));
  return data || [];
}

async function _escrituraPropia(consulta) {
  if (previewRole) throw new Error('Estás en vista previa — sal de ese modo para guardar cambios reales');
  const { data: { session } } = await _sbMigracion.auth.getSession();
  if (!session?.access_token) {
    if (typeof _sesionCaducada === 'function') _sesionCaducada();
    throw new Error('Tu sesión ha caducado. Vuelve a entrar para guardar cambios.');
  }
  const { data, error } = await consulta();
  if (error) throw new Error(_mensajeErrorPropio(error));
  return data;
}

function _mensajeErrorPropio(error) {
  if (error.code === '42501') return 'No tienes permiso para hacer esto (reglas de acceso de la tabla).';
  if (error.code === '42P01' || error.code === 'PGRST205') return 'Falta crear la tabla de este módulo en la base de datos.';
  return error.message || 'No se pudo completar.';
}

const TALLER = Object.freeze({
  /** Versión de esta lista de funciones. Solo sube si se AÑADE algo. */
  version: 1,

  /** Da de alta el módulo. Se llama una vez desde modulos-propios/<id>/modulo.js. */
  registrar(def) {
    const id = String(def?.id || '');
    const carpeta = _moduloPropioCargando;
    if (!_RE_ID_MODULO_PROPIO.test(id)) throw new Error('el id solo puede llevar minúsculas, números y guiones');
    if (carpeta && carpeta !== id) throw new Error(`el id («${id}») tiene que ser el nombre de su carpeta («${carpeta}»)`);
    if (MODULOS_PROPIOS.some(m => m.id === id)) throw new Error('ya está registrado');
    if (!def.nombre || typeof def.pintar !== 'function') throw new Error('le falta el nombre o la función pintar');
    // Sin `roles`, el alumnado NO lo ve: abrírselo es una decisión, no un olvido.
    const roles = Array.isArray(def.roles) ? def.roles : ['Profesor', 'Gestor', 'Administrador'];
    const malo = roles.find(r => !_ROLES_MODULO_PROPIO.includes(r));
    if (malo) throw new Error(`«${malo}» no es un rol (${_ROLES_MODULO_PROPIO.join(', ')})`);
    MODULOS_PROPIOS.push({
      id, roles, pintar: def.pintar,
      nombre: String(def.nombre).slice(0, 40), icono: String(def.icono || '🧩'), que: String(def.que || 'Módulo propio de este taller.'),
    });
  },

  // ── Tablas propias (local_…). Quién lee y escribe lo deciden sus reglas de acceso. ──
  /** Filas de una tabla propia. Opciones: { donde: {columna: valor}, orden, ascendente, limite }. */
  async leer(tabla, opciones) {
    return _leerFilas(_tablaPropia(tabla), opciones);
  },
  /** Añade una fila. */
  async anadir(tabla, fila) {
    const t = _tablaPropia(tabla);
    return _escrituraPropia(() => t.insert(fila));
  },
  /** Cambia la fila con ese id. */
  async cambiar(tabla, id, cambios) {
    const t = _tablaPropia(tabla);
    const filas = await _escrituraPropia(() => t.update(cambios).eq('id', id).select('id'));
    if (!filas?.length) throw new Error('No se ha cambiado nada: la fila no existe o no tienes permiso.');
  },
  /** Borra la fila con ese id. */
  async borrar(tabla, id) {
    const t = _tablaPropia(tabla);
    const filas = await _escrituraPropia(() => t.delete().eq('id', id).select('id'));
    if (!filas?.length) throw new Error('No se ha borrado nada: la fila no existe o no tienes permiso.');
  },

  // ── Datos comunes, solo para leer. Son copias: cambiarlas no cambia nada en la app. ──
  datos: Object.freeze({
    equipos: () => DATA.equipos.map(e => ({ id: e.ID_Activo, nombre: [e.Tipo_Equipo, e.Marca, e.Modelo].filter(Boolean).join(' '), ubicacion: e.Ubicacion || '' })),
    ubicaciones: () => DATA.ubicaciones.map(u => ({ id: u.ID_Ubicacion, laboratorio: u.Laboratorio_Aula || '', descripcion: u.Descripcion_Completa || '' })),
    material: () => DATA.material.map(m => ({ id: m.ID_Material, nombre: m.Nombre || '', unidad: m.Unidad || '' })),
  }),
  /**
   * Filas de una tabla COMÚN, solo para leer y con los permisos de quien mira. Es para las
   * réplicas de un módulo común. ⚠ Las columnas de esas tablas sí pueden cambiar con una
   * actualización: usar antes TALLER.datos si llega. Mismas opciones que TALLER.leer().
   */
  async leerComun(tabla, opciones) {
    if (!/^[a-z][a-z0-9_]{1,62}$/.test(String(tabla))) throw new Error(`«${tabla}» no es el nombre de una tabla`);
    return _leerFilas(_sbMigracion.from(tabla), opciones);
  },

  // ── Quién mira y avisos ──
  /** 'Alumno' | 'Profesor' | 'Gestor' | 'Administrador' (respeta la vista previa de rol). */
  rol: () => getUserRole(),
  /** Escapa un texto. Obligatorio con TODO lo que venga de la base o de un formulario. */
  texto: _escPropio,
  fecha: d => formatDate(d),
  aviso: (mensaje, tipo = 'success') => showToast(String(mensaje), tipo),
  /** Vuelve a pintar el módulo (p. ej., después de guardar). */
  repintar: id => _pintarModuloPropio(String(id)),
});

// ── Carga ───────────────────────────────────────────────────

function _cargarScriptPropio(id) {
  return new Promise(resolve => {
    const s = document.createElement('script');
    let hecho = false;
    const fin = motivo => {
      if (hecho) return;
      hecho = true;
      clearTimeout(reloj);
      window.removeEventListener('error', alFallar);
      _moduloPropioCargando = null;
      if (motivo) _falloModuloPropio(id, motivo);
      else if (!MODULOS_PROPIOS.some(m => m.id === id)) _falloModuloPropio(id, 'su modulo.js no llama a TALLER.registrar()');
      resolve();
    };
    // Un error al ejecutar el script no dispara s.onerror: llega a window. Viene de su carpeta
    // o, si lo rechaza TALLER.registrar(), de este mismo archivo (js/modulos-propios.js).
    const alFallar = e => {
      if (/\/modulos-propios(\/|\.js)/.test(String(e.filename || ''))) fin(String(e.message).replace(/^Uncaught (Error: )?/, ''));
    };
    window.addEventListener('error', alFallar);
    const reloj = setTimeout(() => fin('tarda demasiado en cargar'), 8000);
    s.onload = () => fin();
    s.onerror = () => fin(`no se encuentra modulos-propios/${id}/modulo.js`);
    _moduloPropioCargando = id;
    s.src = `modulos-propios/${id}/modulo.js`;
    document.head.appendChild(s);
  });
}

/** Se llama al arrancar, antes de entrar. Sin módulos propios no hace nada. */
async function cargarModulosPropios() {
  const lista = Array.isArray(CENTRO.modulosPropios) ? [...new Set(CENTRO.modulosPropios.map(String))] : [];
  for (const id of lista) {   // de uno en uno y en su orden: es el orden del menú
    if (_RE_ID_MODULO_PROPIO.test(id)) await _cargarScriptPropio(id);
    else _falloModuloPropio(id, 'nombre no válido: minúsculas, números y guiones');
  }
  if (!MODULOS_PROPIOS.length) return;

  const contenido = document.querySelector('.content');
  const antesDe = [...document.querySelectorAll('.sidebar-nav .nav-section-label')].find(l => l.textContent.trim() === 'Mi cuenta');
  const etiqueta = document.createElement('div');
  etiqueta.className = 'nav-section-label';
  etiqueta.style.marginTop = '12px';
  etiqueta.textContent = 'Propios del taller';
  antesDe.before(etiqueta);

  MODULOS_PROPIOS.forEach(m => {
    const pagina = _paginaPropia(m.id);
    const div = document.createElement('div');
    div.className = 'page';
    div.id = 'page-' + pagina;
    contenido.appendChild(div);

    const nav = document.createElement('div');
    nav.className = 'nav-item';
    nav.setAttribute('onclick', `showPage('${pagina}')`);
    nav.innerHTML = `<span class="nav-icon">${_escPropio(m.icono)}</span> ${_escPropio(m.nombre)}`;
    antesDe.before(nav);

    // Al catálogo de módulos: así se apaga y se renombra en Configuración como los demás.
    MODULOS_APP.push({ id: pagina, nombre: m.nombre, menu: 'entrada', paginas: [pagina], que: m.que, propio: true });
  });
}

/** Páginas propias que puede abrir ese rol (las usa getPermisos). */
function paginasPropias(rol) {
  return MODULOS_PROPIOS.filter(m => m.roles.includes(rol)).map(m => _paginaPropia(m.id));
}

/** Al entrar en una página: si es de un módulo propio, lo pinta. */
function pintarPaginaPropia(pagina) {
  const m = MODULOS_PROPIOS.find(x => _paginaPropia(x.id) === pagina);
  if (m) _pintarModuloPropio(m.id);
}

async function _pintarModuloPropio(id) {
  const m = MODULOS_PROPIOS.find(x => x.id === id);
  const cont = document.getElementById('page-' + _paginaPropia(id));
  if (!m || !cont) return;
  try {
    await m.pintar(cont);
  } catch (e) {
    console.error(`Módulo propio «${id}»:`, e);
    cont.innerHTML = `<div class="card"><div class="empty-state">
      <div class="empty-state-icon">🧩</div>
      <div class="empty-state-title">«${_escPropio(m.nombre)}» no se ha podido abrir</div>
      <div class="empty-state-text">${_escPropio(e?.message || 'Error desconocido')}<br>El resto de la app funciona con normalidad.</div>
    </div></div>`;
  }
}

/** Aviso en Configuración con los módulos propios que no han cargado. */
function htmlModulosPropiosFallidos() {
  if (!MODULOS_PROPIOS_FALLIDOS.length) return '';
  return `<div class="card" style="margin-bottom:20px">
    <div class="card-header"><div class="card-title">Módulos propios que no han cargado</div></div>
    <div style="padding:4px 18px 14px;font-size:13px;color:var(--warning)"><ul style="margin:8px 0 0 18px">
      ${MODULOS_PROPIOS_FALLIDOS.map(f => `<li><strong>${_escPropio(f.id)}</strong>: ${_escPropio(f.motivo)}</li>`).join('')}
    </ul></div></div>`;
}
