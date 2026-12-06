# Módulo de incidencias / intervenciones – COMPLETADO

Un único camino guiado: Incidencia → Intervención (visita) → Tareas.

## Modelo y tablas

Columnas de `equipos` e `intervenciones`, y uso de `actuacion_finalizada` en el cliente
(«✏️ Editar intervención» / «🔧 Ejecutar», reabrir, banners): ver `docs/modulo-equipos.md`.

- **`incidencias`** — el problema reportado: `id_incidencia, id_equipo, reportado_por,
  fecha_hora, descripcion_problema, impacto, urgencia, estado, intervencion_generada, relacionada_con`.
  - `estado`: `Abierta` → `En gestión` → `Resuelta` | `Descartada`
  - `intervencion_generada`: la intervención *activa* del hilo (el historial completo, con `getChainIntervencion`).
  - `relacionada_con`: incidencia previa (`Resuelta`/`Descartada`) cuando el mismo problema
    reaparece. No se reabre el hilo original, se enlaza uno nuevo.
- **`intervenciones`** — una visita/sesión, interna o de un SAT. Tiene fecha, quién la
  ejecuta y coste, pero **no** una sola descripción/resultado: eso vive en las tareas.
  `resultado` y `estado` no se editan a mano: se derivan (abajo).
- **`tareas_intervencion`** — `id_tarea, id_intervencion, descripcion, resultado, operativo,
  observaciones`. Una o varias por intervención, añadidas durante la misma visita.
  - `resultado`: `Resuelto` / `Resuelto parcialmente` / `Pendiente` / `No resuelto` / `Descartado`
  - `operativo`: estado del equipo tras esa tarea (`Sí`/`No`)
  - Sin fecha propia: es la `fecha_realizacion` de su visita.

## Resultado y estado de una intervención (`gestionar-intervencion`)

```
calcularResultadoAgregado(tareas):
  sin tareas               → ''
  alguna 'Pendiente'       → 'Pendiente'
  todas Resuelto/Descartado→ 'Resuelto' (si hay algún Resuelto) o 'Descartado' (si todas descartadas)
  solo No resuelto/Descartado (ninguna arregló nada) → 'No resuelto'
  resto (algo resuelto, del todo o en parte, mezclado con No resuelto) → 'Resuelto parcialmente'

calcularEstadoIntervencion(intervención):   — lo marcan las acciones, no las tareas
  actuacion_finalizada (botón «🔒 Cerrar actuación») → 'Cerrada'
  con fecha_realizacion                              → 'En gestión'
  sin fecha_realizacion                              → 'Planificada'
```

- El `resultado` no decide el cierre: una visita que acaba con una tarea `No resuelto` se
  cierra igual (lo que faltaba va a su seguimiento).
- Cerrar exige al menos una tarea y **ninguna `Pendiente`** (cliente y servidor).
- Si una tarea de una actuación cerrada vuelve a `Pendiente`, `guardar_tarea` la reabre
  sola (automatizar solo degrada; cerrar es siempre a propósito).
- `estado` no se acepta del navegador en `crear`/`actualizar`: se recalcula siempre.
- La factura **no** es obligatoria (las del SAT agrupan varias actuaciones): se adjunta en el
  "Documento adjunto". El estado `Pendiente factura`, `guardarFactura` y
  `modal-adjuntar-factura` son legado que sigue en el código; el servidor ya no produce ese estado.

La incidencia vinculada **no** se cierra sola con las tareas: mientras siga abierta queda
`En gestión`, aunque la intervención llegue a `Cerrada`. Pasar a `Resuelta` o `Descartada`
es siempre un acto explícito en el hilo (ver abajo).

## Una actuación no se cierra sin tareas (desde 2026-09-28)

- Servidor: `actualizar` de `gestionar-intervencion` rechaza con 400 (`"Una actuación no se
  cierra sin tareas…"`) un `actuacion_finalizada: true` sobre una intervención sin tareas.
  Solo en el **paso** de no finalizada a finalizada: las cerradas sin tareas antes de esta
  regla se siguen corrigiendo (fecha, coste, adjunto) con "Guardar cambios"; si se reabren,
  volver a cerrarlas exige una tarea. `crear` no acepta `actuacion_finalizada`.
- Cliente (`guardarActuacion(true)`, modo vinculado): «🔒 Cerrar actuación» se para antes si
  hay una tarea a medio escribir (pide añadirla y marcar su resultado), si no hay ninguna o si
  queda alguna `Pendiente`. La lista vacía del modal lo avisa en ámbar. Si todo está bien,
  guarda los datos de la visita y cierra con un segundo `actualizar`.
- Modo directo: la primera tarea nace `Pendiente`, así que tras crear la actuación el modal se
  reabre sobre ella para marcar el resultado y cerrarla.
- "💾 Guardar sin cerrar" guarda los datos de la visita sin tareas: solo el cierre las exige.

## Cierre explícito de la incidencia (desde 2026-09-16)

- `guardar_tarea` solo **degrada** el estado del equipo (`No operativo` cuando la tarea dice
  que no quedó operativo). Nunca lo sube a `Operativo`, y deja la incidencia en `En gestión`.
- El pie de cierre (`_renderCierreHilo` → `cerrarIncidenciaDesdeHilo`) **solo aparece cuando
  no queda trabajo vivo** en el hilo (`getChainIntervencion`); si no, lista lo que falta ("Para
  poder cerrar la incidencia queda una actuación sin cerrar: INT-XXX · En gestión"). Bloquean
  la actuación activa sin cerrar, las `Planificada` y las que tengan alguna tarea `Pendiente`.
  Una actuación **anterior** a la activa que quedó `En gestión` con tareas `No resuelto`/
  `Resuelto parcialmente` no bloquea: lo que faltaba pasó a su seguimiento.
- El pie lleva un `select` con el estado operativo con el que queda el equipo (preseleccionado
  `Operativo`, salvo que alguna tarea del hilo dejara `Operativo='No'`: entonces se propone el
  estado actual del equipo) + **✅ Marcar resuelta** y **🚫 Descartar**, con confirmación.
  Llama a `cerrar` de `gestionar-incidencia` (`requireStaff`), que actualiza incidencia y
  equipo en la misma llamada. Es el único sitio donde una incidencia se cierra y donde un
  equipo vuelve a `Operativo` tras una avería.
- Una incidencia cerrada muestra **↩︎ Reabrir incidencia** (`reabrirIncidenciaDesdeHilo` →
  misma acción con `estado: 'En gestión'`); reabrir no toca el estado del equipo.
- **No se sale de la pantalla**: los modales que se abren desde el hilo vuelven a él al
  cerrarse o al guardar (`_hiloIncidenciaActiva` + `volverAlHilo` / `cerrarYVolverAlHilo`).
  Los botones del hilo abren el nuevo modal **antes** de cerrarse a sí mismos, porque
  `_marcarOrigenHilo()` decide si hay hilo al que volver mirando si `modal-hilo-incidencia`
  sigue abierto. Cerrar/✕ del propio hilo usa `cerrarHiloIncidencia()`, que borra ese retorno.

## Hilo de la incidencia: registrar o planificar otra actuación

Una actuación a veces se planifica y otras simplemente **ocurre**. Las acciones que alargan
el HILO van al pie de la lista (`#hilo-acciones`, `_renderAccionesHilo`), no a la fila de una
actuación (ahí parecían una "subintervención"). Se ven con `puedeActuarEnEquipo` y mientras
la incidencia no esté cerrada:

- **🔧 Registrar otra actuación** → `openModalRegistrarActuacionDirecta(equipoId, ctx)` con
  `ctx = { incId, origenIntId }`, guardado en dos hidden (`act-inc-id`, `act-origen-int`). Al
  guardar, `guardarActuacion` crea la intervención con `origen: 'Seguimiento de <ID>'` (o
  `'Incidencia reportada'`) e `incidencia_id`, así que entra en la cadena y pasa a ser la
  actuación activa. **No se crea hasta guardar**: cancelar no deja nada.
  `openModalRegistrarActuacion` (modo vinculado) limpia esos hidden para no arrastrar contexto.
- **📅 Planificar otra actuación** → `programarOtraVisita`.
- Si la activa está `Planificada`, en lugar de «Registrar otra» sale **🔧 Ejecutar lo planificado**.
- Un hilo sin actuaciones ("Aún sin actuaciones") muestra los mismos botones. El botón
  **Responder** de la tarjeta de la incidencia va a planificar.

En la fila de cada actuación quedan solo sus acciones: 🔍 ficha, 📦 Devuelto y, en la activa,
✏️ Editar planificación + 🔧 Ejecutar (`Planificada`) o ✏️ Editar intervención (`En gestión`).

## Lista de incidencias: qué pasa con las cerradas

Una incidencia `Resuelta`/`Descartada` **se archiva sola**: `renderIncidencias` la saca de la
lista por defecto y `updateBadges` (`js/ui.js`) no la cuenta. No se borra nada (sigue en la
tabla, en el historial del equipo y en la columna J del Excel del plan de calidad).

Desplegable de la cabecera (`index.html`, `filtrarIncidenciasEstado`): **Pendientes** (`''`,
por defecto: oculta Resuelta y Descartada), **Todas (incluye cerradas)** (`'todas'`) y cada
estado suelto. El filtro se recuerda en `_filtroIncidencias`, porque casi cualquier acción
llama a `renderIncidencias()` sin argumento.

## Flujo end-to-end

1. **Reportar** (`guardarIncidencia` / `guardarAvisoAlumno`) → `estado='Abierta'`; el equipo
   pasa a `En revisión` u `Operativo con fallos` según impacto.
2. **Planificar** (`abrirPlanificacion` → `_asegurarIntervencionPlanificada` /
   `guardarPlanificacion(finalizar)` / `agregarTareaPrevista`) → intervención `Planificada`; la
   incidencia pasa a `En gestión` y apunta a ella; el equipo, a `Revisión planificada`.
   `fecha_planificada` es **opcional** ("Por concretar"). "¿Quién la va a hacer?"
   (Interna/Externa + `realizado_por`/`proveedor`) también: si se indica, sale precargado al
   ejecutar.
   - **"💾 Guardar sin cerrar"** persiste sin cerrar el modal (crea la intervención la primera
     vez o actualiza sus datos); **"Crear intervención planificada"** (luego "Guardar y
     cerrar") hace lo mismo y cierra. Las tareas previstas se añaden una a una con
     `agregarTareaPrevista()` y quedan guardadas al momento.
3. **Registrar tareas de la visita** (`openModalRegistrarActuacion` → `guardarActuacion(finalizar)`):
   - Añadir una tarea solo pide **descripción** (+ observaciones/adjunto opcionales); se guarda
     `Pendiente` y el resultado se marca después (no se fuerza a decidir antes de tiempo).
   - Los datos de la visita (fecha real, interna/externa, quién, coste) se guardan siempre y
     siguen editables. El proveedor externo admite texto libre además del catálogo (`<input
     list>` con `datalist`).
   - En la lista (`_renderTareasEnModal`), cada tarea `Pendiente` tiene **"✓ Resuelto"** + un
     desplegable para el resto. `marcarResultadoTarea(tareaId, resultado)` actualiza esa fila
     (no crea otra) vía `_guardarTareaIntervencion` → `guardar_tarea`, que recalcula la
     intervención, el equipo y la incidencia en el mismo golpe.
   - **"➕ Añadir tarea a la lista"**: guarda como `Pendiente` y deja el modal abierto.
   - **"🔒 Cerrar actuación"**: ver «Una actuación no se cierra sin tareas».
4. **Nueva visita** (`programarOtraVisita` → `abrirPlanificacion` con tercer argumento
   `origenIntId`) — volver otro día (pieza pendiente, otro técnico...). Crea una intervención
   encadenada (`origen: 'Seguimiento de <ID>'`), reconstruible con `getChainIntervencion`.
   Distinto de añadir una tarea (eso es la misma visita).
   - Las tareas sin resolver (`Pendiente`/`Resuelto parcialmente`/`No resuelto`) de la visita
     anterior salen como sugerencias ("Pendiente de la visita anterior"): se tocan solo las de
     esta visita (p. ej., si hay tareas para especialistas distintos) y se crean como tareas
     `Pendiente` de la nueva intervención.
5. **Cerrar la incidencia** (pie del hilo, `cerrarIncidenciaDesdeHilo`) → `Resuelta`/`Descartada`
   + estado operativo del equipo elegido a propósito.
6. **Modo directo** (`openModalRegistrarActuacionDirecta`, botón 🔧 en la tabla de equipos) —
   intervención sin incidencia, con su primera tarea.

## UI

- **Página Intervenciones, dos bloques** (`js/equipos-render.js`), para que las planificadas
  (casi sin datos) no parezcan filas rotas:
  - `renderProximasVisitas()` → "📅 Próximas actuaciones", solo `Planificada`: equipo, tipo
    (+ nº de tareas previstas), fecha (o "Por concretar"), incidencia vinculada, Ejecutar. Se
    oculta si no hay ninguna.
  - `renderIntervenciones()` → el registro, sin las `Planificada`. Filas agrupadas por cadena
    (`getChainIntervencion`): columna "Incidencia" con ID + posición ("2/3"), fondo distinto y
    prefijo "↳" en las que continúan una cadena.
- **Ficha de intervención** (`openFichaIntervencion`): eje cronológico (`_buildTimelineIncidencia`)
  con un nodo "Incidencia" y uno por actuación de `getChainIntervencion` (estado, fecha, quién
  —Interna: `realizado_por` / SAT: `proveedor`— y tareas resueltas); la actuación abierta se
  resalta. Debajo, las tareas de la actuación y el coste total del hilo (suma de `coste_intervencion`).
- **Modal "Hilo de la incidencia"** (`abrirHiloIncidencia`, `modal-hilo-incidencia`): todas las
  visitas de una incidencia en una lista vertical (posición, estado, fecha, quién, resumen de
  tareas). Entradas: "🔗 Hilo" en la tarjeta de la incidencia y el badge "🔗 &lt;incidencia&gt;"
  en "Próximas actuaciones".
- Tarjetas de incidencias: `En gestión` muestran cuántas tareas de la visita activa están
  resueltas (o la fecha planificada); con `relacionada_con`, "↳ continúa de INC-XXX".
- `modal-planificar-intervencion` cambia título y ayuda: "🗓 Responder a la incidencia"
  (`abrirPlanificacion(incId, equipo)`) o "📅 Planificar próxima actuación" (con `origenIntId`,
  desde `programarOtraVisita`). Misma operación de datos.
- **Editar una actuación planificada** (2026-10-05): "✏️ Editar planificación" en la fila del
  hilo, en "Próximas actuaciones" y en la ficha, solo mientras está `Planificada`.
  `editarPlanificacion(intIdx)` abre el mismo modal con `plan-int-idx` ya puesto, así que
  guardar hace `actualizar` (tipo, fecha, quién, descripción). Las tareas previstas
  (`Pendiente`) se reescriben (✏️) o se quitan (🗑, `eliminar_tarea` de
  `gestionar-intervencion`). El servidor solo deja quitar mientras la actuación no tenga fecha
  de realización y la tarea siga sin resultado; después, lo que no se hizo se marca
  «Descartado» para que quede constancia.

## Equipo retirado por el SAT (fuera del centro)

Una actuación puede hacerse **en el centro** o acabar con el **equipo retirado** al taller
del SAT (columnas en `docs/modulo-equipos.md`).

- **Dónde se anota**: modal de actuación, "¿Dónde se hace?" (`act-lugar`). Con "Equipo
  retirado" aparecen "Fecha de retirada" (obligatoria) y "Fecha de devolución" (vacía mientras
  siga fuera).
- **Estado derivado, no duplicado**: `intervencionEquipoFuera(equipoId)` devuelve la
  intervención con `Lugar_Intervencion='Equipo retirado'` y sin `Fecha_Devolucion`;
  `badgeEquipoFuera(equipoId, mini)` genera el cartel. No se escribe nada en
  `Estado_Operativo` — si se hiciera, `guardar_tarea` lo pisaría al recalcular el estado del
  equipo desde las tareas, y habría dos fuentes que pueden contradecirse.
- **Dónde aparece** `📦 Fuera del centro`: tabla de equipos, tarjetas de incidencias,
  "Próximas actuaciones", registro de intervenciones, ficha de intervención, hilo, banner del
  dashboard, aviso al desplegar el equipo y columna F del Excel de inventario.
- **Devolución**: `registrarDevolucionEquipo(intId)` ("📦 Registrar devolución" en la ficha y
  el equipo desplegado; "📦 Devuelto" en el hilo) rellena `fecha_devolucion` y el cartel
  desaparece. La fecha también se corrige reabriendo el modal de la actuación.
- Una actuación **nueva** mientras el equipo está fuera (p. ej., la reparación en el taller)
  se programa como encadenada normal: el cartel lo aporta la que registró la retirada.

## Equipo dado de baja (desde 2026-10-25)

⚠ Los equipos no se borran (ver `docs/modulo-equipos.md`). Una baja pone
`estado_operativo = 'Dado de baja'` (desplegable `eq-estado`), la fecha y el motivo van a
`observaciones`, sus planes de mantenimiento pasan a `activo = false` y su incidencia abierta
se cierra como `Descartada` (las incidencias no tienen campo de motivo). Así se conservan
incidencias, intervenciones y mantenimientos. `exportarInventario` (`js/mantenimiento.js`)
excluye los dados de baja.

## Profesorado y equipos de la zona común (2026-11-05)

Un Profesor ve las incidencias y actuaciones de los equipos de los que es responsable y,
si en su ficha (Usuarios → Labs accesibles) tiene **Zona común** (`ZC` en
`ubicaciones_asignadas`), las de los equipos de la zona común (`esZonaComun(equipo.Ubicacion)`).
Lo decide `veIncidenciasDeEquipo()` (`js/config.js`): aviso del panel, lista de incidencias,
próximas actuaciones e historial de intervenciones.

**Ver no es actuar.** Registrar, planificar o ejecutar actuaciones, editar tareas, registrar
la devolución y cerrar/reabrir la incidencia es solo de Admin, Gestor y el Profesor
**responsable** del equipo (campo `responsable`). Cliente: `puedeActuarEnEquipo()`
(`js/config.js`) en el hilo, la ficha de la intervención y el historial. Servidor:
`requiereResponsableEquipo()` (`_shared/auth.ts`) en todas las acciones de
`gestionar-intervencion` y en `cerrar` de `gestionar-incidencia`.

## Conexión con pedidos: la intervención es la parte técnica de un servicio (2026-11-19)

Una línea de pedido de tipo **Servicio** va unida a una intervención (`lineas_pedido.id_intervencion`)
y es su parte económica. Cerrar la actuación da el servicio por realizado en el pedido (y
reabrirla lo devuelve a pendiente); el coste de la intervención sale del precio de la línea y
el campo Coste del modal queda de solo lectura. Desde la ficha: «💶 Pedir a la casa
comercial», o el enlace al pedido y su factura si ya está pedida. Detalle en `docs/modulo-pedidos.md`.

Al planificar o registrar una actuación con **ejecución externa**, quien gestiona pedidos ve la
casilla «💶 Pedírsela a la casa comercial» (`_prepararCasillaPedido` / `_ofrecerPedidoServicio`
en `js/equipos-acciones.js`); marcada, al guardar se abre el modal de pedirla (salvo que ya esté
en un pedido).
