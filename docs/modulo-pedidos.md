# Módulo de pedidos/solicitudes – estado del código (2026-05-17)

## Archivos activos
- `js/pedidos-render.js` — render de solicitudes y pedidos, `openModalRecepcion`
- `js/pedidos-acciones.js` — toda la lógica de guardado
- `js/material.js` — búsquedas de material, autocompletado e inventario de fungibles
- `js/contabilidad.js` — cálculo de precios históricos
- `html/modales-pedidos.html` — todos los modales del módulo
- `html/modales-material.html` — modales de material (incluye `modal-historial-material`)

## Línea de servicio: equipo
El tipo es de cada línea (ver «El tipo es de cada línea» más abajo); `pedidos.tipo` queda sin uso.
`buscarEquipoLinea / seleccionarEquipoLinea / clearEquipoLinea` (`js/pedidos-render.js`) son el
autocomplete de equipos del modal de línea; muestran la ubicación resuelta con `getNombreUbicacion`.

## Inventario de fungibles — historial de movimientos
Botón 🕐 en cada fila → `openModalHistorialMaterial(idMaterial)` (`js/material.js`) abre
`modal-historial-material`, con los movimientos de `getMovimientosMaterial(mat)` (por
`ID_Material`, o por nombre si el movimiento no lo tiene), por fecha desc.

## Estados de solicitud (canónicos)
`Pendiente` → `Añadida a pedido` → `En espera de recepción` → `Recibido` / `Comprado aparte` / `Rechazado` / `Cancelado`
- "En espera de recepción": automático al aprobar presupuesto del pedido vinculado
- "Recibido": automático al registrar recepción completa de la línea

## Editar solicitud — Gestor/Administrador (2026-07-13)
`openModalEditarSolicitud` / `guardarEdicionSolicitud` en `js/pedidos-acciones.js`, solo con `Estado === 'Pendiente'`.
- La edita el propio solicitante y también Gestor/Administrador (`puedeEditarGestor` en `_renderFilaSolicitud`), para corregir cantidad, nombres mal escritos, etc.
- El **nombre del material solo es editable si el ítem todavía no está catalogado**; si ya existe en `Material`, sale de solo lectura para no desincronizar la solicitud del catálogo.
- El 🗑️ "Cancelar solicitud" es solo del solicitante; el Gestor tiene "✕ Rechazar".

## Comprado aparte (2026-10-04)
Solicitudes que alguien compra por su cuenta (gamuzas, estropajos en el súper): no pasan por ningún pedido. Botón 🛍️ en la tarjeta de una solicitud `Pendiente` (Admin/Gestor) → `modal-compra-aparte` → `gestionar-solicitud` `comprado_aparte`.
- Estado propio **`Comprado aparte`** (no `Recibido`, que implica un pedido; no `Rechazado`, que confundiría a quien lo pidió). Sección plegada por defecto, igual que Recibido.
- Columnas `compra_fecha`, `compra_importe` (ticket, **IVA incluido**), `compra_nota` (opcional) en `solicitudes`.
- Entrada de stock opcional, solo si el material está catalogado: cantidad + ubicación (`entradaStock()` en la Edge Function: suma al bote de esa ubicación o lo crea, materializa antes el stock legacy, recalcula el total y deja movimiento `Entrada` con motivo `Comprado aparte (SOL…)`).
- Si la solicitud ya está en un pedido, primero se quita la línea (vuelve a `Pendiente`).
- Contabilidad: tarjeta "🛍️ Comprado aparte" por año de `compra_fecha`; se suma solo al **Total con IVA** (no a base/IVA: el ticket ya trae el IVA y no siempre al 21 %).

## Renombrar una línea de pedido (2026-10-04)
Ya en un pedido, el nombre se corrige en **✏️ Editar línea** del detalle (campo Material, solo con la línea `Pendiente`). Es el nombre que va a la casa comercial (p.ej. "bandexa branca" → "Bandeja de plástico blanca para muestras").
- `gestionar-linea-pedido` `editar` acepta `material`: si el nombre nuevo es de catálogo enlaza a ese `id_material`; si no, conserva el enlace que tuviera.
- Renombra también la **solicitud de origen** (por `Desde solicitud SOL…` y, si no, por pedido + nombre normalizado) y la devuelve como `solicitud`, para que quien la pidió vea el nombre corregido y la recepción la siga encontrando.

## IVA: se guarda sin IVA; en pedidos se enseña sin IVA, en el inventario con IVA (2026-12-10)
Todos los precios (líneas, histórico, hoja de la factura, gasto extra) se **guardan sin IVA**: así los leen la IA de presupuestos y facturas y así van a la hoja y a Trebello. No todo lleva el 21 % (hay productos al 10 % o al 4 %), y con IVA no se podría volver a la base exacta.
- **Pedidos y solicitudes: siempre sin IVA** (decisión de Paloma: para cuadrar con la factura no hace falta el IVA). Coste total de la ficha del pedido (`_costeTotalPedidoHtml`), 💶 Precios (`js/contabilidad.js`), revisión de la factura y pista del proveedor más barato en las solicitudes.
- **Inventario: con IVA (21 %)**, para saber cuánto cuestan las cosas: «Precio medio» de la tabla (`_precioMedioLabel`) y «🧾 Compras y precio por unidad» de la ficha (`_bloqueComprasMaterial`). Solo al enseñarlo: se multiplica por 1,21.
- Contabilidad sigue dando los totales con IVA (es lo que se gasta).

## La hoja de pedido como la factura (2026-11-03)
Dos casos, los dos **solo en la hoja de pedido** (Excel de `generarHojaPedido` y la de Trebello vía `enviar-a-trebello`). Inventario, stock, solicitudes, contabilidad (precio de las líneas) y email al proveedor siguen con las líneas tal cual. Si el pedido ya se envió a Trebello, hay que pulsar **↻ Actualizar en Trebello**.

### 0. Con factura leída, la hoja ES la factura (2026-12-07)
Regla de Paloma: la hoja de pedido lleva **exactamente** lo que dice la factura (cantidades y precios de cada artículo). Con las líneas (precio × cantidad pedida) salían céntimos de redondeo (escobillones 36 × 2,42 = 87,12 € frente a 87,24 € facturados). Por eso, si el pedido tiene una factura leída con IA (`_facturaLeidaDe`):
- La ficha no ofrece «Las líneas del pedido»: o «Preparar la hoja con la factura →» (si aún no hay `hoja_factura`) o el resumen de la hoja de la factura con «✏️ Revisar».
- «📤 Enviar a Trebello» y «📄 Generar hoja» no siguen sin `hoja_factura` guardada (`_faltaHojaDeFactura`): abren el editor relleno con la factura para revisarlo (la IA puede leer mal) y guardarlo.
- La suma de la hoja se compara con **la factura leída**, no con las líneas (`_comparaConReferenciaHoja`).
- El material común **nunca va en hoja aparte** (ver «Material común del departamento»): un pedido, una hoja, una factura. Solo cuenta aparte en Contabilidad, que sale de las líneas.

- ⚠ **El precio unitario nunca se redondea** (2026-12-07, como en las facturas). Se guarda tal cual (0,234 €; 87,24 € / 36 = 2,423333; 32,40 € / 1000 = 0,0324). El **único** redondeo a céntimos es el **importe de cada renglón** (precio × cantidad), y los totales suman esos importes: `importeRenglon()` en `js/config.js`, usado en la revisión, la hoja (Word/Excel), «💶 Precios» y Contabilidad. Un precio que sale de dividir pasa por `precioSinRedondear()` (6 decimales, solo quita ruido de coma flotante); para enseñarlo, `fmtPrecioUnit()` (2 decimales si no tiene más; si no, hasta 4). En el servidor, `sinRuido()` de `leer-documento-proveedor`. Los `<input>` de precio llevan `step="any"`. Nunca rellenar un input de precio con `toFixed(2)`: al guardar pisaría el precio exacto. Antes se redondeaba a 2 decimales y la hoja de PEDNIYCOU3 salía 0,40 € por debajo de la factura (torniquete 0,234 × 100) y Contabilidad 0,20 € (escobillones, frascos Duquesa 1 L y pinzas).

### 1. La factura sustituye a TODO el pedido → `pedidos.hoja_factura`
Caso real (PED0LWDM51): una línea «Reparación» de 716 € que el proveedor factura como varios artículos que suman exactamente eso.
- Columna `pedidos.hoja_factura` (jsonb, lista de `{concepto, cantidad, unidad, precio_unitario}`; null = la hoja usa las líneas). Cliente: `Hoja_Factura` en `_pedidoSbToObj`. Servidor: `gestionar-pedido` acción `hoja_factura`.
- Si tiene algo, la hoja lleva esos artículos **en lugar de todas las líneas**, y manda también sobre los conceptos por línea del caso 2. En Trebello va **una sola hoja** (ids `<id_pedido>-fac<n>`), como siempre: la de material común solo si todas las líneas lo son.
- Se gestiona en la ficha → **2 · Hoja de pedido**, selector «¿Qué artículos salen en la hoja? Las líneas del pedido / Los de la factura» (`elegirArticulosHoja`). Es una **decisión**, no un botón de acción: «Los de la factura» abre el editor (`openModalHojaFactura`); volver a «Las líneas» pide confirmación y guarda la lista vacía. Con la opción activa sale la franja «🧾 En la hoja salen los N artículos de la factura…» con la suma, si cuadra con las líneas y «✏️ Revisar». Si no hay nada guardado y una factura leída trae artículos sin línea, el editor los **precarga**.
- En el editor de la hoja, los artículos que en la revisión ya van con una línea (`_lineasDeRenglones`) no piden el material del catálogo: «🔗 Va con la línea …», con «cambiar» por si se quiere enlazar a otro (2026-12-07).
- Hasta 2026-12-10 la revisión de la factura tenía, bajo los artículos sin línea coincidente, un recuadro «🧾 ¿La factura sustituye a todo el pedido?» que abría el editor **solo con esos artículos**. Se quitó: la hoja ya se prepara con la factura entera («Preparar la hoja con la factura →», que precarga todos sus artículos), y el recuadro dejaba la hoja con un solo artículo (caso real: el tapón de la llave del desecador, que va con la llave y no tiene línea propia).
- **Precios al histórico (2026-11-23).** Cada artículo puede enlazarse a un material del catálogo («📦 Material del catálogo» bajo cada fila, datalist `Nombre · ID`; se preselecciona solo si el nombre coincide exacto o ya estaba enlazado con el mismo texto). Los enlazados con precio > 0 pasan a `historico_precio` (proveedor del pedido; fecha = `fecha_factura`, o la del registro anterior, o hoy) y cuentan en el «Precio medio» y en el proveedor más barato. Cada artículo guarda `id_material` e `id_historico`; al volver a guardar, `gestionar-pedido` borra las filas de los `id_historico` **que había en la BD** y crea las nuevas; guardar la lista vacía las quita. No se registra un material cuyo precio ya consta en ese pedido por una **línea** (misma factura). Sin enlazar, el artículo sale en la hoja y su precio solo queda en el pedido.

### 2. Retocar cómo sale UNA línea → `lineas_pedido.conceptos_factura`
Expresarla de otra manera o añadir la referencia. Mismo formato de lista; un solo concepto sin cifras = solo cambia el texto y hereda cantidad y precio de la línea.
- **Botón 🧾 de la línea** (discreto si está vacío; Admin/Gestor, cualquier estado de la línea) → `modal-concepto-factura` en modo `linea`. Servidor: `gestionar-linea-pedido` acción `concepto_factura`.
- En la revisión de la factura, las **líneas emparejadas** muestran la casilla «🧾 En la hoja, como en la factura» con el texto editable, **desmarcada** por defecto (casi todas las líneas reales llevan referencia/envase). Se guarda con «✓ Aceptar».

### Factura: más caro o más barato que la última vez (2026-12-09)
Cada fila de la revisión de la factura (emparejada por la IA o asignada a mano) dice, bajo la línea,
si el precio de su casilla está más caro o más barato que el último pagado por esa línea en otro
pedido (`_revextValorar`, con `_referenciaPrecioLinea` y `_valoracionPrecio`: los mismos avisos y
umbrales que el presupuesto). Se recalcula al escribir el precio y al cambiar la línea del renglón.

### Factura: renglones de varias líneas (2026-12-09)
Como en el presupuesto, un renglón de la factura puede ser de **varias líneas** (un kit que trae dos
artículos del pedido) y una línea puede llevar **varios renglones**. En la revisión
(`abrirModalRevisionExtraccion`), cada renglón tiene «+ Este renglón también es de otra línea…»
y sus demás líneas salen como etiquetas (✕ para quitar). Se guarda **al momento** con
`asignar_renglones` (las asignaciones de los desplegables de la pantalla, también) y la revisión se
repinta conservando lo escrito (`_fotoRevisionExtraccion` / `_restaurarRevisionExtraccion`).
- Guardado: una entrada más por línea con el mismo `material` y `k`, detrás de la principal
  (`_revExtraccionActual.otras`). `_lineasDeRenglones` sigue devolviendo solo la principal (la usan
  el editor de la hoja y el resto); `_lineasDeRenglonesFactura` devuelve todas.
- Las líneas unidas por renglones compartidos forman un grupo (`_repartosFactura`) y salen en un
  bloque «🔗 N líneas que van juntas en la factura», con el importe de todos sus renglones y un
  precio por línea (`.revext-reparto-precio`). El cálculo es el del presupuesto
  (`_calcularRepartoFactura`): lo escrito manda, a la única sin precio le va lo que queda y, si
  todas tienen precio anterior, se reparte en esa proporción y, si no, al mismo precio por unidad
  (Paloma: con un solo renglón en la factura no se puede saber más, no se obliga a escribirlo); avisa si no suma la factura. Al
  reabrir, si lo guardado ya suma la factura, sale lo guardado. Cada línea del bloque lleva el
  aviso de más caro / más barato que la última vez (`_valoracionPrecio`, los del presupuesto),
  que se recalcula al escribir.
- Las filas de esos renglones no guardan precio (casilla y precio atenuados): el del bloque manda
  sobre cualquier otro de esa línea en `_recogerRevisionExtraccion`. Tampoco se calculan ahí los
  avisos de conjunto ni de cantidades.

### Precios de la revisión → líneas e histórico (2026-11-23)
En «🤖 Factura y datos leídos», los precios leídos que aún no están en su línea se guardan en la línea y en `historico_precio` con **«✓ Aceptar»** (`aplicarPreciosExtraccion` → `actualizar_precio` de `gestionar-linea-pedido`); si no falta nada, Aceptar solo cierra. **Sin casillas** (2026-12-10, Paloma: no tenía sentido marcar precios iguales a lo leído): cada fila lleva un botón **«💾 Guardar»** que solo aparece si se cambia su precio o su línea (`_revextFilaCambiada`, `_revextGuardarFila`, que guarda esa fila y repinta sin perder lo escrito en las demás). Lo que «✓ Aceptar» guardará va en una casilla oculta por fila (`revext-check` / `revext-asig-check`, `data-marcado` = cómo estaba al abrir). Si la línea ya tenía un precio distinto de lo leído (corrección a mano), la casilla del precio sale con **lo guardado** y una nota «la factura dice X € · usar»: no se pisa sin querer. El ✕ avisa si se cierra con algo sin guardar. Pero ningún camino los pierde:
- **Cerrar / ✕** (`cerrarRevisionExtraccion`): si hay precios marcados distintos del que ya tiene su línea, pregunta si guardarlos.
- **«Usar en la hoja en lugar de las líneas →»** guarda antes lo marcado y luego abre el editor de la hoja.
- **Filas cuya línea ya tiene precio guardado** salen **desmarcadas** con «guardado: X €» (o «✓ ya guardado» si coincide): volver a guardar lo leído desharía una corrección a mano.
- **Artículos que la IA no emparejó** (fila roja): desplegable «¿asignar a una línea?» (`_revextAsignarLinea`) con su precio y casilla; se guarda con el mismo botón y **manda** sobre la fila emparejada de esa línea. Si a esa línea van varios renglones de la factura, propone **importe total facturado ÷ cantidad pedida** (`_revextPropuestaLinea`): da la suma cuando son piezas de una unidad (termómetro 195,80 + sonda 87,25 para 1 = 283,05 €/ud) y la media cuando son tipos o colores de un mismo artículo (cinta 4 × 16,32 para 4 = 16,32). Hasta 2026-12-07 proponía siempre la suma, y dejó la cinta de PEDNIYCOU3 a 32,64 € el rollo.
- **La asignación se guarda** (2026-12-07): «💾 Guardar» manda también qué renglón va con qué línea → `gestionar-pedido` acción `asignar_renglones` → `datos_extraidos.asignaciones_manuales` (`{material, k, id_linea}`; `k` = cuántos renglones con el mismo texto van antes). Al reabrir, lo guardado **manda** sobre lo deducido («✓ Asignado a esta línea»). Se guardan también las deducidas que se dejen como están. Releer con 🔄 conserva las de los renglones que sigan en la nueva lectura. Cerrar sin guardar tras cambiar un desplegable pregunta.
- **Artículo ya asignado antes, sin asignación guardada** (facturas revisadas antes del 2026-12-07; 2026-11-25): la revisión la **deduce** (`_lineaQueYaIncluye`): el artículo figura entre los `conceptos_factura` de una línea (parecido de palabras ≥ 80 %) o el precio guardado de la línea = el leído por la IA + el del artículo; o bien (2026-12-07) es una línea a la que la IA no asignó nada —la creada con «+ Añadir línea nueva» o una que no reconoció— y se llama como el artículo o tiene guardado justo su precio (por precio, solo si ningún otro artículo sin pareja cuesta lo mismo). Entonces sale sin rojo, con esa línea elegida y «✓ Ya va con esta línea», y desaparece de «sin línea coincidente» y de «¿La factura sustituye a todo el pedido?».
- **Fila de la línea con varios renglones** (2026-12-07): dice qué renglones lleva y su precio conjunto (total ÷ pedidas). Si el guardado no cuadra, sale **marcada** con la cifra buena y un aviso (la cinta de PEDNIYCOU3 se quedó a 32,64 € porque al guardar las asignaciones la fila de la línea iba desmarcada). Qué renglón va con qué línea lo calcula `_lineasDeRenglones`, común a la revisión y a la hoja.
- **Lo que cobra la factura frente a lo que cuenta Contabilidad** (precio × cantidad **pedida**), por grupo de líneas del mismo material (mismo `id_material` o nombre): se comparan **importes**, no cantidades (la factura cuenta a veces cajas y la línea unidades), con margen del redondeo a céntimos. Si no cuadra, aviso con **las dos lecturas**, en la unidad de la línea: «Son 100 caja/s» (cambia la cantidad pedida: `_revextCantidadLinea` → `editar` de `gestionar-linea-pedido`, con confirmación, solo con la línea `Pendiente`) o «Es 1 caja/s a 23,00 €» (deja la cantidad y pone en la fila importe facturado ÷ pedido, que se guarda con 💾 Guardar y va al histórico: `_revextPrecioPorPedida`). Desde la factura no se sabe cuál es. La primera versión solo ofrecía cambiar la cantidad cuando el precio coincidía, y ese precio lo había copiado la propia revisión: puso 100 cajas de torniquete en vez de 1 caja de 100 gomas a 23 €. Es la única vía por la que la revisión toca `cantidad_pedida`, y solo a mano.
- **Líneas hermanas sin renglón** (guantes de una talla pedidos en dos líneas, 15 + 5, y facturados en un renglón de 20): la IA empareja una y la otra se quedaba sin precio. Si las cantidades del grupo cuadran con la factura, la fila sale marcada y el precio se guarda también en las hermanas (`data-hermanas`).
- **Líneas del pedido que no aparecen en esta factura** (2026-12-07): recuadro ámbar al final, con cantidad, recibido y precio. No cuentan las hermanas que ya cubre la fila de otra línea, y si la línea está en otra factura leída del mismo pedido se dice en cuál. Es un aviso, no un error: puede venir en otra factura, no haberse servido o haberse anulado.
- **Renglones repetidos que la IA sumó** a una línea (bandejas 12 + 3 → línea de 15): el segundo sale en gris «↑ sumado a la misma línea», no en rojo. Ojo: si los renglones tienen precios distintos, la IA los **promedia**; revisar esas filas.
- **Tipos, tallas o colores de un mismo artículo que la IA juntó** en una línea (2026-12-07, PEDNIYCOU3: escobillones tipo 4, 7 y 8 → línea de 36; cinta de 4 colores → línea de 4). Esos renglones no están ni en `matches` ni en `sin_match`; `_matchQueAbsorbio` los reconoce porque la línea emparejada lleva más cantidad que su propio renglón (y elige la que más palabras comparte). Salen sin rojo, con la línea elegida, y la fila de la línea dice qué renglones lleva y su **media ponderada**. Si se reasignan a esa línea en el desplegable, el precio propuesto sale de la regla del total ÷ cantidad pedida.
- **«Editar línea» también actualiza el histórico** (2026-12-07): si cambia el precio, `editar` de `gestionar-linea-pedido` llama a `registrarPrecioHistorico`, la misma función que `actualizar_precio`; si se borra el precio, sale su fila del histórico. Antes la línea cambiaba y el histórico se quedaba con el precio viejo (torniquete, asas y mascarillas de PEDNIYCOU3, corregidos a mano).
- **Un precio por línea** en el histórico (`historico_precio.id_linea`): volver a guardar actualiza la fila de esa línea (conserva la fecha) en vez de añadir otra, para no inflar el «(n=…)» del precio medio. Por línea y no por material, porque dos líneas del mismo material pueden ser una ampliación con otro precio. Las filas antiguas sin `id_linea` se adoptan por material la primera vez (sin tocar las de la hoja de la factura).

## Estados de pedido (canónicos)
`Abierto` → `Presupuesto solicitado` → `Presupuesto aprobado` → `Recepción parcial` → `Recepción completa` → `Archivado`
- "Recepción parcial" y "Recepción completa": solo automáticos, nunca manuales
- Archivado: al tramitar el pedido (enviado a Trebello o hoja enviada a secretaría), en cualquier estado — ver "Tramitar = terminar" más abajo
- "+ Añadir línea" (`puedeAddLinea` en `pedidos-render.js`): en `Abierto`, `Presupuesto solicitado` y, desde 2026-12-01, `Presupuesto aprobado` con confirmación (`anadirLineaPedido`; ver más abajo). De `Recepción parcial` en adelante, no.

## Añadir artículos con el presupuesto ya solicitado (2026-09-21)

Pedir presupuesto no cierra la lista, pero lo añadido después **no va en el presupuesto que ya
se pidió**: hay que solicitarlo por separado.

- `lineas_pedido.presupuesto_pendiente` (boolean not null default false). Lo pone a `true` la
  acción `crear` de `gestionar-linea-pedido` cuando el pedido destino está en `Presupuesto
  solicitado` (y en `Presupuesto aprobado`, ver abajo). En `Abierto` aún no se ha pedido nada.
- En el detalle (`verDetallePedido`) las líneas se parten en `lineasSolicitadas` y
  `lineasPendientes`. Las pendientes van en un bloque ámbar aparte, "⏳ Pendientes de pedir
  presupuesto (N)", con las mismas filas (`_filaLineaPedido`) y dos botones:
  - **✉️ Email de ampliación** → `abrirModalEmailPedido(pedidoId, 'pendientes')`.
    `generarTextoEmailPedido` filtra por `Presupuesto_Pendiente` y cambia intro y cierre
    ("ampliar el pedido que ya os había solicitado…"). El email de la cabecera sigue siendo el
    del presupuesto original: solo las solicitadas.
  - **✅ Ya las he solicitado** → `marcarPresupuestoSolicitado(pedidoId)` → acción
    `marcar_presupuesto_solicitado`, que pone el flag a `false` en todas las pendientes. El
    estado del pedido **no** se toca. Es una marca explícita de la usuaria: la app no puede
    saber cuándo ha escrito a la casa comercial.
- Aprobar el presupuesto (o cualquier estado posterior) limpia los flags que queden en
  `actualizar_estado` de `gestionar-pedido`.
- Los selectores de "añadir a un pedido existente" (`solicitudAPedido` desde una solicitud y
  `solicitudStockAPedido` desde stock bajo mínimo) usan `_pedidosQueAdmitenLineas()` (`Abierto` +
  `Presupuesto solicitado`), y la opción avisa en ámbar "presupuesto ya solicitado — irá aparte".

### Solicitudes, stock bajo mínimo y «+ Añadir línea» en un pedido ya aprobado (2026-12-01)

Desde **Solicitudes** y desde **stock bajo mínimo** (suele ser urgente) también se ofrecen los
pedidos en `Presupuesto aprobado`: `_pedidosQueAdmitenLineas(true)`, la opción avisa en rojo
"presupuesto ya aprobado — irá aparte" y `_confirmarPedidoAprobado` pide confirmación. El
**✉️ Email de ampliación** de un pedido ya aprobado (o en recepción parcial) cambia de texto:
reconoce que es casi un favor y ofrece tramitarlo aparte si no encaja (`generarTextoEmailPedido`,
`yaAprobado`). **+ Añadir línea** del detalle sale también en ese estado: `anadirLineaPedido`
confirma y manda `fuera_de_presupuesto` (`_lineaFueraDePresupuesto`); la excepción de la factura
(`anadirLineaDesdeSinMatch`) abre el modal directamente y sus líneas no se marcan.

- La línea entra con `presupuesto_pendiente = true` (`crear` lo pone si el pedido está aprobado
  **y** la línea viene de una solicitud o trae `fuera_de_presupuesto: true`) y sale en el bloque
  ⏳ con su «✉️ Email de ampliación».
- La solicitud queda en "Añadida a pedido". Al pulsar **✅ Ya las he solicitado** en un pedido
  aprobado (o en recepción parcial), `marcar_presupuesto_solicitado` pasa a "En espera de
  recepción" las solicitudes de esas líneas (por el "Desde solicitud SOL…" de sus observaciones)
  y devuelve sus ids en `solicitudes_en_espera`.

## Recepción de líneas — lógica clave

**Lo recibido, aparte (2026-12-10).** En la ficha del pedido, si hay líneas recibidas enteras y otras que no, salen primero las «📦 Por recibir» y las recibidas van plegadas en «✅ Ya recibidas (N)» (`_lineasPorRecibirYRecibidas`). Las recibidas en parte cuentan como por recibir. Si todo está recibido, o nada, salen todas como siempre. El buscador de líneas despliega las recibidas si encuentra algo en ellas.
Toda en el servidor: `gestionar-linea-pedido` (`recepcion` / `recepcion_masiva`) →
`completarRecepcion`, una sola operación: actualiza la línea, el stock y los lotes
(`actualizarStockMaterial`, con su movimiento), el estado del pedido
(`actualizarEstadoPedidoPostRecepcion`) y la solicitud de origen (`actualizarSolicitudOrigen`;
las dos en `_shared/pedidos.ts`). En el cliente, `_completarRecepcionLinea` solo llama a la acción.

**`cantRec` es incremental** (lo que viene en el albarán), se acumula sobre `cantidad_recibida` anterior.

Búsqueda de solicitud origen: 2 intentos — por ID en Observaciones ("Desde solicitud SOL-xxx"), luego por pedido + nombre normalizado. **No hay intento 3** (eliminado por riesgo de vincular la solicitud equivocada).

### Ubicación al recibir (2026-09-03, selector desde 2026-11-21)
`openModalRecepcion` (una línea) y `openModalRecepcionMasiva` (albarán) llevan el selector de
`js/ubic-picker.js` (`ubicPickerHTML(id, {matId, unidad, valor, permitirVacio})`, dentro de
`repartoHTML`): arriba, los sitios donde el material ya tiene bote (con su stock); debajo, un
buscador por código/zona/descripción y la navegación Laboratorio → Zona → Sitio, con la
descripción de cada hueco (`huecoUbicacion`). Propone el sitio con `sugerenciaUbicacionEntrada(mat)`
(el almacén). El valor va en un `<input type="hidden">`, que se lee con `v(id)`. Se usa también
en la ubicación del equipo al recibirlo y en «Comprado aparte». Sin sitio elegido no deja guardar.
- Solo sale en líneas de tipo Material con ficha en `material` (sin ficha no hay dónde crear el lote).
- `actualizarStockMaterial` busca un lote de ese material en esa ubicación: si existe, suma; si
  no, **lo crea** (mismo criterio que el destino de un Traslado). Sin `id_ubicacion` (p.ej.
  catalogar sobre la marcha desde una recepción pendiente) usa el primer lote existente, o el
  nivel del propio material si no tiene lotes.

### Repartir lo recibido entre varios sitios (2026-11-21)
Bajo el selector, **➕ Repartir en otro sitio**. La cantidad total es la de arriba («Llegan en
este albarán» / «Cantidad recibida»); el **sitio 1 se lleva el resto** y en los demás se escribe
cuánto va. Si lo repartido supera el total, avisa y no deja guardar. Componente `repartoHTML` /
`repartoLeer` / `repartoActualizar` en `js/ubic-picker.js`.
Al servidor va `repartos: [{id_ubicacion, cantidad}]` (en `recepcion` y en cada línea de
`recepcion_masiva`); `completarRecepcion` llama a `actualizarStockMaterial` una vez por sitio,
así que cada sitio suma a su bote **o crea uno** — se pueden mezclar sitios con y sin botes. Cada
sitio deja su movimiento `Entrada` con `→ <ubicación>` en observaciones. Con un solo sitio se
manda `id_ubicacion`.

### Recibir albarán: confirmación artículo a artículo (2026-11-21)
Los artículos pendientes salen **sin marcar**; se toca cada uno que figura en el papel del albarán (confirmación activa: así no hay que acordarse de poner 0 en lo que no llegó). Al marcarlo se despliega cantidad (pendiente por defecto), 🚫 sin inventario, observación y ubicación. Solo se envían las marcadas. Arriba, campo opcional **Nº de albarán**: se acumula en `lineas_pedido.albaranes` ("A-123, A-130" si una línea llegó en dos entregas) y se ve como 🧾 en la línea del detalle; de momento no sale en la hoja de pedido.

### «Recibir albarán»: material escrito de otra forma, buscador y líneas repetidas (2026-12-01)
- **El mismo material escrito de otra forma.** Una línea sin `id_material` se reconoce por el
  nombre exacto del catálogo o por una clave sin mayúsculas, tildes, signos ni espacios, µ = u y
  sin palabras vacías (`claveNombreMaterial`, en `js/pedidos-render.js` y en `_shared/material.ts`:
  **misma lista de palabras en los dos**). Solo enlaza si **un** material tiene esa clave: con
  duplicados en el catálogo no se adivina. Lo usan `_materialDeLinea`, `buscarMaterialPorNombre`
  (recepción) y `resolverIdMaterial` (al crear líneas y solicitudes).
- **🔗 Ya está en el catálogo.** Lo que sigue sin reconocerse ofrece sugerencias
  (`sugerenciasMaterialPorNombre`: comparten la mitad o más de las palabras, sin plurales) y un
  buscador para elegir su material (`_recmasVincular`). Se manda `id_material` con la línea y el
  servidor la deja enlazada. Solo si es de verdad nuevo se pide la ficha.
- **El cliente manda siempre `id_material`** en `recepcion_masiva` (el elegido o el reconocido),
  y el servidor lo usa en vez de volver a buscarlo por nombre.
- **Buscador** arriba del modal (`_recmasFiltrar`): oculta lo que no coincide; lo marcado sigue marcado.
- **Líneas repetidas** (lo pedido y lo añadido después, mismo material y unidad) salen como
  **un artículo** con la suma: «Pedido 6 (4 + 2, pedidas por separado)» (`_recmasGrupos`). Al
  confirmar, `_repartirEntreLineas` reparte lo recibido y sus sitios: cada línea se llena hasta lo
  que le falta, por orden, y la última se lleva lo que sobre. En la ficha siguen siendo dos líneas.

### Material sin ficha al recibir: siempre se pide la ficha (2026-11-26)
⚠ Recibir material **sin ficha** en el catálogo no puede darlo por recibido sin meterlo en el inventario y sin avisar (pasó con «Recibir albarán»). Ahora:
- El albarán aparta esas líneas (salvo 🚫 Sin inventario), registra el resto y luego abre la ficha de material de cada una, **una a una** (`_abrirFichaParaRecepcion`, con `cola`). Al guardar la ficha se recibe contra ese material, con el nº de albarán (`_recepcionTrasCatalogar` en `js/pedidos-acciones.js`, llamada desde `guardarMaterial`). La que se cancele se queda pendiente. El 📥 de una línea usa el mismo camino.
- El servidor (`completarRecepcion`) **rechaza** recibir material sin ficha si no es «Sin inventario»: no puede volver a pasar en silencio.
- **🏷️ en la línea** de lo ya recibido sin ficha: abre la ficha y, al guardarla, `catalogar_recibida` enlaza la línea y mete en el inventario lo recibido (`cantidad_recibida`). Solo una vez: si la línea ya tiene `id_material`, responde 400.
- Abrir o editar cualquier otra ficha de material limpia la recepción pendiente (`_limpiarRecepcionPendiente`), para que cancelar una ficha no deje `_pendingRecepcion` puesto y el siguiente material guardado reciba esa línea.

## Modelo MD84COM07 de la folla de pedido — Excel (2026-11-04)
Plantilla `assets/templates/MD84COM07_folla_pedido.xlsx` (modelo del centro `MD84COM07 folla de
pedido`, versión 1 del 18/09/2025; llegó como `.xls` binario y se guardó como `.xlsx` con Excel,
porque el navegador no edita el `.xls`; columna PREZO con formato `0.00`). «Vº Pr. Responsable do
crédito» va **sin nombre**, y la firma de la Secretaría (H51, «Data: … Asdo:») también, desde
el 2026-12-30: llevaba impreso el nombre de una persona y el repositorio es público. Decidido por
Paloma: en blanco también en el CMA, se firma a mano. Ni la plantilla ni sus propiedades (autor)
llevan nombres; departamento y profesor no vienen rellenos en la plantilla.
- `generarHojaPedido` escribe en celdas fijas (mapa al principio de `js/generador.js`;
  `_xlsxSetCell` conserva el estilo de cada celda): B13 `SANIDADE`, F13 y «Asdo:» del solicitante
  (B51) = `HOJA_PEDIDO_SOLICITANTE`, B15/F15/J15 ciclo/módulo/data, B17 empresa, F19 nº factura,
  artículos en B/H/I/J de las filas 21–45 y la fila de IVA detrás. J46 conserva su
  `SUM(J21:J45)` (se fuerza `fullCalcOnLoad`). Cantidades y precios van como **número**.
- La plantilla trae **25 filas** (artículos + portes + IVA). Si no caben, la tabla **crece**
  (`_xlsxAmpliarTabla`: copia la fila 44 y baja filas, combinadas, la fórmula del total, el
  cuadro del pie, el área de impresión y la cadena de cálculo). Impresión (`_hojaAjustarPagina`):
  - con la tabla de la plantilla y hasta 10 filas de más (≤ 35 filas) → ajustada a **una página
    de ancho y una de alto**. Antes del 2026-12-30, con 25 filas o menos se imprimía a la escala
    fija del modelo (70 %, sin ajustar) y el cuadro del pie (la dirección del centro) caía solo en
    una segunda página;
  - con más → escala del modelo y **varias páginas**: se repite la cabecera CONCEPTO…
    (Print_Titles), los saltos se ponen a mano y el bloque total + firmas + pie va siempre entero
    en la última página, con al menos dos filas de la tabla delante. La página 2 no va centrada en
    vertical. Cabida por página: A4 menos los márgenes de la plantilla, a escala 70 %, son ~1049 pt
    de filas; se usan **1030**. Con 1090 (hasta 2026-12-30) Excel partía antes que el salto
    puesto a mano y quedaba una página con un solo artículo (p. ej., con 45 artículos);
  - el Excel se abre en **vista normal**, al 100 % y desde A1 (`_hojaVistaNormal`): la plantilla
    venía guardada en «Diseño de página» y en Vista protegida se veía partida;
  - El pie «Páxina 1 de 1» lleva el número real (`&P de &N`).
  - Comprobado exportando a PDF con Excel (2026-12-30): 0, 15, 24, 25, 30 y 34 artículos → 1
    página; de 35 a 60 → 2; 70, 80 y 100 → 3; nunca la dirección sola ni un artículo suelto en
    medio (con un banco de pruebas que monta la hoja con las mismas funciones de
    `js/generador.js`).
- ⚠ La hoja oficial que se firma la produce **Trebello** (`lib/utils/pedido-pdf`, `docx`); su
  generador es independiente de este y hay que cambiarlo allí aparte.

## Folla de pedido generada — se conserva solo la última (2026-09-03)
`generarHojaPedido` (`js/generador.js`) sube la hoja `.xlsx` a Storage y guarda su ruta en
`pedidos.doc_hoja_path` vía `gestionar-pedido` `actualizar_campos`. Cada regeneración la
**reemplaza**: `subir-documento` (`tipo === 'documento'`) hace `storage.list` + `remove` de
`documentos-generados/<id_pedido>/` antes de subir, así que esa carpeta solo tiene un archivo. La
tarjeta «📄 Hoja a mano» de la ficha muestra "📥 Abrir hoja" junto a "📄 Volver a generar" cuando
`p.Doc_Hoja_Path` tiene valor. `obtener-documento` firma la ruta con `requireValidSession` (no es
`facturas/`); el botón solo sale para Admin/Gestor porque toda la sección es `puedeEditar`.

### Subida de la hoja — dos listas blancas de MIME (2026-09-03)
La subida (`subirDocumento('documento', ...)` → `subir-documento`) pasa **dos** filtros que deben coincidir:
1. `TIPOS_MIME_PERMITIDOS` en `supabase/functions/subir-documento/index.ts`.
2. `allowed_mime_types` del **bucket `documentos`** en Supabase Storage (config del bucket, no está en el repo). Si falta el tipo aquí, la subida falla con `mime type ... is not supported` **aunque la Edge Function lo permita**.
Los dos aceptan hoy: pdf, jpeg, png, docx y xlsx. Al añadir un tipo, añadirlo en ambos (`update storage.buckets set allowed_mime_types = array_append(...) where id='documentos'`).

## Eliminar línea de pedido
`eliminarLineaPedido(lineaId, pedidoId)` (`js/pedidos-acciones.js`; botón solo con la línea `Pendiente`) → `gestionar-linea-pedido` `eliminar`: busca la solicitud vinculada (2 intentos) y, si estaba en `Añadida a pedido` o `En espera de recepción`, la devuelve a `Pendiente` limpiando `lista_pedido`. Toast diferenciado según si se revirtió o no.

## Inventario de fungibles — data model
`material.ubicacion` es un campo legacy con solo la ubicación primaria. Los botes van en `material_ubicaciones` (`id`, `id_material`, `id_ubicacion`, `stock_local`, `stock_minimo_local`, `stock_optimo_local`, `id_lote_padre`, `unidad_lote`…). Si un ítem tiene botes, la app usa esos e ignora `material.ubicacion`.

### Flag `_esPrepoblado` en `_lotesTemp`
Al editar un ítem legacy, `editMaterial()` pre-rellena `_lotesTemp` con `_esPrepoblado: true`. `guardarMaterial()` no manda ese lote si no hay ningún otro lote nuevo real. Evita convertir ítems legacy a modo lote involuntariamente.

## Eliminar pedido
- Botón 🗑️ en el header del detalle, solo **Administrador** (`puedeHacer('eliminarItems')`).
- `eliminarPedido(pedidoId)` (`js/pedidos-acciones.js`) → `gestionar-pedido` `eliminar`; las líneas caen en cascada. Actualiza `DATA` y vuelve a la lista con `showPage('pedidos')`.
- Si hay líneas ya recibidas, el `confirm()` lo advierte (no revierte stock).

## Snooze de solicitudes
- Columna `solicitudes.snooze_hasta` (`Snooze_Hasta`): compartido entre dispositivos y entre Gestores/Administradores (cualquiera ve y toca el de otro). `_getSnoozes()` devuelve el mapa `{ID_Solicitud: 'YYYY-MM-DD'}` a partir de `DATA.solicitudes`.
- Solo en estados activos: `Pendiente`, `Añadida a pedido`, `En espera de recepción`.
- **(2026-10-10) Ocultado automático por fecha de necesidad**: una solicitud `Pendiente` con `Necesario: YYYY-MM-DD` en el motivo y sin `Snooze_Hasta` se trata como pospuesta hasta `_DIAS_AVISO_NECESARIO` (30) días antes de esa fecha (`_snoozeAutomatico`, dentro de `_getSnoozes`). Un `Snooze_Hasta` explícito manda siempre; por eso «Mostrar ya» (`cancelarSnooze`) guarda la fecha de hoy en vez de vaciarla — vacía, el automático la volvería a esconder.
- Las solicitudes con snooze activo **no cuentan** en el badge del sidebar (`solicitudesPendientesVisibles()`, que usan `updateBadges` y `_actualizarBadgeSolicitudes`).
- Indicador de pospuestas: botón `💤 N` a la derecha, con opacidad reducida; el tooltip da la fecha más próxima. `_mostrarSnoozed` muestra/oculta las cards pospuestas.

## Coste total en detalle de pedido
"Coste total (IVA 21%)" en `verDetallePedido`: suma `Precio_Unitario × Cantidad_Pedida` de todas las líneas + `Gasto_Extra_Importe`, y multiplica por 1.21.

## Gasto extra del pedido (2026-07-13)
⚠ **Gasto extra que repite la factura** (2026-12-09): si hay factura leída y las líneas ya suman su
importe, un gasto extra se cuenta dos veces (caso real: el importe global de una factura de un solo
renglón puesto como gasto extra y, además, repartido entre las líneas: coste total el doble). El
«Coste total» lo avisa (`_costeTotalPedidoHtml` / `_cuadreCostePedido`), y también si no cuadra con
la factura por otro motivo; generar la hoja y enviar a Trebello se paran (`_gastoExtraRepetido`),
porque el gasto extra viaja como un artículo más.
La app nunca escribe el gasto extra sola: solo ✏️ «Gasto extra» y «Precargar en Gasto extra» (cargo
extra que la IA lee en la factura). Para que no se repita: al guardar un gasto extra cuando las líneas
ya suman la factura se pide confirmación; tras guardar precios (revisión de la factura, 💶 Precios) se
ofrece quitarlo (`_ofrecerQuitarGastoExtraRepetido`); y en la ficha hay «Quitar el gasto extra»
(`_quitarGastoExtra`).
- `pedidos.gasto_extra_concepto` / `gasto_extra_importe` — tasas puntuales (transporte con hielo, impuestos raros...) que **no** deben ser una línea normal (obligaría a "recibirla" y crearía un ítem falso en el inventario).
- Un solo gasto por pedido; si hay varios conceptos, se combinan en un único texto+importe.
- `openModalGastoExtra` / `guardarGastoExtraPedido` en `js/pedidos-acciones.js`; botón ✏️ junto a "Gasto extra" en `verDetallePedido`.
- Entra en la **base del IVA** donde se calcula un total: "Coste total" del detalle, `modal-precios` (`js/contabilidad.js`), resumen de contabilidad por ciclo/módulo, y la hoja generada (`generarHojaPedido`, fila extra tras las líneas, antes de la de IVA).
- No toca las líneas ni el flujo de recepción/stock.

## Traslado de stock a otra ubicación (2026-07-13)
`openModalTrasladoLote` / `guardarTraslado` en `js/material.js` → `gestionar-material` `traslado`: el destino puede ser **cualquier ubicación activa**; si allí no hay bote, se crea. El botón 🔀 es para mover stock entre ubicaciones — **no** es el flujo de subdivisión (ver siguiente sección).

## Subdividir lote — botes madre/hija (2026-07-13)
Caso: se compra un envase "madre" (p.ej. tinción o DPX) y se reparte en botes de uso más pequeños hacia distintas ubicaciones, en cantidades no necesariamente iguales. Solo se puede *pedir* la madre, así que los botes de uso nunca son un ítem de `material` nuevo: son botes de `material_ubicaciones` del mismo material, enlazados a su origen.
- `material_ubicaciones.id_lote_padre`: vacío en un bote normal/madre; en una hija, el `id` (`LU-xxx`) del bote de origen.
- Botón ✂️ "Subdividir/alicuotar" en cada fila de bote (junto a 🔀) → `modal-subdividir-lote` (`openModalSubdividirLote` / `guardarSubdivision`, acción `subdivision` de `gestionar-material`), con filas repetibles destino + cantidad para repartir en varias ubicaciones a la vez. Crea un bote nuevo por destino (con `id_lote_padre` = bote origen) — nunca suma a uno ya existente (ver "Varios botes en la misma ubicación"). Registra un movimiento `'Subdivisión'` por destino.
- **"A descontar del bote madre"** (`subdiv-descontar`, 2026-09-02) es independiente de las cantidades de cada destino: las de los botes de uso no son comparables con el stock de la madre ("1 bote → 10 goteros"). Por defecto trae el stock entero de la madre; se puede bajar si solo se alicuota una parte. `guardarSubdivision` valida `≥ 0` y `≤ stock de la madre` y envía `descontar_madre`; si no llega, el servidor resta `totalRepartido`.
- **Mínimo/Óptimo por destino** se pueden fijar en el mismo modal; después se editan como cualquier bote, desde ✏️ "Editar" del material (`_lotesTemp`).
- En el listado de botes: 🫙 en la fila que tiene subdivisiones, ↳🧪 en cada hija (tooltip con su origen).
- La recepción de pedidos no subdivide: se recibe lo que dice el albarán (la madre); subdividir es una acción posterior.

### Unidad por bote (2026-07-13)
- `material_ubicaciones.unidad_lote`: texto libre opcional (p.ej. "goteros", "falcons"). Vacío = usa la `Unidad` del material. Se fija al subdividir (si el destino ya existía, conserva la suya) o desde "editar material".
- El listado de botes muestra `Unidad_Lote` si existe; si no, la `Unidad` del material.

### Varios botes en la misma ubicación (2026-07-13)
Caso: alícuotas guardadas junto al bote madre (mismo estante/armario).
- Las acciones de bote (`openModalConsumoLote`, `openModalEntradaLote`, `openModalSubdividirLote`, `openModalTrasladoLote`, `eliminarLoteDirecto`) reciben el **`ID` propio del bote** (`LU-xxx`), no `(matId, idUbicacion)`. Consumo y entrada usan los hidden `consumo-lote-fixed` / `entrada-lote-fixed`, sin ambigüedad si dos botes comparten ubicación.
- `buscarDestinoSubdiv` no excluye la ubicación de origen: una subdivisión puede ir a la misma ubicación que la madre.
- `guardarSubdivision` **siempre crea un bote nuevo** por destino; repetir una subdivisión hacia el mismo sitio crea botes adicionales, no acumula.
- **Limitación pendiente:** un traslado por ubicación (no por bote) suma al primer bote normal (sin `id_lote_padre`) de ese sitio, nunca a una alícuota; si hay varios botes normales, coge el primero. Si llega a importar, aplicar "siempre crear nuevo" o pedir a qué bote sumar.
- La UI de "editar material" (`_lotesTemp`, `seleccionarUbicacionMatLote`) **todavía bloquea** añadir dos ubicaciones iguales a mano; solo Subdividir permite la misma ubicación.

### Auditoría de la subdivisión (2026-08-12)
- La resta en el bote madre (acción `subdivision`) usa bloqueo optimista: el `UPDATE` incluye `.eq("stock_local", <valor leído>)`; si dos subdivisiones del mismo bote se solapan, la segunda falla con 409 y pide reintentar.
- `guardarSubdivision` no descarta en silencio las filas a medio rellenar (ubicación sin cantidad o viceversa): bloquea el envío y pide completarlas o quitarlas. Las filas totalmente vacías se ignoran.
- El `catch` de `guardarSubdivision` muestra `e.message` (el motivo real de la Edge Function).

### Trasladar una alícuota (hija)
Una hija puede ir a cualquier sitio y sigue siendo alícuota de su madre (entera, se mueve el propio bote; una parte, se crea otra hija de la misma madre), o devolverse a su madre con **↩︎ Devolver al bote madre** (`traslado-destino-madre`), que apunta al bote madre por su ID (hidden `traslado-destino-lote-id`), no por ubicación, para no ser ambiguo si hija y madre comparten sitio.

### Editar botes desde "editar material" (2026-07-13)
- `editMaterial()` copia `ID` (como `_loteId`), `ID_Lote_Padre` y `Unidad_Lote` de cada bote a `_lotesTemp`.
- `renderLotesModal()` muestra el mismo badge 🫙/↳🧪 que la tabla principal, calculado entre los propios `_lotesTemp`.
- Cada fila tiene un campo "Unidad" editable (vacío = la del material). `guardarMaterial()` lo manda como `lotes[].unidad_lote` a `gestionar-material`; `id_lote_padre` no es editable desde aquí.

### Destino con autocomplete y eliminar bote (2026-07-13)
- El destino del modal de subdividir usa el patrón `search-material-wrap` / `autocomplete-list` (`docs/patrones-ui.md`), adaptado a filas repetibles: `buscarDestinoSubdiv(i, query)` / `seleccionarDestinoSubdiv(i, id)` / `limpiarDestinoSubdiv(i)`, con ids únicos por fila (`subdiv-destino-autocomplete-${i}`). Al seleccionar se re-renderiza el modal (`renderSubdivModal()`), seguro porque cada input escribe su valor en `_subdivTemp[i]` en su `oninput`.
- Botón 🗑️ "Eliminar este bote" en cada fila de bote: `eliminarLoteDirecto` → `gestionar-material` `eliminar_lote`, con aviso si el bote tiene stock o si es madre con hijas (las hijas no se borran, solo pierden la referencia).

## Link público para el proveedor + lectura con IA (2026-08-18)

**Link público:** "🔗 Link para proveedor" en el detalle (`abrirModalLinkProveedor`, `js/pedidos-render.js`) genera (idempotente) un `token_publico` en `pedidos` vía `gestionar-pedido` (`accion: 'generar_link_publico'`) y compone la URL a `subir-factura.html?pedido=...&token=...`. Esa página standalone (sin login) llama a la Edge Function pública `pedido-publico` (`accion: 'info'` / `'subir'`), que guarda el archivo en Storage (bucket `documentos`, carpeta `facturas-proveedor/<pedido>/`) y una fila en `documentos_proveedor`. La seguridad la da el token aleatorio, no una sesión — por eso `pedido-publico` no usa `requireAdminOrGestor`.

**Solo facturas, no presupuestos (2026-08-19).** El link, `subir-factura.html` y el prompt de `leer-documento-proveedor` piden solo facturas: el precio de un presupuesto no es firme y no debe actualizar `precio_unitario`. No hay validación técnica que lo bloquee; es cuestión del texto.

**Lectura con IA (Gemini):** botón por documento en el detalle — 🤖 si aún no se ha leído, 📋/🔄 (ver datos / releer) si ya tiene resultado. `leerDocumentoConIA` (`js/pedidos-acciones.js`) → Edge Function `leer-documento-proveedor` (Admin/Gestor; necesita el secreto `GEMINI_API_KEY`):
1. Descarga el archivo y lo manda a Gemini con `responseSchema` pidiendo un array de líneas `{material, cantidad, precio_unitario, unidad, id_linea_sugerida, confianza_match}` — **`precio_unitario` es el precio sin IVA** (como `lineas_pedido.precio_unitario` y el aviso de `modal-precios`). El prompt ignora IVA/totales/cabeceras y devuelve aparte cualquier cargo que no sea artículo (transporte, portes, hielo, tasas...) como `cargo_extra: {concepto, importe}` (nunca como artículo). **Importe global (2026-12-09):** un solo precio para varios artículos, sin desglose, NO es cargo extra: es un renglón más, «Importe global: …», cantidad 1, que en la revisión se asigna a varias líneas y se reparte (como un kit). Lo pide el prompt y, si la IA aun así lo devuelve como `cargo_extra` (ningún artículo trae precio, o el concepto dice «importe global / sin desglose»), lo convierte el servidor (`leer-documento-proveedor`) y también el cliente al cargar (`importeGlobalComoRenglon()` en `js/sheets.js`, para lo ya leído). Mismo criterio y mismo texto en los dos sitios: las asignaciones se guardan por el texto del renglón. Antes acababa con «Precargar en Gasto extra» en el gasto extra del pedido, contado dos veces.
2. **El emparejamiento contra `lineas_pedido` lo hace Gemini, no comparación de texto** (`construirPrompt`): recibe las líneas del pedido (id + nombre + cantidad) y decide a qué `id_linea` va cada artículo, con su conocimiento de marcas/sinónimos (la comparación de palabras fallaba en casos como "Calcofluor White Stain" ↔ "Tinción blanco de calcoflúor"). El servidor **nunca se fía a ciegas**: `resolverMatches` descarta cualquier `id_linea_sugerida` que no exista en el pedido, y si dos artículos van a la misma línea se queda con el de mayor `confianza_match` (el otro cae a `sin_match`). **Nunca crea líneas nuevas**; lo que no encaja queda en `sin_match`, solo informativo.
3. Guarda el resultado en `documentos_proveedor.datos_extraidos` (jsonb) + `extraido_en`, para no volver a llamar a Gemini al reabrir.

**Modelos, reintentos y límite de tiempo (2026-11-19).** `gemini-3.6-flash` → `gemini-flash-lite-latest` → `gemini-3.5-flash-lite` (`INTENTOS_GEMINI`), hasta 3 vueltas; el modelo que leyó la factura queda en `datos_extraidos.modelo_ia` y la revisión avisa si fue un "lite". `llamarGemini` reintenta ante 503/429/500, timeout o respuesta vacía, dentro de un presupuesto de 140 s (`PRESUPUESTO_MS`) para contestar antes de que Supabase mate el worker a los 150 s. Si Gemini sigue saturado, devuelve 503 con un mensaje claro ("vuelve a pulsar 🤖 dentro de unos minutos"). Si un modelo da 404, comprobar el vigente con `GET /v1beta/models?key=...`.

**Pantalla partida (2026-11-19).** `modal-revision-extraccion` ocupa casi toda la pantalla: a la izquierda la factura (`_cargarVisorFactura` → `urlDocumento()` de `js/sheets.js`; PDF en `<iframe>#view=FitH&navpanes=0`, imagen en `<img>`), a la derecha **una fila por artículo de la factura en su mismo orden** (`r.items`), con la línea asignada por la IA y el precio editable; las que no tienen línea salen en rojo y se tratan abajo. En ≤900 px, una columna y botón «📄 Ver la factura». El texto «En la hoja como en la factura» de cada fila solo se ve al marcar su casilla.

**Revisión humana obligatoria — solo precio, nunca recepción:** `abrirModalRevisionExtraccion` (`js/pedidos-render.js`); «✓ Aceptar» (`aplicarPreciosExtraccion`) llama en lote a `gestionar-linea-pedido` `accion:'actualizar_precio'` — la misma de 💶 Precios (`js/contabilidad.js`), así que queda en `historico_precio`. **Nunca toca `cantidad_recibida`** (recibir exige comprobar físicamente lo que ha llegado) **ni `cantidad_pedida`** (es lo que se decidió pedir). Lo que la IA leyó mal se corrige en el campo; no hay un "rechazar" especial. El cargo extra tiene su botón "Precargar en Gasto extra" → `openModalGastoExtra(pedidoId, conceptoSugerido, importeSugerido)`.

**Cantidad detectada — sin comparar contra lo pedido (2026-08-19).** Se muestra tal cual la lee la factura, nunca en rojo/verde: desde el documento no se sabe si la línea se cuenta por unidad o por envase (criterio de compra de cada material). Si el nombre en la factura menciona un tamaño de envase ("pack 10 uds"), Gemini lo extrae en `unidades_por_envase` (nullable, tal cual, sin calcular) y sale como nota neutra bajo la cantidad.

**Excepción: añadir línea nueva desde un artículo sin coincidencia.** A veces la factura trae algo que no estaba en el presupuesto. Cada ítem de `sin_match` tiene "+ Añadir línea nueva" → `anadirLineaDesdeSinMatch(idx)`: abre `openModalNuevaLinea` precargado como material no catalogado con nombre/cantidad/precio detectados y la observación "No estaba en el pedido — detectada en *archivo* leído con IA". Funciona en cualquier estado porque la acción `crear` de `gestionar-linea-pedido` **no tiene restricción de estado server-side** (solo `editar` la tiene); `puedeAddLinea` es solo una restricción de UI.

**Factura subida en la lista.** El listado de pedidos (`renderPedidos` → `_card`) muestra 📎 junto a 📄/📬 cuando hay algún documento subido; los tres iconos comparten un `title` con el desglose.

**Eliminar un documento subido.** 🗑️ por documento en "Documentación del proveedor" → `eliminarDocumentoProveedor(idDocumento, pedidoId)` → `gestionar-pedido` `accion:'eliminar_documento'`: borra el objeto de Storage (best-effort) y la fila de `documentos_proveedor`. No revierte lo ya aplicado a las líneas (precios, líneas nuevas).

**Aviso en el Panel principal.** `renderDashboard` (`js/equipos-render.js`) muestra un `alert-banner` 📎 con las facturas sin leer (`facturasProveedorSinLeer()`: `Extraido_En` vacío, pedido no archivado; vacío si no hay IA), para quien gestiona pedidos, con los nombres de los pedidos y clic a Pedidos. Deliberadamente **no** cubre "leído pero con precios sin aplicar": no hay campo que lo distinga (dejar precios fuera es legítimo) y añadirlo requeriría una columna sin caso de uso claro.

## Unidad pedida por línea, para materiales con varios formatos (2026-08-19)
Caso: un material que se compra en más de un formato (p.ej. botella o gotero).
- `material.unidades_extra`: unidades alternativas, separadas por comas (la de serie sigue siendo `Material.Unidad`). Campo opcional en `modal-material`, junto a "Unidad de medida".
- `lineas_pedido.unidad`: unidad elegida para esa línea; vacío = la `Unidad` del material.
- En "Añadir línea al pedido", al elegir un material con más de un tipo de unidad aparece `<select id="linea-catalogo-unidad">` (`_mostrarSelectorUnidadLinea` en `js/pedidos-render.js`, llamada desde `seleccionarMaterial` en `js/material.js`); con un solo tipo no se muestra. Para material no catalogado se envía como `unidad` el texto de `linea-material-unidades`.
- `_unidadLineaPedido(l)` (`js/pedidos-render.js`) prioriza `l.Unidad` sobre `Material.Unidad`; se usa en detalle, recepción individual, recepción masiva (columna "Unidad"), edición de línea y email.
- **La recepción fija la unidad del bote que recibe el stock**: `actualizarStockMaterial` (acción `recepcion`) escribe `unidad_lote` del bote afectado (o `Material.Unidad` si no tiene botes) con la unidad de la línea.
- **También al editar una línea ya creada**: `openModalEditarLinea`/`guardarEdicionLinea` (`js/pedidos-acciones.js`) muestran `<select id="edlinea-unidad">` si el material tiene más de un tipo de unidad y envían `unidad` a `editar`. Solo con la línea en `Pendiente` (`editar` bloquea líneas con recepción registrada).

## Eliminar ítems del inventario (2026-05-22)
- Permiso `eliminarItems: true` solo en **Administrador** (Gestor no lo tiene).
- Botón "Eliminar" en el footer izquierdo de `modal-material`, solo al editar; `confirm()` nativo antes.
- `eliminarMaterial()` (`js/material.js`) → `gestionar-material` `eliminar`; sus botes de `material_ubicaciones` caen en cascada.
- Los equipos no se borran (ver CLAUDE.md): no hay `eliminarEquipo`.
- `eliminarIncidencia(incId)` (`js/equipos-acciones.js`): botón "Eliminar" en la tarjeta de incidencia para Administrador → `gestionar-incidencia` `eliminar`. Si tiene `Intervencion_Generada`, el `confirm()` advierte que esa intervención no se borra.

---

## Puente con Trebello — los pedidos ya no van por correo (2026-09-24)

La jefa de departamento tramita **todos** los pedidos del departamento en el módulo **Compras**
de Trebello (`labsuite/trebello`). GestionLab **deposita** allí el pedido, en vez de mandarlo por
correo con hoja y factura.

**Quién firma:** la jefa, no quien manda el pedido. Los pedidos del puente van siempre con
`reembolso = false` y sin `numero_conta`, y así `pagado_por` de la hoja sale con el `full_name` de
quien tenga `is_jefa_departamento` — igual que los pedidos nativos de Trebello (ver
`app/api/compras/pedidos/[id]/pdf/route.ts` allí). Por eso GestionLab no genera ni sube ninguna
hoja firmada: **la hoja oficial en PDF la produce y la firma Trebello.** "📄 Generar hoja" es un
borrador de trabajo interno.

### Flujo
⚠ **Sin factura subida no hay hoja ni Trebello** (2026-12-09): mientras el pedido no tenga ninguna
factura del proveedor (`facturasProveedorDe`), el bloque «2 · Hoja de pedido» solo enseña un aviso
(«Sube primero la factura…») en vez de las tarjetas «📤 Por Trebello» y «📄 Hoja a mano», y
`enviarPedidoATrebello` / `abrirGeneradorHoja` se paran con `_faltaFacturaSubida`. Lo tramitado
antes de la regla (ya en Trebello, hoja generada o enviada a mano) se sigue enseñando. Es solo en
pantalla: `enviar-a-trebello` sigue exigiendo solo el nº de factura y los precios.

1. Pedido normal en GestionLab: líneas → factura del proveedor → IA → precios.
2. **📤 Enviar a Trebello** (tarjeta «📤 Por Trebello» del bloque "2 · Hoja de pedido" de `verDetallePedido`).
3. `enviarPedidoATrebello` (`js/pedidos-acciones.js`) → Edge Function `enviar-a-trebello`.
4. La función valida, empaqueta y hace `POST /api/gestionlab/pedidos` en Trebello.
5. Trebello crea el pedido en Compras en estado `EN_REVISION`, con la factura activa ya validada
   (no la vuelve a leer con IA). La jefa lo acepta desde «Facturas para aceptar» o la revisión en
   bloque, y entonces pasa a «Trámites», donde saca el PDF, lo firma y lo tramita.

⚠ **Reenvíos (Trebello PR #104, 2026-12-11).** Reenviar un pedido que aún no está enviado a la
Secretaría lo actualiza y lo **devuelve a `EN_REVISION`** (la jefa recibe «Pedido de laboratorio
cambiado: revísao»). Si ya está marcado como enviado a la Secretaría, o `PAID`, Trebello responde
**409** y no toca nada. `enviar-a-trebello` deja pasar el 409 con el texto de Trebello;
`callEdgeFunction` pone el código en `e.status` y `enviarPedidoATrebello` lo enseña como aviso
(«ya está enviado a la Secretaría… pide a la jefa que lo devuelva»), sin reintentar. Para
corregirlo: en Trebello se quita la marca de enviado (o la Secretaría lo devuelve con «Devolto pola
Secretaría…») y se reenvía.

(Hasta el 11/12 los pedidos del puente entraban directos en la lista normal, en
`INVOICE_RECEIVED`, y `EN_REVISION` era solo para los pedidos *a medias* de Trebello.)

### Tramitado no es terminado (2026-12-09)
Enviar a Trebello (o marcar «Ya la he enviado a secretaría») **no archiva** el pedido si queda
alguna línea sin `Recibido` (Paloma: se archivó uno con todo sin recibir y ya no se podía registrar
el albarán). `_darPedidoPorTerminado` lo deja abierto, avisa y, si estaba en «Abierto» o
«Presupuesto solicitado», lo pasa a «Presupuesto aprobado» para que se pueda recibir. Al registrar
una recepción (línea o albarán) o cerrar la actuación de un servicio, `_archivarSiTerminado` lo
archiva solo si ya estaba tramitado y no queda nada por recibir. «📦 Archivar pedido» sigue
archivando a mano (pregunta si falta algo).

### Detalles que importan
- **El secreto vive en el servidor.** `TREBELLO_INGEST_SECRET` + `TREBELLO_INGEST_URL` son
  secrets de las Edge Functions de GestionLab; al otro lado, `GESTIONLAB_INGEST_SECRET` es env
  var del proyecto `trebello` en Vercel. Los dos valores son el mismo. Nunca en el navegador ni
  en el repo — misma regla que la clave de Gemini. Copia local en
  `scripts/supabase_credentials.json` (`trebello_ingest_secret`), fuera de git.
- **Idempotente.** La clave es `papeleria_pedidos.gestionlab_pedido_id` = `ID_Pedido`. Reenviar
  actualiza la misma fila; no duplica. Las facturas usan un path determinista
  (`<pedido>/gestionlab/<nombre>`): reenviar las sobreescribe. Un pedido ya `PAID` en Trebello
  devuelve **409** y no se toca.
- **Valida antes de enviar**, con el criterio que Trebello exige para sacar el PDF (nº de factura
  + todas las líneas con precio). Mejor fallar aquí que crear allí un pedido sin hoja posible.
- **`doc_enviada_jefatura` no se marca a mano** en los pedidos del puente: lo escribe el servidor
  y solo si el envío respondió OK. Los pedidos antiguos (marcados a mano, sin
  `trebello_pedido_id`) siguen con el checkbox editable.
- **Cada artículo necesita `id`.** Los `items` de `papeleria_pedidos` siguen el tipo `PedidoItem`
  de `lib/actions/pedidos.ts` en Trebello: `id`, `concepto`, `cantidade`, `unidade`,
  `prezo_sin_iva`, `iva_rate`, `received`, `solicitude_id`, `requester_name` (y
  `tipo: 'cargo_extra'` + `importe` para portes/tasas). El `id` **no es opcional aunque el tipo no
  lo grite**: el modal de la hoja indexa los precios por él (`prices[item.id]` en
  `components/compras/docx-modal.tsx`); sin id todos caen en la misma clave, salen a `0,00` y no
  deja sacar el PDF. Se manda el `ID_Linea` de GestionLab, no un UUID al azar, para que reenviar
  no cambie la identidad de cada artículo.
- **La unidad va solo en `unidade`**, nunca pegada al concepto: el generador ya la imprime junto
  a la cantidad, y duplicarla descuadra la tabla del Word.
- **Las observaciones NO viajan.** `pedido.observaciones` es la nota interna del pedido; en la
  hoja saldría impresa en **OBSERVACIÓNS**, campo del documento oficial. El endpoint solo escribe
  `notes` si le llega algo, así que un reenvío no pisa lo que la jefa haya escrito ahí.
- **"Pagado por" va vacío.** Ese campo (junto a "Pagar ao nº conta") es para reingresar a alguien
  lo que adelantó, así que solo se rellena con `reembolso = true` (`lib/utils/pedido-data.ts` en
  Trebello, también para sus pedidos nativos). Quien tramita ya figura en **PROFESOR/A** y en las firmas.
- **IVA:** `iva_rate` viaja a `null` a propósito — el default de los generadores de Trebello es
  0.21, el que aplica GestionLab. Si algún día hay tipos reducidos, se manda.
- **Columnas en `pedidos`:** `trebello_pedido_id`, `fecha_envio_trebello`.
- **Facturas:** solo PDF/JPG/PNG y hasta 10 MB, como el resto de subidas de Trebello. Las que no
  pasan el filtro no bloquean el envío: el pedido llega igual y se avisa en el toast.

### ⚠ El puente viejo de Trebello sigue roto
`lib/gestionlab/sheets.ts` en Trebello (que alimenta `/api/gestionlab/material` y
`/api/gestionlab/stock`) lee **Google Sheets**, retirado en GestionLab el 2026-08-06. No tiene
nada que ver con este puente, que va por HTTP contra Postgres, pero conviene reescribirlo o
retirarlo cuando se toque ese módulo.

---

## Material común del departamento (2026-10-04)

Guantes, papel secante, algún EPI… se piden desde los laboratorios **en la misma factura** que lo
demás (para no pedir facturas separadas), pero los usa todo el departamento y no se imputan
enteros a "Laboratorios".

- **Se marca una vez, en la ficha del material**: casilla "🤝 Material común del departamento"
  (`material.material_comun`). En cada pedido no hay que hacer nada.
- **Cada línea lo hereda** (`lineas_pedido.material_comun` = `null`). El botón 🤝 de la línea lo
  fuerza solo en esa línea (`accion: 'imputacion'` de `gestionar-linea-pedido`, permitido aunque
  la línea ya esté recibida: es contable). Si el valor coincide con el de la ficha se guarda
  `null`, para que vuelva a heredar. Usar siempre `lineaEsComun()` (`js/config.js`) / su espejo en
  `enviar-a-trebello`.
- **Contabilidad** (`js/contabilidad.js`): las líneas comunes salen del ciclo del pedido y van a la
  partida `CICLO_MATERIAL_COMUN` ("Material común"), al final. Los portes (`gasto_extra`) se quedan
  en la parte del laboratorio salvo que todo el pedido sea común.
- ⚠ **Trebello: UN pedido = UNA hoja = UNA factura (2026-12-07). Nunca partir un pedido en dos
  hojas.** La hoja tiene que ser igual que la factura (mismo total). Hasta 2026-12-07
  `enviar-a-trebello` mandaba el material común como un segundo pedido (`ID_Pedido-COMUN`); no
  llegó a enviarse ninguno así (`trebello_pedido_comun_id` vacío en todos). Ahora, si el pedido
  mezcla material común y del laboratorio, va **todo** en la hoja del laboratorio (`ID_Pedido`,
  ciclo/módulo del pedido); solo si **todas** las líneas son comunes, la única hoja va con clave
  `ID_Pedido-COMUN` y ciclo `"Material común"`. El material común de un pedido mixto cuenta aparte
  **solo en la Contabilidad de GestionLab** (sale de las líneas); en la de Trebello va con el ciclo del pedido.
- Si al reenviar una de las dos partes se ha quedado vacía, la hoja que ya estaba en Trebello
  **no se borra** (el endpoint no tiene baja): el envío avisa para borrarla allí.
- **Lado Trebello (migración 075, 2026-10-04):** Contabilidade agrupa por `ciclo_id`, así que
  "Laboratorios" y "Material común" existen como filas de `ciclos` con `partida_contable = true`
  (ocultas en docencia/titoría/PCs/perfil/material). La ingesta `POST /api/gestionlab/pedidos`
  casa el texto `ciclo` con el nombre y rellena `ciclo_id`, sin pisarlo si la jefa ya lo reasignó.
  ⚠ El `ciclo` que manda GestionLab tiene que coincidir **literalmente** con un nombre de `ciclos`
  de Trebello, o el pedido cae en "Sen ciclo asignado".

---

## Ficha del pedido: documentación (2026-11-04)

El bloque de documentación de `verDetallePedido` (solo Admin/Gestor) sigue el **orden real del
trámite** — no se puede hacer la hoja sin la factura:

1. **Documentación del proveedor** — 🔗 Link para proveedor, facturas subidas, lectura con IA.
2. **Hoja de pedido**
   - Acción: **💶 Precios**.
   - Decisión (selector `.toggle-source`, no botón): **¿Qué artículos salen en la hoja?** Las
     líneas del pedido / Los de la factura (`pedidos.hoja_factura`, ver arriba).
   - **¿Cómo se tramita?** Dos tarjetas alternativas; con una hecha, la otra se atenúa (sigue usable):
     - **📤 Por Trebello** — `📤 Enviar a Trebello` y listo: la hoja la genera y firma allí la jefa,
       aquí **no hace falta generarla**. Enviado, muestra «✓ Enviado · fecha», «↗ Ver en Trebello»
       y un discreto **↻ Actualizar en Trebello** (misma `enviarPedidoATrebello`, idempotente) para
       cuando el pedido cambia después.
     - **📄 Hoja a mano** — `📄 Generar hoja` (→ «Volver a generar» / «📥 Abrir hoja») y la casilla
       «📬 Ya la he enviado a secretaría» (`doc_enviada_jefatura`; el nombre de la columna se
       queda). La casilla no sale si el pedido ya está en Trebello.
   - Las marcas `Doc_Hoja_Generada` / `Doc_Enviada_Jefatura` se guardan con
     `toggleDocPedido(pedidoId, campo, valor)` → `gestionar-pedido` `actualizar_campos`.
3. **Tramitar = terminar.** Enviar a Trebello (el primer envío, no «↻ Actualizar») o marcar
   «📬 Ya la he enviado a secretaría» **archiva el pedido en ese momento, esté en el estado que
   esté** (`_darPedidoPorTerminado` en `js/pedidos-acciones.js`): en reparaciones y servicios el
   pedido se hace con la factura ya en la mano y nunca pasa por «Presupuesto aprobado» ni por la
   recepción. Solo pide confirmación si quedan líneas de material sin recibir (archivado ya no se
   puede registrar el albarán). La casilla no exige haber generado la hoja aquí. Si se canceló esa
   confirmación, el botón **📦 Archivar pedido** sigue en la ficha.
4. **↩︎ Desarchivar — excepcional a propósito.** Solo en la ficha de un pedido archivado, abajo del
   todo, en un recuadro rojo discontinuo «Solo en casos muy excepcionales». Pide confirmación y
   además teclear `DESARCHIVAR` (`desarchivarPedido`). No se guarda el estado previo: la acción
   `desarchivar` de `gestionar-pedido` lo deduce de las líneas (todas recibidas → Recepción
   completa; alguna → Recepción parcial; ninguna → Presupuesto aprobado, para poder recibir el
   albarán). No toca Trebello ni secretaría.

---

## Solicitudes de material no fungible y de servicios (2026-11-16)

El modal de solicitud empieza con **¿Qué necesitas?** (`setTipoSolicitud` en `js/pedidos-render.js`):
🧪 Material fungible (catálogo o no catalogado, unidad obligatoria) · 🧰 Material no fungible
(micropipeta, pieza, pequeño aparato…) · 🔧 Servicio (reparación, calibración, revisión…). Lo no
fungible y los servicios son siempre **texto libre**, sin unidad ni enlace al catálogo
(`id_material = null`); el servicio propone cantidad 1.

**Un solo campo para el material, sin pestañas catálogo / no catalogado** (2026-11-26), en la
solicitud y en «Añadir línea al pedido»; el estado vive en `_solFuente` / `_lineaFuente`
(`js/pedidos-render.js`). Solo hay el buscador:
- si lo escrito (6+ letras, `_NO_CAT_MIN_LETRAS`; la usuaria pidió más de 3 para no saltar a media
  palabra) no da ningún resultado, el formulario pasa solo a «no catalogado» con lo escrito como
  nombre y el foco en ese campo (`_materialSinResultados` / `_pasarANoCatalogado`);
- la lista acaba siempre con «➕ Pedir … como material no catalogado» (cuando hay resultados pero
  ninguno es, o con menos de 6 letras);
- en «no catalogado», bajo el nombre, «Buscar en el catálogo» devuelve el texto al buscador; tras
  volver ya no salta solo (rebotaría a cada tecla), solo queda el ➕.

La búsqueda no distingue tildes y busca palabra a palabra (`coincideBusqueda` en `js/config.js`,
ver `docs/patrones-ui.md`), para no saltar cuando sí estaba.

- Columna `solicitudes.tipo` (`'Material'` por defecto, `'No fungible'`, `'Servicio'`) → `Tipo`
  en `_solicitudSbToObj`. La tarjeta lleva la etiqueta 🔧 Servicio / 🧰 No fungible.
- Se añaden a cualquier pedido abierto. La línea que nace de una solicitud no fungible o de
  servicio sale con `sin_inventario = true` (acción `crear` de `gestionar-linea-pedido`).
- Desde la ficha de un material (`openModalSolicitudMaterial`) no se ve el selector: es fungible.

## Recibido pero fuera del inventario (2026-11-16)

Para lo que llega pero no tiene que sumar stock ni tener ficha (piezas, repuestos, lo no
fungible…). Columna `lineas_pedido.sin_inventario` (boolean, default false) → `Sin_Inventario` en
`_lineaPedidoSbToObj`.

- Casilla **🚫 No incluir en el inventario** en: añadir línea, ✏️ Editar línea, 📥 recepción de una
  línea y la columna «🚫 Sin inventario» de la recepción por albarán. En la recepción viene marcada
  si la línea ya lo estaba, y se puede cambiar ahí mismo.
- Al recibir con la casilla marcada: se guarda cantidad recibida, estado de la línea, del pedido y
  solicitud de origen como siempre, pero `completarRecepcion` **no toca stock** y la recepción
  **no obliga a catalogar** el material. La ubicación se oculta.
- En el detalle, la línea lleva la etiqueta gris «🚫 Sin inventario». En líneas de equipo o
  servicio no aparece nada de esto (no tocan stock).

## El tipo es de cada línea: Material fungible / Equipo / Servicio (2026-11-19)

Un equipo y sus fungibles llegan a menudo en el mismo pedido, así que el tipo se elige en **«Añadir
línea al pedido»** (`setTipoLinea` en `js/pedidos-render.js`). Columna `lineas_pedido.tipo_linea`
(`'Material'` | `'Equipo'` | `'Servicio'`, por defecto `'Material'`; en la app `Tipo_Linea`).
`pedidos.tipo` **queda sin uso**.

- **Material** — fungible; entra en el inventario al recibirlo (salvo «sin inventario»).
- **Equipo** — compra de un equipo. Al añadir la línea solo se describe («Tipo · Marca · Modelo»);
  **la ficha en Equipos se da de alta al recibirlo** con 📥, cuando se ve el número de serie: el
  modal pide ID del activo, nº de serie, tipo, marca (obligatoria en `gestionar-equipo`), modelo y
  ubicación, y pone proveedor, fecha de adquisición y coste desde el pedido. Una unidad por
  recepción; la línea guarda en `id_equipo` la última ficha creada (`completarRecepcion(..., idEquipo)`).
  Sin ficha no sale en «Recibir albarán». Las líneas antiguas que ya tenían ficha («En pedido») solo se confirman.
- **Servicio** — **la parte económica de una intervención** (la parte técnica), siempre sobre un
  equipo existente: `lineas_pedido.id_intervencion`. Al añadirlo se elige el equipo y una de sus
  intervenciones (también cerradas: la factura suele llegar después) o se crea una nueva, que queda
  planificada en el equipo con el proveedor del pedido.
  - Se da por **realizado al cerrar la actuación** en el hilo, y vuelve a pendiente si se reabre
    (`sincronizarLineasDeIntervencion` en `supabase/functions/_shared/pedidos.ts`, llamada desde
    `gestionar-intervencion`). No tiene 📥 ni sale en «Recibir albarán»; el servidor rechaza recibirlo a mano.
  - El **coste de la intervención sale del precio de sus líneas** (`sincronizarCosteIntervencion`,
    tras crear/editar/borrar/actualizar_precio/vincular). En el modal de la actuación el Coste es de solo lectura.
  - Desde la ficha de la intervención: «💶 Pedir a la casa comercial» (`openModalPedirServicio`) la
    añade a un pedido abierto o a uno nuevo; si ya está en un pedido, la ficha lo enlaza con su factura.
  - Las antiguas (y las que vienen de una solicitud de servicio) salen «⚠ Sin intervención · 🔗 Unir»
    (`openModalUnirIntervencion` → acción `vincular_intervencion`). Las tres reparaciones de
    PED28JXBPM se dejaron sin unir a propósito: cuál actuación factura cada línea lo decide la usuaria.

Lo que dependía del tipo del pedido depende ahora del de la línea: recepción, material común
(`lineaEsComun` en `js/config.js` y `enviar-a-trebello`: equipo o servicio nunca lo es), archivar
(solo avisa del material sin recibir) y las solicitudes de servicio (crean línea de servicio). El
pedido muestra «🔧 Equipo/servicio» si alguna línea lo es.

## Solicitudes automáticas de lo que está bajo mínimo (2026-12-01)

Al cargar la app, quien gestiona pedidos (`gestionarPedidos`, con Material y Solicitudes
encendidos) llama sin esperar a `sincronizarSolicitudesStockMinimo()` (`js/pedidos-acciones.js`,
como mucho cada 2 min por pestaña) → `gestionar-solicitud` acción `sincronizar_stock_minimo`
(solo Admin/Gestor). El cálculo es del **servidor** (`sincronizarStockMinimo`):

- **Bajo mínimo** = mismo criterio que `stockBajoMinimo()`, pero solo el formato con la **unidad
  del material**: si lo bajo mínimo son alícuotas (otra `unidad_lote`), no hay que comprar sino
  preparar más, y no se crea solicitud.
- **Cantidad** = óptimo − stock. Si el óptimo no está por encima del mínimo, lo justo para superar
  el mínimo (mínimo + 1 − stock). El `motivo` dice cuánto queda, el mínimo y el óptimo.
- **No se crea** si el material ya tiene una solicitud activa (`Pendiente`, `Añadida a pedido`,
  `En espera de recepción`) o una línea sin recibir en **cualquier** pedido, también uno
  «Archivado» (= tramitado, no recibido), por `id_material` o por nombre.
- Se crean con `solicitante = 'Automática · stock bajo mínimo'` (`SOLICITANTE_AUTO` /
  `SOLICITANTE_STOCK_AUTO`): es la marca, no hay columna propia.
- Si una automática sigue **Pendiente** y el material ya no está bajo mínimo, se **cancela** sola.
- **📦 Ya está pedido** (solo en automáticas pendientes; acción `ya_pedido`): para lo pedido por
  otra vía (Trebello directo, por teléfono, una línea con otro nombre). La cancela y **no vuelve a
  salir hasta que entre stock** de ese material (movimiento `Entrada`: recepción, compra aparte…),
  aunque siga bajando mientras llega. Sin eso, se repediría y sobraría stock. Lo mismo al
  **rechazarla o cancelarla** a mano.
- La tabla no guarda cuándo se descartó, así que va en `observaciones` (`marcarDescartada`):
  `[Descartada:<ISO>]` (bloquea hasta una Entrada) y `[Sobraba:<ISO>]` cuando la cancela la app
  porque el material se recuperó (no bloquea).
- **Alícuotas** (formatos con otra `unidad_lote`): no generan solicitud. Salen en **🔄 Reparto de
  stock › 🧪 Alícuotas por preparar**, junto con los traslados sugeridos (ver `docs/modulo-reparto-stock.md`).
- El aviso 📉 del panel principal (ver «Visibilidad de notificaciones» en `docs/patrones-ui.md`)
  lista lo bajo mínimo sin pedir y lleva cada solicitud a un pedido.

## Presupuesto: subirlo, leerlo y revisarlo antes de aprobar (2026-12-07)

Las casas comerciales no siempre usan el link, así que **Gestión sube el presupuesto y la factura
desde la ficha** («1 · Documentación del proveedor»).
`subir-documento` (tipos `presupuesto_proveedor` / `factura_proveedor`, Admin/Gestor) guarda el
archivo y crea su fila en `documentos_proveedor`; con IA se lee al momento.
Se hace desde dos recuadros («📑 Presupuesto» / «📎 Factura»): **arrastrar** el adjunto desde
Outlook sin descargarlo (`soltarDocumentoProveedor`) o **clic** para buscar el archivo
(`elegirDocumentoProveedor`). Ctrl+V con el recuadro seleccionado también vale
(`pegarDocumentoProveedor`), pero el Outlook de Paloma no copia el adjunto como archivo. Si llega sin
tipo o como genérico, manda la extensión.

- ⚠ **Presupuesto y factura están en la misma tabla.** El presupuesto se reconoce por su carpeta,
  `presupuestos-proveedor/<id_pedido>/…` (la decide el servidor; no hay columna `tipo`, así que no
  hizo falta migración). En el navegador, `esPresupuestoDoc()`; todo lo que es de la FACTURA
  (hoja de pedido, Trebello, revisión de precios cobrados, aviso de facturas sin leer, adjuntos de
  una intervención) usa `facturasProveedorDe(pedidoId)`, **nunca** `DATA.documentosProveedor` a
  secas. En el servidor, `enviar-a-trebello` salta los presupuestos.
- **Una factura y un presupuesto por pedido (2026-12-10).** Un pedido no tiene dos facturas (si
  la casa comercial factura en dos, se divide el pedido). Subir otra factura u otro presupuesto
  es subir una **versión corregida**: cuenta la última subida (`facturaVigenteDe()`,
  `presupuestoVigenteDe()`, `facturaLeidaVigenteDe()`, por `Fecha_Subida`, no por ID). Las
  anteriores se guardan, se ven tachadas y atenuadas (`esDocSustituido()`), se pueden abrir o
  borrar, pero no se revisan ni se releen (releer una vieja pisaría el Nº de factura del pedido)
  y no cuentan para hoja, coste, aviso de «sin leer» ni Trebello, que solo envía la última.
- **Lectura** (`leer-documento-proveedor`): con el presupuesto usa `PROMPT_PRESUPUESTO` (precio
  ya descontado) y guarda `numero_presupuesto` / `fecha_presupuesto`, **sin tocar** el número ni
  la fecha de factura del pedido. Para los dos tipos guarda `linea_por_item` (la línea de cada
  renglón según la IA, en orden).
- **Revisión** (`abrirModalRevisionPresupuesto`, pantalla partida como la de la factura): una fila
  por **grupo de líneas del mismo material** (guantes de una talla en dos líneas, 15 + 5, frente a
  un renglón de 20: se compara la suma; `_gruposRevisionPresupuesto`).
  - **Varios con varios** (2026-12-09): un renglón puede ir con **varias líneas** (un kit que trae
    dos artículos del pedido) y una línea con **varios renglones**. Abajo, cada renglón enseña sus
    líneas como etiquetas (✕ para quitar una) y un desplegable «+ Otra línea con este renglón…»;
    sin ninguna, sobra. Se guarda con `asignar_renglones` como **una entrada por línea** con el
    mismo `material` y `k` (sin tocar el servidor; la revisión de la factura lee la primera).
    `_lineasDeRenglonesPresupuesto` devuelve una **lista** de líneas por renglón (vacía = sobra).
    Los grupos se forman por unión: mismo material **o** renglón compartido. Si el grupo junta
    materiales distintos (`estado: 'reparto'`, `_repartoRevisionPresupuesto`), las cantidades no
    se comparan: el importe de sus renglones se reparte y **cada línea lleva su precio**
    (`.revpres-precio` con `data-id`). Lo escrito manda (`preciosLinea`); lo que queda va entero a
    la única línea sin precio, o se reparte como el último precio pagado de cada una si todas lo
    tienen, o si no al mismo precio por unidad. Si los precios no suman el presupuesto (±0,02 €), se avisa, también al aprobar.
  - **Ni más ni menos:** «❌ No está en el presupuesto» y renglones que sobran. Abajo, cada renglón
    con sus líneas: corregir a la IA se guarda al momento (`asignar_renglones`;
    `__ninguna__` = sobra). Un renglón que no es de ninguna línea: «+ Añadir al pedido» (la línea
    nueva se llama como el renglón y la revisión la empareja sola).
  - **Unidades:** `igual`, `sueltas` (pides 1000 bolsas y ofrecen 1 caja de 1000: «Contar
    envases») o `distinta` («Poner la línea en 100 unidad»: cambia cantidad **y** unidad, nunca
    «100 cajas»). «Es lo mismo» / «Está bien» dice que cuadra sin cambiar nada (1 caja de torniquete
    = 100 gomas); vale solo para esa revisión.
  - **Precio** = importe ofertado ÷ cantidad pedida, sin redondear, solo si las cantidades cuadran.
    Se compara con el **último precio pagado en otro pedido** (`historico_precio`, misma casa
    comercial si lo hay; `_referenciaPrecioLinea`) y, si otra casa lo dejó más barato, se dice.
    Avisos (Paloma): 🟠 +10 %, 🔴 +20 %, 🟢 −10 %, 💚 −20 % (ganga). Más de ×4 o menos de ¼ no es
    el precio: «❓ ¿es otra unidad?».
  - **Por unidad suelta** cuando el envase cambia: si se sabe cuántas trae el envase aquí
    (`unidades_por_envase` del renglón) y en el pedido de referencia (su factura o presupuesto
    leído: `_unidadesSueltasDeLineaPasada`), se compara precio por unidad suelta. Caso real
    (2026-12-07): batas a 13,71 € la caja de 10 (Leboriz) frente a 46,60 € la bolsa de 100
    (Dasan); caja con caja parecía más barato y era casi el triple. Si solo se sabe de un lado,
    se avisa de que la comparación puede no valer. Si la vez anterior no tiene documento leído,
    se toma de la ficha del material (`_unidadesPorEnvaseDeMaterial`: «caja de 10», «500 uds por
    bolsa», «c/100 uds» en su unidad u observaciones; «bote/s 500 g» no cuenta) — Paloma lo apunta
    al inventariar. Solo para la referencia: la oferta nueva puede traer otro envase.
  - En cada fila se puede **corregir** cuántas trae cada envase de esta oferta y el precio; la
    comparación se recalcula al momento y los dos se guardan al aprobar
    (`historico_precio.unidades_por_envase`, ver `docs/modulo-material.md`, «Compras del
    material»). Lo de la vez anterior sale **solo como texto** (Paloma: se corrige en cada pedido
    o en el historial del material, no aquí).
  - Al aprobar, **todos** los precios pasan a sus líneas y al histórico (Paloma: sin casillas para
    elegir). Si la cantidad no cuadra, la app no calcula el precio: «Es lo mismo» lo calcula, o se
    escribe a mano en la fila. Una línea ya recibida no cambia su cantidad desde aquí.
- **Aprobar** (`aprobarPresupuesto`): los precios marcados en «Pasar» van a sus líneas y al
  histórico (`actualizar_precio`), el pedido pasa a «Presupuesto aprobado» con el número del
  presupuesto si aún no lo estaba, y el documento guarda `aprobado_en`
  (`marcar_presupuesto_aprobado` de `gestionar-pedido`). Si quedan avisos, se enumeran antes.
- Con los precios del presupuesto ya en las líneas, la revisión de la factura enseña lo que
  cambie («guardado: X €»).

## Email al proveedor (detalle de pedido)

Botón **✉️ Email al proveedor** en la cabecera de "Líneas del pedido" en `verDetallePedido` (`js/pedidos-render.js`), para Administrador/Gestor cuando el pedido tiene al menos una línea. Abre `modal-email-pedido` (`html/modales-pedidos.html`).

- `generarTextoEmailPedido(pedidoId)` construye el texto: saludo "Hola, Lucía." (solo el **nombre de pila** de `Persona_Contacto` — se tutea a las comerciales; si no hay contacto, "Buenos días."), una línea por cada línea del pedido con material + cantidad + unidad (`_unidadLineaPedido`), y cierre "Muchas gracias." sin firma — la firma la añade el cliente de correo de la usuaria. ⚠ Saludo a la española: coma vocativa y **punto** al final, nunca coma.
- Encima del texto, **Para** (`Email_Contacto` del proveedor) y **Asunto** (`Nombre del pedido — CIFP Manuel Antonio, departamento de Sanidade`, sin la palabra "Pedido"; `(ampliación)` tras el nombre en el email de las líneas añadidas después), cada uno con su 📋 (`copiarCampoEmailPedido`). Más **📋 Copiar texto** (`copiarTextoEmailPedido`). No hay envío ni apertura directa del cliente de correo: la usuaria prefiere copiar, pegar y revisar antes de enviar.

## Buscador de líneas en la ficha del pedido (2026-12-07)
Encima de las líneas, «🔍 Buscar en las líneas» (`_filtrarLineasPedido`, con `coincideBusqueda`): nombre, observaciones, texto de la factura, equipo, unidad, estado e ID de la línea (`data-busca` en `_filaLineaPedido`). Filtra en pantalla y cuenta «N de M»; la búsqueda se guarda por pedido (`_busqLineasPedido`) para que siga puesta cuando la ficha se repinta tras editar una línea.
