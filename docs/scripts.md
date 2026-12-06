# Scripts de mantenimiento de base de datos (carpeta `scripts/`)

Permiten modificar Supabase (proyecto de migración `vnoecaqldymonkgrmvlj`) directamente
desde Claude Code, por conexión Postgres directa (pooler) con la contraseña de servicio —
bypassa RLS igual que las Edge Functions con la service_role key.
Credenciales en `scripts/supabase_credentials.json` (excluido de git).

**Google Sheets ya no es la base de datos de GestionLab** (retirado 2026-08-06 junto con el
cambio de login a Supabase Auth) — estos scripts operan sobre las tablas reales de Postgres,
no sobre ninguna hoja de cálculo. La cuenta de servicio de Google que usaba con Sheets
(`gestionlab-scripts@…`) **se borró el 2026-11-29**; en ese proyecto de Google Cloud solo queda
la de la clave de Gemini (facturas y chat de residuos), que **no se toca**.

## Estructura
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

## Flujo de trabajo
1. Usuario describe el cambio a Claude
2. Claude rellena la sección `CONFIGURACIÓN` del script correspondiente
3. Usuario ejecuta `! python scripts/<nombre>.py`
4. Los cambios aparecen directamente en Supabase (y por tanto en la app)

## Funciones de base.py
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

## Formatos de ID
Todas las tablas migradas usan IDs tipo `PREFIJO` + 6 caracteres alfanuméricos al azar
(p.ej. `RESHA8SA3`, `RM4F9K2X`), generados server-side en las Edge Functions o con
`generar_id()` en los scripts — ya no hay IDs secuenciales tipo `PREF-NNN` ni formatos
especiales por tabla que recordar (el antiguo `R` + 3 dígitos de `tipos_residuo` era propio
de Sheets; los residuos nuevos ya usan el formato `RES` + hash).

## Formato Excel para importar alumnos
Cabecera: `Nombre | Apellidos | Email | Ciclo | Modulos | Labs`
- Ciclo: nombre completo coincidente con Ciclos_Modulos
- Modulos: separados por coma
- Labs: números de lab separados por coma (ej: `201,203`)
