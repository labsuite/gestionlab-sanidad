# Patrones UI implementados

## Buscadores: sin tildes y palabra a palabra (2026-11-26)
Todo buscador nuevo filtra con `coincideBusqueda(campos, query)` de `js/config.js`, no con
`toLowerCase().includes()`: no distingue tildes ni mayúsculas y exige que **cada palabra**
esté en alguno de los campos («centrifuga eppendorf» → la centrífuga de esa marca, aunque tipo
y marca vayan en campos distintos). Ya lo usan los inventarios de material y de equipos, el
autocompletado de material (solicitud, línea de pedido, consumo, entrada), el equipo de la
incidencia y de la línea de pedido, y el tipo de residuo al añadir a un contenedor. Por eso
este último ya no es un `<datalist>` (el navegador hace ahí su propia búsqueda, con tildes):
es la misma lista `.search-material-wrap` / `.autocomplete-list` que el material.
La categoría del material se pasa con `nombreCategoria()` (sin la descripción tras « — »):
si no, «guantes» saca todo lo de «EPI y seguridad — guantes, gafas…».

## Tabla de equipos (inventario de activos fijos)
- `toggleEquipoExpand(id)` hace toggle de clase `open` — sin medición de ancho ni JS adicional
- `.equipo-expand-inner` no tiene ancho explícito ni overflow
- La sección de intervenciones usa grid con columnas de píxeles fijos (~520px mínimo). **Solución para que no expanda la tabla exterior**: envolver en `<div style="min-width:0;overflow-x:auto">`
- **NO usar `table-layout: fixed`** — deja la columna de acciones demasiado estrecha
- **NO usar `position: sticky`** en `.equipo-expand-inner` — interacciona mal con `overflow: hidden` del card
- **NO poner `overflow-x: auto` en `.equipo-expand-inner`** — el scroll debe estar en el wrapper interno de las intervenciones

## Modal incidencias — autocomplete de equipo
El campo "Equipo afectado" usa el patrón `search-material-wrap` (mismo que intervenciones y pedidos):
- `<div class="search-material-wrap">` con icono 🔍 e `input#inc-equipo-search`
- `<div class="autocomplete-list" id="inc-equipo-autocomplete">`
- `<input type="hidden" id="inc-equipo">` — valor real que usa `guardarIncidencia()`
- Chip de seleccionado: `#inc-equipo-selected` con botón ✕ → `limpiarEquipoIncidencia()`
- Funciones en `js/equipos-acciones.js`: `buscarEquipoIncidencia`, `seleccionarEquipoIncidencia`, `limpiarEquipoIncidencia`
- `openModalIncidencia()` limpia el autocomplete (ya NO llama a `poblarSelects()`)
- `openModalIncidenciaEquipo(equipoId)` usa `seleccionarEquipoIncidencia` en lugar del `<select>`
- **`inc-equipo` ya NO está en `poblarSelects()`** de `ui.js`

## Vista de incidencias (card layout)
- `<div id="lista-incidencias" class="inc-lista">` en lugar de `<table>` — el problema nunca se trunca
- `renderIncidencias()` genera `.inc-card`; las urgentes añaden `.inc-urgente` (borde izquierdo rojo)
- Estructura: cabecera (ID + equipo + badges + fecha) → bloque problema (`var(--surface2)`) → pie (badge impacto + reportado por + botón acción)
- Botón contextual: "Responder" si Abierta, "Ver / Actuar" o "📎 Adjuntar factura" si En gestión
- **NO volver a tabla** — `Descripcion_Problema` puede ser largo

## Vista de solicitudes de material (card layout)
- `<div id="tabla-solicitudes">` en lugar de `<table>` — permite mostrar más info sin columnas estrechas
- `_renderFilaSolicitud()` genera `.sol-card`; grupos colapsables por estado con `.sol-sec-header` (div)
- Estructura card: izquierda (`sol-card-left`) → nombre + cantidad chip + badge urgente si aplica → meta (ID · solicitante · fecha · proveedor · 📅 fecha necesaria) → hint precio. Derecha (`sol-card-right`) → badge estado + botones acción
- **Fecha necesaria** se extrae de `s.Motivo` con regex `/Necesario:\s*(\d{4}-\d{2}-\d{2})/` — no hay columna separada en Sheets, se concatena al motivo al guardar
- **NO volver a tabla** — la meta row necesita espacio flexible y la fecha necesaria no cabe como columna adicional

## Tabla de fungibles (inventario de material)
- En desktop: tabla completa con todas las columnas
- En móvil portrait: se ocultan columnas 3 (categoría), 6 (mín/opt) y 7 (precio) vía CSS
- **Todos los ítems son expandibles**: clase `expandable`, cursor pointer, `▶` siempre visible, `onclick` llama a `toggleMatUbics`
- **`mat-ubic-row`**: siempre al menos una. Ítems con lotes → una sub-fila por lote. Ítems legacy → sub-fila sintética con datos de `m.Ubicacion`
- `toggleMatUbics` usa `Math.max(lotes.length, 1)` para toggler también la sub-fila sintética
- El 📦 (consumo) está **siempre en la sub-fila**. Ítems con lotes: `openModalConsumoLote`; legacy: `openModalConsumoMaterial`
- **Orden en el DOM**: `mat-ubic-row` se generan **antes** de `mat-detail-row`
- `.mat-detail-row`: siempre en el DOM; en desktop `display: none`; en móvil portrait `display: table-row` cuando tiene clase `open` (solo en media query portrait, NO en tablet)

## Líneas de pedido — layout responsive
`.linea-row` usa flex con tres clases hijas:
- `.linea-nombre` — `flex:1`, nombre del material (+ equipo vinculado si lo hay)
- `.linea-meta` — `flex-shrink:0`, contiene "Ped: X", "Rec: Y" y el badge de estado
- `.linea-actions` — botones 📥 y 🗑️

En portrait móvil (`@media (max-width:768px) and (orientation:portrait)`):
- `.linea-row` → `flex-wrap:wrap`
- `.linea-nombre` → `flex: 0 0 100%` (ocupa fila completa arriba)
- `.linea-meta` → `flex:1` (comparte fila con `.linea-actions`)

## Visibilidad de notificaciones en el dashboard (2026-05-27)
`renderDashboard()` en `js/equipos-render.js` calcula `esGestorAdmin = !esProfesor && !esAlumno`.

| Notificación | Alumno | Profesor | Gestor / Admin |
|---|---|---|---|
| Equipos averiados / fuera de servicio | ✗ | ✗ | ✓ |
| Mantenimientos preventivos pendientes | ✗ | ✓ (solo sus equipos) | ✓ (todos) |
| Incidencias abiertas | ✗ | ✓ (solo sus equipos) | ✓ (todas) |
| Solicitudes de material pendientes | ✗ | ✗ | ✓ |
| Consultas de residuos pendientes | ✗ | ✗ | ✓ |
| Material bajo mínimo sin pedir / zona común sin stock | ✗ | ✗ | ✓ |
| Tabla de preventivos pendientes | ✗ | ✓ (solo sus equipos) | ✓ (todos) |

- **📉 Bajo mínimo sin pedir** (desde 2026-12-01; antes solo avisaba con stock 0): lo que tiene bajo mínimo su **formato de compra** (`formatoCompraBajoMinimo(m)`, el de la unidad del material) y **no va ya en un pedido** (línea no recibida en **cualquier** pedido —un «Archivado» es uno tramitado, no recibido—, o solicitud `'Añadida a pedido'` / `'En espera de recepción'`). Lo que se resuelve sin comprar va aparte, en los avisos **🔀 traslados** y **🧪 alícuotas por preparar**, que llevan a «Reparto de stock» (ver `docs/modulo-reparto-stock.md`; los ve también el profesorado, filtrados a sus laboratorios). Una solicitud solo `'Pendiente'` no lo quita: es la que se lleva al pedido con el botón «🛒 A pedido» del propio aviso (sin solicitud, «+ Pedido» como antes). En rojo si alguno está a 0, y esos primero. Pulsar el aviso lleva a Solicitudes; «Ver todo lo bajo mínimo →», a Material con el filtro «Bajo mínimo» (`verMaterialBajoMinimo`).
- El aviso de «solicitudes pendientes de gestión» no cuenta las automáticas de stock (`SOLICITANTE_STOCK_AUTO`), que ya salen en el 📉.
- Zona común: solo alerta si algún lote de zona común tiene `Stock_Local === 0`.
- Profesor ve incidencias de sus equipos: `DATA.equipos.find(e => i.Equipo.startsWith(e.ID_Activo))` + `esResponsableDeEquipo()`
- Preventivos del Profesor filtrados por `misEquipos` (col G de Equipos)

---

## Protocolos de uso de equipos (`js/protocolo.js`)

`equipos.protocolo_uso` guarda el protocolo en **Markdown** (título `#`, tabla de datos, resumen en
cita `>` y apartados `##` numerados). `buildProtocoloUso(md)` lo pinta en la ficha desplegada del
equipo (lo llama `buildMantenimientoEquipo` en `js/mantenimiento.js`):

- Plegado por defecto; cada apartado `##` es un `<details>` cerrado, con un índice de "chips" para saltar.
- Buscador sin tildes ni mayúsculas: oculta los apartados sin coincidencias, abre los demás y resalta con `<mark>`.
- "⤢ Ampliar" lo pasa a pantalla completa (Esc o "✕ Cerrar" para salir).
- El renderizador Markdown es propio y mínimo (encabezados, tablas, citas, listas con `- [ ]`, `---`,
  negrita/cursiva/código, enlaces y URLs sueltas); escapa todo el texto antes de dar formato. Si un
  protocolo nuevo usa algo más (imágenes, bloques de código ```), hay que añadirlo en `_mdRender`.
- `position: sticky` no funciona dentro del `<details>` en Chrome: por eso la barra de búsqueda no se queda fija al hacer scroll.

## Ubicaciones: siempre con su localización y su uso (2026-11-21, revisado 2026-11-25)
Nadie se sabe los códigos (`205-ZC-2.3`) de memoria: en cualquier sitio donde se muestre
una ubicación tiene que salir también qué es. Usar `getNombreUbicacion(id)`
(`js/config.js`) → `205-1.5.2 – Izquierda · 2º Cajón · Micropipetas`, o
`descripcionUbicacion(u)` si el código ya se pinta aparte. El código va siempre delante:
la localización sola no identifica el sitio (siete «Izquierda · Encimera» en el 201). Para
**elegir** una ubicación, el selector de `js/ubic-picker.js` (no un `<select>` con todas).

⚠ **Orden, siempre** (Paloma, 2026-11-25): **código – zona · localización · contenido / uso / apodo**
(«205-ZC-2.5 – Zona común · Inferior · Reactivos»; la «zona» es el apellido del laboratorio, como
«Zona común»). No componer el texto a mano: `getNombreUbicacion(id)`, `descripcionUbicacion(u)`
detrás de un código ya pintado, o `nombreHuecoUbicacion(u)` («205-1.5.2 – 2º Cajón ·
Micropipetas») en un desplegable ya agrupado por laboratorio y zona. Había listas con el código
al final o con el laboratorio delante (Ubicar equipos, Inventariar, traslados). Si aun así sale
el contenido antes que la localización, el fallo está en los datos (un apodo guardado en `zona`).

**Dos ideas, columnas con el nombre antiguo** (desde 2026-11-25, datos recolocados con
`scripts/reorganizar_ubicaciones_2026_11.py`):

| Columna | En pantalla | Ejemplo | Helper |
|---|---|---|---|
| `zona` | **Localización**: solo dónde está, de lo general a lo concreto, separada por « · » (lado o pared · mueble · balda, cajón o posición) | `Izquierda · 2º Cajón` | `zonaUbicacion(u)` = primer tramo (agrupa desplegables y el selector); `posicionUbicacion(u)` = el resto |
| `subzona` | **Uso / contenido / apodo**: lo que se guarda o el nombre con el que se conoce el mueble (el apodo delante si hay los dos) | `Micropipetas`, `Reactivos` | `usoUbicacion(u)` |
| `descripcion_completa` | **Observaciones** (no sale en las etiquetas) | — | — |

**Criterio homogéneo** (Paloma, 2026-11-25, aplicado a las 182 con
`scripts/homogeneizar_ubicaciones_2026_11.py`): un equipo puede ser referencia de la
localización, pero escrito como posición («Debajo del procesador», «Al lado de los autoclaves»);
un nombre suelto de mueble por lo que guarda («Reactivos», «Aguas», «Centrífugas») es su apodo y
va en `subzona`. Cada tramo, con mayúscula inicial. La ayuda de la ventana de editar ubicación
lo explica.

Desde 2026-12-07 el primer tramo de `zona` es una **zona definida en la ficha del laboratorio**
(`laboratorios.zonas`, ver `docs/modulo-material.md` → Laboratorios con ficha propia): la ficha
del sitio pide «Zona» (desplegable) y «Posición dentro de la zona» por separado. Para ordenar
zonas, `ordenarZonas(lab, nombres)`, no `.sort()`.

`huecoUbicacion(u)` = posición + uso, para listas ya agrupadas por zona. Para agrupar no usar
`u.Zona` entero (cada cajón sería un grupo): usar `zonaUbicacion(u)`.

**Sección Ubicaciones** (`renderUbicaciones`, `js/ubicaciones.js`): buscador por código /
laboratorio / localización / uso / observaciones; los laboratorios desplegados se recuerdan por
nombre en `_ubiAbiertos`, así que siguen abiertos tras guardar (antes `renderAll()` los
cerraba todos); la fila recién guardada se centra en pantalla y se marca un momento
(`_ubiResaltar`). El recuento de material cuenta los botes (`material_ubicaciones`), no solo
`material.ubicacion`.
Lo que hay en cada sitio (botes con su stock y equipos) se despliega **en la misma fila**
pulsando «N ítems ▾» (`toggleUbiItems` / `_ubiPanelItems`), sin saltar a Inventario —
cambiar de pantalla hacía perder el hilo. Los desplegados se recuerdan en `_ubiItemsAbiertos`.
El buscador también encuentra por lo que hay dentro ("etanol" → sitios con etanol, ya
desplegados).
Cada ítem del desplegable tiene **📍 Mover** (Admin/Gestor) para corregir lo que está mal
inventariado ahí mismo: se elige el sitio con el selector de `js/ubic-picker.js` y, si es
un bote, cuánto se mueve (por defecto, todo). Va a `gestionar-material` →
`corregir_ubicacion`, que **no es un traslado**: el bote entero cambia de sitio (o se funde
con el del destino si es de la misma unidad) sin dejar un bote vacío atrás, y no aplica la
regla de «desde zona común solo a un laboratorio». Equipos: `gestionar-equipo` →
`cambiar_ubicacion`.
**Inventariar desde la ubicación** (Admin/Gestor): al final de cada desplegable,
«➕ Añadir algo que hay aquí» (y «＋ Añadir» en los sitios vacíos). Busca en material y
equipos; material → «hay N» con `gestionar-material` → `anadir_en_ubicacion` (si ya
constaba un bote de esa unidad ahí, lo contado **sustituye** a su stock, como en
Inventariar; si no, crea el bote; el material legacy se materializa antes); equipo →
`cambiar_ubicacion`. Si no existe, «Material nuevo» / «Equipo nuevo» abren el alta con el
sitio puesto. Tras guardar, el buscador del mismo sitio sigue abierto (`_ubiAnadirAbiertos`)
para seguir con lo siguiente.

## Tablas dentro de tarjetas `.card`

⚠ **Nunca** poner `display: block` en un `<table>` (ni en el propio `<table>` ni vía un selector tipo `.card > table`) para darle scroll horizontal. Con `display: block` el navegador genera una caja de tabla anónima interna que ignora el `width`/`min-width` del `<table>` y lo encoge a su contenido, dejando una franja vacía en la tarjeta. Además, sin `display: block` los navegadores ignoran directamente `overflow` en un elemento con `display: table`, así que ponerlo en la propia tabla tampoco sirve.

El scroll horizontal de seguridad para tablas anchas está resuelto con `.card:has(table) { overflow-x: auto; overflow-y: hidden }` en `css/styles.css` — se aplica a la tarjeta, no a la tabla. La tabla se queda con su `display: table` normal para que `width: 100%` funcione bien. No reintroducir la variante `display:block` en ningún sitio.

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
