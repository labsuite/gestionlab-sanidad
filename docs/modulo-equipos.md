# Equipos e intervenciones: columnas y listas canónicas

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

## Tipos de intervención – lista canónica

Aplica a los tres selects: `int-tipo` (modal intervención), `plan-tipo` (plan desde incidencia) y `act-tipo-int` (modal actuación). **No incluir "Preventivo"** — el mantenimiento preventivo se gestiona desde Planes_Mantenimiento.

`Correctivo` / `Calibración` / `Verificación funcional` / `Validación` / `Limpieza` / `Descontaminación` / `Sustitución de pieza` / `Cambio de consumibles` / `Control de temperatura` / `Puesta en marcha` / `Actualización de software`
