# Base de datos: sesión caducada, migraciones y columnas nuevas

## "Lee bien pero no deja guardar" = la sesión ha caducado

⚠ **Desde 2026-11-23 las tablas solo se leen con sesión** (políticas RLS `to authenticated`
y sin permiso de lectura para `anon`). Antes se leían también con la **clave anónima**, que
va en el JS de la app: cualquiera, sin entrar, podía leer nombres y emails del profesorado,
cuentas de grupo y el token público de los pedidos. **No volver a dar lectura a `anon`.**
`loadAllData()` sin sesión manda a la pantalla de entrada.

Antes de ese cambio, una sesión caducada no vaciaba la pantalla: la app pintaba los datos y
solo fallaba al guardar (de ahí el nombre de este apartado). Escribir pasa siempre por una
Edge Function, que exige el token de la sesión. Pasa sobre todo en los dispositivos
compartidos de las cuentas de **grupo**, que se quedan abiertos días.

`callEdgeFunction()` (`js/sheets.js`) ya **no** manda la clave anónima como si fuese el
token cuando no hay sesión — eso producía un 401 "Sesión inválida o caducada" que cada
módulo traducía a su toast genérico ("Error al iniciar la sesión"…). Ahora avisa
"Tu sesión ha caducado…" y vuelve a la pantalla de login, tanto si no hay sesión como si
el servidor responde 401. No reintroducir el `|| SUPABASE_MIGRACION_ANON` de la cabecera
`Authorization`.

⚠ Segunda causa, la más frecuente en clase: que **otro alumno del grupo cierre sesión**.
`signOut()` de supabase-js revoca por defecto **todas** las sesiones de la cuenta, y en una
cuenta de grupo eso deja a toda la clase con 401 "Session not found" a la vez (visto el
2026-10-06 con 1º CS APC). Por eso `signOut()` en `js/auth.js` usa `{ scope: 'local' }` —
no quitarlo.

En los `catch` usar `showToast(e.message || '<texto de respaldo>', 'error')` — patrón ya
habitual en residuos, material y mantenimiento — para que el mensaje real del servidor
llegue a la pantalla en vez de quedar solo en la consola.

## Cambios de esquema: siempre como migración (desde 2026-11-27)

Hasta 2026-11-27 las sesiones de Claude cambiaban el esquema de la base real directamente
(scripts `migrar_*.py`, SQL a mano). **Desde entonces, todo cambio de esquema es un archivo
nuevo en `supabase/migrations/`**, con nombre `AAAAMMDDHHMMSS_descripcion.sql`. Cuenta como
cambio de esquema una tabla, columna, índice, restricción, política RLS, permiso, función
SQL, disparador o bucket. Es lo único que viaja a las otras instalaciones (PFFP): si un cambio
no está en una migración, a los demás centros no les llega nunca y su app se rompe al
actualizar el código.

- **Nunca editar una migración ya subida.** Si algo está mal, se corrige con otra nueva. La
  primera, `20261127000000_base_limpia.sql`, está congelada.
- **Cada tabla nueva lleva, en la misma migración, sus políticas RLS y sus `GRANT`**, y a
  `anon` no se le da nada (ver la tabla de permisos en `supabase/base-limpia/README.md`).
- **Cada Edge Function nueva se declara en `supabase/config.toml`**, o no se despliega.
- Los **datos** no van en migraciones: son de cada instalación. Los scripts de datos de
  `scripts/` siguen como siempre.

**Cómo llega cada migración a cada sitio:**

1. **Primero, en un proyecto de prueba vacío.** `gestionlab-prueba` existió del 27 al
   28/11/2026 y se borró para hacer sitio a `trebello-prueba`: el plan gratuito da dos
   proyectos por cuenta. Cuando haya que probar una migración, se pide a Paloma que cree
   uno vacío, con los mismos pasos que en `supabase/base-limpia/README.md`, y que conecte la
   integración con la rama de trabajo. Al subir, se aplican solas la migración base y todas
   las siguientes, la nueva incluida, y se borra al terminar. Sus credenciales, en
   `scripts/supabase_credentials_prueba.json` (fuera de git), que se borra también al terminar.
2. **La base real del CMA no está conectada a la integración.** La migración se le aplica a
   mano, con el mismo archivo (`psql -1 -v ON_ERROR_STOP=1 -f`, con la conexión de
   `scripts/supabase_credentials.json`), **solo después de probarla y con el visto bueno de
   Paloma**. Si el proyecto de prueba sigue existiendo, `python tools/base-limpia/sacar_base_limpia.py
   --comparar scripts/supabase_credentials_prueba.json` tiene que dar «Sin diferencias de
   estructura».
3. ⚠ **Antes de conectar algún día la base real a la integración**, hay que registrar en ella
   como ya aplicadas la migración base y todas las que se le hayan aplicado a mano (tabla
   `supabase_migrations.schema_migrations`). Si no, la integración intentaría volver a
   crearlas: fallaría sin romper nada, pero bloquearía todas las siguientes. Está pendiente
   de decidir si se conecta, y cuándo.

## Añadir una columna nueva a una tabla

⚠ Al añadir una columna a una tabla de Supabase, actualizar: una **migración nueva** en
`supabase/migrations/` (ver «Cambios de esquema»; `supabase/schema.sql` queda como registro
histórico y ya no se actualiza),
la Edge Function `gestionar-*` correspondiente (leer/escribir el campo nuevo), la función
`_xSbToObj()` en `js/sheets.js` (mapea la fila de Supabase al objeto que usa el resto de la
app) y `COLS` en `js/config.js` si el módulo también tiene columnas legacy de Sheets. Si se
olvida el mapeo en `_xSbToObj()`, el campo llega siempre `undefined` en el navegador aunque
la columna exista en la base de datos.

⚠ **Tabla `equipos`: además, añadirla a `_COLS_EQUIPOS_CARGA` en `js/sheets.js`.** Desde
2026-11-25 `loadAllData()` lee `equipos` con una lista explícita de columnas que deja fuera
`protocolo_uso` (12 MB de textos: eran ~10 s de cada carga, y la app recarga tras muchas
acciones). El protocolo se pide al abrirlo con `cargarProtocoloEquipo(id)`;
`Protocolo_Uso === undefined` significa "aún sin pedir" y `Tiene_Protocolo` dice si lo hay.
`gestionar-equipo` no toca `protocolo_uso` al actualizar si el campo no viene (ausente ≠ vacío).

⚠ **Base limpia (instalación desde cero, 2026-11-27).** La estructura para instalar desde
cero es la primera migración, `supabase/migrations/20261127000000_base_limpia.sql`
(la saca `tools/base-limpia/sacar_base_limpia.py`, que solo lee la base real; **no se edita
a mano**). Ver `supabase/base-limpia/README.md`: ahí está también con qué permisos nace una
tabla o función nueva (`anon` nunca tiene ninguno) y la lista de secretos de las Edge
Functions. Toda Edge Function nueva hay que declararla en `supabase/config.toml`, o no se
despliega con la integración.

(Ya no aplica el antiguo sistema de "rango A2:X" de Sheets — `loadAllData()` en `js/sheets.js`
lee todas las tablas directo de Supabase con `select('*')`.)
