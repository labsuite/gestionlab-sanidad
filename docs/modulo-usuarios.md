# Módulo de usuarios

## Tabla `usuarios` (catálogo)

`id_usuario`, `nombre`, `email`, `rol`, `activo`, `ubicaciones_asignadas`, `modulo`,
`ciclo_principal`, `puede_revisar_inventario`, `grupos_asignados`.

- `modulo`: nombres de módulo separados por coma, **sin prefijo de ciclo** (formato plano).
- `ciclo_principal`: ciclo explícito; decide el grupo en la pantalla. **No se infiere de los
  módulos**: varios módulos comparten nombre entre ciclos (p. ej. "Técnicas Xerais de
  Laboratorio" está en CS Lab Clínico, ZS Lab Clínico y CS Anatomía).
- `ubicaciones_asignadas`: números de lab ("201,203"), **no** IDs de zona.
  `getUbicacionesAlumno()` (`js/config.js`) los expande a IDs de zona.

## Pantalla de Usuarios

- Pestañas **Admins y gestores | Profesores | Alumnos** (más «Ciclos y módulos», ver al final).
  Búsqueda global por nombre/email y filtro por módulo.
- Alumnos se agrupa por `Ciclo_Principal`. Fallback para registros antiguos: prefijo embebido
  "Ciclo|Módulo" o lookup en `DATA.ciclosModulos`.
- `_normCiclo(s)` (`js/ubicaciones.js`) normaliza tildes, mayúsculas, ñ y espacios.
  `_refreshModuloCheckboxes` prueba coincidencia exacta y luego normalizada. Al guardar, el
  ciclo se sobrescribe con el nombre canónico del desplegable.

## Ciclo, módulos y labs en la ficha (Alumno, Profesor, Gestor)

El bloque ciclo + módulos + labs del modal sale para los roles de `ROLES_CON_ASIGNACION`
(`js/ubicaciones.js`): Alumno, Profesor y Gestor. Administrador queda fuera a propósito: ve toda
la app, no se acota por laboratorio. Así, editar a un docente no le borra módulos y labs.
Contenedor `usr-asignacion-fields`, relleno con `_populateModalUsuarioAsignacion(rol, ...)`.

Modo alumno vs. modo docente (`_esRolDocente(rol)`):

| | Alumno | Profesor / Gestor |
|---|---|---|
| Ciclo | `Ciclo formativo *`, obligatorio; filtra los módulos | `Ciclo principal (opcional)`; solo informativo, **no** filtra |
| Módulos | solo los del ciclo elegido | catálogo completo (`_renderModuloCheckboxesDocente`) + buscador `usr-modulos-buscar` |
| "Puede revisar inventario" | visible | oculto (y se guarda `false`) |

Un docente puede impartir en varios ciclos, de ahí el catálogo entero. Como `modulo` guarda
nombres planos, un módulo repetido en varios ciclos sale una vez, con sus ciclos de subtítulo.
`_onCicloPrincipalChange` sale pronto en modo docente para no borrar módulos de otros ciclos.

**Labs dinámicos** (`usr-labs-checks`): salen de `_labsConocidos()` — números de 3 cifras de
`DATA.ubicaciones.Laboratorio_Aula` ∪ `DATA.equipos.Ubicacion`, más los que ya tuviera el
usuario. `_getLabsDeUbics` acepta `"209"`, texto libre tipo `"Lab 209"` (lo que devuelve Sanidad
CMA) e IDs de `Ubicaciones`.

**Listado:** `_renderTablaUsuarios` (pestañas de personal) muestra **Módulo(s)** y **Labs** con
`_badgesModulos` / `_badgesLabs`, compartidos con la tabla de alumnado.

## Módulos que no interesan en GestionLab

`MODULOS_AJENOS_A_GESTIONLAB` (`js/ubicaciones.js`): transversales que no se dan en laboratorio
ni tocan equipamiento (Afondamento, FCT, Proxecto, FOL, EIE, Itinerario Persoal, Dixitalización,
Sostenibilidade, Inglés Profesional, Habilidades Comunicativas en Lingua Estranxeira). Se
comparan por subcadena normalizada (`_moduloInteresaEnGestionLab` → `_normCiclo`), así que
**los nombres van en gallego, como los devuelve Sanidad CMA** (una entrada castellanizada no
excluye nada y no da ningún error).

No se ofrecen en el checklist de módulos del modal (`_renderModuloCheckboxesPorCiclo` y
`_renderModuloCheckboxesDocente`), salvo si la persona ya los tenía: siguen visibles y marcados
para poder quitárselos.

`MODULOS_SIN_RESPONSABILIDAD_EQUIPOS` (import de profesorado) es esa lista **más
`Necropsias`**: es de laboratorio pero no usa equipamiento inventariado. Al ampliar, pensar en
cuál de las dos listas toca.

## `usuarios` (catálogo) vs `public.users` (permisos) — sincronizar el rol

⚠ Son dos sitios distintos y **los dos mandan, cada uno en su capa**:

- `usuarios` lo lee el navegador; de ahí sale `getRealUserRole()` (`js/ui.js`) y qué botones se ven.
- `public.users` lo consultan las Edge Functions (`_shared/auth.ts`, `requireAdminOrGestor` /
  `requireStaff`) para aceptar o no la escritura.

Si solo cambia el catálogo, la persona ve los botones del rol nuevo pero el servidor le da
**403**. Por eso `actualizar` de `gestionar-usuario` replica `nombre`, `rol` y
`puede_revisar_inventario` en `public.users`, casando por el email **anterior**
(`existente.email`). El email **no** se sincroniza a propósito: `requireRoles` busca por el correo
del login de Auth, y cambiarlo en el catálogo no cambia el de Auth — sincronizarlo dejaría a esa
persona sin rol. Si no hay fila en `public.users` (aún sin cuenta de acceso) no es error: se
registra en el log y el catálogo se actualiza igual.

**Al tocar roles, comprobar siempre las dos tablas.** Consulta de control:

```sql
SELECT u.nombre, u.rol AS catalogo, p.rol::text AS permisos
FROM usuarios u LEFT JOIN public.users p ON lower(p.email) = lower(u.email)
WHERE u.rol <> 'Alumno' AND (p.rol IS NULL OR p.rol::text <> u.rol);
```

(`public.users.rol` es el enum `user_role`: hace falta `::text` para compararlo.)

**Quién cambia roles: solo el Administrador.** El Gestor da de alta fichas de Profesor o Alumno
(el desplegable no le ofrece Gestor ni Administrador) y edita el resto de la ficha, con el rol
bloqueado; el Profesor, igual, y solo en fichas de alumnado. Lo impone `gestionar-usuario`: en
`crear`, un no-Administrador solo crea Profesor/Alumno (403 si no); en `actualizar`, si quien
edita no es Administrador, el rol se conserva aunque el navegador mande otro. En pantalla,
`_prepararSelectRol()` (`js/ubicaciones.js`).

## Eliminar usuarios

Botón 🗑️ junto al ✏️ en las tres pestañas. **Solo Administrador** (mismo criterio que
`eliminarItems` en `PERMISOS`, `js/ui.js`): en cliente (`borrarUsuario`, `js/ubicaciones.js`) y
en el servidor (`requireAdmin` en `eliminar` de `gestionar-usuario`).

**Borra los tres sitios donde vive una persona**, en este orden: la cuenta de Supabase Auth, la
fila de `public.users` y la fila de `usuarios`. Borrar solo el catálogo deja un medio-borrado:
la persona sigue entrando y `getRealUserRole()` la trata como **Alumno**.

**Guardarraíles** (devuelven error, no borran nada):

| Caso | Motivo |
|---|---|
| Es responsable de algún equipo | `equipos.responsable` guarda el **nombre** en texto: los equipos quedarían huérfanos. Hay que reasignarlos antes (traspasar el nombre y luego borrar). Mismo criterio que `borrarProveedor` con pedidos. |
| Es tu propia cuenta | Te dejaría fuera de la app. |
| Usuario `_sbOnly` | No tiene fila en el catálogo. El botón ni se pinta. |

Si la cuenta de Auth no se puede borrar pero sí el resto, la función responde `200` con
`aviso` y el cliente lo enseña como error, sin dar el borrado por limpio.

## Permiso de revisar inventario en bloque

Además de la casilla del modal, la pestaña **Alumnos** tiene una columna **Inventario** con la
casilla por fila y, en la cabecera de cada tarjeta de ciclo, **✅ Todos / ⬜ Ninguno**.

- Las acciones de grupo actúan sobre las **filas visibles** (el buscador y el filtro por módulo
  acotan a quién se aplica) y piden confirmación con el número de afectados.
- Backend: acción `revisar_inventario` de `gestionar-usuario` (`{ids:[...], valor}`), que
  actualiza `usuarios` y replica en `public.users`. `requireStaff` + un Profesor solo toca filas
  con `Rol = Alumno`.
- Los `_sbOnly` salen con la casilla deshabilitada.

## El alumnado entra por cuentas de GRUPO — minimización de datos

⚠ Desde 2026-09-19 **no hay cuentas personales de alumnado**. Cada grupo comparte una cuenta:

| Grupo | Cuenta | Contraseña |
|---|---|---|
| 1º CS LCB | `1cslcb@gestionlab.cma` | propia del grupo, aleatoria |
| 2º CS APC | `2csapc@gestionlab.cma` | … |

Email: `<curso><ciclo><especialidad>@…`, todo junto y en minúsculas. El dominio es inventado y
**no existe**: solo sirve para el login (Supabase Auth lo acepta y admite varias sesiones
simultáneas con la misma cuenta). En `usuarios` la fila tiene `nombre = "1º CS LCB"` y
`rol = 'Alumno'`, así que **toda la lógica de permisos sigue igual** (`getUserRole()`,
`PERMISOS.Alumno`, `getUbicacionesAlumno()`…): detrás de la fila hay un grupo en vez de una
persona. No hay nombres ni emails de menores en ninguna tabla. Efecto sobre los registros de
uso: ver `docs/proteccion-datos.md`.

**Alta:** **desde la app**, Usuarios → Alumnos → **➕ Nuevo grupo** (Admin/Gestor;
`gestionar-usuario` → `crear_grupo`): ficha, login, rol y copia cifrada de la contraseña en un
paso, y la enseña al terminar. El final de la cuenta (`@…`) lo pone el **servidor** con
`DOMINIO_GRUPOS_ALUMNADO`, nunca el navegador. `scripts/crear_grupos_alumnado.py` queda como
histórico (así se crearon las del CMA). Para quitar un grupo: 🗑️ (borra catálogo + rol + login).

**Contraseña:** aleatoria y dictable, tipo `monte-auga-698` (`passwordDeGrupo()` en
`_shared/auth.ts`). **Nunca** `passwordDesdeEmail()` en una cuenta de grupo: la parte local es el
nombre del grupo, quedaría a la vista de cualquiera. Conviene cambiarlas al inicio de cada curso.

### Consultar y cambiar la contraseña de un grupo

Supabase Auth solo guarda un hash, así que se guarda aparte una copia **cifrada** (AES-256-GCM,
`_shared/secretos.ts`) en `credenciales_grupo` (`id_usuario` → `password_cifrada`,
`actualizado_en`, `actualizado_por`). La clave es el secreto `GRUPO_PASSWORD_KEY` de las Edge
Functions, que **nunca está en Postgres ni en el navegador**: con una copia de la base (o la
contraseña del pooler de `scripts/`) no se lee ninguna contraseña. RLS activa sin políticas y
`revoke` a `anon`/`authenticated`: solo la toca el `service_role`. ⚠ Esto vale **solo** para
cuentas de grupo: la contraseña de una persona no se guarda en ningún sitio, ni cifrada.

- **Dónde:** Usuarios → Alumnos → 🔑 de la fila del grupo → `modal-password-grupo`
  (`abrirPasswordGrupo`, `js/ubicaciones.js`). No enseña nada al abrirse: **👁️ Mostrar
  contraseña**, luego **📋 Copiar**, **🙈 Ocultar**, **🔄 Generar una nueva** y **✏️ Escribirla
  yo** (mínimo 6 caracteres). La contraseña solo vive en memoria con el modal abierto.
- **Acciones** de `gestionar-usuario`: `ver_password_grupo` y `cambiar_password_grupo`
  (`requireStaff`). Las dos comprueban en el servidor que la fila es una cuenta de grupo
  (`esCuentaDeGrupo()`); pedir la de una persona devuelve 400. `resetear_password` también
  refresca la copia si la cuenta es de grupo.
- Grupos sin copia guardada (los de antes de esto, o si se pierde `GRUPO_PASSWORD_KEY`): el
  modal lo dice y ofrece generar una nueva. No se recupera nada; se rotan.

**«Mi perfil» no cambia la contraseña de un grupo.** En una cuenta de grupo (`_esCuentaDeGrupo`)
la tarjeta «Cambiar contraseña» se sustituye por un aviso: la cambia el docente desde «🎓 Mis
grupos» (si no, un alumno deja fuera al resto de la clase y la copia cifrada queda desfasada).
⚠ El bloqueo es solo de la app: el cambio va directo a Supabase Auth (`auth.updateUser`), sin
Edge Function, y Auth no lo distingue del que hace el docente con la API de administración.

### «🎓 Mis grupos» y `grupos_asignados`

Arriba de la pestaña Alumnos, la tarjeta **🎓 Mis grupos**: una fila por grupo asignado con
nombre, correo, **👁️ Ver contraseña** (la pide al servidor en ese momento, con 📋 y 🙈) y el 🔑
para cambiarla. Va arriba y sin tabla porque en el móvil el 🔑 de la tabla queda fuera de
pantalla. Sin grupos asignados, la tarjeta lo dice en vez de no aparecer.

Sale de **`usuarios.grupos_asignados`**: IDs de las cuentas de grupo del docente, separados por
coma. Se marca **a mano** en la ficha del docente (Usuarios → ✏️ → **Grupos de alumnado**, un
checkbox por cuenta de grupo, solo con rol Profesor o Gestor). **No** se deduce de los módulos:
da grupos de más (un módulo lo imparten grupos de varios ciclos) y de menos (un docente puede dar
clase fuera de su ciclo principal). `scripts/asignar_grupos_profesorado.py` hizo solo la
propuesta inicial, en quien no tuviera nada.

Quién reparte grupos: **Admin/Gestor**. Un Profesor solo edita filas de rol Alumno (`actualizar`),
así que no puede asignarse grupos. El servidor descarta IDs que no sean cuentas de grupo reales
(`gruposAsignadosLimpios`) y guarda `null` en los roles que no dan clase.

⚠ **Y sí es un permiso:** un **Profesor** solo ve y cambia la contraseña de sus grupos. Lo impone
el servidor con `requiereGrupoPropio()` en las **tres** puertas que tocan la contraseña de un
grupo: `ver_password_grupo`, `cambiar_password_grupo` y `resetear_password`. Al añadir cualquier
acción nueva que toque contraseñas de grupo, pasarla también por ahí. El cliente no le pinta el
🔑 en grupos ajenos, pero eso es cortesía, no la barrera. **Admin y Gestor llegan a todos** (para
rescatar a un grupo cuyo docente no esté). Un docente **sin ficha** en `usuarios` (email del
login distinto del catálogo) recibe 403 con ese motivo, no pasa sin restricción.

### Segundo uso: validar el inventario de MI alumnado

⚠ En **Inventariar material**, el panel "✅ Material propuesto, pendiente de validar" solo lista
a un **Profesor** las propuestas de sus grupos (más las suyas): aceptar una crea material, bote y
movimiento de stock.

- Cliente: `esDeMiAlumnado(emailAutor)` y `misCuentasDeGrupo()` en `js/config.js` (genéricos);
  `_invMatPendientes()` (`js/inventariar-material.js`) filtra con ellos, y de ahí sale también el
  aviso del inventario (`_invMatRenderAviso`). Usar esos, no volver a leer `Grupos_Asignados` a mano.
- Servidor: `requiereAlumnadoPropio()` (`_shared/auth.ts`), en `aceptar`, `fusionar` y `rechazar`
  de `gestionar-propuesta-material`, **antes** de cualquier escritura. Compara
  `propuestas_material.email_propuesto_por` con el email de las cuentas de grupo asignadas.
- **Admin y Gestor las ven todas.**
- Avisos: si quedan pendientes de otros grupos, lo dice el pie (`_invMatNotaAjenas`); un Profesor
  **sin grupos asignados** ve una tarjeta que le explica que le falta la asignación.
- `requiereGrupoPropio()` y `requiereAlumnadoPropio()` comparten el lector `idsDeMisGrupos()`.
  Cualquier puerta nueva que se acote "a lo mío" debe salir de ahí, no leer `grupos_asignados` a mano.

El panel de **Ubicar equipos** sigue sin acotar: ahí el reparto natural es por laboratorio.

## Restablecer contraseña (🔑) de cuentas que no son de grupo

Acción `resetear_password` de `gestionar-usuario`: busca la cuenta de Auth por `public.users` (y
solo si no está, pide una vez el listado de Auth) y hace `auth.admin.updateUserById`. **No manda
correo**: devuelve la contraseña para dictarla, y se enseña en un `alert`, no en un toast.
Permisos: `requireStaff`; un Profesor solo restablece alumnado (y solo sus grupos, ver arriba).

- **Personal** (Admin y Gestor tienen el 🔑 en las pestañas de personal, `_botonPasswordPersonal`,
  porque el login no tiene «Olvidé mi contraseña»): contraseña provisional aleatoria y dictable
  (`passwordDeGrupo()`), **nunca** la parte del email (sería adivinable); la persona la cambia en
  «Mi perfil». La de un Administrador solo la restablece otro Administrador (lo impone el
  servidor); la propia no sale con 🔑.
- **Alumno sin cuenta de grupo** (sistema personal retirado): `passwordDesdeEmail()`
  (`_shared/auth.ts`) sigue en el código — parte local del email en minúsculas, completada con
  dígitos hasta 6 caracteres. No usarla en grupos ni en personal.

**Contraseñas temporales:** la convención del centro para repartirlas no se documenta aquí — el
repositorio es público. Se imprimen una vez y nunca se guardan en un fichero. Mínimo de 6
caracteres de Supabase Auth.

## Usuarios `_sbOnly` (de la base de Trebello, `_sb`)

Salen en `DATA.usuarios` (`js/sheets.js`) solo si `user_modulos` de `_sb` les da módulos con
`lab_teoria`/`lab_practicas` y su email no está ya en `usuarios`.
- Alumnos `_sbOnly`: sin ✏️ — se gestionan desde la otra app.
- Profesores `_sbOnly`: ✏️ para Admin/Gestor (p. ej. para promoverlos a Gestor). Al guardar,
  `editingRow = null` → crea fila nueva vía `gestionar-usuario` (`genId('USR-')`).

## Import de alumnado: RETIRADO (2026-09-19)

Los tres caminos que creaban cuentas personales de alumnado están cerrados; no reintroducirlos:
el botón y el modal `modal-importar-alumnos` se quitaron; la Edge Function `importar-alumnos`
sigue desplegada respondiendo **410** con el motivo; `scripts/importar_alumnos.py` aborta al
arrancar. La API de Trebello (`/api/bioDesk/alumnos`) tampoco servía para grupos: no expone el
curso (1º/2º), ni endpoints de grupos, ni los ciclos ZS.

## Importar profesorado desde Sanidad CMA

Sigue vivo (son personal del centro y su nombre hace falta para la responsabilidad sobre
equipos). Botón **📥 Importar profesorado** (Admin/Gestor) → `modal-importar-profesores`, en
**dos pasos**, porque el módulo que imparte decide de qué equipos es responsable.

- Edge Function `importar-profesores`: consulta `/api/bioDesk/profesores` (secretos
  `SANIDAD_CMA_API_URL` + `SANIDAD_CMA_API_KEY`). Una fila por profesor×módulo; `laboratorio`
  sale de las sesiones reales del docente en el horario de Sanidad CMA (p. ej.
  `"Lab 209, Lab 205"`) y puede venir `null` (no es error).
- **Paso 1** (`_cargarPreviewImportarProfesores`, `_pasoUnoImportarProfesores`): checklist
  agrupado Ciclo → Módulo en cascada (`importar-profesor-check`). Cada profesor es un `<label>`
  flex, no una tabla anidada. Solo pasan (`_previewProfesoresCMA`) las filas con `labsValidos`:
  los labs del campo `laboratorio` que tienen equipos en `DATA.equipos`. Las descartadas se
  cuentan y se avisa (`_profesoresSinLabDescartados`).
  - ⚠ Se exige el patrón `Lab NNN` (`/\bLab\.?\s*(\d{3})\b/gi`), no `\d{3}`: las aulas de otros
    departamentos llegan como `"Aula 207 (Dpto. Química)"` o `"Lab A-204.1 (Dpto. Química)"` y
    no deben leerse como el Lab 207 de Sanidade. En cambio `_extraerLabDeUbicacion()` sigue con
    `\d{3}`, porque se aplica a `equipos.Ubicacion` (formatos como `205-ZC-2.1`).
  - Los módulos de `MODULOS_SIN_RESPONSABILIDAD_EQUIPOS` reciben siempre `labsValidos = []`
    (`_moduloDaResponsabilidadEquipos()`), aunque su aula tenga equipos.
- **Paso 2** (`_pasoDosImportarProfesores`, todo en cliente): un `<details>` plegable por
  profesor (`.importar-prof-details`) con resumen `Lab NNN · X equipos · Y marcados`
  (`_actualizarContadorEquiposImportar`), buscador (`_filtrarEquiposImportar`) y botones **Todos
  / Ninguno / Solo por módulo** (`_bulkEquiposImportar`, `data-modmatch`). La lista
  (`equiposDeSusLabs`) es **equipos de sus labs ∪ equipos etiquetados con alguno de sus
  módulos** (un equipo de su módulo puede estar guardado en otro lab). **Solo se premarca** un
  equipo si su `Modulos_Responsables` coincide con un módulo del profesor (vía `_normCiclo`); sin
  etiqueta queda sin marcar ("Todos" marca el lab entero). Efecto aceptado: `Técnicas Xerais de
  Laboratorio` etiqueta muchísimos equipos, para eso están Ninguno / Solo por módulo.
- `confirmarImportarProfesores()` envía `{accion:'importar', profesores:[{nombre, email, ciclo,
  modulo, laboratorio, equipos_responsable:[id_activo,...]}]}`. La función crea usuarios + Auth +
  `public.users` (rol `Profesor`) y **añade** el nombre a `equipos.responsable` sin pisar a los
  que ya hubiera ni duplicar. Resultado: tabla de contraseñas temporales y equipos actualizados.
- La regla global `input[type="checkbox"], input[type="radio"] { width:auto }` de
  `css/styles.css` evita que los checkbox dentro de un `<label>` flex queden "flotando" (por la
  regla `input { width:100% }`).

**Etiquetas de módulo en los equipos (`equipos.modulos_responsables`).**
- ⚠ **Se escriben en GALLEGO**, con el nombre del catálogo (el de Sanidad CMA, que es como se
  guardan en `usuarios.modulo`). `_normCiclo()` quita tildes y mayúsculas pero **no traduce**:
  una etiqueta en castellano es silenciosamente inútil, no da error. El autocompletado del modal
  de equipo ya ofrece el nombre correcto. (Corrección masiva hecha con
  `scripts/normalizar_modulos_equipos.py`.)
- **Criterio:** la etiqueta identifica el **módulo al que pertenece el equipo**, no "material de
  uso común" (así lo aplicó `scripts/reasignar_modulos_labs_207_209.py`). El laboratorio del
  horario es una pista, no una regla: manda lo que el equipo es, no dónde está guardado.
- Es opcional y progresiva: hace falta sobre todo en labs compartidos por varias especialidades.
- Módulos que generan responsabilidad de equipos: los 11 de laboratorio de Sanidade más
  `Elección e Adaptación de Próteses Auditivas` (usa el Lab 209). Sin equipos a propósito:
  `Necropsias` y `Xestión de Mostras Biolóxicas`. No hace falta etiquetarles equipos: lo que ve
  un profesor se acota por `equipos.Responsable`, no por `Modulos_Responsables` (en Equipos se
  ve todo; solo Dashboard y Mantenimiento se filtran por responsabilidad nominal).

Si los nombres de la API de Sanidad CMA se ven con mojibake en la terminal, comprobar los bytes:
ya fue un falso positivo (el origen era UTF-8 correcto).

## Cómo figura cada quien en los registros

**Cómo figura el profesorado en los registros: nombre y primer apellido**
("Paloma Fernández", no "Paloma Fernández López" ni "Paloma"). Lo aplica
`nombreCorto()` (`_shared/auth.ts`) en el servidor y su espejo `_nombreCorto()`
(`js/config.js`) en el cliente, para que en pantalla se vea lo que se va a
guardar. La regla es **quitar el último apellido**, no coger las dos primeras
palabras: "María José Otero Lema" → "María José Otero" (con las dos primeras se
quedaría sin apellido) y "Iria Pérez de Castro Vidal" → "Iria Pérez
de Castro". Con menos de tres palabras se deja igual ("Rosa Lago"). ⚠ Nunca
aplicarlo a una cuenta de grupo ("1º CS LCB" → "1º CS") ni a un nombre de empresa
tecleado en "Realizado por" de un mantenimiento externo. Lo registrado antes de
2026-09-20 se dejó como estaba, a propósito.

⚠ **Este repositorio es público.** En el código, los comentarios y la documentación,
los ejemplos van siempre con **nombres inventados**: nunca nombres reales de
profesorado, alumnado ni comerciales de proveedores. Tampoco para contar un caso
real: se escribe "una docente", no su nombre.

Antes de guardar el nombre o el email de una persona en cualquier tabla, preguntarse si
la **seguridad del laboratorio** exige saber quién fue. Si no, usar `autorRegistro()` de
`supabase/functions/_shared/auth.ts`: devuelve el nombre del profesorado y el **nombre del
grupo** para el alumnado, decidiéndolo en el servidor a partir del rol del email de la
sesión e **ignorando lo que mande el navegador**.

Los registros de uso (`registros_cabina` / `registros_autoclave` / `registros_vitrina`) y
`reservas_equipos` guardan el email de la sesión, que ahora identifica **al grupo, no a la
persona** — decisión consciente, con su coste en trazabilidad. Detalle y justificación de
cada caso en `docs/proteccion-datos.md`.

## Ciclos y módulos: pestaña de Usuarios (propuesta 3, desde 2026-11-30)

Usuarios → **Ciclos y módulos** (`js/ciclos-modulos.js`). Los ciclos y módulos salen en las
fichas de usuario, los grupos, los equipos («módulos responsables») y la hoja de pedido.

- **Sin Trebello** (`trebelloSupabase: null` en el archivo del centro): `loadAllData()` los lee
  de las tablas **propias** (`ciclos`, `modulos`, `modulo_ciclo`; lectura con sesión desde la
  migración `20261130160000`) y se editan en la pestaña (Admin/Gestor; `gestionar-usuario`:
  `guardar_ciclo`, `eliminar_ciclo`, `guardar_modulo_ciclo`, `eliminar_modulo_ciclo`).
- **Con Trebello** (el CMA): siguen viniendo de su base por la lectura provisional
  (`_fuenteCiclos()` en `js/sheets.js`) y la pestaña **solo los enseña**. Cada dato se edita en un
  solo sitio. Cuando exista la «puerta pequeña» de Trebello (propuesta 4), el servidor rechaza
  las ediciones a mano si está el secreto `TREBELLO_PUERTA_URL`, y llegará el botón «Actualizar
  desde Trebello».
- Renombrar un ciclo o un módulo **arrastra el nombre** a las fichas que lo guardan como texto
  (`usuarios.ciclo_principal`, `usuarios.modulo`, `equipos.modulos_responsables`). Borrar algo
  que alguna ficha usa se rechaza. Un módulo no puede llevar comas (esas columnas son listas
  separadas por comas).
