# GestionLab – Estado del proyecto

App web de gestión de laboratorio para el CIFP Manuel Antonio (Vigo).
Stack: JS vanilla + HTML/CSS, Supabase (Postgres + Auth + Storage + Edge Functions) como backend.
URL de la app: `https://labsuite.github.io/gestionlab-sanidad/`

---

## Commit y push tras cada cambio de código

La app se sirve directamente desde `main` en GitHub Pages — sin commit y push, la usuaria **no puede ver ni probar** el cambio en la app real. Por tanto: siempre que se termine un cambio de código (JS/HTML/CSS) y esté verificada la sintaxis, hacer `git add` + `git commit` + `git push` sin esperar a que lo pida explícitamente cada vez. Si hay cambios de sesiones anteriores no relacionados mezclados en el working tree, separarlos en su propio commit en vez de mezclarlos.

---

## Documentación de módulos

Ver `docs/` para detalles de módulos completados y patrones de implementación:
- `docs/modulo-verificacion-pipetas.md` — **verificación anual de las micropipetas** (desde 2026-11-24): la app calcula y decide (OK/COMPLETAR/AJUSTAR/RETIRAR) en la revisión anual; preparación del curso y sesiones en la página «Verificación de pipetas»; página HTML de recogida sin conexión. ⚠ El cálculo es UN módulo compartido por pantalla y servidor (`supabase/functions/_shared/verif_pipetas.js`): por eso el repo tiene `.nojekyll` (sin él GitHub Pages no publica `_shared/`). Tras tocarlo: `node tools/verif-pipetas/casos.test.mjs`
- `docs/modulo-mantenimiento.md` — Planes_Mantenimiento / Registro_Mantenimientos, lógica de periodos, **dónde se gestiona cada cosa** (todo centralizado en la sección Mantenimiento desde 2026-09-06) y permisos por rol. ⚠ Desde 2026-11-25 **el preventivo verifica**: cada paso es comprobar / hacer / sustituir; cambiar una pieza o ajustar es una **intervención** que queda a la vez en el paso y en el historial del equipo (`_shared/mant_pasos.ts`), y cada mantenimiento lleva resultado apto / apto tras intervención / no apto. No redactar pasos como «Cambio de X si procede»
- `docs/modulo-incidencias.md` — flujo Incidencia → Intervención (visita) → Tarea, estados derivados, visitas de seguimiento
- `docs/modulo-residuos.md` — GHS, ciclo de vida de contenedores, consultas, NFC/QR; **vídeos** de residuos en el bucket privado `videos` (solo con sesión), enlazados por contenedor (`VIDEOS_RESIDUOS`)
- `docs/modulo-reservas.md` — políticas BLOCK/COMPATIBLE, estados, 23 equipos configurados
- `docs/modulo-registros-uso.md` — registros de calidad por sesión (cabina/autoclave/vitrina de gases), check-in/check-out NFC flexible; cada pestaña se describe entera en `_regConfig`. ⚠ **Sustituyen a las hojas en papel** (2026-11-25): el autoclave se arranca y se completa (más el biológico, 24–48 h después), y un registro cerrado **solo lo corrige Gestión**, con constancia en `correcciones`
- `docs/modulo-congelados.md` — **Muestras congeladas** (bloque «Uso del laboratorio»): congelador (equipo del inventario) → caja → casilla; formatos bolitas / tubo de un uso / volumen; reactivos enlazados a Material fungible; botón «Usar» abierto al alumnado, historial, árbol de pases y etiquetas NFC/QR por caja y por congelador
- `docs/modulo-usuarios.md` — columnas Usuarios, lógica alumnos, ciclos/módulos, usuarios _sbOnly
- `docs/modulo-pedidos.md` — estados pedido/solicitud, recepción de líneas, historial, eliminar ítems; **solicitudes automáticas** de lo que está bajo mínimo (desde 2026-12-01)
- `docs/modulo-reparto-stock.md` — **🔄 Reparto de stock** (desde 2026-12-01): traslados sugeridos (sitio bajo mínimo ← sitio con sobra) y alícuotas por preparar. ⚠ El profesorado y los grupos solo **sacan** material de la zona común o de sus laboratorios (lo impone el servidor en `traslado`; en pantalla, `puedoSacarDe()`). Con esa misma regla, desde 2026-12-03 el profesorado también corrige el stock en **Ubicaciones** («+ Añadir aquí» y «📍 Mover» del material)
- `docs/supabase.md` — integración actual + fases 2-4 pendientes
- `docs/patrones-ui.md` — autocomplete incidencias, tablas/líneas responsive, alertas stock dashboard
- `docs/modulo-pendientes.md` — `pendientes.html`: lista pública (sin login, enlace con token) de pendientes de los protocolos de equipos, con hilo de notas, adjuntos y respuestas de Claude. ⚠ Sus datos y su Edge Function `lab-pendientes` viven en el proyecto compartido `sanidade-cma`, no en el de GestionLab; fuentes en `supabase/sanidade-cma/lab-pendientes/`
- **Ayuda** (`js/ayuda.js`, desde 2026-11-23) — manual de uso dentro de la app, por **tareas de laboratorio** y **un manual por rol** (Gestor y Administrador ven todos), con botón «?» en la barra superior que abre las tareas del manual propio que pasan por la pantalla actual (campo `pantallas`). Plan, catálogo de tareas, plantilla y guiones de laboratorio: «B. Laboratorio/Manual GestionLab/» (fuera del repo). El contenido de laboratorio de cada tarea viene del guion y **no se reescribe**; los pasos y las capturas sí. Capturas en `assets/ayuda/<TAREA>/`, generadas con `node tools/capturas-ayuda/capturar.js <TAREA>` (datos de ejemplo, sin nombres reales): **al cambiar una pantalla, rehacer las capturas de las tareas que pasan por ella**. Por ahora solo está la tarea piloto MAN-2 (manual del alumnado)
- `docs/proteccion-datos.md` — **qué datos personales guarda la app y por qué**; el alumnado entra por cuentas de grupo y firma con el nombre del grupo (lo impone el servidor con `autorRegistro()`). Leerlo antes de añadir cualquier campo de "quién hizo esto".

---

## Scripts de mantenimiento de base de datos (carpeta `scripts/`)

Permiten modificar Supabase (proyecto de migración `vnoecaqldymonkgrmvlj`) directamente
desde Claude Code, por conexión Postgres directa (pooler) con la contraseña de servicio —
bypassa RLS igual que las Edge Functions con la service_role key.
Credenciales en `scripts/supabase_credentials.json` (excluido de git).

**Google Sheets ya no es la base de datos de GestionLab** (retirado 2026-08-06 junto con el
cambio de login a Supabase Auth) — estos scripts operan sobre las tablas reales de Postgres,
no sobre ninguna hoja de cálculo. La cuenta de servicio de Google que usaba con Sheets
(`gestionlab-scripts@…`) **se borró el 2026-11-29**; en ese proyecto de Google Cloud solo queda
la de la clave de Gemini (facturas y chat de residuos), que **no se toca**.

### Estructura
- `base.py` — conexión y funciones comunes (importar desde aquí)
- `test_conexion.py` — verifica que la conexión funciona
- `nuevo_residuo.py` — INSERT/UPDATE puntual en `tipos_residuo`
- `actualizar_riesgos_ghs.py` — UPDATE masivo del campo `riesgo` en `tipos_residuo` con pictogramas GHS; `DRY_RUN = True` por defecto
- `actualizar_planes.py` — UPDATE en `planes_mantenimiento` (operación, periodicidad, tipo...)
- `actualizar_equipos.py` — UPDATE en `equipos` (protocolos, temporadas, ubicaciones...)
- `limpiar_hoja.py` — DELETE en cualquier tabla con filtro; `DRY_RUN = True` por defecto
- `limpiar_inventario_fungible.py` — DELETE de todas las filas de las 8 tablas del módulo de fungibles; `DRY_RUN = True` por defecto
- `crear_grupos_alumnado.py` — alta de las cuentas de GRUPO del alumnado (`1cslcb@gestionlab.cma`…); `DRY_RUN` por defecto, idempotente, se ejecuta una sola vez
- `borrar_alumnado_personal.py` — elimina las cuentas personales de alumnado (catálogo + rol + login + recordatorios); `DRY_RUN` por defecto. ⚠ La baja del login falla con 504 muy a menudo: rematar siempre con `limpiar_logins_huerfanos.py`
- `asignar_grupos_profesorado.py` — primera propuesta de `usuarios.grupos_asignados` (qué grupo lleva cada docente), deducida de los módulos; `DRY_RUN` por defecto y solo escribe en quien no tenga nada. A partir de ahí se asigna a mano desde la app.
- `migrar_grupos_asignados.py` — crea la columna `usuarios.grupos_asignados`; ya ejecutado
- `limpiar_logins_huerfanos.py` — borra de Supabase Auth los logins sin fila en `usuarios` ni en `public.users`; `DRY_RUN` por defecto
- `corregir_inventario_2026_09.py` — corrección puntual (una vez) de los materiales con un número como unidad y fusión de 4 duplicados; simulación por defecto, `--aplicar` para guardar
- `fusionar_material.py DUPLICADO SE_QUEDA` — fusiona un material duplicado en el que se queda (botes, historial, pedidos, solicitudes, precios, recuentos, congelados) y borra el duplicado; un bote en el mismo sitio **se suma**. Simulación por defecto, `--aplicar` para guardar. Creado el 2026-12-02 para PUM-10 → PUM-07 (ficha de más creada al recibir un albarán)
- `hacer_alicuota.py BOTE_HIJO BOTE_MADRE` — convierte un bote ya existente en alícuota de otro del mismo material (pone `id_lote_padre`, no toca stock); la app solo crea alícuotas nuevas con ✂️. Simulación por defecto, `--aplicar` para guardar. Creado el 2026-12-02 (cajas de puntas de 200 µL como alícuota de sus bolsas)
- `normalizar_unidades_material.py` — unifica cómo se escriben las unidades (caja/s, bote/s…) y las categorías de material, y limpia las propuestas pendientes con un número en la unidad; simulación por defecto, `--aplicar` para guardar
- `marcar_material_reutilizable.py` — crea `material.reutilizable` y marca el material que no se gasta (vidrio por unidades + lista por nombre); ya ejecutado el 2026-11-24, idempotente; simulación por defecto, `--aplicar` para guardar
- `reorganizar_ubicaciones_2026_11.py` — recolocación (una vez, ya ejecutada el 2026-11-25) de los textos de `ubicaciones` en dos ideas: `zona` = **Localización** («Izquierda · 2º cajón», el primer tramo agrupa), `subzona` = **Uso / contenido** («Micropipetas»), `descripcion_completa` = **Observaciones**. Ver «Ubicaciones» en `docs/patrones-ui.md`. Simulación por defecto, `--aplicar` para guardar (deja copia CSV en `scripts/copias/`)
- `homogeneizar_ubicaciones_2026_11.py` — aplica a todas las ubicaciones el criterio del texto de un sitio («código – zona · localización · contenido»: la localización solo dónde está; apodos como «Reactivos» al contenido; ver «Ubicaciones» en `docs/patrones-ui.md`). Ejecutado el 2026-11-25 (14 cambios: armarios de la zona común, 205-AUTOCLAVES, mayúsculas y una errata), idempotente; simulación por defecto, `--aplicar` para guardar (copia CSV en `scripts/copias/`)
- `recolocar_residuos_2026_10.py` — recolocación (una vez, ya ejecutada) del catálogo de residuos según las normas del gestor de 2026-10-01; simulación por defecto, `--aplicar` para guardar. ⚠ No volver a ejecutarlo (deshace lo de 2026-11)
- `dividir_bolsa_quimicos_2026_11.py`, `contenedores_reales_2026_11.py` y `garrafas_y_punzantes_2026_11.py` — ajuste (una vez, ya ejecutado el 2026-11-26) de las categorías de residuos a los contenedores reales: tres bolsas de químicos, bidones con nombre de bidón, contenedor negro único, tres garrafas de 5 L (etanol, X-Free, parafina), bidón de vidrio, punzantes en 203 y 207. Ver «Contenedores reales» en `docs/modulo-residuos.md`
- `cargar_verificacion_micropipetas.py` — carga `verificacion_micropipetas.csv` (carpeta de protocolos) en `verif_pipetas_parametros`: volúmenes, método y límites de verificación de cada pipeta. No pisa lo que decide el laboratorio desde la app (tornillo de ajuste, volumen bajo de PIP-005). Simulación por defecto, `--aplicar` para guardar; ejecutar cada vez que el chat regenere el CSV
- `recargar_protocolos_planes.py` — recarga `equipos.protocolo_uso` y los planes de mantenimiento desde `protocolos.jsonl` / `mantenimientos.jsonl` de la carpeta de protocolos: los planes activos pasan a inactivos (nunca se borran), los equipos «Dado de baja» no reciben planes, los registros de planes activos pasan al plan nuevo de la misma periodicidad (si alguno no tiene equivalente, no escribe nada) y guarda antes una copia CSV en esa carpeta. Con `--en-sitio` no crea ni desactiva planes: solo reescribe protocolos e `instrucciones` en el plan activo que ya existe (mismo equipo y periodicidad), para cuando únicamente cambian los pasos; se para si cambia otra cosa. Con `--solo=<archivo.csv>` (p. ej. `--solo=verificacion_micropipetas.csv`) solo recarga los equipos de la primera columna de ese CSV y deja el resto del JSONL sin tocar. Simulación por defecto, `--aplicar` para guardar
- `asignar_tandas_calibracion.py` — escribe `planes_mantenimiento.curso_inicio` (primer curso de la calibración externa quinquenal) en cada plan «Calibración externa» desde `calibracion_externa_tandas.csv` (carpeta de protocolos); lo que no esté en la lista va a la tanda de su modelo y se lista. Ejecutado el 2026-11-25 (109 planes), idempotente; simulación por defecto, `--aplicar` para guardar. Ver «Tandas» en `docs/modulo-mantenimiento.md`
- `anonimizar_propuestas.py` — borra el email de quien propuso en las propuestas ya resueltas; ejecutar al cerrar cada curso
- `importar_alumnos.py` — **RETIRADO**, aborta al arrancar (ya no hay cuentas personales de alumnado)
- `onboardear_auth_supabase.py` — alta en bloque de cuentas reales de Supabase Auth para todo el profesorado/alumnado activo del catálogo `usuarios` que aún no la tenga (mismo patrón que la Edge Function `crear-usuario`, en bloque)
- `rellenar_mantenimientos.py` — INSERT en `registro_mantenimientos` de todos los periodos de un curso como realizados (solo Internos); `DRY_RUN = True` por defecto. Usar al inicio de cada curso para poblar el historial.
- `migrar_solo_profesorado.py` — renombra `planes_mantenimiento.con_alumnado` a `solo_profesorado` e invierte el criterio (los mantenimientos internos pasan a ser del alumnado por defecto); se ejecuta una sola vez, idempotente
- `quitar_externos_excel.py` — elimina filas de Tipo_Intervencion=Externo de un XLSX ya exportado; busca automáticamente el más reciente en Descargas o acepta ruta como argumento. Genera `*_sin_externos.xlsx` sin tocar el original. (No toca Supabase — manipula el XLSX directamente.)
- `generar_modelo_calidad.py` — genera los dos Excel del modelo de calidad (inventario + plan de mantenimiento) desde Python; alternativa al botón de la app cuando se necesita uso puntual offline.
- `migrar_*.py` — scripts puntuales ya ejecutados que copiaron los datos de cada módulo desde Sheets a Supabase durante la migración; se conservan como registro histórico de cómo se pobló cada tabla, no hace falta volver a ejecutarlos.

### Flujo de trabajo
1. Usuario describe el cambio a Claude
2. Claude rellena la sección `CONFIGURACIÓN` del script correspondiente
3. Usuario ejecuta `! python scripts/<nombre>.py`
4. Los cambios aparecen directamente en Supabase (y por tanto en la app)

### Funciones de base.py
`ws`/`t` es un objeto `Tabla` (nombre de tabla + su PK + conexión) que devuelve `leer()` —
sustituye al `worksheet` de gspread. Las funciones de búsqueda devuelven valores de **clave
primaria**, no índices de fila (Postgres no tiene "fila 5").

| Función | Uso |
|---|---|
| `conectar()` | Devuelve la conexión a Postgres autenticada |
| `leer(conn, tabla)` | Devuelve `(t, columnas, datos)` |
| `buscar(t, campo, valor)` | PKs con coincidencia exacta |
| `buscar_multi(t, {campo: valor})` | PKs que cumplen todos los filtros |
| `buscar_contiene(t, campo, texto)` | Búsqueda parcial sin distinción de mayúsculas (`ilike`) |
| `todas_las_filas(t)` | PKs de todas las filas |
| `actualizar(t, pks, campo, valor)` | Actualiza un campo (batch) |
| `actualizar_varios(t, pks, {campo: valor})` | Actualiza varios campos (batch) |
| `actualizar_fila_por_fila(t, [(pk, {campo: valor})])` | Cambios distintos por fila |
| `eliminar(t, pks)` | Borra filas por PK |
| `eliminar_todas(t)` | Limpieza total de la tabla |
| `insertar(t, dict)` | Añade una fila |
| `insertar_varios(t, [dicts])` | Añade múltiples filas (batch) |
| `generar_id(prefijo)` | Genera un ID `PREFIJO` + 6 caracteres alfanuméricos al azar — mismo formato que `genId()` en `js/config.js` |
| `preview_filas(t, pks, campos)` | Muestra preview antes de actuar |

### Formatos de ID
Todas las tablas migradas usan IDs tipo `PREFIJO` + 6 caracteres alfanuméricos al azar
(p.ej. `RESHA8SA3`, `RM4F9K2X`), generados server-side en las Edge Functions o con
`generar_id()` en los scripts — ya no hay IDs secuenciales tipo `PREF-NNN` ni formatos
especiales por tabla que recordar (el antiguo `R` + 3 dígitos de `tipos_residuo` era propio
de Sheets; los residuos nuevos ya usan el formato `RES` + hash).

### Formato Excel para importar alumnos
Cabecera: `Nombre | Apellidos | Email | Ciclo | Modulos | Labs`
- Ciclo: nombre completo coincidente con Ciclos_Modulos
- Modulos: separados por coma
- Labs: números de lab separados por coma (ej: `201,203`)

---

## Exportación de documentos de calidad

Dos botones en el módulo de mantenimiento (`js/mantenimiento.js`) generan los Excel del modelo de calidad usando JSZip sobre las plantillas de `assets/templates/`. No requieren servidor; se ejecutan en el navegador.

### 📄 Exportar plan de mantenimiento (`exportarModeloCalidad`)
Plantilla: `assets/templates/MD84MAN01_Plan_mantemento_Sanidade.xlsx`
Salida: `MD84MAN01_Plan_mantemento_YYYY-YYYY.xlsx`
**Una fila por plan** (no por equipo × tipo). Columnas:

| Col | Contenido |
|-----|-----------|
| A | Denominación `Tipo_Equipo Marca Modelo (ID_Activo) · ID_Plan` |
| B | Nº de laboratorio extraído de Ubicacion (ej. `205`) |
| C | Responsable del equipo; si vacío → Gestores y Admins activos |
| D | Interno / Externo |
| E | Periodicidad del plan (normalizada; Pre/Posttemporada → `Anual`) |
| F | Operación del plan |
| G | Fechas previstas (`01/MM/YYYY` de cada periodo del curso completo) |
| H | Fechas de realización registradas en Registro_Mantenimientos |
| I | Gestores y Admins activos (supervisores) |
| J | Si hay incidencia abierta: `Descripcion_Problema (ID_Incidencia)` |

**Notas de implementación:**
- Los periodos se calculan con `getPeriodosCursoCompleto` (incluye futuros; los diez meses del curso, septiembre incluido, igual que el script Python).
- Al generar el XLSX se normalizan todas las fuentes del `xl/styles.xml`: Arial→Xunta Sans, `color theme="1"` (negro)→`#002B4A`, fuentes sin color→`#002B4A`, 8pt→10pt. El template tiene zonas de estilos que degeneran a negro a partir de la fila ~33-66 según hoja.
- Para eliminar los Externos del documento ya generado: usar `scripts/quitar_externos_excel.py`.
- La plantilla tiene una hoja por laboratorio: `LAB 201`…`LAB 207` y, desde el 26/10/2026, **`LAB 209`** (`xl/worksheets/sheet6.xml`, copia a nivel XML de la hoja del 207 con su `drawing6.xml`); hasta entonces los planes del 209 no salían en el documento. Si se cambia la plantilla, mantener la correspondencia hoja ↔ `sheetN.xml` de `SHEET_FILES` en `exportarModeloCalidad` y `LAB_MAPPING` en `scripts/generar_modelo_calidad.py`.

### 📋 Exportar inventario (`exportarInventario`)
Plantilla: `assets/templates/CIFP Manuel Antonio_Inventarios_Curso 2025-26.xlsx` (hoja `Sanidade`)
Salida: `Inventario_Sanidade_YYYY-YYYY.xlsx`
Una fila por equipo, ordenados por ubicación y tipo. Columnas:

| Col | Contenido |
|-----|-----------|
| A | Tipo_Equipo (ID_Activo) |
| B | Nº de laboratorio extraído de Ubicacion |
| C | Marca Modelo |
| D | Numero_Serie |
| E | 1 (unidades) |
| F | Si incidencia abierta: `Incidencia abierta. Impacto (ID_Incidencia)`; si no: Estado_Operativo |

**Extracción de nº de lab:** regex `\b(\d{3})\b` sobre el campo Ubicacion — funciona tanto con `Lab 205` como con `205-ZC-2.1`.

---

## Email al proveedor (detalle de pedido)

Botón **✉️ Email al proveedor** en la cabecera de "Líneas del pedido" en `verDetallePedido` (`js/pedidos-render.js`), visible para Administrador/Gestor cuando el pedido tiene al menos una línea. Abre el modal `modal-email-pedido` (`html/modales-pedidos.html`).

- `generarTextoEmailPedido(pedidoId)` construye el texto: saludo "Hola, Lucía." (solo el **nombre de pila** de `Persona_Contacto` — se tutea a las comerciales; si no hay contacto, "Buenos días."), una línea por cada línea del pedido con material + cantidad + unidad (reutiliza `_unidadLineaPedido`, extraída de la lógica que ya usaba el listado de líneas), y cierre con "Muchas gracias." sin firma — la firma la añade el cliente de correo de la usuaria. ⚠ Saludo a la española: coma vocativa y **punto** al final, nunca coma.
- Encima del texto, **Para** (`Email_Contacto` del proveedor) y **Asunto** (`Nombre del pedido — CIFP Manuel Antonio, departamento de Sanidade`, sin la palabra "Pedido"; `(ampliación)` tras el nombre en el email de las líneas añadidas después), cada uno con su botón 📋 (`copiarCampoEmailPedido`). Más **📋 Copiar texto** (`copiarTextoEmailPedido`). No hay envío ni apertura directa del cliente de correo: la usuaria prefiere copiar, pegar y revisar antes de enviar.

---

## El alumnado entra por cuentas de GRUPO — minimización de datos

⚠ Desde 2026-09-19 **no hay cuentas personales de alumnado**. Cada grupo comparte una
cuenta (`1cslcb@gestionlab.cma` = "1º CS LCB", `nombre` del grupo en `usuarios`,
`rol = 'Alumno'`). No hay nombres ni emails de menores en ninguna tabla. Los permisos
no cambiaron: detrás de la fila de `usuarios` hay un grupo en vez de una persona.

- Alta de cuentas: **desde la app**, Usuarios → Alumnos → **➕ Nuevo grupo** (Admin/Gestor;
  `gestionar-usuario` → `crear_grupo`, desde 2026-11-30): ficha, login, rol y copia cifrada de la
  contraseña en un paso, y la enseña al terminar. El final de la cuenta (`@…`) lo pone el
  **servidor** con `DOMINIO_GRUPOS_ALUMNADO`, nunca el navegador. `scripts/crear_grupos_alumnado.py`
  queda como histórico (así se crearon las del CMA).
- Contraseña: aleatoria y dictable (`passwordDeGrupo()`). **Nunca** `passwordDesdeEmail()`
  en una cuenta de grupo — la parte local es el nombre del grupo.
- El profesorado la consulta y la cambia desde la app (Usuarios → Alumnos → 🔑). Se puede
  "ver" porque se guarda una copia **cifrada** en `credenciales_grupo`
  (`_shared/secretos.ts`, clave en el secreto `GRUPO_PASSWORD_KEY` de las Edge Functions,
  nunca en Postgres ni en el navegador). ⚠ Esto vale **solo** para cuentas de grupo: la
  contraseña de una persona no se guarda en ningún sitio, ni cifrada.
- Arriba de esa pestaña, la tarjeta **🎓 Mis grupos** da la cuenta y la contraseña de los
  grupos de quien mira. Cuáles son los "suyos" sale de `usuarios.grupos_asignados`, que se
  marca a mano en la ficha del docente (Admin/Gestor); **no** se deduce de los módulos, que
  da grupos de más y de menos.
- ⚠ Eso **sí restringe**: un Profesor solo ve y cambia la contraseña de sus grupos. Lo impone
  el servidor (`requiereGrupoPropio()`) en las tres puertas que tocan una contraseña de grupo:
  `ver_password_grupo`, `cambiar_password_grupo` y `resetear_password`. Admin y Gestor llegan
  a todos. Al añadir cualquier acción nueva que toque contraseñas de grupo, pasarla también
  por ahí. Ver `docs/modulo-usuarios.md`.
- ⚠ Y restringe una segunda cosa desde 2026-09-29: un Profesor solo valida el **material
  inventariado por sus grupos** (panel de Inventariar material). Servidor:
  `requiereAlumnadoPropio()` en `_shared/auth.ts`, en `aceptar`/`fusionar`/`rechazar` de
  `gestionar-propuesta-material`. Cliente: `esDeMiAlumnado()` / `misCuentasDeGrupo()` en
  `js/config.js` — usar esos, no volver a leer `Grupos_Asignados` a mano.
- El import de alumnado está **retirado** (botón quitado, Edge Function en 410, script
  aborta). El de profesorado sigue vivo.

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

---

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

---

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

---

## Tablas dentro de tarjetas `.card`

⚠ **Nunca** poner `display: block` en un `<table>` (ni en el propio `<table>` ni vía un selector tipo `.card > table`) para darle scroll horizontal. Con `display: block` el navegador genera una caja de tabla anónima interna que ignora el `width`/`min-width` del `<table>` y lo encoge a su contenido, dejando una franja vacía en la tarjeta. Además, sin `display: block` los navegadores ignoran directamente `overflow` en un elemento con `display: table`, así que ponerlo en la propia tabla tampoco sirve.

El scroll horizontal de seguridad para tablas anchas está resuelto con `.card:has(table) { overflow-x: auto; overflow-y: hidden }` en `css/styles.css` — se aplica a la tarjeta, no a la tabla. La tabla se queda con su `display: table` normal para que `width: 100%` funcione bien. No reintroducir la variante `display:block` en ningún sitio.

---

## Etiquetas NFC/QR — la URL sale de `APP_URL`, nunca de `window.location`

⚠ Los cuatro generadores de etiqueta (`mostrarUrlNfc` en `js/ubicaciones.js`,
`mostrarUrlNfcContenedor` en `js/residuos.js`, `openModalNfcRegistro` en
`js/registros-uso.js`, `openModalEtiquetaCongelado` en `js/congelados.js`) llaman a `urlEtiqueta(params)` de `js/config.js`, que compone la URL
sobre la constante `APP_URL` (desde 2026-11-28 sale de `appUrl` en el archivo del centro, ver
«Configuración del centro»). No volver a usar `window.location.origin + pathname`: la URL se
graba **físicamente en el chip** y se queda pegada a una puerta durante años, así que basta
generar la etiqueta desde un host distinto para dejar un tag muerto para siempre.

Ya pasó: las etiquetas escritas antes del traslado del repo a la organización `labsuite`
(2026-08-23) apuntan a `palomafedez.github.io`, que devuelve 404. **Cambiar `APP_URL` no
arregla los chips ya escritos** — si algún día se pone dominio propio u otro hosting, hay que
regrabar todas las etiquetas a mano desde la app (botones 🔗).

---

## Configuración del centro: `config/<dominio>_<ruta>.js` (desde 2026-11-28)

La dirección de Supabase, su **clave publishable** (`sb_publishable_…`), `APP_URL`, la dirección de
Trebello y la conexión provisional a Trebello **no van en el código**. Van en un archivo por
instalación, `config/<dominio>_<ruta>.js`, que define `window.GESTIONLAB_CENTRO`. El del CMA es
`config/labsuite.github.io_gestionlab-sanidad.js`. Lo carga `js/centro.js` antes que
`js/config.js`, en `index.html` y en `subir-factura.html`. Así cada centro (en su *fork*) añade su
archivo y nunca toca código común, y sincronizar no da conflictos.

- El nombre lleva **dominio y primer tramo de la ruta**, porque dos talleres en la misma cuenta de
  GitHub comparten dominio.
- ⚠ **Sin archivo para esa dirección exacta, la app no arranca** y dice cuál falta. **Nunca** poner
  una configuración «por defecto» ni de reserva: conectaría a un centro con la base de otro.
- ⚠ En ese archivo solo van valores **públicos**: nunca una *secret key*, una `service_role` ni
  una contraseña.
- Sin Trebello (`trebelloSupabase: null`), `_sb` es un sustituto que devuelve listas vacías.
  Es provisional, hasta la pestaña de ciclos y módulos de Usuarios.
- **Icono** (`icono:`): una palabra del catálogo de `js/iconos.js` (26 familias profesionales
  más especializados; `laboratorio` es el tubo de ensayo del CMA) o un **icono propio**,
  `icono: 'mi-taller.svg'`, guardado en `config/`. El catálogo público es `iconos.html` (sin
  entrar), pintado con esa misma lista. Para **añadir un icono al catálogo**: su SVG en
  `assets/iconos-familias/<palabra>.svg` (512 × 512, sin fondo, línea blanca, un detalle
  #8FD3AB, dentro de un círculo de 300 px), la palabra en `CATALOGO_ICONOS` y
  `node tools/iconos/generar_pngs.js` para las imágenes de los móviles (`png/`). Un icono
  propio no tiene PNG: el navegador las fabrica al vuelo con `componerIcono()`.
- Para probar en local: `tools/capturas-ayuda/capturar.js` sirve una configuración de mentira
  para `127.0.0.1`. No se sube ningún `config/127.0.0.1.js` ni `config/localhost.js`.
- La clave publishable no es un JWT: va en la cabecera `apikey`, nunca como `Bearer`. Por eso
  `pedido-publico`, que se llama sin sesión, va con `verify_jwt = false` en `supabase/config.toml`.
  Las funciones del servidor usan la *secret key* `default` (`claveDeServidor()` en
  `_shared/auth.ts`), nunca `SUPABASE_SERVICE_ROLE_KEY`.

---

## Configuración de la instalación: capas y módulos (desde 2026-11-30)

Pantalla **⚙️ Configuración** (menú «Administración», solo Administrador), en `js/configuracion.js`.
Su Edge Function es `gestionar-configuracion`.

- **Capas** (acción `estado`, cualquier sesión): el servidor dice **solo sí o no** a cada parte
  opcional (`ia`, `grupos`, `enviar_a_trebello`, `importar_profesorado`), según estén puestos sus
  secretos. Nunca devuelve un valor. Se pregunta al entrar, a la vez que `loadAllData()`.
  Mientras no se sabe, o si la función no está publicada, **todo se da por encendido**.
  - ⚠ **Sin IA (`iaActivada()` falso) no se enseña ningún botón de IA**: consultorio de
    residuos, «✨ Leer la etiqueta», 🤖/🔄 de las facturas, y el aviso de «facturas sin leer».
    **Todo botón nuevo que use Gemini se condiciona a `iaActivada()`**, y su función del
    servidor responde 503 con «La IA no está activada en esta instalación» si falta
    `GEMINI_API_KEY`. La comprobación al tirar un residuo **del catálogo** sigue sin IA (reglas
    deterministas); uno descrito con palabras propias no lo puede registrar un grupo.
- **Módulos** (tabla `config_modulos`, migración `20261130000000`; acción `guardar_modulo`, solo
  Administrador): encender, apagar y renombrar. La tabla solo guarda lo cambiado; vacía o
  inexistente = todo encendido con su nombre de siempre (la pantalla avisa si falta la tabla).
  - ⚠ **Apagar solo oculta**: `getPermisos()` quita sus páginas de `nav`, así que desaparecen
    del menú y no se abren («Esta sección está apagada en esta instalación»). También se van sus
    avisos y cifras del panel principal (`moduloActivo()` y `data-modulo-requerido`) y sus
    tareas de la Ayuda (`tareaAyudaVisible()`). **No cambia ningún permiso del servidor ni borra
    datos.**
  - Los `id` de `MODULOS_APP` son fijos: es lo que se guarda. El núcleo (panel, inventario de
    equipos, catálogo, Mi cuenta, Ayuda, Configuración) no se apaga.
  - **Al crear una página nueva** que pertenezca a un módulo, añadirla a `paginas` de su módulo
    en `MODULOS_APP`. Un aviso nuevo del panel principal, condicionado a `moduloActivo()`.
  - *Primera versión:* los botones que llevan a un módulo apagado **desde dentro de otras
    pantallas** (p. ej., en la ficha de un equipo) siguen saliendo, salvo los del panel
    principal y el ⚠️ de la lista de equipos. Se van quitando a demanda.
- **Campos y botones** (tablas `config_campos` y `config_acciones`, migración `20261130120000`;
  acciones `guardar_campo` y `guardar_accion`, solo Administrador): ocultar y renombrar campos,
  y ocultar botones. Catálogos `CAMPOS_APP` y `ACCIONES_APP`; se aplica con
  `aplicarCamposYBotones()` (al montar el menú y al guardar).
  - ⚠ **Ocultar no es prohibir.** Va por CSS: un campo oculto sigue en el formulario con su
    valor (se guarda igual) y un botón oculto sigue permitido en el servidor. Lo que haya que
    impedir es un permiso del servidor.
  - Solo campos **opcionales**: nunca uno obligatorio (*), o el formulario no se podría guardar.
    Un campo nuevo: su `input` (id del control; se oculta su `.form-group`) y, si se ve en
    alguna ficha, envolverlo con `data-campo="<entidad>.<id>"` y su etiqueta con
    `etiquetaCampo()` (hecho en la ficha de equipo).
  - Un botón nuevo ocultable: añadirlo a `ACCIONES_APP` y poner `data-accion="<id>"` en
    **todos** los sitios donde se pinta. Con `capa`, además desaparece si esa capa del
    servidor está apagada (p. ej., «Importar profesorado» sin Trebello). La lista crece a
    demanda: no hacer ocultables todos los botones.
- **Campos propios** (tabla `campos_propios` + columna `extra jsonb` en `equipos`, `material` y
  `ubicaciones`, migración `20261130140000`; acciones `crear_/actualizar_/eliminar_campo_propio`,
  solo Administrador): cada centro **añade** campos de tipo texto, número, fecha, sí/no o lista.
  Un campo nuevo **nunca** es un cambio de esquema: su valor va en `extra`.
  - ⚠ En la base real del CMA esta migración se aplicó **el 2026-12-06** (hacía falta para marcar
    el almacén); `20261130000000` (módulos) y `20261130120000` (campos y botones) **siguen sin
    aplicar** a fecha de hoy.
  - El `campo_id` lo saca el servidor del nombre al crearlo y **no cambia**; renombrar solo cambia
    la etiqueta. El tipo tampoco se cambia. Quitar un campo **no borra** sus valores (siguen en
    `extra`, sin verse).
  - Formularios: `pintarCamposPropios(entidad, extra)` al abrir y `leerCamposPropios(entidad,
    extraPrevio)` al guardar (devuelve el objeto entero, con lo de los campos quitados, o
    `undefined` si no hay campos propios: entonces no se manda). Las funciones del servidor
    escriben `extra` **solo si viene** (`_shared/campos_propios.ts`, `leerExtra()`): ausente ≠
    vacío. Otras llamadas a `actualizar` que no saben de campos propios no la tocan.
  - ⚠ `equipos` se carga con una lista fija de columnas (`_COLS_EQUIPOS_CARGA`): `extra` se lee
    **aparte** (`id_activo,extra`) para que una base sin la migración siga cargando. No meterla
    en esa lista.
  - Se ven en los formularios de las tres fichas y en la ficha del equipo
    (`htmlCamposPropiosFicha`). En las listas de material y ubicaciones, todavía no.

---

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

---

## Arquitectura general

- `index.html` — página principal, carga todos los scripts y modales
- `js/centro.js` — carga `config/<dominio>_<ruta>.js` (configuración del centro), antes que todo
- `js/iconos.js` — catálogo de iconos de la app (por familia profesional) e icono propio; lo usan la app y `iconos.html`
- `js/config.js` — constantes globales: DATA, COLS, ROLES, clientes Supabase (`_sb`, `_sbMigracion`)
- `js/configuracion.js` — capas encendidas en el servidor (`iaActivada()`), módulos encendidos/apagados/renombrados (`MODULOS_APP`, `moduloActivo()`) y la pantalla «Configuración» (solo Administrador)
- `js/auth.js` — Supabase Auth (email + contraseña), sesión gestionada por supabase-js
- `js/sheets.js` — `loadAllData()` (lee todas las tablas de Supabase), `callEdgeFunction()`, `subirDocumento()`/`abrirDocumento()` (Storage), y los `_xSbToObj()` de mapeo por tabla
- `js/ui.js` — navegación, renderAll(), badges, carga de modales
- `js/mantenimiento.js` — sistema completo de mantenimiento preventivo
- `js/residuos.js` — módulo de gestión de residuos
- `js/reservas.js` — módulo de reservas de equipos de laboratorio
- `js/equipos-render.js` — renderDashboard(), renderEquipos()
- `js/equipos-acciones.js` — guardarEquipo(), guardarIntervencion(), guardarActuacion()…
- `js/ubicaciones.js` — proveedores, ubicaciones, usuarios (incluye CRUD, modal de alumnos y «Nuevo grupo»)
- `js/ciclos-modulos.js` — pestaña «Ciclos y módulos» de Usuarios
- `html/modales-equipos.html` — modales de equipo, intervención, actuación
- `html/modales-mantenimiento.html` — modales de registrar mantenimiento y gestionar plan
- `html/modales-residuos.html` — modales de residuos (tipo residuo, nivel, contenedor)
- `html/modales-reservas.html` — modales de reservas (nueva reserva, gestión, configurar equipo)
- `html/modales-catalogo.html` — modales de proveedor, ubicación, usuario
- `css/styles.css`

**Orden de carga de scripts en index.html:**
iconos.js → centro.js (→ config/<dominio>_<ruta>.js) → config.js → configuracion.js → mantenimiento.js → auth.js → sheets.js → ui.js → equipos-render.js → equipos-acciones.js → … → tareas.js → residuos.js → reservas.js

---

## Tabla `equipos` — columnas

id_activo, tipo_equipo, marca, modelo, numero_serie, ubicacion, responsable,
modulos_responsables, fecha_adquisicion, origen_financiacion, proveedor_compra,
proveedor_servicio_tecnico, estado_operativo, manual_ficha_tecnica, observaciones, coste,
protocolo_uso, tipo_mantenimiento, mes_inicio_temporada, mes_fin_temporada, evaluaciones_uso.

⚠ **Los equipos no se borran** (decisión de la usuaria, 2026-11-23): no hay botón «Eliminar» y
`gestionar-equipo` responde 403 a `eliminar`. Borrar un equipo arrastraba en cascada sus
incidencias, intervenciones, mantenimientos, reservas y registros de uso (el registro de
calidad). Para retirarlo, estado «Dado de baja». No reintroducir el borrado.

`evaluaciones_uso` (añadido 2026-10-26): en qué evaluaciones se usa el equipo (`"1,3"`;
vacío = todo el curso). **Sustituye a los meses de temporada**, que ya no se leen: arranque,
cierre y trimestrales vencen según estas evaluaciones y las fechas de la tabla
`evaluaciones_curso`. Ver "Temporada por evaluaciones" en `docs/modulo-mantenimiento.md`.

`mes_inicio_temporada` / `mes_fin_temporada` siguen en esta tabla **sin uso** desde
2026-10-26 (sustituidos por `evaluaciones_uso`); ya no los escribe nadie. `tipo_mantenimiento`
sigue sin uso (nunca se rellena). Ver `docs/modulo-mantenimiento.md`.

`modulos_responsables` (añadido 2026-08-22): nombres de módulo separados por coma, texto
libre, igual que `responsable`. De qué módulo(s) depende el equipo — se usa al importar
profesorado desde Sanidad CMA para premarcar responsables por módulo coincidente en vez de
por laboratorio entero (ver "Importar profesorado" en `docs/modulo-usuarios.md`). Campo
opcional: si un equipo no lo tiene, se sigue premarcando por laboratorio como antes.

Las columnas legado de Sheets (Periodicidad_Mantenimiento, Periodicidad_Custom,
Fecha_Ultimo_Preventivo, Fecha_Proximo_Preventivo — sustituidas hace tiempo por
Planes_Mantenimiento + Registro_Mantenimientos) no se migraron a la tabla Postgres, no
existen aquí.

---

## Tabla `intervenciones` — columnas

id_intervencion, id_equipo, tipo, origen, fecha_planificada, fecha_realizacion,
realizado_por, tecnico_externo, proveedor, descripcion_actuacion, resultado,
equipo_operativo_tras_intervencion, url_adjunto, factura_asociada,
actualiza_proximo_preventivo, observaciones, nombre_adjunto, estado,
fecha_estimada_resolucion, coste_intervencion, actuacion_finalizada,
lugar_intervencion, fecha_retirada, fecha_devolucion.

`lugar_intervencion` / `fecha_retirada` / `fecha_devolucion` (añadidos 2026-09-16): el SAT
puede actuar en el propio centro (`'En el centro'`, valor por defecto) o llevarse el equipo a
su taller (`'Equipo retirado'`). Mientras haya una intervención retirada **sin**
`fecha_devolucion`, el equipo se considera fuera del centro y toda la app lo señala con el
cartel `📦 Fuera del centro` (`badgeEquipoFuera` / `intervencionEquipoFuera` en
`js/equipos-render.js`). Ese dato **no** se duplica en `estado_operativo`: se deriva de las
intervenciones, igual que el badge de impacto — si se copiara al estado del equipo,
`guardar_tarea` lo pisaría al recalcular el estado a partir de las tareas. Ver
`docs/modulo-incidencias.md`.

Una **Intervención** es una actuación/visita; cada `tareas_intervencion` es una acción
concreta dentro de ella. `resultado` y `estado` son **derivados** de las tareas por la Edge
Function `gestionar-intervencion` (`calcularResultadoAgregado` / `calcularEstadoIntervencion`)
— no se editan a mano. `resultado` sale de las tareas; `estado`, de `actuacion_finalizada`.

`actuacion_finalizada` (boolean not null default false, añadido 2026-09-02): marca **explícita**
de que la usuaria pulsó «🔒 Cerrar actuación». Desde 2026-10-01 **es lo que decide `estado`**:
finalizada → `Cerrada`; si no, `En gestión` con fecha de realización o `Planificada` sin ella
(el resultado de las tareas ya no cuenta, y no existe `Pendiente factura`). Cerrar exige no
tener tareas `Pendiente`; si una vuelve a `Pendiente`, `guardar_tarea` la reabre. Uso en cliente (`Actuacion_Finalizada` tras
`_intervencionSbToObj`, valor `'Sí'`/`'No'`):
- Al abrir el modal de actuación sobre una intervención finalizada → título "✏️ Editar
  intervención INT-XXX", banner ámbar de aviso ("no se crea una actuación nueva") y botón
  "↩︎ Reabrir actuación" (`reabrirActuacion`, pone la columna a `false`). Si está solo
  registrada (tiene `fecha_realizacion`) pero no finalizada → mismo título con banner azul.
- Los botones de entrada al modal se llaman siempre "✏️ Editar intervención"
  (ficha e hilo; "✏️ Editar" en las tablas, que la celda de acciones no da para más),
  esté la actuación finalizada o no — es la misma operación, y el modal edita la
  intervención entera (datos + tareas + resultado de cada tarea), no solo añade
  tareas. La excepción es una intervención aún `Planificada` sin finalizar:
  ahí el botón es "🔧 Ejecutar". El título del modal repite el nombre del botón.
- **Excepción — lista de Incidencias reportadas** (`renderIncidencias`): con la actuación
  finalizada NO se muestra botón de edición en la tarjeta (solo "🔗 Hilo" y "Eliminar"). Una
  incidencia puede acumular varias actuaciones, así que un "Editar actuación" ahí sería
  ambiguo; la edición se hace siempre desde el hilo. Mientras la actuación no está finalizada
  la tarjeta sí muestra "Ver / Actuar".
- Para una actuación **distinta** del mismo equipo: "📅 Planificar otra actuación" en el
  **hilo** de la incidencia (crea una intervención encadenada), no reabrir la finalizada.
  Desde 2026-11-26 la ficha de la intervención ya no lleva "Programar otra actuación" ni
  "Ver hilo completo" (solo "🔧 Registrar otra actuación" si no hay incidencia); abierta
  desde el hilo, su botón de cierre se llama "Volver al hilo de intervenciones".

---

## Tipos de intervención – lista canónica

Aplica a los tres selects: `int-tipo` (modal intervención), `plan-tipo` (plan desde incidencia) y `act-tipo-int` (modal actuación). **No incluir "Preventivo"** — el mantenimiento preventivo se gestiona desde Planes_Mantenimiento.

`Correctivo` / `Calibración` / `Verificación funcional` / `Validación` / `Limpieza` / `Descontaminación` / `Sustitución de pieza` / `Cambio de consumibles` / `Control de temperatura` / `Puesta en marcha` / `Actualización de software`

---

## Categorías de material – lista canónica

Select `mat-categoria` en `html/modales-material.html`:

- Reactivo químico — ácidos, disolventes, bases, sales...
- Solución y tampón — formol, PBS, fijadores, diluciones...
- Colorante y tinción — HE, Giemsa, Papanicolaou, Diff-Quick...
- Medio de cultivo — agares, caldos, medios selectivos...
- Reactivo de biología molecular — extracción de ácidos nucleicos, electroforesis, cultivo celular... (Trizol, glucógeno, agarosa, poliacrilamida, FBS, antibióticos...)
- Kit diagnóstico — ELISA, pruebas rápidas, tiras...
- Material de vidrio — portas, cubreobjetos, matraces, pipetas...
- Material fungible — puntas, tubos, placas, Eppendorf...
- Papel y filtración — papel de filtro, membranas, papel secante...
- EPI y seguridad — guantes, gafas, batas, mascarillas...
- Equipamiento menor — aparatos pequeños no inventariados como activo fijo
- Otro

---

## Inventariando: "ya existía" NO crea una segunda entrada

⚠ **Quien inventaría no sabe si eso ya estaba en la app, ni si es una alícuota.**
Ve un bote en un armario y lo único que puede hacer es fotografiarlo, decir qué
es y cuánto hay. No se le pregunta nada más: esa clasificación la hace el
profesorado al validar, que es quien conoce el inventario. (Mismo criterio que
[[feedback_asignacion_explicita]] y [[feedback_no_asumir_juicios_dominio]]: si
hace falta un juicio de dominio, lo da quien lo tiene.)

Cuando lo propuesto ya está en el catálogo, el alta sería un duplicado: lo que
falta no es un material, es un **bote** (`material_ubicaciones`) en ese sitio. El
botón **🔗 Ya existía…** del panel de validación (`fusionarPropuestaMaterial` →
`_invMatPintarFusion`) abre el modal donde se elige el material y qué se hace
con lo contado — `modo_stock` en la Edge Function `gestionar-propuesta-material`:

| modo | cuándo | qué hace |
|---|---|---|
| `reemplazar` | ya hay un bote fichado **en esa misma ubicación** (por defecto) | lo contado **sustituye** al stock de ese bote; movimiento `Ajuste` con la diferencia |
| `nuevo_lote` | el sitio es otro (por defecto si ahí no había nada) | le añade un bote con lo contado; movimiento `Entrada` |
| `alicuota` | es un trasvase (gotero de la botella grande) | bote hijo (`id_lote_padre`) del bote elegido; movimiento `Subdivisión` |
| `sumar` | excepción: son dos botes distintos guardados en el mismo sitio | suma al bote elegido |
| `ninguno` | — | solo marca la propuesta; el stock no se toca |

Detalles a respetar al tocarlo:

- **Mismo sitio ⇒ sobrescribir, no sumar.** Lo que el alumnado cuenta en una
  ubicación es el stock de ahora, no una entrada nueva; sumarlo contaría dos
  veces el mismo bote.
- La **madre nunca se descuenta** al registrar una alícuota: lo que quede en el
  bote grande es otro recuento.
- Antes de colgarle el primer bote a un material "legacy" (sin ningún lote y con
  `stock_actual` propio) hay que materializar ese stock como bote en su
  ubicación — `asegurarLoteLegacy()` —, o `sincronizarStock()` lo borra al
  recalcular el total como suma de lotes.

### La zona común es un almacén: de allí no se apunta gasto (2026-11-23)

Normas de material de Paloma: **el gasto se apunta al abrir un envase** (bote, bolsa, caja) que
estaba sin abrir, y el gasto es **el envase entero** (sin fracciones; el registro trae «Envases
abiertos» = 1). La **zona común (205-ZC) es un almacén**: lo que hay allí se traslada al
laboratorio donde se trabaja, y el gasto se apunta allí. Por eso, **para ningún rol**, se puede
apuntar consumo desde un bote de la zona común: los botes del almacén no tienen 📦, el registro
de consumo no los ofrece y `consumo` de `gestionar-material` lo rechaza (`esUbicacionZonaComun`).
Desde la zona común solo se traslada, y **solo a un laboratorio** (lo exige también el servidor
en `traslado` y `transferencia_masiva`; `corregir_ubicacion` no, porque arregla un error de
inventario). Tareas STO-1/2/3 de la Ayuda.
**Qué laboratorio es el almacén se marca en la ficha del laboratorio (2026-12-06)**, en Ubicaciones:
casilla «🏬 Es el almacén» de la ventana del laboratorio (ver «Laboratorios con ficha propia»).
**Una sola regla** en la app (`esZonaComun()` en `js/config.js`) y en el servidor
(`_shared/almacen.ts`, que usan `gestionar-material` y `gestionar-mantenimiento`): un sitio es del
almacén si su laboratorio tiene `es_almacen`. Solo en una base **sin** la tabla `laboratorios` vale
la regla de antes («Zona común»/«almacén» en el sitio o el código «…-ZC…»), callada: en pantalla
nunca se habla de «por el nombre» (petición de Paloma, 2026-12-04). La marca por sitio
(`extra.sistema_almacen`, 2026-12-03) ya no existe: la migración la pasó al laboratorio. No volver a escribir a mano
«205 - Zona común» ni la expresión `ZC` en ningún sitio nuevo: usar `esZonaComun()` /
`esUbicacionAlmacen()`. **Lo que entra** (albarán, 📥, comprado aparte) se propone guardarlo en el
almacén: `sugerenciaUbicacionEntrada(mat)` (el sitio del almacén donde ya hay, o el selector abierto
en el almacén con `lab`).
**Excepción (2026-11-25): el material marcado «🤝 Material común del departamento»**
(`material.material_comun`) **sí** se gasta desde la zona común, porque de allí se lo llevan
otros ciclos. Una sola regla en cliente, `gastoBloqueadoEnAlmacen(mat, idUbicacion)` en
`js/config.js` (usarla, no `esZonaComun` a secas, en cualquier sitio nuevo que ofrezca 📦), y
su espejo en `consumo` de `gestionar-material`.

**Material reutilizable** (2026-11-24): vidrio, gradillas, pinzas, aspiradores… no se gastan
(se rompen o se dan de baja). Columna `material.reutilizable` (casilla «♻️ Reutilizable» en la
ficha, marca junto al nombre en la lista): sin 📦 y `consumo` lo rechaza. Relleno inicial con
`scripts/marcar_material_reutilizable.py` (74 materiales); desde entonces se marca **a mano en la
ficha**, no se deduce. Lo que se rompe se corrige en la ficha (Gestor/Admin).
**Consumibles contados por unidades** («unidad/es», «ud/s»: cartuchos, filtros…): su stock va
en unidades, y al abrir una caja se apuntan **todas las unidades que traía**; el registro lo pide
como «Unidades del envase abierto», sin el 1 por defecto (`_prepararCantidadConsumo`).

### Laboratorios con ficha propia (2026-12-06)

Tabla `laboratorios` (migración `20261206120000_laboratorios.sql`, **aplicada a la base real del CMA
el 2026-12-06**): `nombre` (clave; es lo que
llevan sus sitios en `ubicaciones.laboratorio_aula`, que apunta aquí con **ON UPDATE CASCADE**),
`descripcion`, `es_almacen` y `modulos` (jsonb `[{ciclo, modulo}]`). En Ubicaciones,
«+ Nuevo laboratorio» y ✏️ en la cabecera de cada laboratorio abren su ventana (Admin/Gestor;
`gestionar-ubicacion` → `guardar_laboratorio`, `eliminar_laboratorio`). Un laboratorio sin sitios
sale igual en la lista; uno con sitios no se borra. Renombrarlo arrastra sus sitios.
- **Módulos que se imparten allí: ciclo + módulo**, no solo el módulo (el mismo módulo de dos
  ciclos se imparte en laboratorios distintos; decisión de Paloma). Es un dato **propio del
  laboratorio**: no sustituye al «Lab. teoría / prácticas» de cada módulo (tabla `modulos` o
  Trebello), que sigue decidiendo qué laboratorios ve cada docente o grupo. Renombrar o borrar un
  ciclo o módulo en Usuarios → Ciclos y módulos lo arrastra / lo comprueba también aquí.
- El desplegable «Laboratorio / Aula» de la ficha de un sitio sale de `listaLaboratorios()`
  (`js/config.js`): ya no hay lista escrita a mano. Sin la tabla, salen los que usan los sitios.
- Siguen fijas a propósito otras listas de laboratorios que son otra cosa: contenedores de residuos
  (`cont-lab`), las hojas «LAB 201…209» de la plantilla Excel de calidad y `pendientes.html`.

### Recontar lo que ya está fichado: 🔢 Contar stock, por ubicación

Para material que **ya está en la app**, el alumnado no pasa por "Inventariar": con la
casilla *Puede revisar inventario* de su grupo (Usuarios → Alumnos) le sale el 🔢 en la
fila del material y en cada sub-fila de bote. Desde 2026-10-01 el recuento es **de una
ubicación** (solo las del grupo + zona común), no del total: `revisiones_inventario`
guarda `id_lote` (bote contado) o solo `id_ubicacion` (ahí no constaba). Al **Aplicar**
(`revision_aplicar`, docente) lo contado **sustituye** al stock de ese bote, o crea el bote
si no existía (materializando antes el stock legacy). Las revisiones sin ubicación son
antiguas y siguen el comportamiento viejo (diferencia sobre el primer bote).

**Contar un sitio entero (2026-12-03).** Para ir armario a armario, el mismo grupo tiene
**«🔢 Contar» bajo el código de cada sitio en Ubicaciones** (solo en los suyos + zona común:
`puedeContarSitio()` en `js/material.js`). Abre la lista de lo que la app cree que hay ahí
(`_ubiContenido`), se escribe lo real en cada línea («=» copia lo de la app), con nota
opcional por línea y «➕ Hay algo más aquí» para material del catálogo que no consta en ese
sitio. Al enviar, **cada línea que no coincide es una `revision_crear` normal** (no hay acción
nueva en el servidor): el profesorado las aplica desde el panel de siempre. **Lo que coincide no
se envía.** Tarea INV-2 de la Ayuda.

---

## Pendiente de hacer – CÓDIGO

### Árbol de decisión en Guía de residuos

**Pendiente:** el gestor ya dio las normas generales (2026-10-01, en `_NORMAS_GESTOR` de `js/residuos.js`, ver `docs/modulo-residuos.md`); catálogo ya recolocado (`scripts/recolocar_residuos_2026_10.py`). **Árbol hecho** como asistente de preguntas (tarjeta "🧭 ¿Dónde lo tiro?", ver `docs/modulo-residuos.md`); el diseño de abajo es el original — falta decidir si el árbol pasa a ser la vista por defecto en lugar de la lista.

Rediseñar `renderResiduosGuia()` para que la página tenga dos modos:

1. **Árbol de decisión** (vista por defecto) — estructura JS estática con nodos de pregunta y nodos hoja. Cada nodo hoja referencia un `Contenedor_Tipo` y opcionalmente IDs de `Tipos_Residuo`. Solo visible con login.
2. **Lista filtrada** (activada al escribir en el buscador) — el comportamiento actual de `_renderGuia()` agrupado por contenedor.

**Interactividad del árbol:**
- Clic en un **contenedor** (nodo hoja) → muestra los contenedores activos de ese tipo en `DATA.contenedoresResiduo` + botón "Añadir residuo aquí" que pre-selecciona el contenedor en el modal de adición (`openModalAdicion`).
- Clic en una **categoría de residuo** en el árbol → despliega inline los `tiposResiduo` de `DATA.tiposResiduo` que corresponden a esa rama.

**Archivos a modificar:** `js/residuos.js` (funciones `renderResiduosGuia`, `_renderGuia`, `filtrarGuia`). El árbol se define como objeto JS estático en el mismo archivo o en un bloque separado al inicio.

---

### Consultorio de residuos (Gemini) — implementado y activo

El antiguo plan de "asistente de IA guiado" genérico (6 temas, botón flotante) se descartó sin
llegar a implementarse. En su lugar se implementó un **consultorio de residuos** enfocado, dentro
de `residuos-guia` (`js/residuos.js`, funciones `abrirChatResiduo` / `_chatRes*`) — ver
`docs/modulo-residuos.md` para el diseño completo (guardarraíles del prompt, mecanismo de
etiquetas `[RESUELTO]`/`[NO_RESUELTO|...]`, validación de compatibilidad al añadir a un
contenedor). No hay `js/asistente.js` ni `html/modal-asistente.html` — todo vive en
`js/residuos.js` y `html/modales-residuos.html`.

**La clave de Gemini nunca vive en el navegador ni en el repo.** El chat (`js/residuos.js`,
`_llamarGemini()`) llama a `callEdgeFunction('gestionar-residuo', {accion:'consultar_ia', history})`,
y es la Edge Function (`llamarGeminiChat()` en `supabase/functions/gestionar-residuo/index.ts`)
quien de verdad habla con Gemini, leyendo la clave de `Deno.env.get("GEMINI_API_KEY")` — el mismo
secreto de servidor que ya usaba `leer-documento-proveedor` para leer facturas, configurado una
vez en Supabase (`updated_at` 2026-08-18), nunca en un archivo con `git`.

Se intentó primero un `fetch()` directo desde el navegador con la clave embebida en
`js/config.js` (como describía este plan originalmente) y GitHub bloqueó el push por
"push protection": la clave resultó ser de tipo "API Key ligada a una cuenta de servicio" de
Google Cloud, no una API Key normal restringida por referrer — exponerla en el HTML público
habría sido un riesgo real, no solo un secreto detectado por error. De ahí el cambio a proxy
server-side: **cualquier integración futura con Gemini (o cualquier API de terceros) debe pasar
por una Edge Function**, nunca por una clave incluida en JS/HTML servido desde GitHub Pages.

Modelo usado: `gemini-3.6-flash` (constante `GEMINI_MODELO` en el Edge Function, igual que
`leer-documento-proveedor` — confirmado vigente el 2026-08-19/21, y de nuevo el 2026-09-02 vía
`GET /v1beta/models`). Si en el futuro deja de responder, **volver a comprobar el modelo vigente**
con `GET /v1beta/models?key=...` antes de cambiar el nombre a ciegas — Google puede retirar modelos
con el tiempo. Ojo: `gemini-3.6-flash` devuelve **503 "high demand"** con cierta frecuencia (visto
el 2026-09-02, con el modelo perfectamente vigente); no confundir esos picos temporales con un
modelo retirado. **Cadena de modelos de respaldo (2026-11-19):** ese día todos los "flash" (3.5–3.8,
`gemini-flash-latest`) se colgaban a la vez y solo contestaban los "lite". Por eso el chat de
residuos (`TIEMPOS_CHAT`) y el lector de facturas (`INTENTOS_GEMINI`, que da hasta 3 vueltas)
prueban `gemini-3.6-flash` → `gemini-flash-lite-latest` → `gemini-3.5-flash-lite`, siempre dentro
de un presupuesto de tiempo (60 s chat, 140 s factura) para no morir con `WORKER_RESOURCE_LIMIT`.
La factura guarda en `datos_extraidos.modelo_ia` qué modelo la leyó y la revisión avisa si fue un
"lite". La **comprobación al añadir a un contenedor** usa solo el principal, a propósito: no se
deja ese veredicto a un modelo más ligero. Los "pro" dan 429 (cuota del plan) y `gemini-2.5-flash`
da 404 a esta clave.

No enviar datos personales de usuarios a Gemini. Sin historial persistente (se borra al cerrar el modal).

### Comprobación de compatibilidad con IA al añadir a un contenedor (2026-09)

Además del consultorio, `añadir_adicion` en `gestionar-residuo` tiene una **capa IA** (Nivel 3)
que revisa si un residuo —del catálogo o descrito en texto libre en el modal "Añadir residuo"—
encaja de verdad en ESE contenedor con lo que ya lleva dentro. Ver `docs/modulo-residuos.md`
("Validación de compatibilidad al añadir"). Puntos a recordar al tocarlo:
- La validación determinista de Nivel 1/2 (categoría + matriz GHS) sigue siendo bloqueo duro y va
  **antes** de la IA; `ia_override` solo salta la IA, nunca Nivel 1/2.
- El bloqueo de la IA se devuelve como **200** con `{ ia_bloqueo:true, ... }` (no 400) para que
  `callEdgeFunction` no lo convierta en throw; el cliente inspecciona el objeto.
- `adiciones_residuo.id_residuo` es nullable + columna `descripcion_libre` (residuos no catalogados).
- Tabla `excepciones_residuo_ia`: se llena al pulsar "registrar igualmente" tras un `[BLOQUEO]`;
  es auditoría para Gestión y realimenta el prompt (casos ya aprobados no se vuelven a bloquear).

---

## Pendiente de hacer – DATOS

*(Pendientes que requieren acceso físico al instituto)*

### Campos en equipos – pendiente
- `Evaluaciones_Uso` — **PENDIENTE (profesorado)**: marcar en qué evaluaciones se usan los equipos estacionales (criostatos, microtomos, procesadores, estaciones de parafina, coagulómetros, citómetro, densitómetro, lámpara hemaglutinación); sin marcar = todo el curso. Y fijar cada curso las fechas de las tres evaluaciones (Mantenimiento → 📅 Fijar fechas).
- `Ubicacion` — **PENDIENTE (instituto)**: actualizar al ID correcto de la tabla Ubicaciones para coherencia interna. Los exports de calidad ya extraen el nº de lab por regex y funcionan con ambos formatos (`Lab 205` y `205-ZC-2.1`).

### Residuos
- Revisar que todos los tipos tengan `Contenedor_Tipo` relleno.
- Contenedores físicos: **PENDIENTE (instituto)** introducir en Contenedores_Residuo con nivel inicial.

### Reservas
- Revisar tolerancias de incubadoras (CO2 ±0.5%, temperatura ±0.5°C) y estufas/baños (temperatura ±1°C) con la gestora.
- Añadir más equipos reservables si procede.

---

## Notas de diseño importantes

- Los **protocolos de uso** NO generan alertas; se muestran solo al expandir la card del equipo.
- Las **temporadas** son las evaluaciones en que se usa cada equipo: las marca el profesorado responsable (o Admin/Gestor) en la ficha; las fechas de las evaluaciones, Admin/Gestor una vez por curso.
- El **lavador de microplacas** tiene operación específica: limpieza periódica con disolución agua+lejía.
- Equipos muy específicos de una especialidad → estacionales. Equipos de uso general → periódicos.
- El modelo de calidad se entrega una vez al año; la app debe poder generarlo por curso académico.
- Las **categorías de contenedor de residuos** son dinámicas: emergen de los valores únicos de `Contenedor_Tipo` en Tipos_Residuo.
