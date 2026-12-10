// ============================================================
// CONFIGURACIÓN
// ============================================================
// Capturamos el hash de la URL cuanto antes: si venimos del enlace de
// recuperación de contraseña del email trae el token en el fragmento, y hay
// que leerlo antes de que nadie lo toque. Lo procesa initAuth() en auth.js.
window.__authRecoveryHash = window.location.hash || '';

// Configuración del centro: la deja js/centro.js, cargando config/<dominio>_<ruta>.js
// (desde 2026-11-28; antes estos valores iban escritos aquí). Sin ella la app NO
// arranca: nunca se usa la de otro centro como reserva, que conectaría con su base.
const CENTRO = window.GESTIONLAB_CENTRO;
if (!CENTRO || !CENTRO.supabaseUrl || !CENTRO.supabaseClavePublica || !CENTRO.appUrl) {
  const archivo = 'config/' + (window.__nombreConfigCentro || location.hostname) + '.js';
  document.addEventListener('DOMContentLoaded', () => {
    document.body.innerHTML = '<div style="max-width:560px;margin:15vh auto;padding:24px;font-family:sans-serif;line-height:1.5">'
      + '<h2>Falta la configuración del centro</h2>'
      + '<p>Esta instalación de GestionLab no tiene el archivo <code>' + archivo + '</code>, '
      + 'con la dirección de su base de datos. Hay que crearlo en el repositorio de la app '
      + '(ver la guía de instalación).</p></div>';
  });
  throw new Error('GestionLab: falta ' + archivo);
}

// URL de la app en producción. Las etiquetas NFC/QR se graban una vez y se
// quedan pegadas a una puerta durante años, así que su URL NO puede salir de
// window.location: basta generar la etiqueta desde un host viejo (o desde un
// index.html abierto en local) para grabar un tag que dará 404 para siempre.
// Pasó de verdad: al transferir el repo a la organización labsuite (2026-08-23)
// todas las etiquetas escritas antes quedaron apuntando a palomafedez.github.io,
// que ya no existe. De ahí que salga del archivo del centro y no de window.location.
const APP_URL = CENTRO.appUrl;

// Trebello — app del departamento donde la jefa tramita todos los pedidos.
// GestionLab le deposita ahí los de laboratorio (ver enviarPedidoATrebello en
// js/pedidos-acciones.js); esto es solo para enlazar al pedido desde la ficha,
// el envío de verdad lo hace la Edge Function 'enviar-a-trebello'. null = sin Trebello.
const TREBELLO_URL = CENTRO.trebelloUrl || null;

// ------------------------------------------------------------
// MARCA: nombre de la app, del centro e icono (2026-11-28)
// ------------------------------------------------------------
// Cada instalación pone los suyos en su archivo de configuración: un taller de
// bucodental no tiene por qué llamarse «GestionLab». Van en el archivo, y no en la base,
// porque se ven ANTES de entrar (la base no deja leer nada sin sesión). Sin ellos,
// «GestionLab» con el icono de laboratorio, como siempre: aquí sí vale un valor por defecto, porque el
// nombre no conecta con nada.
// El icono se elige con `icono:`: una palabra del catálogo (iconos.html lo enseña, con la
// palabra exacta de cada uno) o un icono propio en config/. Ver js/iconos.js.
// ── Presupuestos y facturas del proveedor (2026-12-07) ──────────────────
// Los dos están en documentos_proveedor. El presupuesto se reconoce por su
// carpeta, que decide el servidor al subirlo (subir-documento). Todo lo que
// es de la FACTURA (hoja de pedido, Trebello, revisión de precios cobrados)
// usa facturasProveedorDe(); nunca DATA.documentosProveedor a secas.
function esPresupuestoDoc(d) { return String(d?.Path || '').startsWith('presupuestos-proveedor/'); }
// Siempre en el orden en que se subieron (la base los da por ID, que no es eso).
const _porFechaSubida = (a, b) => String(a.Fecha_Subida || '').localeCompare(String(b.Fecha_Subida || ''));
function facturasProveedorDe(pedidoId) { return DATA.documentosProveedor.filter(d => d.Pedido === pedidoId && !esPresupuestoDoc(d)).sort(_porFechaSubida); }
function presupuestosProveedorDe(pedidoId) { return DATA.documentosProveedor.filter(d => d.Pedido === pedidoId && esPresupuestoDoc(d)).sort(_porFechaSubida); }
// Un pedido tiene UNA factura y UN presupuesto (2026-12-10): si se sube otro,
// es una versión corregida y sustituye a la anterior, que se guarda (se ve
// atenuada, se puede abrir o borrar) pero ya no cuenta para nada: ni Nº de
// factura, ni hoja, ni coste, ni Trebello. Cuenta el último subido.
function facturaVigenteDe(pedidoId) { return facturasProveedorDe(pedidoId).pop() || null; }
function presupuestoVigenteDe(pedidoId) { return presupuestosProveedorDe(pedidoId).pop() || null; }
// La factura vigente, si ya está leída (con artículos); si no, null.
function facturaLeidaVigenteDe(pedidoId) { const d = facturaVigenteDe(pedidoId); return (d?.Datos_Extraidos?.items || []).length ? d : null; }
function esDocSustituido(d) {
  const v = esPresupuestoDoc(d) ? presupuestoVigenteDe(d.Pedido) : facturaVigenteDe(d.Pedido);
  return !!v && v.ID_Documento !== d.ID_Documento;
}

// ── Precios e importes (2026-12-07) ─────────────────────────────────────
// Como en las facturas: el precio unitario NUNCA se redondea (0,234 €;
// 87,24 € / 36 escobillones); el único redondeo a céntimos es el del importe
// de cada renglón (precio × cantidad), y el total es la suma de esos importes.
function importeRenglon(precio, cantidad) {
  const x = (Number(precio) || 0) * (Number(cantidad) || 0);
  return Math.round(Number((x * 100).toFixed(6))) / 100;
}
// Precio que sale de dividir (importe ÷ cantidad): 6 decimales, solo para
// quitar el ruido de coma flotante.
function precioSinRedondear(n) { return Math.round(Number(n) * 1e6) / 1e6; }
// Para enseñar un precio unitario: 2 decimales si no tiene más; si no, hasta 4.
function fmtPrecioUnit(n) {
  const v = Number(n) || 0;
  if (Math.abs(v * 100 - Math.round(v * 100)) < 1e-6) return v.toFixed(2);
  return v.toFixed(4).replace(/0+$/, '');
}

const _sinTildes = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const NOMBRE_APP = String(CENTRO.nombreApp || '').trim() || 'GestionLab';
const ICONO_APP = iconoDeInstalacion(CENTRO.icono);
const NOMBRE_CENTRO = String(CENTRO.nombreCentro || '').trim();
const LOCALIDAD_CENTRO = String(CENTRO.localidad || '').trim();
const SIGLAS_CENTRO = String(CENTRO.siglasCentro || '').trim();

/** Final de las cuentas de GRUPO que corresponde a este archivo: @<nombre app>.<siglas>,
 * en minúsculas y sin tildes, espacios ni signos («Higiene Bucodental» + «XYZ» →
 * @higienebucodental.xyz). Es el que DEBERÍA haber; el vigente está guardado en la base
 * (ajuste `dominio_grupos`) y solo cambia con el botón «Renombrar las cuentas de grupo».
 * null si falta `siglasCentro` en el archivo. */
function dominioGruposCalculado() {
  const limpio = s => _sinTildes(s).replace(/[^a-z0-9]/g, '');
  const nombre = limpio(NOMBRE_APP), siglas = limpio(SIGLAS_CENTRO);
  return nombre && siglas ? '@' + nombre + '.' + siglas : null;
}

/** Cambia «GestionLab» y la dirección del CMA por los de esta instalación en textos
 * escritos de antemano (manual de Ayuda, hoja de recogida de pipetas…). */
function textoConMarca(t) {
  const web = APP_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return String(t ?? '')
    .replace(/labsuite\.github\.io\/gestionlab-sanidad/g, web)
    .replace(/GestionLab/g, NOMBRE_APP);
}

/** Pone nombre, centro e icono en la pantalla de entrada, el menú, el título de la
 * pestaña y el manifiesto (nombre de la app instalada). Se llama al cargar. */
function aplicarMarca() {
  const centroYLocalidad = [NOMBRE_CENTRO, LOCALIDAD_CENTRO].filter(Boolean).join(' · ');
  document.title = NOMBRE_CENTRO ? `${NOMBRE_APP} · ${NOMBRE_CENTRO}` : NOMBRE_APP;
  document.querySelectorAll('[data-marca="nombre"]').forEach(el => { el.textContent = NOMBRE_APP; });
  document.querySelectorAll('[data-marca="icono"]').forEach(el => {
    // La caja ya es verde y redondeada (CSS): dentro, solo el dibujo.
    const img = document.createElement('img');
    img.src = ICONO_APP.svg; img.alt = ''; img.style.cssText = 'width:100%;height:100%;display:block';
    el.replaceChildren(img);
  });
  document.querySelectorAll('[data-marca="centro"]').forEach(el => { el.textContent = NOMBRE_CENTRO; el.hidden = !NOMBRE_CENTRO; });
  document.querySelectorAll('[data-marca="centro-localidad"]').forEach(el => { el.textContent = centroYLocalidad; el.hidden = !centroYLocalidad; });
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', NOMBRE_APP);
  _ponerImagenesDelIcono().catch(e => console.warn('Icono de la instalación:', e.message));
}

/** Pestaña del navegador, iPhone y manifiesto (Android, ordenador) con el icono elegido.
 * Los del catálogo ya tienen sus PNG hechos; un icono propio los fabrica el navegador
 * aquí, a partir de su SVG (componerIcono, en js/iconos.js). */
async function _ponerImagenesDelIcono() {
  const abs = ruta => new URL(ruta, location.href).href;
  let png192, png512, cuadrado;
  if (ICONO_APP.propio) {
    [png192, png512, cuadrado] = await Promise.all([
      componerIcono(ICONO_APP.svg, 192, true), componerIcono(ICONO_APP.svg, 512, true), componerIcono(ICONO_APP.svg, 512, false)]);
  } else {
    [png192, png512, cuadrado] = [abs(ICONO_APP.png192), abs(ICONO_APP.png512), abs(ICONO_APP.cuadrado512)];
  }
  document.querySelectorAll('link[rel="icon"]').forEach(l => l.remove());
  const fav = document.createElement('link');
  fav.rel = 'icon'; fav.type = 'image/png'; fav.sizes = '192x192'; fav.href = png192;
  document.head.appendChild(fav);
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', cuadrado);
  const manifiesto = {
    name: document.title, short_name: NOMBRE_APP,
    description: `Gestión ${ICONO_APP.palabra === 'laboratorio' ? 'de laboratorio' : 'del taller'}${NOMBRE_CENTRO ? ' · ' + NOMBRE_CENTRO : ''}`,
    lang: 'es', dir: 'ltr', start_url: APP_URL, scope: APP_URL, display: 'standalone',
    background_color: '#f4f1ec', theme_color: '#2d5a3d',
    icons: [
      { src: png192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: png512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: cuadrado, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  const link = document.querySelector('link[rel="manifest"]');
  if (link) link.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(manifiesto));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aplicarMarca);
else aplicarMarca();

// Base para las URLs de etiquetas NFC/QR — siempre la de producción.
function urlEtiqueta(params) {
  return APP_URL + '?' + new URLSearchParams(params).toString();
}

// Búsqueda de los buscadores (2026-11-26): sin tildes ni mayúsculas y palabra a
// palabra — «barra agitacion» encuentra «Barra magnética de agitación», y
// «centrifuga eppendorf» la centrífuga de esa marca aunque marca y tipo vayan en
// campos distintos. `campos`: un texto o una lista de textos donde buscar.
function normalizarBusqueda(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
// La categoría del material se guarda con su descripción («EPI y seguridad —
// guantes, gafas…»): para buscar solo cuenta el nombre, o «guantes» sacaría
// las pantallas y todo lo demás de EPI.
function nombreCategoria(cat) {
  return String(cat || '').split(' — ')[0].trim();
}
function coincideBusqueda(campos, query) {
  const palabras = normalizarBusqueda(query).split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const texto = normalizarBusqueda([].concat(campos).join(' '));
  return palabras.every(p => texto.includes(p));
}

// Supabase de Trebello (ciclos, módulos, asignaciones usuario-módulo). PROVISIONAL hasta
// la pestaña de ciclos y módulos de Usuarios (propuesta 3 del plan del PFFP). Sin
// Trebello configurado, `_sb` es un sustituto que devuelve listas vacías, así que las
// lecturas de js/sheets.js siguen igual y la app funciona completa sin él.
const _sb = CENTRO.trebelloSupabase
  ? supabase.createClient(CENTRO.trebelloSupabase.url, CENTRO.trebelloSupabase.clavePublica)
  : { from: () => ({ select: () => Promise.resolve({ data: [], error: null }) }) };

// Proyecto Supabase propio de GestionLab — tablas y Edge Functions. La clave es la
// publishable (sb_publishable_…) desde 2026-11-28; el nombre de la constante se queda
// por no tocar todo lo que la usa.
const SUPABASE_MIGRACION_URL  = CENTRO.supabaseUrl;
const SUPABASE_MIGRACION_ANON = CENTRO.supabaseClavePublica;
// detectSessionInUrl:false — el login es solo email+contraseña, no hay OAuth ni
// magic links, así que no queremos que supabase-js toque el hash de la URL. El
// único caso con token en el fragmento es la recuperación de contraseña, y ese
// lo gestiona initAuth() a mano (setSession con el token del enlace).
const _sbMigracion = supabase.createClient(SUPABASE_MIGRACION_URL, SUPABASE_MIGRACION_ANON, {
  auth: { detectSessionInUrl: false }
});

// ============================================================
// ESTADO GLOBAL
// ============================================================
let currentUser  = null;
let editingRow   = null;
let pendingEqFileBase64 = null;
let _pendingSolicitudParaPedido = null;
let _pendingRecepcion           = null;

let DATA = {
  equipos: [], intervenciones: [], incidencias: [], tareasIntervencion: [],
  proveedores: [], ubicaciones: [], laboratorios: [], laboratoriosDisponible: false, usuarios: [],
  material: [], movimientos: [], solicitudes: [],
  pedidos: [], lineasPedido: [], ciclosModulos: [],
  materialUbicaciones: [], historicoPrecio: [], tareas: [],
  planesMantenimiento: [], registroMantenimientos: [], evaluacionesCurso: [],
  verifParametros: [], verifPreparaciones: [], verifSesiones: [],
  tiposResiduo: [], contenedoresResiduo: [], adicionesResiduo: [],
  revisionesInventario: [], consultasResiduo: [], excepcionesResiduoIa: [],
  propuestasUbicacion: [], propuestasMaterial: [], fichasAtributos: [],
  configReservas: [], reservas: [],
  registrosCabina: [], registrosAutoclave: [], registrosVitrina: [],
  cajasCongelado: [], muestrasCongeladas: [], usosMuestra: [],
  // Supabase
  sbUsuarios: [],   // usuarios de Supabase (id uuid, email, role, ciclo_principal…)
  userModulos: []   // asignaciones usuario→módulo enriquecidas con labs
};

// ============================================================
// MAPAS DE COLUMNAS
// ============================================================
const COLS = {
  equipos:            ['ID_Activo','Tipo_Equipo','Marca','Modelo','Numero_Serie','Ubicacion','Responsable','Fecha_Adquisicion','Origen_Financiacion','Proveedor_Compra','Proveedor_Servicio_Tecnico','Estado_Operativo','Periodicidad_Mantenimiento','Periodicidad_Custom','Fecha_Ultimo_Preventivo','Fecha_Proximo_Preventivo','Manual_Ficha_Tecnica','Observaciones','Coste','Protocolo_Uso','Tipo_Mantenimiento','Mes_Inicio_Temporada','Mes_Fin_Temporada','Evaluaciones_Uso'],
  intervenciones:     ['ID_Intervencion','Equipo','Tipo','Origen','Fecha_Planificada','Fecha_Realizacion','Realizado_Por','Tecnico_Externo','Proveedor','Descripcion_Actuacion','Resultado','Equipo_Operativo_Tras_Intervencion','URL_Adjunto','Factura_Asociada','Actualiza_Proximo_Preventivo','Observaciones','Nombre_Adjunto','Estado','Fecha_Estimada_Resolucion','Coste_Intervencion'],
  incidencias:        ['ID_Incidencia','Equipo','Reportado_Por','Fecha_Hora','Descripcion_Problema','Impacto','Urgencia','Estado','Intervencion_Generada','Relacionada_Con'],
  tareasIntervencion: ['ID_Tarea','ID_Intervencion','Descripcion','Resultado','Operativo','Observaciones'],
  proveedores:        ['ID_Proveedor','Nombre_Proveedor','Tipo_Proveedor','Persona_Contacto','Email_Contacto','Telefono','Web','Observaciones','Activo'],
  ubicaciones:        ['ID_Ubicacion','Laboratorio_Aula','Zona','Subzona','Descripcion_Completa','Activa'],
  usuarios:           ['ID_Usuario','Nombre','Email','Rol','Activo','Ubicaciones_Asignadas','Modulo','Ciclo_Principal','Puede_Revisar_Inventario','Grupos_Asignados'],
  material:           ['ID_Material','Nombre','Atributos','Categoria','Referencia_Proveedor','Proveedor','Unidad','Ubicacion','Stock_Actual','Stock_Minimo','Stock_Optimo','Observaciones','Gestion_Automatica'],
  movimientos:        ['ID_Movimiento','Material','ID_Material','Tipo','Cantidad','Usuario','Fecha','Motivo','Observaciones'],
  solicitudes:        ['ID_Solicitud','Material','ID_Material','Cantidad_Solicitada','Solicitante','Fecha','Motivo','Proveedor_Requerido','Estado','Lista_Pedido','Observaciones','Snooze_Hasta'],
  pedidos:            ['ID_Pedido','Nombre_Lista','Proveedor','Fecha_Creacion','Fecha_Presupuesto','Fecha_Aprobacion','Fecha_Pedido_Enviado','Fecha_Recepcion_Completa','Fecha_Factura','Estado','Numero_Presupuesto','Numero_Factura','Observaciones','Doc_Hoja_Generada','Doc_Hoja_Path','Doc_Hoja_Completada','Doc_Enviada_Jefatura','Ciclo','Modulo','Tipo','Gasto_Extra_Concepto','Gasto_Extra_Importe'],
  lineasPedido:       ['ID_Linea','Pedido','Material','ID_Material','Cantidad_Pedida','Cantidad_Recibida','Estado_Linea','Observaciones','Precio_Unitario','ID_Equipo'],
  ciclosModulos:      ['Ciclo','Modulo'],
  materialUbicaciones:['ID','ID_Material','ID_Ubicacion','Stock_Local','Stock_Minimo_Local','Stock_Optimo_Local','ID_Lote_Padre','Unidad_Lote'],
  historicoPrecio:    ['ID_Historico','Nombre_Material','ID_Material','ID_Pedido','ID_Linea','Proveedor','Fecha','Precio_Unitario'],
  tareas:             ['ID_Tarea','Email','Texto','Fecha_Limite','Completada','Fecha_Creacion'],
  planesMantenimiento:    ['ID_Plan','ID_Equipo','Tipo_Intervencion','Periodicidad','Operacion','Activo','Instrucciones','Solo_Profesorado'],
  registroMantenimientos: ['ID_Registro','ID_Plan','ID_Equipo','Curso_Academico','Periodo','Fecha_Realizacion','Realizado_Por','Supervisado_Por','Observaciones','Estado','Pasos','Fecha_Inicio','Iniciado_Por','Actualizado_En'],
  tiposResiduo:           ['ID_Residuo','Nombre','Descripcion','Riesgo','Contenedor_Tipo','Lab','Zona'],
  contenedoresResiduo:    ['ID_Contenedor','Categoria','Lab','Zona','Nivel','Estado','Fecha_Apertura','Fecha_Cierre','Fecha_Actualizacion','Actualizado_Por','Formato'],
  adicionesResiduo:       ['ID_Adicion','ID_Contenedor','ID_Residuo','Fecha','Usuario','Observaciones'],
  revisionesInventario:   ['ID_Revision','Fecha','ID_Material','Nombre_Material','Stock_App','Stock_Real','Diferencia','Usuario','Observaciones'],
  propuestasMaterial:     ['ID_Propuesta','Categoria','Tipo_Base','Nombre_Base','Atributos','Texto_Etiqueta','Nombre_Generado','Unidad','Cantidad','ID_Ubicacion','Foto_Path','ID_Material_Sugerido','IA_Extraido','IA_Avisos','Propuesto_Por','Email_Propuesto_Por','Observaciones','Fecha','Estado','Revisado_Por','Fecha_Revision','Notas_Revision','ID_Material_Creado'],
  fichasAtributos:        ['ID_Ficha','Categoria','Tipo_Base','Nombre_Base','Orden','Atributos','Activa'],
  propuestasUbicacion:    ['ID_Propuesta','ID_Equipo','ID_Ubicacion','No_Encontrado','Ubicacion_Anterior','Propuesto_Por','Email_Propuesto_Por','Observaciones','Fecha','Estado','Revisado_Por','Fecha_Revision','Notas_Revision'],
  consultasResiduo:       ['ID_Consulta','Fecha','Usuario','Descripcion','Ubicacion_Dejado','Estado','Categoria_IA','Guia_Provisional','Prioridad'],
  configReservas:         ['ID_Equipo','Politica','Params_Template','Max_Horas','Antelacion_Min_Horas'],
  reservas:               ['ID_Reserva','ID_Equipo','Usuario','Fecha_Inicio','Fecha_Fin','Condiciones','Proposito','Estado','Aprobado_Por','Observaciones_Admin','Inicio_Real','Fin_Real'],
  registrosCabina:        ['ID_Registro','ID_Equipo','Usuario','Fecha','Hora_Inicio','Hora_Fin','Practica_Tecnica','Nivel_Riesgo','Verificacion_Previa','Descontaminacion_Posterior','Incidencias','Estado'],
  registrosAutoclave:     ['ID_Registro','ID_Equipo','Usuario','Fecha','Hora_Inicio','Hora_Fin','Programa_Ciclo','Tipo_Carga','Resultado_Control','Incidencias','Estado'],
  registrosVitrina:       ['ID_Registro','ID_Equipo','Usuario','Fecha','Hora_Inicio','Hora_Fin','Practica_Tecnica','Productos_Quimicos','Verificacion_Previa','Limpieza_Posterior','Incidencias','Estado']
};

function rowToObj(row, type) {
  const keys = COLS[type];
  const o = {};
  keys.forEach((k, i) => o[k] = row[i] || '');
  return o;
}

function genId(prefix) {
  return prefix + Date.now().toString(36).toUpperCase().slice(-6);
}

// ============================================================
// HELPERS DE MATERIAL_UBICACIONES
// ============================================================

/** Devuelve los lotes por ubicación de un ID_Material */
function getMatUbics(idMaterial) {
  return DATA.materialUbicaciones.filter(u => u.ID_Material === idMaterial);
}

/** Calcula el stock total sumando los lotes. Si no hay lotes, usa Stock_Actual del ítem */
function getStockTotal(mat) {
  const lotes = getMatUbics(mat.ID_Material);
  if (!lotes.length) return parseFloat(mat.Stock_Actual) || 0;
  return lotes.reduce((sum, l) => sum + (parseFloat(l.Stock_Local) || 0), 0);
}

/** Calcula el stock mínimo total. Si no hay lotes, usa Stock_Minimo del ítem */
function getStockMinTotal(mat) {
  const lotes = getMatUbics(mat.ID_Material);
  if (!lotes.length) return parseFloat(mat.Stock_Minimo) || 0;
  return lotes.reduce((sum, l) => sum + (parseFloat(l.Stock_Minimo_Local) || 0), 0);
}

/**
 * Agrupa los lotes de un material por unidad (Unidad_Lote del lote, o la
 * Unidad del material si el lote no la sobreescribe) y suma stock/mínimo/
 * óptimo dentro de cada grupo. Sumar "2 botellas" + "2 goteros" en un solo
 * número no significa nada — un material con varios formatos (p.ej. una
 * botella madre alicuotada en goteros) puede ir sobrado de un formato y
 * escaso del otro al mismo tiempo. Esta es la base de stockBajoMinimo, de
 * getStockLabel y de la barra de progreso: cada formato se compara solo
 * contra su propio mínimo/óptimo, nunca contra la suma de todos.
 */
function gruposStockMaterial(mat) {
  const lotes = getMatUbics(mat.ID_Material);
  if (!lotes.length) {
    return [{
      unidad: mat.Unidad || '',
      stock: parseFloat(mat.Stock_Actual) || 0,
      minimo: parseFloat(mat.Stock_Minimo) || 0,
      optimo: parseFloat(mat.Stock_Optimo) || 0,
    }];
  }
  const grupos = {};
  const orden = [];
  lotes.forEach(l => {
    const u = (l.Unidad_Lote || mat.Unidad || '').trim();
    if (!(u in grupos)) { grupos[u] = { unidad: u, stock: 0, minimo: 0, optimo: 0 }; orden.push(u); }
    grupos[u].stock  += parseFloat(l.Stock_Local) || 0;
    grupos[u].minimo += parseFloat(l.Stock_Minimo_Local) || 0;
    grupos[u].optimo += parseFloat(l.Stock_Optimo_Local) || 0;
  });
  return orden.map(u => grupos[u]);
}

/**
 * Formato "de compra" bajo mínimo: el grupo con la unidad del propio material.
 * Es lo único que se pide a la casa comercial (solicitudes automáticas). Los
 * demás formatos son alícuotas (goteros sacados de una botella): no se compran,
 * se preparan — ver alicuotasBajoMinimo(). Devuelve el grupo o null.
 */
function formatoCompraBajoMinimo(mat) {
  const u0 = (mat.Unidad || '').trim();
  return gruposStockMaterial(mat).find(g => g.unidad === u0 && g.minimo > 0 && g.stock <= g.minimo) || null;
}

/**
 * Alícuotas bajo mínimo, para la pestaña «🧪 Alícuotas por preparar» de
 * Solicitudes (2026-12-01). Se calcula en directo: al registrar la alícuota
 * (✂️ subdividir) sube el stock y sale sola de la lista. `falta` = hasta el
 * óptimo del formato (o lo justo para superar el mínimo si no hay óptimo útil).
 * `madres`: botes con stock de otro formato, primero el bote del que salieron.
 */
function alicuotasBajoMinimo() {
  const res = [];
  DATA.material.forEach(mat => {
    const u0 = (mat.Unidad || '').trim();
    gruposStockMaterial(mat).forEach(g => {
      if (g.unidad === u0 || !(g.minimo > 0 && g.stock <= g.minimo)) return;
      const lotes = getMatUbics(mat.ID_Material);
      const formato = l => (l.Unidad_Lote || mat.Unidad || '').trim();
      const alicuotas = lotes.filter(l => formato(l) === g.unidad);
      const padres = new Set(alicuotas.map(l => l.ID_Lote_Padre).filter(Boolean));
      const madres = lotes.filter(l => formato(l) !== g.unidad && (parseFloat(l.Stock_Local) || 0) > 0)
        .sort((a, b) => (padres.has(b.ID) ? 1 : 0) - (padres.has(a.ID) ? 1 : 0));
      const objetivo = g.optimo > g.minimo ? g.optimo : g.minimo + 1;
      res.push({ mat, grupo: g, falta: Math.max(1, Math.ceil(objetivo - g.stock)), alicuotas, madres });
    });
  });
  return res;
}

/** True si ALGÚN formato del material (grupo por unidad) está por debajo de su propio mínimo */
function stockBajoMinimo(mat) {
  return gruposStockMaterial(mat).some(g => g.minimo > 0 && g.stock <= g.minimo);
}

/**
 * Etiqueta de stock total para mostrar en la fila principal.
 * Si todos los lotes comparten unidad (o no hay lotes), es "12 ml" como siempre.
 * Si hay lotes con Unidad_Lote distinta (p.ej. bote madre + alícuotas), agrupa
 * por unidad: "1 botella, 2 goteros".
 */
function getStockLabel(mat) {
  const grupos = gruposStockMaterial(mat);
  if (grupos.length <= 1) return `${getStockTotal(mat)} ${mat.Unidad || ''}`.trim();
  return grupos.map(g => `${g.stock} ${g.unidad}`.trim()).join(', ');
}

/**
 * Etiqueta de mínimo/óptimo para la fila principal — mismo criterio que
 * getStockLabel: si hay más de un formato, no se suman entre sí (un
 * "2 / 4" combinado de botellas+goteros no es una cifra real de nada).
 */
function getMinOptLabel(mat) {
  const grupos = gruposStockMaterial(mat);
  if (grupos.length <= 1) {
    const g = grupos[0];
    return `${g.minimo || '—'} / ${g.optimo || '—'}`;
  }
  return grupos.map(g => `${g.minimo || 0}/${g.optimo || 0} ${g.unidad}`.trim()).join(', ');
}

/** Nombre de la ubicación a partir de su ID */
// Desde 2026-11-21 una ubicación se muestra SIEMPRE con su zona y subzona,
// no solo con el código: nadie se sabe "205-ZC-2.3" de memoria, y lo que
// orienta es "Reactivos · Inferior". El código va primero (zona y subzona
// solas no identifican el sitio: hay siete "Izquierda · Encimera" en el 201).
// Si el laboratorio tiene apellido ("205 - Zona común", "207 - Residuos")
// también sale. Detrás, el uso/contenido ("Puntas y tubos"); las observaciones no.
//
// ⚠ ORDEN, en toda la app (Paloma, 2026-11-25): código – zona · localización · contenido,
// p. ej. «205-ZC-2.5 – Zona común · Inferior · Reactivos». Usar siempre getNombreUbicacion()
// o, en un desplegable ya agrupado por laboratorio y zona, nombreHuecoUbicacion(); no
// componer el texto a mano (había listas con el código al final o el contenido delante).
function getNombreUbicacion(idUbicacion) {
  const u = DATA.ubicaciones.find(u => u.ID_Ubicacion === idUbicacion);
  if (!u) return idUbicacion;
  const desc = descripcionUbicacion(u);
  return desc ? `${u.ID_Ubicacion} – ${desc}` : (u.Laboratorio_Aula ? `${u.ID_Ubicacion} – Lab ${u.Laboratorio_Aula}` : u.ID_Ubicacion);
}

/** «205-1.5.2 – 2º Cajón · Micropipetas»: para un desplegable que ya agrupa por laboratorio y
 *  zona (el primer tramo de la localización), el código y lo que queda: posición y contenido. */
function nombreHuecoUbicacion(u) {
  if (!u) return '';
  const resto = huecoUbicacion(u) || zonaUbicacion(u);
  return resto ? `${u.ID_Ubicacion} – ${resto}` : u.ID_Ubicacion;
}

// Desde 2026-11-25 una ubicación se describe con DOS ideas (las columnas
// conservan su nombre antiguo; scripts/reorganizar_ubicaciones_2026_11.py
// recolocó los datos):
//   Zona                 → LOCALIZACIÓN, de lo general a lo concreto:
//                          "Izquierda · 2º cajón". El primer tramo ("Izquierda")
//                          es el que agrupa en los desplegables (zonaUbicacion).
//   Subzona              → USO / CONTENIDO: "Micropipetas", "Puntas y tubos".
//   Descripcion_Completa → OBSERVACIONES: notas; no sale en las etiquetas.
const SEP_LOCALIZACION = ' · ';

function _juntarPartesUbicacion(lista) {
  const partes = [];
  lista.forEach(p => {
    p = (p || '').trim().replace(/\.$/, '');
    const k = p.toLowerCase();
    if (p && !partes.some(x => x.toLowerCase().includes(k))) partes.push(p);
  });
  return partes;
}

/** "Izquierda" — primer tramo de la localización: agrupa los desplegables. */
function zonaUbicacion(u) {
  return ((u && u.Zona) || '').split(SEP_LOCALIZACION)[0].trim();
}

/**
 * Zonas de un laboratorio, [{nombre, descripcion}], en el orden de su ficha (2026-12-07,
 * `laboratorios.zonas`). Sin esa columna (base sin la migración 20261207120000), las que
 * usan sus sitios, por orden alfabético.
 */
function zonasLaboratorio(lab) {
  const f = (DATA.laboratorios || []).find(l => l.Nombre === lab);
  if (f && Array.isArray(f.Zonas)) return f.Zonas;
  return [...new Set(DATA.ubicaciones.filter(u => (u.Laboratorio_Aula || '') === (lab || '')).map(zonaUbicacion).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es')).map(nombre => ({ nombre, descripcion: '' }));
}

/** Descripción de una zona en la ficha de su laboratorio ('' si no tiene). */
function descripcionZona(lab, zona) {
  return (zonasLaboratorio(lab).find(z => z.nombre === zona) || {}).descripcion || '';
}

/**
 * Ordena nombres de zona de un laboratorio como en su ficha; las que no están en ella, después
 * (por orden alfabético), y la de «sin zona» (sinZona) al final.
 */
function ordenarZonas(lab, nombres, sinZona = 'Sin zona') {
  const orden = zonasLaboratorio(lab).map(z => z.nombre);
  const pos = z => z === sinZona ? 1e6 + 1 : (orden.includes(z) ? orden.indexOf(z) : 1e6);
  return [...nombres].sort((a, b) => pos(a) - pos(b) || String(a).localeCompare(String(b), 'es'));
}

/** "2º cajón" — la localización sin su primer tramo. */
function posicionUbicacion(u) {
  return ((u && u.Zona) || '').split(SEP_LOCALIZACION).slice(1).join(SEP_LOCALIZACION).trim();
}

/** "Micropipetas" — qué se guarda ahí. */
function usoUbicacion(u) {
  return ((u && u.Subzona) || '').trim().replace(/\.$/, '');
}

/** "2º cajón · Micropipetas" — el hueco dentro de su zona: posición y uso. */
function huecoUbicacion(u) {
  if (!u) return '';
  return _juntarPartesUbicacion([posicionUbicacion(u), usoUbicacion(u)]).join(' · ');
}

/** "Zona común · Reactivos · Inferior" — localización y uso (y apellido del laboratorio) sin el código. */
function descripcionUbicacion(u) {
  if (!u) return '';
  const apellidoLab = ((u.Laboratorio_Aula || '').match(/^\d{3}\s*-\s*(.+)$/) || [])[1] || '';
  return _juntarPartesUbicacion([apellidoLab, u.Zona, usoUbicacion(u)]).join(' · ');
}

// ============================================================
// ZONA COMÚN — almacén central de suministro
// ============================================================
/** Palabras clave que identifican la ubicación "zona común" / almacén */
const ZONA_COMUN_KEYWORDS = ['zona común', 'zona comun', 'almacén', 'almacen', 'común', 'comun'];

// Qué laboratorio es el almacén se marca en la ficha del laboratorio (Ubicaciones → ✏️ en la
// cabecera del laboratorio, o «+ Nuevo laboratorio»; tabla `laboratorios`, 2026-12-06).
// Un sitio es del almacén si su laboratorio lo es. Sin la tabla (base sin la migración
// 20261206120000) vale la regla de antes: palabras «zona común» / «almacén» en el sitio, o el
// código «…-ZC…». Espejo en el servidor: _shared/almacen.ts.
function _laboratoriosAlmacen() {
  return new Set((DATA.laboratorios || []).filter(l => l.Es_Almacen).map(l => l.Nombre));
}

/** True si una ubicación es la zona común / almacén central */
function esZonaComun(idUbicacion) {
  const u = DATA.ubicaciones.find(u => u.ID_Ubicacion === idUbicacion);
  if (DATA.laboratoriosDisponible) return !!u && _laboratoriosAlmacen().has(u.Laboratorio_Aula);
  if (/(^|[-\s])ZC([-\s.]|$)/i.test(String(idUbicacion || ''))) return true;
  if (!u) return false;
  const texto = [u.Laboratorio_Aula, u.Zona, u.Subzona, u.Descripcion_Completa].join(' ').toLowerCase();
  return ZONA_COMUN_KEYWORDS.some(k => texto.includes(k));
}

/** El laboratorio que es el almacén (el primero, si hubiera varios), o '' */
function laboratorioAlmacen() {
  if (DATA.laboratoriosDisponible) return [..._laboratoriosAlmacen()].sort()[0] || '';
  const u = DATA.ubicaciones.find(x => x.Activa !== 'FALSE' && esZonaComun(x.ID_Ubicacion));
  return u ? (u.Laboratorio_Aula || '') : '';
}

/**
 * Nombres de los laboratorios, ordenados: los que tienen ficha (aunque aún no tengan sitios)
 * o, sin la tabla de laboratorios, los que usan los sitios.
 */
function listaLaboratorios() {
  const nombres = DATA.laboratoriosDisponible
    ? DATA.laboratorios.map(l => l.Nombre)
    : DATA.ubicaciones.map(u => u.Laboratorio_Aula);
  return [...new Set(nombres.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
}

/**
 * Dónde proponer guardar lo que entra (pedido recibido, compra aparte): en el almacén.
 * El sitio del almacén donde ya hay de ese material (el que más tiene); si allí no hay,
 * ninguno elegido pero el selector abierto en el almacén (`lab`). Sin almacén, lo de antes.
 */
function sugerenciaUbicacionEntrada(mat) {
  const lotes = mat ? getMatUbics(mat.ID_Material) : [];
  const enAlmacen = lotes.filter(l => !l.ID_Lote_Padre && esZonaComun(l.ID_Ubicacion))
    .sort((a, b) => (parseFloat(b.Stock_Local) || 0) - (parseFloat(a.Stock_Local) || 0));
  if (enAlmacen.length) return { valor: enAlmacen[0].ID_Ubicacion, lab: '' };
  const lab = laboratorioAlmacen();
  if (lab) return { valor: '', lab };
  return { valor: lotes.length === 1 ? lotes[0].ID_Ubicacion : ((mat && mat.Ubicacion) || ''), lab: '' };
}

/**
 * ¿Se le niega el gasto a este material en esta ubicación por ser el almacén?
 * La zona común es un almacén: de allí no se apunta gasto, se traslada al laboratorio.
 * Excepción (Paloma, 2026-11-25): el material marcado «🤝 Material común del departamento»
 * sí se gasta desde la zona común, porque de allí se lo llevan otros ciclos.
 * Espejo en el servidor: `consumo` de gestionar-material.
 */
function gastoBloqueadoEnAlmacen(mat, idUbicacion) {
  return esZonaComun(idUbicacion) && !(mat && mat.Material_Comun === true);
}

/**
 * True si el usuario actual (currentUser.name) figura como responsable del equipo.
 * El campo Responsable admite varios nombres separados por comas.
 */
function esResponsableDeEquipo(equipo) {
  if (!getEffectiveUser().email) return false;
  // Usar el Nombre de la tabla Usuarios (no currentUser.name de Google),
  // porque el campo Responsable almacena exactamente ese valor.
  const emailNorm = getEffectiveUser().email;
  const u = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  if (!u) return false;
  const miNombre = (u.Nombre || '').toLowerCase().trim();
  if (!miNombre) return false;
  const responsables = (equipo.Responsable || '').split(',').map(r => r.trim().toLowerCase());
  return responsables.some(r => r === miNombre);
}

/**
 * ¿Puede ACTUAR sobre este equipo (registrar/planificar/ejecutar actuaciones,
 * editar tareas, cerrar la incidencia)? Admin y Gestor siempre; un Profesor solo
 * si es responsable del equipo (campo Responsable, que se rellena por módulo o
 * por laboratorio). Ver las incidencias de la zona común no da permiso para
 * actuar. Acepta el objeto equipo o su ID_Activo. Espejo de
 * `requiereResponsableEquipo()` en supabase/functions/_shared/auth.ts.
 */
function puedeActuarEnEquipo(equipo) {
  if (!puedeHacer('crearIntervenciones')) return false;
  if (getUserRole() !== 'Profesor') return true;
  const eq = typeof equipo === 'string'
    ? DATA.equipos.find(e => e.ID_Activo === equipo.split(' – ')[0].trim())
    : equipo;
  return !!eq && esResponsableDeEquipo(eq);
}

/**
 * ¿Ve este docente las incidencias y actuaciones de este equipo? Las de los
 * equipos de los que es responsable y, si en su ficha tiene marcada la
 * «Zona común» (Labs accesibles → "ZC" en Ubicaciones_Asignadas), también las
 * de los equipos ubicados en la zona común, que no tienen un responsable claro.
 * Solo amplía lo que se VE; editar el equipo sigue siendo cosa del responsable.
 */
function veIncidenciasDeEquipo(equipo) {
  if (!equipo) return false;
  if (esResponsableDeEquipo(equipo)) return true;
  if (!esZonaComun(equipo.Ubicacion)) return false;
  const emailNorm = getEffectiveUser().email;
  const u = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  return String(u?.Ubicaciones_Asignadas || '').split(',').some(v => v.trim() === 'ZC');
}

// Una unidad es QUÉ se cuenta (caja, bote…), nunca CUÁNTO: el alumnado metía a
// menudo la cantidad en ese campo ("1", "25"). Devuelve la unidad limpia, o ''
// si no es una unidad. Espejo de unidadValida() en supabase/functions/_shared/material.ts.
function unidadValida(u) {
  const s = String(u ?? '').trim();
  return s && !/^[\d\s.,]+$/.test(s) ? s : '';
}
const MSG_UNIDAD_NUMERICA = 'En «unidad» va qué se cuenta (caja, bote, bolsa…), no cuántos: el número va en la cantidad';

/** Nombre de la partida (y del ciclo en la hoja de Trebello) del material común. */
const CICLO_MATERIAL_COMUN = 'Material común';

/**
 * ¿Esta línea de pedido es material común del departamento? Lo forzado en la
 * propia línea manda; si no, lo que diga la ficha del material. Espejo de
 * `lineaEsComun()` en supabase/functions/enviar-a-trebello/index.ts.
 */
function lineaEsComun(linea) {
  if (!linea) return false;
  if (linea.Tipo_Linea && linea.Tipo_Linea !== 'Material') return false; // equipo o servicio
  if (linea.Material_Comun === true || linea.Material_Comun === false) return linea.Material_Comun;
  // Mismo criterio de búsqueda que _materialDeLinea / buscarMaterialPorNombre.
  const mat = (linea.ID_Material && DATA.material.find(m => m.ID_Material === linea.ID_Material))
           || DATA.material.find(m => m.Nombre === linea.Material || (linea.Material || '').startsWith(m.Nombre));
  return !!(mat && mat.Material_Comun === true);
}

/**
 * Nombre y primer apellido, que es como consta el profesorado en los registros
 * ("Marta Rial"). Se quita el último apellido en vez de coger las dos
 * primeras palabras, porque hay nombres compuestos: "María José Otero Lema" →
 * "María José Otero", que con las dos primeras se quedaría sin apellido.
 * Espejo de `nombreCorto()` en supabase/functions/_shared/auth.ts.
 */
function _nombreCorto(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  return partes.length < 3 ? partes.join(' ') : partes.slice(0, -1).join(' ');
}

/**
 * Dominio de las cuentas de GRUPO del alumnado (`1cslcb@gestionlab.cma`).
 * Espejo de `DOMINIO_GRUPOS_ALUMNADO` / `esCuentaDeGrupo()` en
 * supabase/functions/_shared/auth.ts — aquí solo decide qué enseña la interfaz;
 * quien manda es siempre el servidor.
 */
const DOMINIO_GRUPOS_ALUMNADO = '@gestionlab.cma';

function _esCuentaDeGrupo(email) {
  return String(email || '').toLowerCase().trim().endsWith(DOMINIO_GRUPOS_ALUMNADO);
}

/**
 * Las cuentas de GRUPO que lleva quien mira: las filas de `usuarios` cuyos ID
 * están en su `Grupos_Asignados` (se marcan a mano en la ficha del docente, no
 * se deducen de los módulos — daban grupos de más y de menos). Respeta la vista
 * previa de rol.
 */
function misCuentasDeGrupo() {
  const emailNorm = getEffectiveUser().email;
  const yo = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  const ids = String(yo?.Grupos_Asignados || '').split(',').map(g => g.trim()).filter(Boolean);
  return ids.map(id => DATA.usuarios.find(u => u.ID_Usuario === id)).filter(Boolean);
}

/**
 * ¿Ha salido esto de uno de mis grupos (o de mí)? Un Profesor solo revisa lo que
 * ha inventariado su propio alumnado: con las propuestas de los nueve grupos
 * mezcladas no sabe qué es suyo y acaba validando material de un laboratorio que
 * no pisa. Admin y Gestor lo ven todo — son quienes rescatan lo que se queda sin
 * revisar porque su docente no está.
 *
 * Solo decide qué enseña la interfaz; quien manda es el servidor
 * (`requiereAlumnadoPropio()` en supabase/functions/_shared/auth.ts).
 */
function esDeMiAlumnado(emailAutor) {
  if (getUserRole() !== 'Profesor') return true;
  const email = String(emailAutor || '').toLowerCase().trim();
  if (!email) return false;
  if (email === getEffectiveUser().email) return true;
  return misCuentasDeGrupo().some(g => (g.Email || '').toLowerCase().trim() === email);
}

/**
 * Devuelve los ID_Ubicacion accesibles para el Alumno actual.
 * Primero intenta derivar los labs desde los módulos asignados en Supabase (user_modulos).
 * Si no hay datos en Supabase (migración pendiente), usa el campo Ubicaciones_Asignadas de Sheets.
 * La zona común se incluye siempre automáticamente.
 */
/**
 * Laboratorios (nº de tres cifras) de la cuenta de grupo que mira, sacados de su ficha
 * (Ubicaciones_Asignadas, p. ej. "203,205"). Respeta la vista previa de rol.
 */
function labsDelAlumno() {
  const emailNorm = getEffectiveUser().email;
  const u = DATA.usuarios.find(x => (x.Email || '').toLowerCase().trim() === emailNorm);
  return [...new Set((u?.Ubicaciones_Asignadas || '').split(',')
    .map(s => (s.trim().match(/\b(\d{3})\b/) || [])[1]).filter(Boolean))];
}

/**
 * ¿Tiene el equipo un responsable que de verdad vaya a ver sus avisos? Alguno de los nombres
 * de «Responsable» tiene que ser una ficha activa de Profesor, Gestor o Administrador. Si no
 * (campo vacío, o alguien que ya no está), los avisos de avería van a Gestión.
 */
function equipoTieneResponsableActivo(equipo) {
  const nombres = String(equipo?.Responsable || '').split(',').map(n => n.trim().toLowerCase()).filter(Boolean);
  if (!nombres.length) return false;
  return DATA.usuarios.some(u => u.Activo !== 'FALSE' && ['Profesor', 'Gestor', 'Administrador'].includes(u.Rol) &&
    nombres.includes((u.Nombre || '').trim().toLowerCase()));
}

/** ¿El equipo está en la zona común? (ubicación «205-ZC…», o una ubicación del catálogo de zona común) */
function equipoEnZonaComun(equipo) {
  const ub = String(equipo?.Ubicacion || '');
  if (DATA.ubicaciones.some(u => u.ID_Ubicacion === ub) || DATA.laboratoriosDisponible) return esZonaComun(ub);
  return /(^|[-\s])ZC([-\s.]|$)/i.test(ub) || /zona com[uú]n/i.test(ub);
}

/**
 * ¿Puede la cuenta de grupo que mira ver y registrar cosas de este equipo? Sí si está en
 * uno de sus laboratorios o en la zona común — la misma regla que el consumo de stock
 * (decisión de Paloma, 2026-11-23). Para el resto de roles, siempre sí. El servidor
 * (gestionar-mantenimiento) aplica la misma regla.
 */
function equipoAlAlcanceDelAlumno(equipo) {
  if (getUserRole() !== 'Alumno') return true;
  if (!equipo) return false;
  if (equipoEnZonaComun(equipo)) return true;
  const lab = (String(equipo.Ubicacion || '').match(/\b(\d{3})\b/) || [])[1];
  return !!lab && labsDelAlumno().includes(lab);
}

function getUbicacionesAlumno() {
  const emailNorm = getEffectiveUser().email;
  const zonasComun = DATA.ubicaciones
    .filter(ub => esZonaComun(ub.ID_Ubicacion))
    .map(ub => ub.ID_Ubicacion);

  // Fuente primaria: módulos asignados en Supabase
  const sbUser = DATA.sbUsuarios.find(u => (u.email || '').toLowerCase() === emailNorm);
  if (sbUser && DATA.userModulos.length) {
    const misModulos = DATA.userModulos.filter(um => um.user_id === sbUser.id);
    const labNums = [...new Set(misModulos.flatMap(um =>
      [um.lab_teoria, um.lab_practicas].filter(Boolean)
    ))];
    if (labNums.length) {
      const asignadas = labNums.flatMap(lab =>
        DATA.ubicaciones.filter(ub => (ub.Laboratorio_Aula || '').includes(lab)).map(ub => ub.ID_Ubicacion)
      );
      return [...new Set([...asignadas, ...zonasComun])];
    }
  }

  // Fallback: Ubicaciones_Asignadas de Sheets
  const u = DATA.usuarios.find(u => (u.Email || '').toLowerCase().trim() === emailNorm);
  const raw = (u?.Ubicaciones_Asignadas || '').split(',').map(s => s.trim()).filter(Boolean);
  const asignadas = raw.flatMap(val => {
    if (/^\d{3}$/.test(val)) {
      return DATA.ubicaciones.filter(ub => (ub.Laboratorio_Aula || '').includes(val)).map(ub => ub.ID_Ubicacion);
    }
    return [val];
  });
  return [...new Set([...asignadas, ...zonasComun])];
}

/**
 * ¿Puede quien mira SACAR material de esta ubicación (trasladarlo a otro sitio)?
 * Gestión y Administración, de cualquiera; el profesorado y los grupos, solo de la
 * zona común o de sus laboratorios (decisión de Paloma, 2026-12-01). Espejo del
 * servidor: traslado en gestionar-material (ubicacionAlAlcanceDeGrupo).
 */
function puedoSacarDe(idUbicacion) {
  const r = getUserRole();
  if (r === 'Gestor' || r === 'Administrador') return true;
  if (!idUbicacion) return false;
  if (esZonaComun(idUbicacion)) return true;
  const u = DATA.ubicaciones.find(x => x.ID_Ubicacion === idUbicacion);
  const lab = ((u?.Laboratorio_Aula || '').match(/\b(\d{3})\b/) || String(idUbicacion).match(/\b(\d{3})\b/) || [])[1];
  return !!lab && labsDelAlumno().includes(lab);
}

/** Devuelve los lotes de zona común de un material cuyo stock está bajo el mínimo local */
function getLotesZonaComunBajoMinimo(mat) {
  const lotes = getMatUbics(mat.ID_Material);
  return lotes.filter(l =>
    esZonaComun(l.ID_Ubicacion) &&
    parseFloat(l.Stock_Minimo_Local) > 0 &&
    parseFloat(l.Stock_Local) <= parseFloat(l.Stock_Minimo_Local)
  );
}
