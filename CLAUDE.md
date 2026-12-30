# GestionLab

App web de gestión de laboratorio para el CIFP Manuel Antonio (Vigo).
Stack: JS vanilla + HTML/CSS, Supabase (Postgres + Auth + Storage + Edge Functions) como backend.
URL de la app: `https://labsuite.github.io/gestionlab-sanidad/`

Este archivo solo recoge lo que hace falta en **cualquier** tarea: las reglas que rompen algo si
se olvidan. El detalle de cada módulo está en `docs/`: **antes de tocar un módulo, leer su
documento** (índice al final). Al añadir algo aquí, una o dos líneas y el enlace al documento;
el detalle y la historia van al documento.

---

## Commit y push tras cada cambio de código

La app se sirve directamente desde `main` en GitHub Pages — sin commit y push, la usuaria **no puede ver ni probar** el cambio en la app real. Por tanto: siempre que se termine un cambio de código (JS/HTML/CSS) y esté verificada la sintaxis, hacer `git add` + `git commit` + `git push` sin esperar a que lo pida explícitamente cada vez. Si hay cambios de sesiones anteriores no relacionados mezclados en el working tree, separarlos en su propio commit en vez de mezclarlos.

---

## ¿Dónde estás? El CMA o la copia de un taller

Míralo con `git remote get-url origin` **antes de cambiar nada**:

### `labsuite/gestionlab-sanidad` → el repositorio común

`main` es la web del CMA. `estable` (la rama principal en GitHub) es la que copian los talleres del
PFFP y la que les llega con «Sync fork».

⚠ **¿Solo CMA o para todos?** Antes de cada cambio, preguntárselo a Paloma si no lo ha dicho.
- **Para todos** (lo normal, mejor si se puede apagar en Configuración): va a `main` y, ya probado y
  **con su visto bueno**, a `estable`, llevando **solo esos commits** (`git cherry-pick -x`). Si trae
  una migración, a `estable` va el mismo archivo.
- **Solo CMA**: se queda en `main` y se apunta en `docs/solo-cma.md` (solo existe en `main`). Si es
  una pantalla nueva, se hace como **módulo propio** (`docs/modulos-propios.md`). Si basta con ocultar
  o renombrar algo, se hace en Configuración, sin código.
- **Nunca** se fusiona `main` en `estable`, ni se trabaja directamente en `estable`.

Detalle: `docs/actualizaciones-con-aprobacion.md`, «Ramas: `main` y `estable`».

### Cualquier otro → la copia de un taller

La rama es `estable` y **el código común no se toca**. Solo se escribe en `modulos-propios/`, en su
archivo de `config/` y en archivos **nuevos** `supabase/migrations/…_local_….sql`. Leer
`docs/modulos-propios.md` antes de empezar. Si lo pedido obliga a tocar otra cosa, parar y decirlo.
Trabajar en una rama y con PR **a la propia copia**. Lo de «commit y push a `main`» de arriba no
vale aquí.

---

## Reglas que no se pueden olvidar

### Datos personales y repositorio público
- ⚠ **Este repositorio es público.** En código, comentarios y documentación, siempre **nombres
  inventados**: nunca nombres reales de profesorado, alumnado ni comerciales. Para contar un
  caso real: «una docente», no su nombre. También dentro de
  plantillas y documentos binarios (`.xlsx`, `.pdf`): su texto y su autor en las propiedades.
- El alumnado **no tiene cuentas personales**: entra por cuentas de **grupo**
  (`1cslcb@gestionlab.cma`, `rol = 'Alumno'`). Para guardar «quién hizo esto», usar
  `autorRegistro()` (`_shared/auth.ts`), que decide en el servidor. Leer `docs/proteccion-datos.md`
  antes de añadir cualquier campo de autoría.
- Contraseña de grupo: `passwordDeGrupo()`, **nunca** `passwordDesdeEmail()`. Toda acción nueva que
  toque una contraseña de grupo pasa por `requiereGrupoPropio()`; validar material de un grupo,
  por `requiereAlumnadoPropio()` (cliente: `esDeMiAlumnado()`, no leer `Grupos_Asignados` a mano).
  La contraseña de una **persona** no se guarda en ningún sitio, ni cifrada.
- El profesorado figura en los registros con `nombreCorto()` / `_nombreCorto()`: **quitar el último
  apellido**. Nunca aplicarlo a una cuenta de grupo ni a una empresa en «Realizado por».
- Detalle: `docs/modulo-usuarios.md` (cuentas de grupo, Mis grupos, ciclos y módulos).

### Sesión y lectura de datos
- ⚠ Las tablas **solo se leen con sesión**. **No volver a dar lectura a `anon`.**
- No reintroducir `|| SUPABASE_MIGRACION_ANON` en la cabecera `Authorization` de
  `callEdgeFunction()`. `signOut()` va con `{ scope: 'local' }` (si no, cierra la sesión a toda la
  clase de una cuenta de grupo): no quitarlo.
- En los `catch`: `showToast(e.message || '<texto de respaldo>', 'error')`.
- Detalle: `docs/base-de-datos.md`.

### Cambios de esquema: siempre como migración
- Todo cambio de esquema (tabla, columna, índice, restricción, RLS, permiso, función SQL,
  disparador, bucket) es un archivo nuevo `supabase/migrations/AAAAMMDDHHMMSS_descripcion.sql`.
  **Nunca editar una migración ya subida**; `20261127000000_base_limpia.sql` está congelada y no se
  edita a mano. Los **datos** no van en migraciones.
- Cada tabla nueva lleva en la misma migración sus políticas RLS y sus `GRANT`; a `anon`, nada.
- Cada Edge Function nueva se declara en `supabase/config.toml`, o no se despliega.
- ⚠ A la base real del CMA la migración se aplica **a mano, solo después de probarla y con el visto
  bueno de Paloma**. Cómo se prueba y qué hacer antes de conectar la base real a la integración:
  `docs/base-de-datos.md`.
- **Columna nueva**: migración + Edge Function `gestionar-*` + `_xSbToObj()` en `js/sheets.js` (si no,
  llega `undefined`) + `COLS` en `js/config.js` si aplica. En `equipos`, además
  `_COLS_EQUIPOS_CARGA` (deja fuera `protocolo_uso` y `extra` a propósito). Detalle:
  `docs/base-de-datos.md`.

### Configuración del centro y de la instalación
- La dirección de Supabase, su clave publishable, `APP_URL` y Trebello van en
  `config/<dominio>_<ruta>.js`, no en el código. ⚠ **Nunca** una configuración «por defecto» ni de
  reserva (conectaría un centro a la base de otro), y en ese archivo **solo valores públicos**. No
  subir `config/127.0.0.1.js` ni `config/localhost.js`.
- La clave publishable va en `apikey`, nunca como `Bearer`. Las funciones del servidor usan
  `claveDeServidor()`, nunca `SUPABASE_SERVICE_ROLE_KEY`.
- ⚠ Sin IA (`iaActivada()` falso) no se enseña ningún botón de IA: **todo botón nuevo que use Gemini
  se condiciona a `iaActivada()`** y su función responde 503 si falta `GEMINI_API_KEY`.
- Apagar un módulo u ocultar un campo o botón **solo oculta**: no es un permiso. Página nueva de un
  módulo → añadirla a `MODULOS_APP`. Los campos propios van en `extra`, nunca como columna.
- Detalle (y qué migraciones de configuración faltan en la base real): `docs/configuracion.md`.

### Otras apps (BioDesk, Trebello)
- Las otras apps leen de GestionLab **solo por `puerta-apps`**, con un secreto propio por app y solo
  las acciones de esa app; el consumo pasa por `_shared/consumo.ts`. Nunca la clave pública ni
  la de servidor. Detalle: `docs/puerta-apps.md`.

### Gemini y APIs de terceros
- ⚠ **La clave de Gemini nunca va en el navegador ni en el repo**: cualquier integración con Gemini o
  con otra API de terceros pasa por una Edge Function. No enviar datos personales a Gemini.
- Si un modelo deja de responder, comprobar el vigente con `GET /v1beta/models` antes de cambiar el
  nombre (los 503 «high demand» son picos, no un modelo retirado). Detalle: `docs/modulo-residuos.md`.

### Interfaz
- ⚠ **Nunca** `display: block` en un `<table>` para darle scroll: el scroll lo da
  `.card:has(table)` en `css/styles.css`. Ver `docs/patrones-ui.md`.
- Etiquetas NFC/QR: la URL sale de `urlEtiqueta()` / `APP_URL`, **nunca** de `window.location`
  (queda grabada en el chip durante años). Ver `docs/patrones-ui.md`.

### Equipos e intervenciones
- ⚠ **Los equipos no se borran**: para retirarlo, estado «Dado de baja». No reintroducir el borrado.
- «Fuera del centro», `resultado` y `estado` de una intervención son **derivados**: no copiarlos a
  `estado_operativo` ni editarlos a mano. `actuacion_finalizada` decide `estado`.
- Los tipos de intervención **no incluyen «Preventivo»** (eso son los planes de mantenimiento).
- El preventivo **verifica**: no redactar pasos como «Cambio de X si procede»; cambiar una pieza es
  una intervención (`_shared/mant_pasos.ts`).
- Detalle: `docs/modulo-equipos.md`, `docs/modulo-incidencias.md`, `docs/modulo-mantenimiento.md`.

### Material, almacén e inventario
- Lo que ya existía **no crea una segunda entrada de material**: se le añade un bote. En el mismo
  sitio, lo contado **sustituye** (no suma). La madre nunca se descuenta al hacer una alícuota.
  Antes del primer bote de un material legacy, `asegurarLoteLegacy()`.
- El almacén no apunta gasto. Usar **siempre** `esZonaComun()` / `esUbicacionAlmacen()` y, para el
  📦, `gastoBloqueadoEnAlmacen()`. No escribir a mano «205 - Zona común» ni la expresión `ZC`.
- Profesorado y grupos solo **sacan** material de la zona común o de sus laboratorios
  (`traslado` en el servidor, `puedoSacarDe()` en pantalla).
- Detalle: `docs/modulo-material.md`, `docs/modulo-reparto-stock.md`.

### Otros módulos con trampa
- Verificación de pipetas: el cálculo es **un módulo compartido** por pantalla y servidor
  (`supabase/functions/_shared/verif_pipetas.js`); por eso existe `.nojekyll` (no quitarlo). Tras
  tocarlo: `node tools/verif-pipetas/casos.test.mjs`.
- Registros de uso: **sustituyen a las hojas en papel**; un registro cerrado solo lo corrige Gestión,
  con constancia en `correcciones`.
- `pendientes.html`: sus datos y su Edge Function viven en el proyecto `sanidade-cma`, no en el de
  GestionLab.
- Email al proveedor: se copia y se pega, no se envía desde la app; el saludo termina en **punto**
  («Hola, Lucía.»). Ver `docs/modulo-pedidos.md`.
- Presupuesto y factura del proveedor comparten `documentos_proveedor`: lo que es de la factura usa
  `facturasProveedorDe()`, nunca `DATA.documentosProveedor` a secas (un presupuesto acabaría en la
  hoja o en Trebello). Una factura por pedido: si hay varias, son versiones y cuenta la última
  (`facturaVigenteDe()` / `facturaLeidaVigenteDe()`). Precios: nunca redondear el unitario, solo el importe (`importeRenglon()`).
  Se guardan **sin IVA**; en pedidos se enseñan sin IVA y en el inventario, con IVA.
  Ver `docs/modulo-pedidos.md`.

### Scripts de base de datos (`scripts/`)
- Credenciales en `scripts/supabase_credentials.json` (fuera de git): usarlas **sin imprimir nunca
  sus valores**. Los scripts simulan por defecto (`DRY_RUN` / `--aplicar`).
- ⚠ No volver a ejecutar los scripts puntuales ya ejecutados (p. ej. `recolocar_residuos_2026_10.py`
  deshace lo de 2026-11; `importar_alumnos.py` está retirado). Lista y uso de cada uno:
  `docs/scripts.md`.

---

## Arquitectura (resumen)

- `index.html` carga todo. Orden: iconos.js → centro.js (→ `config/<dominio>_<ruta>.js`) → config.js →
  configuracion.js → mantenimiento.js → auth.js → sheets.js → ui.js → equipos-render.js → … → reservas.js
- `js/config.js` (DATA, COLS, ROLES, clientes Supabase), `js/sheets.js` (`loadAllData()`,
  `callEdgeFunction()`, `_xSbToObj()`), `js/ui.js` (navegación, modales).
- Toda escritura pasa por una Edge Function (`supabase/functions/gestionar-*`), con la sesión.
- Detalle de archivos y notas de diseño: `docs/arquitectura.md`.

---

## Índice de `docs/`

- `docs/arquitectura.md` — archivos de la app, orden de carga y notas de diseño
- `docs/base-de-datos.md` — sesión caducada, migraciones (cómo se prueban y aplican), columnas nuevas, base limpia
- `docs/configuracion.md` — archivo del centro, iconos, capas, módulos, campos y botones, campos propios
- `docs/modulos-propios.md` — módulos que añade cada taller: dónde van, qué pueden usar (`TALLER`), tablas `local_`
- `docs/scripts.md` — todos los scripts de `scripts/`, funciones de `base.py`, formatos de ID
- `docs/exportacion-calidad.md` — Excel del plan de mantenimiento y del inventario (plantillas y columnas)
- `docs/proteccion-datos.md` — qué datos personales guarda la app y por qué
- `docs/modulo-usuarios.md` — cuentas de grupo, contraseñas, Mis grupos, ciclos y módulos, importar profesorado
- `docs/modulo-equipos.md` — columnas de `equipos` e `intervenciones`, tipos de intervención
- `docs/modulo-incidencias.md` — Incidencia → Intervención → Tarea, estados derivados, equipo fuera del centro
- `docs/modulo-mantenimiento.md` — planes, periodos, temporadas por evaluaciones, tandas de calibración, permisos
- `docs/modulo-verificacion-pipetas.md` — verificación anual de micropipetas
- `docs/modulo-material.md` — categorías, «ya existía», almacén, reutilizable, laboratorios, contar stock
- `docs/modulo-reparto-stock.md` — traslados sugeridos y alícuotas por preparar
- `docs/modulo-pedidos.md` — pedidos, solicitudes, recepción, Trebello, email al proveedor
- `docs/modulo-residuos.md` — GHS, contenedores, consultorio e IA de compatibilidad, vídeos, pendientes
- `docs/modulo-reservas.md` — políticas BLOCK/COMPATIBLE
- `docs/modulo-registros-uso.md` — registros de cabina, autoclave y vitrina
- `docs/modulo-congelados.md` — muestras congeladas
- `docs/modulo-pendientes.md` — `pendientes.html` (proyecto `sanidade-cma`)
- `docs/ayuda.md` — manual dentro de la app y sus capturas
- `docs/patrones-ui.md` — buscadores, tablas, ubicaciones, NFC/QR
- `docs/supabase.md` — integración con la base de Sanidad CMA (Trebello)
- `docs/puerta-apps.md` — la «puerta pequeña» por la que BioDesk y Trebello leen de GestionLab
- `docs/pendientes-datos.md` — lo que falta rellenar en el instituto
- `docs/actualizaciones-con-aprobacion.md` — PFFP: versiones nuevas que aprueba la administración de cada centro (diseño pendiente)
