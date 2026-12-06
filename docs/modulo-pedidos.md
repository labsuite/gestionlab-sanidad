# Módulo de pedidos/solicitudes – estado del código (2026-05-17)

## Archivos activos
- `js/pedidos-render.js` — render de solicitudes y pedidos, `openModalRecepcion`
- `js/pedidos-acciones.js` — toda la lógica de guardado
- `js/material.js` — búsquedas de material, autocompletado e inventario de fungibles
- `js/contabilidad.js` — cálculo de precios históricos
- `html/modales-pedidos.html` — todos los modales del módulo
- `html/modales-material.html` — modales de material (incluye `modal-historial-material`)
- **`js/pedidos.js` ELIMINADO** — era código obsoleto, ya no existe

## Pedidos de servicio / equipo (SAT, compras de equipo)
- Campo `Tipo` en col S de Pedidos (`COLS.pedidos` index 18): `'Material'` (defecto) o `'Servicio'`
- Las líneas tienen `ID_Equipo` en col I de Lineas_Pedido (`COLS.lineasPedido` index 8)
- `sheetsGet` carga `Pedidos!A2:S` y `Lineas_Pedido!A2:I`
- Pedido de servicio: sin fase de solicitud, sin actualización de stock en recepción
- Modal línea servicio: toggle "Servicio/equipo existente" (autocomplete) vs "Compra equipo nuevo" (mini-form que crea el equipo en inventario antes de crear la línea)
- `buscarEquipoLinea / seleccionarEquipoLinea / clearEquipoLinea` — autocomplete de equipos en modal de línea
- Autocomplete muestra ubicación resuelta vía `getNombreUbicacion`

## Inventario de fungibles — historial de movimientos
- Cada fila tiene botón 🕐 que abre `modal-historial-material` con movimientos ordenados por fecha desc.
- `openModalHistorialMaterial(idMaterial)` en `material.js`; filtra `DATA.movimientos` por nombre de material.

## Estados de solicitud (canónicos)
`Pendiente` → `Añadida a pedido` → `En espera de recepción` → `Recibido` / `Comprado aparte` / `Rechazado` / `Cancelado`
- "En espera de recepción": automático al aprobar presupuesto del pedido vinculado
- "Recibido": automático al registrar recepción completa de la línea

## Editar solicitud — Gestor/Administrador (2026-07-13)
`openModalEditarSolicitud` / `guardarEdicionSolicitud` en `js/pedidos-acciones.js`, solo con `Estado === 'Pendiente'`.
- Antes solo el propio solicitante (Profesor/Alumno) podía editar su solicitud. Ahora Gestor/Administrador también pueden (`puedeEditarGestor` en `_renderFilaSolicitud`), para corregir cantidad (nombres mal escritos, ajustar lo que realmente se puede pedir...).
- El **nombre del material solo es editable si el ítem todavía no está catalogado** (`!DATA.material.some(m => m.Nombre === sol.Material...)`) — si ya existe en `Material`, el nombre se muestra de solo lectura para no desincronizar la solicitud del ítem real del catálogo.
- El botón 🗑️ "Cancelar solicitud" sigue siendo solo del solicitante — el Gestor ya tiene "✕ Rechazar" para el mismo efecto.

## Comprado aparte (2026-10-04)
Solicitudes que alguien compra por su cuenta (gamuzas, estropajos en el súper): no pasan por ningún pedido. Botón 🛍️ en la tarjeta de una solicitud `Pendiente` (Admin/Gestor) → `modal-compra-aparte` → `gestionar-solicitud` `comprado_aparte`.
- Estado propio **`Comprado aparte`** (no `Recibido`, que implica un pedido; no `Rechazado`, que confundiría a quien lo pidió). Sección plegada por defecto, igual que Recibido.
- Columnas `compra_fecha`, `compra_importe` (ticket, **IVA incluido**), `compra_nota` (texto libre opcional) en `solicitudes`.
- Entrada de stock opcional, solo si el material está catalogado: cantidad + ubicación (`entradaStock()` en la Edge Function: suma al bote de esa ubicación o lo crea, materializa antes el stock legacy, recalcula el total y deja movimiento `Entrada` con motivo `Comprado aparte (SOL…)`).
- Si la solicitud ya está en un pedido, primero se quita la línea (vuelve a `Pendiente`).
- Contabilidad: tarjeta propia "🛍️ Comprado aparte" por año de `compra_fecha`; se suma solo al **Total con IVA** (no a base/IVA, porque el ticket ya trae el IVA y no siempre al 21 %).

## Renombrar una línea de pedido (2026-10-04)
Una vez la solicitud está en un pedido ya no se edita como solicitud, así que el nombre se corrige en **✏️ Editar línea** del detalle (campo Material, solo con la línea `Pendiente`). Es el nombre que va a la casa comercial — p.ej. "bandexa branca" → "Bandeja de plástico blanca para muestras".
- `gestionar-linea-pedido` `editar` acepta `material`: si el nombre nuevo es de catálogo enlaza a ese `id_material`; si no, conserva el enlace que tuviera.
- Renombra también la **solicitud de origen** (por `Desde solicitud SOL…` y, si no, por pedido + nombre normalizado) y la devuelve como `solicitud`, para que quien la pidió vea el nombre corregido y la recepción la siga encontrando.

## La hoja de pedido como la factura (2026-11-03)
Dos casos distintos, los dos **solo en la hoja de pedido** (Excel de `generarHojaPedido` y la de Trebello vía `enviar-a-trebello`). Inventario, stock, solicitudes, contabilidad (precio de las líneas) y email al proveedor siguen con las líneas tal cual. Si el pedido ya se envió a Trebello, hay que pulsar **↻ Actualizar en Trebello**.

### 1. La factura sustituye a TODO el pedido → `pedidos.hoja_factura`
Caso real (PED0LWDM51): pedido de servicio con una línea «Reparación» de 716 € que Dasan factura como cámaras Neubauer, guantes, acetonitrilo y metanol (suman exactamente 716 €).
- Columna `pedidos.hoja_factura` (jsonb, lista de `{concepto, cantidad, unidad, precio_unitario}`; null = la hoja usa las líneas). Cliente: `Hoja_Factura` en `_pedidoSbToObj`. Servidor: `gestionar-pedido` acción `hoja_factura`.
- Si tiene algo, la hoja lleva esos artículos **en lugar de todas las líneas**, y manda también sobre los conceptos por línea del caso 2. En Trebello va **una sola hoja** (ids `<id_pedido>-fac<n>`): la de material común solo si todas las líneas lo son.
- Se gestiona en la ficha → **2 · Hoja de pedido**, con el selector «¿Qué artículos salen en la hoja? Las líneas del pedido / Los de la factura» (`elegirArticulosHoja`). Es una **decisión**, no un botón de acción: «Los de la factura» abre el editor (`openModalHojaFactura`); volver a «Las líneas» pide confirmación y guarda la lista vacía. Con la opción activa, se edita por «✏️ Revisar» de la franja. Si no hay nada guardado y una factura leída trae artículos sin línea, el editor los **precarga**. Cuando está activo aparece una franja «🧾 En la hoja salen los N artículos de la factura…» con la suma, si cuadra con las líneas y «✏️ Revisar».
- Desde la **revisión de la factura leída con IA**: debajo de los artículos sin línea coincidente, el recuadro «🧾 ¿La factura sustituye a todo el pedido?» (`_bloqueSinMatchEnHoja` → `asignarSinMatchAHoja`), con la suma en vivo. Desde 2026-11-23 el botón **no guarda**: abre el editor con esos artículos ya puestos, para enlazarlos al catálogo antes de Guardar.
- **Precios al histórico (2026-11-23).** Cada artículo puede enlazarse a un material del catálogo (campo «📦 Material del catálogo» bajo cada fila del editor, datalist `Nombre · ID`; se preselecciona solo si el nombre coincide exacto o ya estaba enlazado con el mismo texto). Los enlazados con precio > 0 pasan a `historico_precio` (proveedor del pedido; fecha = `fecha_factura`, o la del registro anterior, o hoy), así cuentan en el «Precio medio» del material y en el proveedor más barato. La hoja es la fuente: cada artículo guarda `id_material` e `id_historico`; al volver a guardar, `gestionar-pedido` borra las filas de los `id_historico` **que había en la BD** y crea las nuevas; guardar la lista vacía (volver a «Las líneas») las quita. No se registra un material cuyo precio ya consta en ese pedido por una **línea** (misma factura). Sin enlazar, el artículo sale en la hoja igual que antes y su precio solo queda en el pedido.

### 2. Retocar cómo sale UNA línea → `lineas_pedido.conceptos_factura`
Expresarla de otra manera o añadir la referencia. Mismo formato de lista; un solo concepto sin cifras = solo cambia el texto y hereda cantidad y precio de la línea.
- **Botón 🧾 de la línea** (discreto si está vacío; Admin/Gestor, cualquier estado de la línea) → mismo modal `modal-concepto-factura` en modo `linea`. Servidor: `gestionar-linea-pedido` acción `concepto_factura`.
- En la revisión de la factura, las **líneas emparejadas** muestran la casilla «🧾 En la hoja, como en la factura» con el texto editable, **desmarcada** por defecto (en las facturas reales casi todas las líneas llevan referencia/envase). Se guarda con «💾 Guardar precios marcados».

### Precios de la revisión → líneas e histórico (2026-11-23)
En «🤖 Factura y datos leídos», los precios de las líneas emparejadas salen **marcados** y se guardan en la línea y en `historico_precio` con **«💾 Guardar precios marcados»** (antes «Aplicar lo seleccionado»; `actualizar_precio` de `gestionar-linea-pedido`). Nada se guarda solo, a propósito: hay que comprobar envase/unidad. Pero ningún camino los pierde ya:
- **Cerrar / ✕** (`cerrarRevisionExtraccion`): si hay precios marcados distintos del que ya tiene su línea, pregunta si guardarlos.
- **«Usar en la hoja en lugar de las líneas →»** guarda antes lo marcado y luego abre el editor de la hoja (caso real PEDLG75G9: ese botón cerraba la ventana y los 17 precios emparejados se quedaron sin aplicar).
- **Filas cuya línea ya tiene precio guardado** salen **desmarcadas** con «guardado: X €» (o «✓ ya guardado» si coincide): volver a guardar lo leído desharía una corrección a mano.
- **Artículos que la IA no emparejó** (fila roja): desplegable «¿asignar a una línea?» (`_revextAsignarLinea`) con su precio y casilla; se guarda con el mismo botón y **manda** sobre la fila emparejada de esa línea. Si esa línea ya tiene precio arriba, propone la **suma** (caso real PEDLG75G9: termómetro «SIN SONDA» 195,80 + sonda PT100 87,25 = 283,05 €/ud).
- **Artículo ya asignado antes** (2026-11-25): la asignación del desplegable no se guarda como tal (solo el precio en la línea), así que la revisión la **deduce** (`_lineaQueYaIncluye`): el artículo figura entre los `conceptos_factura` de una línea (parecido de palabras ≥ 80 %) o el precio guardado de la línea = el leído por la IA + el del artículo. Entonces la fila sale sin rojo, con esa línea elegida y «✓ Ya va con esta línea», y el artículo desaparece de «sin línea coincidente» y de «¿La factura sustituye a todo el pedido?». Caso real PEDLG75G9: la sonda volvía a salir en rojo y la usuaria la reasignó tres veces aunque ya estaba guardada.
- **Renglones repetidos que la IA sumó** a una línea (bandejas 12 + 3 → línea de 15): el segundo sale en gris «↑ sumado a la misma línea», no en rojo — su precio ya va en la fila de arriba. Ojo: si los renglones tienen precios distintos, la IA los **promedia** (PEDLG75G9: dos patrones McFarland distintos, 50,90 y 129,70 → 90,30); revisar esas filas.
- **Un precio por línea** en el histórico (`historico_precio.id_linea`): volver a guardar actualiza la fila de esa línea (conserva la fecha) en vez de añadir otra. Por línea y no por material, porque dos líneas del mismo material pueden ser una ampliación con otro precio. Las filas antiguas sin `id_linea` se adoptan por material la primera vez (sin tocar las de la hoja de la factura). Antes se duplicaba (PED-MVA66C, 14 filas repetidas, limpiadas a mano el 2026-11-23) y el «(n=…)» del precio medio salía inflado.

## Estados de pedido (canónicos)
`Abierto` → `Presupuesto solicitado` → `Presupuesto aprobado` → `Recepción parcial` → `Recepción completa` → `Archivado`
- "Recepción parcial" y "Recepción completa": solo automáticos, nunca manuales
- Archivado: al tramitar el pedido (enviado a Trebello o hoja enviada a secretaría), en cualquier estado — ver "Tramitar = terminar" más abajo
- "+ Añadir línea" (`puedeAddLinea` en `pedidos-render.js`): permitido en `Abierto`, `Presupuesto solicitado` y, desde 2026-12-01, `Presupuesto aprobado` con confirmación (`anadirLineaPedido`; la línea entra como pendiente de pedir presupuesto, ver más abajo). De `Recepción parcial` en adelante, no.

## Añadir artículos con el presupuesto ya solicitado (2026-09-21)

Pedir presupuesto no cierra la lista: es normal acordarse de algo después, y a la
casa comercial no le importa. Pero ese artículo **no va en el presupuesto que ya
se pidió** — hay que solicitarlo por separado. La app lo refleja así:

- `lineas_pedido.presupuesto_pendiente` (boolean not null default false). Lo pone
  a `true` la acción `crear` de `gestionar-linea-pedido` **solo** cuando el pedido
  destino está en `Presupuesto solicitado`. En `Abierto` todavía no se ha pedido
  nada; de `Presupuesto aprobado` en adelante las únicas líneas que se añaden son
  las de la excepción de la factura (`anadirLineaDesdeSinMatch`), que ya llegaron.
- En el detalle (`verDetallePedido`) las líneas se parten en `lineasSolicitadas` y
  `lineasPendientes`. Las pendientes van en un bloque ámbar aparte, "⏳ Pendientes
  de pedir presupuesto (N)", con las mismas filas (`_filaLineaPedido`, extraída
  para no duplicar el render) y dos botones propios:
  - **✉️ Email de ampliación** → `abrirModalEmailPedido(pedidoId, 'pendientes')`.
    `generarTextoEmailPedido` filtra por `Presupuesto_Pendiente` y cambia intro y
    cierre ("ampliar el pedido que ya os había solicitado…"). El botón de email de
    la cabecera sigue siendo el del presupuesto original: solo las solicitadas.
  - **✅ Ya las he solicitado** → `marcarPresupuestoSolicitado(pedidoId)` →
    acción `marcar_presupuesto_solicitado`, que pone el flag a `false` en todas las
    pendientes de ese pedido. El estado del pedido **no** se toca (sigue en
    `Presupuesto solicitado`). Es una marca explícita de la usuaria: la app no
    puede saber cuándo ha escrito a la casa comercial.
- Aprobar el presupuesto (o cualquier estado posterior) limpia los flags que
  queden en `actualizar_estado` de `gestionar-pedido` — con el presupuesto
  aprobado ya no tiene sentido el apartado aparte.
- Los dos selectores de "añadir a un pedido existente" (`solicitudAPedido` desde
  una solicitud y `solicitudStockAPedido` desde stock bajo mínimo) listaban solo
  pedidos `Abierto` — **ahí estaba el bloqueo real** que impedía meter artículos en
  un pedido con presupuesto solicitado, no en `puedeAddLinea`. Ahora usan
  `_pedidosQueAdmitenLineas()` (`Abierto` + `Presupuesto solicitado`) y la opción
  avisa en ámbar "presupuesto ya solicitado — irá aparte".

Migración: `scripts/migrar_presupuesto_pendiente.py` (ya ejecutada).

### Solicitudes, stock bajo mínimo y «+ Añadir línea» en un pedido ya aprobado (2026-12-01)

Desde **Solicitudes** y desde **stock bajo mínimo** (lo bajo mínimo suele ser urgente)
también se ofrecen los pedidos en `Presupuesto aprobado`: `solicitudAPedido` y
`solicitudStockAPedido` llaman a `_pedidosQueAdmitenLineas(true)`, la opción avisa en
rojo "presupuesto ya aprobado — irá aparte" y `_confirmarPedidoAprobado` pide
confirmación antes de añadirla. El **✉️ Email de ampliación** de un pedido ya aprobado
(o en recepción parcial) cambia de texto: reconoce que es casi un favor, que entendemos que
les complica la gestión, y ofrece tramitarlo aparte si no encaja (`generarTextoEmailPedido`,
`yaAprobado`). El botón **+ Añadir línea** del detalle sale también
en ese estado: `anadirLineaPedido` confirma y manda `fuera_de_presupuesto`
(`_lineaFueraDePresupuesto`); la excepción de la factura abre el modal directamente
y sus líneas no se marcan.

- La línea entra con `presupuesto_pendiente = true` (`crear` lo pone si el pedido está
  aprobado **y** la línea viene de una solicitud o trae `fuera_de_presupuesto: true`,
  que manda el stock bajo mínimo — así la excepción de la factura sigue sin marcarse)
  y sale en el bloque ⏳ con su «✉️ Email de ampliación».
- La solicitud queda en "Añadida a pedido". Al pulsar **✅ Ya las he solicitado** en un
  pedido aprobado (o en recepción parcial), `marcar_presupuesto_solicitado` pasa a
  "En espera de recepción" las solicitudes de esas líneas (por el "Desde solicitud
  SOL…" de sus observaciones) y devuelve sus ids en `solicitudes_en_espera`.

## Recepción de líneas — lógica clave
`_completarRecepcionLinea(idx, l, cantRec, ...)` dividido en 4 subfunciones:
- `_persistirLinea` — actualiza la línea en Sheets (si falla, revierte memoria y aborta)
- `_actualizarStockMaterial` — actualiza stock global y lotes; registra movimiento
- `_actualizarEstadoPedidoPostRecepcion` — pasa pedido a Recepción parcial/completa
- `_actualizarSolicitudOrigen` — busca la solicitud vinculada (2 intentos) y la marca Recibida

**`cantRec` es incremental** (lo que viene en el albarán), se acumula sobre `Cantidad_Recibida` anterior.

Búsqueda de solicitud origen: 2 intentos — por ID en Observaciones ("Desde solicitud SOL-xxx"), luego por pedidoId+nombre normalizado. **No hay intento 3** (eliminado por riesgo de vincular la solicitud equivocada).

### «Recibir albarán»: material escrito de otra forma, buscador y líneas repetidas (2026-12-01)

- **El mismo material escrito de otra forma.** Una línea sin `id_material` solo se reconocía
  con el nombre **exacto** del catálogo: «Puntas de micropipeta, 1000 uL» frente a «Puntas
  micropipeta, 1000uL» salía como «no está en el catálogo». Ahora se compara además una
  clave sin mayúsculas, tildes, signos ni espacios, µ = u y sin palabras vacías
  (`claveNombreMaterial`, en `js/pedidos-render.js` y en `_shared/material.ts`: **misma lista
  de palabras en los dos**). Solo enlaza si **un** material tiene esa clave: con duplicados en
  el catálogo (había dos «puntas de 200 µL») no se adivina. Lo usan `_materialDeLinea`,
  `buscarMaterialPorNombre` (recepción) y `resolverIdMaterial` (al crear líneas y solicitudes).
- **🔗 Ya está en el catálogo.** Lo que sigue sin reconocerse ofrece en el modal sugerencias
  (`sugerenciasMaterialPorNombre`: comparten la mitad o más de las palabras, sin plurales)
  y un buscador para elegir su material (`_recmasVincular`). Se manda `id_material` con la
  línea y el servidor la deja enlazada. Solo si es de verdad nuevo se pide la ficha.
- **El cliente manda siempre `id_material`** en `recepcion_masiva` (el elegido o el
  reconocido), y el servidor lo usa en vez de volver a buscarlo por nombre.
- **Buscador** arriba del modal (`_recmasFiltrar`): oculta lo que no coincide; lo marcado
  sigue marcado.
- **Líneas repetidas** (lo pedido y lo añadido después, mismo material y unidad) salen como
  **un artículo** con la suma: «Pedido 6 (4 + 2, pedidas por separado)» (`_recmasGrupos`).
  Al confirmar, `_repartirEntreLineas` reparte lo recibido y sus sitios: cada línea se llena
  hasta lo que le falta, por orden, y la última se lleva lo que sobre. En la ficha del pedido
  siguen siendo dos líneas.

## Documentación de pedido — checkboxes
- `Doc_Hoja_Generada` (col N) — hoja de pedido generada
- ~~`Doc_Hoja_Completada`~~ — eliminado (sobraba)
- `Doc_Enviada_Jefatura` (col P) — hoja enviada a jefatura
- `toggleDocPedido(pedidoId, campo, valor)` — actualiza el campo en Sheets col por col

## Modelo MD84COM07 de la folla de pedido — Excel (2026-11-04)
Centro cambió el modelo: ahora es una hoja de Excel (`MD84COM07 folla de pedido`, versión 1
del 18/09/2025; llegó como `.xls` binario). Cambios respecto al Word: logos sin los de fondos
europeos, «CICLO / PROXECTO / PROGRAMA», «Vº Pr. Responsable do crédito» **sin nombre** (antes
venía Elena Sánchez Blanco) y ya no trae rellenos el departamento ni el profesor.
- Plantilla: `assets/templates/MD84COM07_folla_pedido.xlsx` — el `.xls` guardado como `.xlsx`
  con Excel (el navegador no puede editar el `.xls` binario) y la columna PREZO con formato
  `0.00`. El Word `Folla de Pedido _ modelo.docx` se retiró.
- `generarHojaPedido` escribe en celdas fijas (mapa al principio de `js/generador.js`,
  `_xlsxSetCell` conserva el estilo de cada celda): B13 `SANIDADE`, F13 y «Asdo:» del
  solicitante (B51) = `HOJA_PEDIDO_SOLICITANTE`, B15/F15/J15 ciclo/módulo/data, B17 empresa,
  F19 nº factura, artículos en B/H/I/J de las filas 21–45 y la fila de IVA detrás. J46 conserva
  su `SUM(J21:J45)` (se fuerza `fullCalcOnLoad`). Cantidades y precios van como **número**.
- La plantilla trae **25 filas** (artículos + portes + IVA). Si no caben, la tabla **crece**
  (`_xlsxAmpliarTabla`: copia la fila 44 y baja filas, combinadas, la fórmula del total, el
  cuadro del pie, el área de impresión y la cadena de cálculo). Cómo se imprime
  (`_hojaAjustarPagina`):
  - hasta 10 filas de más (≤ 35 filas, p.ej. 33 artículos + portes + IVA) → se encoge a **una página**;
  - con más → escala del modelo y **varias páginas**: se repite la cabecera CONCEPTO… (Print_Titles),
    los saltos se ponen a mano (cabida medida en Excel: ~1115 pt de filas por página; se usan
    1090) y el bloque total + firmas + pie va siempre entero en la última página, con al menos
    dos filas de la tabla delante. La página 2 ya no va centrada en vertical.
  - El pie «Páxina 1 de 1» lleva el número real (`&P de &N`).
  - Comprobado en Excel de 1 a 110 artículos (2026-11-04).
- ⚠ La hoja oficial que se firma la produce **Trebello** (`lib/utils/pedido-pdf`, `docx`); su
  generador es independiente de este y hay que cambiarlo allí aparte.

## Folla de pedido generada — se conserva solo la última (2026-09-03)
`generarHojaPedido` (`js/generador.js`) sube la hoja (`.xlsx` desde 2026-11-04; antes `.docx`) a Storage y guarda su ruta en
`pedidos.doc_hoja_path` (columna nueva) vía `gestionar-pedido` `actualizar_campos`. En cada
regeneración se **reemplaza**: `subir-documento` (`tipo === 'documento'`) hace `storage.list`
+ `remove` de la carpeta `documentos-generados/<id_pedido>/` antes de subir la nueva, así que
esa carpeta solo tiene un archivo. La ficha del pedido ("2 · Hoja de pedido", tarjeta «📄 Hoja a mano»,
`js/pedidos-render.js`) muestra un botón "📥 Abrir hoja" junto a "📄 Volver a generar"
cuando `p.Doc_Hoja_Path` tiene valor — antes el único enlace era el efímero del modal de
generación. `obtener-documento` firma la ruta con `requireValidSession` (no es `facturas/`);
el botón solo se renderiza para Admin/Gestor porque toda la sección es `puedeEditar`.
Requiere `python scripts/migrar_doc_hoja_path.py`.

## Eliminar línea de pedido
`eliminarLineaPedido(lineaId, pedidoId)` en `js/pedidos-acciones.js`: al eliminar una línea en estado `Pendiente`, busca la solicitud vinculada (2 intentos) y la revierte a `Pendiente` limpiando `Lista_Pedido`, si estaba en `Añadida a pedido` o `En espera de recepción`. Toast diferenciado según si se revirtió o no.

## Inventario de fungibles — data model
La hoja `Material` (col G: `Ubicacion`) es un campo legacy que almacena solo la ubicación primaria. Las adicionales se guardan en `Material_Ubicaciones` (cols A-F: `ID, ID_Material, ID_Ubicacion, Stock_Local, Stock_Minimo_Local, Stock_Optimo_Local`). Si un ítem tiene filas en `Material_Ubicaciones`, la app usa esas (modo lote) e ignora la col G.

### Flag `_esPrepoblado` en `_lotesTemp`
Al editar un ítem legacy, `editMaterial()` pre-rellena `_lotesTemp` con `_esPrepoblado: true`. `guardarMaterial()` omite crear el lote si es `_esPrepoblado` y no hay ningún otro lote nuevo real. Evita convertir ítems legacy a modo lote involuntariamente.

## Eliminar pedido
- Botón 🗑️ en el header del detalle, visible solo para **Administrador** (`puedeHacer('eliminarItems')`).
- `eliminarPedido(pedidoId)` en `js/pedidos-acciones.js`: elimina las líneas de mayor a menor índice (para no desplazar filas) y luego el pedido; actualiza `DATA.lineasPedido` y `DATA.pedidos`; vuelve a la lista con `showPage('pedidos')`.
- Si hay líneas ya recibidas, el `confirm()` lo advierte (no revierte stock).

## Snooze de solicitudes
- **(2026-07-13) Migrado de `localStorage` a Sheets** — col `K` (`Snooze_Hasta`) en `Solicitudes`. Antes era local a cada navegador/dispositivo (el cambio hecho en el móvil no se veía en el PC); ahora se sincroniza porque vive en la misma fila de la solicitud. `_getSnoozes()` sigue devolviendo el mismo mapa `{ID_Solicitud: 'YYYY-MM-DD'}` para no romper el resto del código, pero ahora lo construye leyendo `DATA.solicitudes` en vez de `localStorage`. Efecto colateral: al ser compartido, cualquier Gestor/Administrador ve y puede tocar el snooze de cualquier otro.
- (Histórico) Antes: almacenado en `localStorage` bajo la clave `glab_sol_snooze` (`{ID_Solicitud: 'YYYY-MM-DD'}`).
- Solo aplicable a estados activos: `Pendiente`, `Añadida a pedido`, `En espera de recepción`.
- **(2026-10-10) Ocultado automático por fecha de necesidad**: una solicitud `Pendiente` con `Necesario: YYYY-MM-DD` en el motivo y sin `Snooze_Hasta` se trata como pospuesta hasta `_DIAS_AVISO_NECESARIO` (30) días antes de esa fecha (`_snoozeAutomatico`, dentro de `_getSnoozes`). Un `Snooze_Hasta` explícito manda siempre; por eso «Mostrar ya» (`cancelarSnooze`) guarda la fecha de hoy en vez de vaciarla — vacía, el automático la volvería a esconder. El badge de `ui.js` ya usa `_getSnoozes()` (antes leía el `localStorage` histórico).
- Las solicitudes con snooze activo **no cuentan** en el badge del sidebar (ni en `updateBadges` de `ui.js` ni en `_actualizarBadgeSolicitudes` de `pedidos-render.js`).
- El indicador de pospuestas es un pequeño botón `💤 N` alineado a la derecha, con opacidad reducida; el tooltip muestra la fecha más próxima. El toggle `_mostrarSnoozed` muestra/oculta las cards pospuestas en la lista.

## Coste total en detalle de pedido
Campo "Coste total (IVA 21%)" en `verDetallePedido`: suma `Precio_Unitario × Cantidad_Pedida` de todas las líneas + `Gasto_Extra_Importe`, y multiplica por 1.21.

## Gasto extra del pedido (2026-07-13)
- Cols `T` (`Gasto_Extra_Concepto`) y `U` (`Gasto_Extra_Importe`) en `Pedidos` — para tasas puntuales (transporte con hielo, impuestos raros...) que **no** deben generar una línea de pedido normal (eso obligaría a "recibirla" y crearía un ítem falso en el inventario).
- Un solo gasto por pedido (no hace falta hoja aparte para algo tan infrecuente); si hay varios conceptos, se combinan en un único texto+importe.
- `openModalGastoExtra` / `guardarGastoExtraPedido` en `js/pedidos-acciones.js`; botón ✏️ junto a "Gasto extra" en `verDetallePedido`.
- Entra en la **base del IVA** en los tres sitios donde se calcula un total: "Coste total" del detalle, `modal-precios` (`js/contabilidad.js`), resumen de contabilidad por ciclo/módulo, y la hoja generada (`generarHojaPedido`, como fila extra tras las líneas de material, antes de la fila de IVA).
- No toca `Lineas_Pedido` ni el flujo de recepción/stock.

## Traslado de stock a otra ubicación (2026-07-13)
`openModalTrasladoLote` / `guardarTraslado` en `js/material.js`: el destino ahora puede ser **cualquier ubicación activa**, no solo una donde ya exista un lote del material. Si el lote destino no existe, se crea con `añadirLote`. Este botón (🔀) es para mover stock ya existente entre ubicaciones (p.ej. "ir a buscar algo al almacén") — **no** es el flujo de subdivisión (ver siguiente sección).

## Subdividir lote — botes madre/hija (2026-07-13)
Caso: se compra un envase "madre" (p.ej. un bote de tinción o DPX) y se reparte en varios botes de uso más pequeños hacia distintas ubicaciones, en cantidades no necesariamente iguales. Solo se puede *pedir* la madre (el proveedor no vende "un falcon de DPX"), así que los botes de uso nunca deben ser un ítem de `Material` nuevo — son lotes de `Material_Ubicaciones` del mismo material, enlazados a su origen.
- Col `G` nueva en `Material_Ubicaciones`: `ID_Lote_Padre` — vacío en un lote normal/madre; contiene el `ID` (col A, `LU-xxx`) del lote de origen en un lote "hija".
- `añadirLote(idMaterial, idUbicacion, stockLocal, stockMin, stockOpt, idLotePadre)` en `js/sheets.js` — el 6º parámetro es opcional y por defecto `''` (compatible con todas las llamadas existentes).
- Botón ✂️ "Subdividir/alicuotar" en cada fila de lote (`js/material.js`, junto a 🔀): abre `modal-subdividir-lote`, con filas repetibles de destino+cantidad para repartir en varias ubicaciones a la vez (p.ej. 3 a un lab, 2 a otro, 4 a otro, en una sola pantalla). Resta el total del lote origen; crea un lote nuevo por destino (con `ID_Lote_Padre` = lote origen) — nunca suma a uno ya existente en esa ubicación (ver "Varios botes en la misma ubicación" más abajo).
- `openModalSubdividirLote` / `guardarSubdivision` en `js/material.js`. Registra un movimiento tipo `'Subdivisión'` por cada destino.
- En el listado de lotes se ve de un vistazo quién es madre y quién es hija: 🫙 en la fila que tiene subdivisiones, ↳🧪 en cada lote hijo (con tooltip indicando de dónde viene).
- La recepción de pedidos sigue sin tocarse: se recibe lo que dice el albarán (la madre) tal cual; subdividir es una acción posterior e independiente, disponible en cualquier momento.

### Unidad por bote y eliminar bote (2026-07-13)
- Col `H` nueva en `Material_Ubicaciones`: `Unidad_Lote` — texto libre opcional (p.ej. "goteros", "falcons"). Si está vacío, el lote usa la `Unidad` del material como hasta ahora. Solo se rellena al crear el lote desde el modal de subdividir; si el destino ya existía, conserva su unidad.
- El modal de subdividir permite fijar **Mínimo/Óptimo por destino** desde el principio (se guardan en `Stock_Minimo_Local`/`Stock_Optimo_Local` igual que cualquier lote). Para cambiarlos más tarde no hace falta nada nuevo: se edita como cualquier lote existente, desde ✏️ "Editar" en la fila del material → sección de ubicaciones (`_lotesTemp` en `js/material.js`).
- El listado de lotes (fila expandida de cada ubicación) muestra `Unidad_Lote` si existe, si no cae de vuelta a `Unidad` del material.

### Varios botes en la misma ubicación (2026-07-13)
Caso real: alícuotas guardadas junto al bote madre (mismo estante/armario), no en una "zona de alícuotas" separada. Antes esto era imposible: todas las acciones de lote (📦 consumo, 📥 entrada, ✂️ subdividir, 🔀 trasladar, 🗑️ eliminar) identificaban el bote por la pareja `(ID_Material, ID_Ubicacion)`, así que solo podía existir un bote por ubicación.

- Las 5 funciones (`openModalConsumoLote`, `openModalEntradaLote`, `openModalSubdividirLote`, `openModalTrasladoLote`, `eliminarLoteDirecto`) ahora reciben el **`ID` propio del lote** (col A, `LU-xxx`) en vez de `(matId, idUbicacion)`. Los botones de cada fila pasan `l.ID`. Los modales de consumo/entrada usan un input hidden `consumo-lote-fixed`/`entrada-lote-fixed` (igual que ya hacía consumo) en vez de fijar el valor de un `<select>` por ubicación — así no hay ambigüedad si dos lotes comparten ubicación.
- `buscarDestinoSubdiv` ya no excluye la ubicación de origen: el destino de una subdivisión puede ser la misma ubicación que el bote madre.
- `guardarSubdivision` **siempre crea un lote nuevo** para cada destino (nunca fusiona con uno ya existente en esa ubicación) — evita tener que elegir a ciegas entre varios botes que ya hubiera allí. Si se repite una subdivisión hacia el mismo sitio en otro momento, se crean botes adicionales, no se acumulan en uno.
- **Limitación que queda pendiente:** `guardarTraslado` sigue resolviendo el destino por `(matId, ubicación)` — si esa ubicación ya tiene 2+ lotes, coge el primero que encuentra. No es el caso de uso que motivó este cambio (trasladar es para mover a un sitio distinto, no para juntar en el mismo), pero si aparece, habría que aplicarle el mismo tratamiento de "siempre crear nuevo" o pedir explícitamente a qué lote sumar.
- La UI de "editar material" (`_lotesTemp`, `seleccionarUbicacionMatLote`) **todavía bloquea** añadir dos ubicaciones iguales a mano (`js/material.js:582`) — ese camino no se tocó; solo Subdividir permite el caso de misma ubicación por ahora.

### Cantidad a descontar de la madre desacoplada (2026-09-02)
Antes, `guardarSubdivision` y la acción `subdivision` de `gestionar-material` sumaban las cantidades de todos los botes de uso y bloqueaban si el total superaba el stock del bote madre. Eso rompía el caso real de alicuotar "1 bote → 10 goteros": las cantidades de los botes de uso no son magnitudes comparables con el stock de la madre.
- El modal `modal-subdividir-lote` tiene un campo nuevo **"A descontar del bote madre"** (`subdiv-descontar`), independiente de las cantidades de cada destino. Por defecto trae el stock entero de la madre (comportamiento previo: decantar el envase completo); se puede bajar si solo se alicuota una parte.
- `guardarSubdivision` ya no compara `totalRepartido` con `stockOrigen`; solo valida que lo indicado en el campo sea `≥ 0` y `≤ stock de la madre`. Envía `descontar_madre` a la Edge Function.
- La Edge Function resta `descontar_madre` del bote madre (con el mismo bloqueo optimista). Si el campo no llega (llamadas antiguas), cae al comportamiento previo de restar `totalRepartido`.

### Auditoría de la subdivisión (2026-08-12)
- La resta de stock en el bote madre (acción `subdivision` de `gestionar-material`) usa bloqueo optimista: el `UPDATE` incluye `.eq("stock_local", <valor leído>)`, así que si dos subdivisiones del mismo bote madre se solapan, la segunda no pisa a la primera — falla con 409 y un mensaje pidiendo reintentar.
- `guardarSubdivision` en `js/material.js` ya no descarta en silencio las filas a medio rellenar (ubicación sin cantidad o viceversa): bloquea el envío entero y pide completarlas o quitarlas. Las filas totalmente vacías (fila añadida con "+ Añadir destino" y no tocada) se siguen ignorando sin más, eso sí es lo esperado.
- El `catch` de `guardarSubdivision` ahora muestra `e.message` (el motivo real que devuelve la Edge Function) en vez de un "Error al subdividir" genérico.

### Trasladar hijas siempre a su madre (2026-07-13)
Regla de negocio: 🔀 Trasladar sobre un bote **hija** (tiene `ID_Lote_Padre`) ya no deja elegir destino — siempre va a la ubicación de su bote madre, apuntando directo al `ID` del lote madre (no a su ubicación, para no ambigüedad si hija y madre comparten sitio). Sobre el bote **madre** o un ítem sin subdividir, el destino sigue siendo libre como antes. Ver `openModalTrasladoLote`/`guardarTraslado` en `js/material.js` — nuevo hidden `traslado-destino-lote-id`.

### Editar lote desde "editar material": linaje y unidad (2026-07-13)
El modal de editar material (`renderLotesModal`, `_lotesTemp`) no mostraba si un lote era madre/hija ni dejaba tocar `Unidad_Lote` una vez creado (solo se podía fijar al subdividir). Ahora:
- `editMaterial()` copia `ID` (como `_loteId`), `ID_Lote_Padre` y `Unidad_Lote` de cada lote a `_lotesTemp`.
- `renderLotesModal()` muestra el mismo badge 🫙/↳🧪 que la tabla principal, calculado entre los propios `_lotesTemp` (no hace falta ir a `DATA.materialUbicaciones`).
- Cada fila tiene un campo "Unidad" editable; vacío = usa la del material, como siempre.
- `guardarMaterial()` persiste el cambio de unidad en la col `H` de `Material_Ubicaciones`, reescribiendo `D:H` (incluye `ID_Lote_Padre` en `G`, que se reenvía tal cual para no perderlo — no es editable desde esta pantalla).

### Destino con autocomplete (2026-07-13)
El `<select>` de destino en el modal de subdividir (poco usable con muchas ubicaciones) se sustituyó por el mismo patrón `search-material-wrap` / `autocomplete-list` que ya usan incidencias y equipos (`docs/patrones-ui.md`). Adaptado a filas repetibles: `buscarDestinoSubdiv(i, query)` / `seleccionarDestinoSubdiv(i, id)` / `limpiarDestinoSubdiv(i)` en `js/material.js`, con ids únicos por fila (`subdiv-destino-autocomplete-${i}`). Al seleccionar, se re-renderiza todo el modal (`renderSubdivModal()`), lo cual es seguro porque cada input ya escribe su valor en `_subdivTemp[i]` en el propio `oninput`.
- Botón 🗑️ "Eliminar este bote" en cada fila de lote (`eliminarLoteDirecto` en `js/material.js`): antes solo se podía "quitar" un lote desde el modal de editar material, pero ese flujo no lo persistía en Sheets (solo lo hacía desaparecer del formulario hasta el siguiente recargo). Ahora hay un borrado real vía `eliminarLote()`, con aviso si el bote tiene stock o si es un bote madre con hijas (las hijas no se borran, solo pierden la referencia).

## Link público para el proveedor + lectura con IA (2026-08-18)

**Link público:** botón "🔗 Link para proveedor" en el detalle del pedido (`abrirModalLinkProveedor`, `js/pedidos-render.js`) genera (idempotente) un `token_publico` en `pedidos` vía `gestionar-pedido` (`accion: 'generar_link_publico'`) y compone la URL a `subir-factura.html?pedido=...&token=...`. Esa página standalone (sin login, sin cargar el resto de la app) llama a la Edge Function pública `pedido-publico` (`accion: 'info'` / `'subir'`), que guarda el archivo en Storage (bucket `documentos`, carpeta `facturas-proveedor/<pedido>/`) y una fila en `documentos_proveedor`. La seguridad la da el token aleatorio, no una sesión — por eso `pedido-publico` no usa `requireAdminOrGestor`.

**Lectura con IA (Gemini):** botón manual por documento en el detalle del pedido — 🤖 si aún no se ha leído, 📋/🔄 (ver datos / releer) si ya tiene resultado guardado. Dispara `leerDocumentoConIA` (`js/pedidos-acciones.js`) → Edge Function `leer-documento-proveedor` (Admin/Gestor):
1. Descarga el archivo de Storage y lo manda a `gemini-3.6-flash` (modelo vigente en agosto 2026 — Google retira modelos con frecuencia, comprobar contra `GET /v1beta/models?key=...` si vuelve a dar 404) con `responseSchema` (structured output) pidiendo un array de líneas `{material, cantidad, precio_unitario, unidad, id_linea_sugerida, confianza_match}` — **`precio_unitario` es explícitamente el precio sin IVA** (coherente con `lineas_pedido.precio_unitario` y con el aviso de `modal-precios`: "Precios unitarios introducidos sin IVA"). El prompt instruye a ignorar IVA/totales/cabeceras y a devolver aparte, si existe, cualquier cargo que no sea artículo (transporte, portes, envasado especial, hielo, tasas...) como `cargo_extra: {concepto, importe}` (nunca como artículo).
2. **El emparejamiento contra `lineas_pedido` lo hace el propio Gemini, no comparación de texto** (`construirPrompt` en `leer-documento-proveedor`, `js/pedidos-*` no interviene aquí): se le pasa la lista de líneas del pedido (id + nombre + cantidad) en el mismo prompt y es él quien decide a qué `id_linea` corresponde cada artículo, usando su conocimiento de marcas/sinónimos del sector — un intento anterior con comparación de palabras normalizada fallaba en casos reales como "Aquatex 50 mL" ↔ "Medio de montaje para muestras hidratadas" o "Calcofluor White Stain" ↔ "Tinción blanco de calcoflúor" (cero palabras en común pese a ser el mismo producto). El servidor **nunca se fía a ciegas**: `resolverMatches` descarta cualquier `id_linea_sugerida` que no exista de verdad entre las líneas del pedido, y si el modelo asigna dos artículos a la misma línea se queda con el de mayor `confianza_match` (el otro cae a `sin_match`, no se pierde). **Nunca crea líneas nuevas**; lo que no encaja se guarda aparte (`sin_match`) solo a título informativo.
3. Guarda el resultado completo en `documentos_proveedor.datos_extraidos` (jsonb) + `extraido_en`, para no tener que volver a llamar a Gemini si se reabre el pedido.

**Reintentos, modelo de respaldo y límite de tiempo (2026-11-19).** Si `gemini-3.6-flash` falla se pasa a `gemini-flash-lite-latest` y luego a `gemini-3.5-flash-lite`, hasta 3 vueltas; el modelo que leyó la factura se guarda en `datos_extraidos.modelo_ia` y la revisión avisa si fue un "lite". `llamarGemini` reintenta ante 503/429/500, timeout o respuesta vacía (esperas 0 / 3 / 8 s), siempre dentro de un presupuesto de 140 s para toda la petición (`PRESUPUESTO_MS`), para contestar antes de que Supabase mate el worker a los 150 s. Si Gemini sigue saturado, devuelve un 503 con un mensaje claro ("vuelve a pulsar 🤖 dentro de unos minutos"). Antes era una sola llamada sin timeout: con Gemini lento (una factura de 19 artículos tardó 47 s y luego 88 s ese día) la lectura de F2026-931 no llegó a terminar y no se guardó nada.


**Pantalla partida, como Trebello (2026-11-19).** `modal-revision-extraccion` ocupa casi toda la pantalla: a la izquierda la propia factura (`_cargarVisorFactura` → `urlDocumento()` de `js/sheets.js`, PDF en `<iframe>#view=FitH&navpanes=0`, imagen en `<img>`), a la derecha **una fila por artículo de la factura en su mismo orden** (`r.items`), con la línea del pedido a la que la asignó la IA y el precio editable; las que no tienen línea salen en rojo y se tratan en el bloque de abajo. En ≤900 px, una columna y botón «📄 Ver la factura». El texto «En la hoja como en la factura» de cada fila solo se muestra al marcar su casilla.

**Revisión humana obligatoria — solo precio, nunca recepción:** `abrirModalRevisionExtraccion` (`js/pedidos-render.js`) muestra una tabla con checkbox + precio editable por línea; un único botón "Aplicar precios seleccionados" (`aplicarPreciosExtraccion`, `js/pedidos-acciones.js`) llama en lote a `gestionar-linea-pedido` `accion:'actualizar_precio'` — la misma acción que ya usa 💶 Precios (`js/contabilidad.js`), así que también queda registrado en `historico_precio`. **Nunca toca `cantidad_recibida`** (decisión explícita: recibir exige comprobar físicamente lo que ha llegado, no lo que diga una factura) **ni `cantidad_pedida`** (eso es lo que se decidió pedir, no lo que facture el proveedor). Lo que la IA leyó mal se desmarca o se corrige en el propio campo antes de aplicar — no hay un "rechazar" especial. El cargo extra sigue teniendo su propio botón "Precargar en Gasto extra" → `openModalGastoExtra(pedidoId, conceptoSugerido, importeSugerido)`.

**Cantidad detectada — sin comparar contra lo pedido (2026-08-19).** La columna "Detectado" solo muestra la cantidad tal cual la lee la factura, nunca en rojo/verde: no hay forma de saber desde el documento si esa línea se cuenta por unidad suelta o por envase — eso es un criterio de compra de cada material, no algo deducible del texto (ej. "Pinzas estériles" se pide de 1 en 1 aunque el proveedor las venda en packs de 10, mientras que "Pipetas serológicas" se pide por caja aunque la caja traiga 100 uds). Comparar `cantidad` detectada contra `cantidad_pedida` daba falsos positivos. Si el propio nombre del artículo en la factura menciona un tamaño de envase ("pack 10 uds", "c/100 uds"), Gemini lo extrae aparte en `unidades_por_envase` (nullable, tal cual aparece escrito, sin calcular nada) y se muestra como nota neutra bajo la cantidad — la interpretación es cosa tuya.

**Excepción: añadir línea nueva desde un artículo sin coincidencia.** Normalmente no se pueden añadir líneas a partir de `Presupuesto aprobado` (`puedeAddLinea` en `verDetallePedido`), pero a veces la factura trae un reactivo que no estaba en el presupuesto original. Cada ítem de `sin_match` (solo si `pedido.Tipo !== 'Servicio'`) tiene un botón "+ Añadir línea nueva" → `anadirLineaDesdeSinMatch(idx)`: abre `openModalNuevaLinea` de siempre, precargado en modo "material libre" con nombre/cantidad/precio detectados y una observación de trazabilidad ("No estaba en el pedido — detectada en *archivo* leído con IA"). Funciona en cualquier estado del pedido porque la acción `crear` de `gestionar-linea-pedido` **no tiene restricción de estado server-side** (solo `editar` la tiene) — `puedeAddLinea` es únicamente una restricción de UI del botón "+ Añadir línea" normal, no del backend.

**Documentación interna vs. del proveedor (2026-08-19).** La sección "Documentación" del detalle (`verDetallePedido`) se dividió en dos bloques para separar "lo que genero yo" de "lo que espero que me llegue": *Documentación interna* (botones Precios/Generar hoja + checkboxes Hoja de pedido generada/Enviada a jefatura) y *Documentación del proveedor* (botón Link para proveedor + checkbox de solo lectura "📎 Factura subida (N)", marcada automáticamente cuando `documentos_proveedor` tiene alguna fila para el pedido, con la lista de archivos y sus botones de IA debajo). El listado de pedidos (`renderPedidos` → `_card`) también muestra ahora el icono 📎 junto a 📄/📬 en la cabecera de cada tarjeta cuando hay algún documento subido — los tres iconos comparten un único `title` con el desglose completo en vez de un genérico "Documentación".

**Solo facturas, no presupuestos (2026-08-19).** El link público, `subir-factura.html` y el prompt de `leer-documento-proveedor` dejaron de mencionar "o presupuesto" — el precio de un presupuesto no es firme, así que no tiene sentido usarlo para actualizar `precio_unitario` de las líneas. No hay validación técnica que bloquee subir un presupuesto (el formulario no distingue tipos de archivo), es solo cuestión de qué le pide el texto a la casa comercial y a quien comparte el link.

**Eliminar un documento subido.** Botón 🗑️ por documento en "Documentación del proveedor" (por si el proveedor sube el archivo equivocado o duplicado) → `eliminarDocumentoProveedor(idDocumento, pedidoId)` (`js/pedidos-acciones.js`) → `gestionar-pedido` `accion:'eliminar_documento'`: borra el objeto de Storage (best-effort) y la fila de `documentos_proveedor`. No revierte nada de lo que ya se haya aplicado a las líneas (precios, líneas nuevas) — eso se corrige a mano igual que cualquier otro dato.

**Aviso en el Panel principal.** `renderDashboard` (`js/equipos-render.js`) añade un `alert-banner` 📎 con el recuento de `documentos_proveedor` sin leer (`Extraido_En` vacío) de pedidos no archivados, visible para quien puede gestionar pedidos, con los nombres de los pedidos afectados y clic a la lista de Pedidos — mismo patrón que las demás alertas del panel (incidencias, mantenimientos, solicitudes). Deliberadamente **no** cubre "leído pero con precios sin aplicar" — no hay campo que distinga ese estado (aplicar precios es una decisión legítima de dejar algunos fuera, no un "pendiente" claro) y añadirlo requeriría una columna nueva sin un caso de uso claro todavía.

**Requiere:** `python scripts/migrar_extraccion_documentos_proveedor.py` (añade `datos_extraidos`/`extraido_en` a `documentos_proveedor`), desplegar `leer-documento-proveedor`, y configurar el secreto `GEMINI_API_KEY` en el proyecto de Supabase (`supabase secrets set GEMINI_API_KEY=...`) — clave de Google AI Studio, distinta de la que en su día use el asistente de chat pendiente (esa es client-side con restricción de HTTP referrer; esta vive solo en la Edge Function).

## Unidad pedida por línea, para materiales con varios formatos (2026-08-19)
Caso: un material que se compra en más de un formato (ej. azul de lactofenol en botella o en gotero) necesitaba poder indicarse en cada pedido cuál se está pidiendo.
- Col `unidades_extra` nueva en `material`: unidades alternativas del ítem, coma-separadas (la "de serie" sigue siendo `Material.Unidad`). Se edita en `modal-material` (`js/material.js`), campo opcional junto a "Unidad de medida".
- Col `unidad` nueva en `lineas_pedido`: unidad elegida para esa línea concreta; vacío = se usa la `Unidad` del material como siempre.
- En "Añadir línea al pedido" (`html/modales-pedidos.html`), al elegir un material del catálogo con más de un tipo de unidad, aparece un `<select id="linea-catalogo-unidad">` (`_mostrarSelectorUnidadLinea` en `js/pedidos-render.js`, llamada desde `seleccionarMaterial` en `js/material.js`). Si el material solo tiene un tipo, el selector no se muestra — se comporta igual que antes.
- Para material no catalogado ("Material libre"), el campo de texto libre `linea-material-unidades` (ya existía en el HTML pero no se guardaba en ningún sitio) ahora sí se envía como `unidad` de la línea.
- `_unidadLineaPedido(l)` (`js/pedidos-render.js`) prioriza `l.Unidad` (lo elegido al pedir) sobre `Material.Unidad`; se usa en detalle de pedido, recepción individual, recepción masiva (albarán, con columna "Unidad") y edición de línea.
- **La recepción también fija la unidad del lote que recibe el stock**: `actualizarStockMaterial` en `gestionar-linea-pedido` (accion `recepcion`) escribe `unidad_lote` del lote afectado (o `Material.Unidad` si el ítem no tiene lotes) con la unidad de la línea, para no tener que corregirlo luego a mano en el catálogo.
- Requiere `python scripts/migrar_unidad_pedido.py` (añade `material.unidades_extra` y `lineas_pedido.unidad`).
- **También se puede cambiar la unidad al editar una línea ya creada** (no solo al añadirla): `openModalEditarLinea`/`guardarEdicionLinea` en `js/pedidos-acciones.js` muestran el mismo `<select id="edlinea-unidad">` cuando el material tiene más de un tipo de unidad, y envían `unidad` a la acción `editar` de `gestionar-linea-pedido` (ya la aceptaba). Solo disponible mientras la línea sigue en `Pendiente` (`accion: 'editar'` bloquea cambios en líneas con recepción registrada, ver más abajo).

## Elegir ubicación al recibir una línea (2026-09-03)
Caso: al recibir un pedido, el material no siempre va al mismo sitio de siempre — a veces toca un laboratorio, a veces otro — y a veces es la primera vez que ese material tiene stock en un sitio concreto.
- `openModalRecepcion` (recepción de una línea) y `openModalRecepcionMasiva` (albarán con varias líneas) muestran un `<select>` de ubicación (`rec-ubicacion-sel` / `recmas-ubic-<ID_Linea>`) con **todas** las ubicaciones activas del catálogo, no solo las que ya tienen bote de ese material — las que ya tienen bote muestran su stock actual entre paréntesis (`_opcionesUbicacionRecepcion` en `js/pedidos-render.js`). Preselecciona la única ubicación existente si solo hay un bote, o `Material.Ubicacion` si no hay ninguno.
- **Desde 2026-11-21 ya no es un `<select>`** (eran ~180 códigos sin orden ni descripción): es el selector de `js/ubic-picker.js` (`ubicPickerHTML(id, {matId, unidad, valor, permitirVacio})`). Arriba, los sitios donde el material ya tiene bote (con su stock); debajo, un buscador por código/zona/descripción ("nevera", "reactivos", "cajón") y la navegación Laboratorio → Zona → Sitio, siempre con la descripción de cada hueco (posición + uso, `huecoUbicacion`). El valor sigue en un `<input type="hidden">` con el mismo id de antes, así que se lee con `v(id)`. Se usa también en la ubicación del equipo al recibirlo y en «Comprado aparte». Si no hay ningún sitio elegido no deja guardar (antes el `<select>` siempre tenía uno, aunque fuese el primero de la lista por casualidad).

### Recibir albarán: confirmación artículo a artículo (2026-11-21)
Los artículos pendientes salen **sin marcar**; se toca cada uno que figura en el papel del albarán (confirmación activa — antes venían todos con la cantidad pendiente puesta y había que acordarse de poner 0 en lo que no llegaba, que era lo que liaba las recepciones parciales). Al marcarlo se despliega cantidad (pendiente por defecto), 🚫 sin inventario, observación y ubicación. Solo se envían las marcadas. Arriba, campo opcional **Nº de albarán**: se acumula en `lineas_pedido.albaranes` ("A-123, A-130" si una línea llegó en dos entregas) y se ve como 🧾 en la línea del detalle; de momento no sale en la hoja de pedido.

### Material sin ficha al recibir: siempre se pide la ficha (2026-11-26)
⚠ Hasta este día, «Recibir albarán» daba por recibidas las líneas de material **sin ficha** en el catálogo y no metía nada en el inventario, sin avisar (pasó con X-Free y la parafina de «Micro y PCT»). Ahora:
- El albarán aparta esas líneas (salvo 🚫 Sin inventario), registra el resto y luego abre la ficha de material de cada una, **una a una** (`_abrirFichaParaRecepcion`, con `cola`). Al guardar la ficha se recibe contra ese material, con el nº de albarán (`_recepcionTrasCatalogar` en `js/pedidos-acciones.js`, llamada desde `guardarMaterial`). La que se cancele se queda pendiente. El 📥 de una línea usa el mismo camino.
- El servidor (`completarRecepcion`) **rechaza** recibir material sin ficha si no es «Sin inventario»: no puede volver a pasar en silencio.
- **🏷️ en la línea** de lo ya recibido sin ficha: abre la ficha y, al guardarla, `catalogar_recibida` enlaza la línea y mete en el inventario lo recibido (`cantidad_recibida`). Solo una vez: si la línea ya tiene `id_material`, responde 400.
- Abrir o editar cualquier otra ficha de material limpia la recepción pendiente (`_limpiarRecepcionPendiente`): antes, cancelar la ficha dejaba `_pendingRecepcion` puesto y el siguiente material que se guardase recibía esa línea.

### Repartir lo recibido entre varios sitios (2026-11-21)
Debajo del selector de ubicación (albarán y 📥 de una línea) está **➕ Repartir en otro sitio**. La cantidad total sigue siendo la que se escribe arriba («Llegan en este albarán» / «Cantidad recibida»); el **sitio 1 se lleva el resto** y en los demás se escribe cuánto va. Si lo repartido supera el total, avisa y no deja guardar. Componente `repartoHTML` / `repartoLeer` / `repartoActualizar` en `js/ubic-picker.js`.
Al servidor va `repartos: [{id_ubicacion, cantidad}]` (en `recepcion` y en cada línea de `recepcion_masiva`); `completarRecepcion` llama a `actualizarStockMaterial` una vez por sitio, así que cada sitio suma a su bote **o crea uno si ahí no había** — se pueden mezclar sitios con y sin botes en la misma recepción. Cada sitio deja su movimiento `Entrada` con `→ <ubicación>` en observaciones. Con un solo sitio se manda `id_ubicacion` como siempre.
- El selector no aparece para pedidos de tipo Servicio ni para líneas de material no catalogado (sin ficha en `material`, no hay dónde crear el lote).
- `gestionar-linea-pedido` (`accion: 'recepcion'` y `'recepcion_masiva'`) acepta `id_ubicacion`; `actualizarStockMaterial` busca un lote de ese material en esa ubicación — si existe, suma el stock recibido; si no existe, **lo crea** (mismo criterio que el destino de un Traslado en `gestionar-material`). Si no se manda `id_ubicacion` (llamadas antiguas, o el flujo de catalogar-material-sobre-la-marcha desde una recepción pendiente) se mantiene el comportamiento previo: usa el primer lote existente, o el nivel del propio material si no tiene lotes.

## Eliminar ítems del inventario (2026-05-22)
- Permiso `eliminarItems: true` en **Administrador** únicamente (Gestor no lo tiene)
- Botón "Eliminar" en footer izquierdo de los modales `modal-material` y `modal-equipo`, solo al editar
- Confirmación con `confirm()` nativo antes de actuar
- `eliminarMaterial()` en `js/material.js`:
  1. Vacía todos los lotes en `Material_Ubicaciones` (de mayor a menor índice con `eliminarLote`)
  2. Elimina la fila de `Material` con `sheetsDeleteRow`
  3. Actualiza `DATA.material` y re-renderiza
- `eliminarEquipo()` en `js/equipos-acciones.js`: elimina la fila de `Equipos` con `sheetsDeleteRow`
- `eliminarIncidencia(incId)` en `js/equipos-acciones.js`: botón "Eliminar" en cada `.inc-card` para Administrador. Si tiene `Intervencion_Generada`, el `confirm()` lo advierte. Usa `sheetsDeleteRow('Incidencias', idx)`.

## Subida de la hoja de "Generar folla de pedido" — dos listas blancas de MIME (2026-09-03)
`generarHojaPedido` (`js/generador.js`) crea la hoja con JSZip (`.docx` hasta 2026-11-03, `.xlsx` desde el 2026-11-04) y lo sube vía `subirDocumento('documento', ...)` → Edge Function `subir-documento`. Hay **dos** filtros de tipo que deben coincidir:
1. `TIPOS_MIME_PERMITIDOS` en `supabase/functions/subir-documento/index.ts` (ya incluye `application/vnd.openxmlformats-officedocument.wordprocessingml.document`).
2. `allowed_mime_types` del **bucket `documentos`** en Supabase Storage (config del bucket, no está en el repo). Si falta el tipo aquí, el upload falla con `mime type ... wordprocessingml.document is not supported` **aunque la Edge Function lo permita**.
Corregido el 2026-09-03 añadiendo el tipo docx al bucket (`update storage.buckets set allowed_mime_types = array_append(...) where id='documentos'`). El bucket ahora acepta: pdf, jpeg, png, docx y, desde 2026-11-04, xlsx (añadido a la vez en el bucket y en `TIPOS_MIME_PERMITIDOS`).

---

## Puente con Trebello — los pedidos ya no van por correo (2026-09-24)

La jefa de departamento tramita **todos** los pedidos del departamento en el módulo
**Compras** de Trebello (`labsuite/trebello`), donde el resto del profesorado sube sus
facturas. Los de laboratorio llegaban aparte, por correo, con la hoja firmada y la factura
adjuntas: dos sitios para lo mismo. Desde ahora GestionLab **deposita** el pedido allí.

**Quién firma:** la jefa, no quien manda el pedido. Los pedidos que entran por el puente van
siempre con `reembolso = false` y sin `numero_conta`, y así `pagado_por` de la hoja sale con
el `full_name` de quien tenga `is_jefa_departamento` — igual que los pedidos nativos de
Trebello (ver `app/api/compras/pedidos/[id]/pdf/route.ts` allí). Por eso GestionLab no genera
ni sube ninguna hoja firmada: **la hoja oficial en PDF la produce y la firma Trebello.**
El botón "📄 Generar hoja" se queda como borrador de trabajo interno.

### Flujo
1. Pedido normal en GestionLab: líneas → factura del proveedor → IA → precios.
2. Botón **📤 Enviar a Trebello** (tarjeta «📤 Por Trebello» del bloque "2 · Hoja de pedido" de `verDetallePedido`).
3. `enviarPedidoATrebello` (`js/pedidos-acciones.js`) → Edge Function `enviar-a-trebello`.
4. La función valida, empaqueta y hace POST a `POST /api/gestionlab/pedidos` de Trebello.
5. Trebello crea el pedido en Compras en estado `INVOICE_RECEIVED` con las facturas dentro y
   avisa a las ADMIN. La jefa revisa, saca el PDF, lo firma y lo tramita.

⚠ **El estado importa.** `EN_REVISION` es la bandeja "Facturas por revisar" (`enRevisionPedidos`
en `app/[locale]/(dashboard)/compras/page.tsx`), pensada para un pedido *a medias* que espera
una factura que leer con IA: ahí la tarjeta no muestra las líneas ni el botón de la hoja. Un
pedido de GestionLab llega completo, así que entra en la lista normal (`activePedidos`, todo lo
que no es `PAID` ni `EN_REVISION`), que es donde `pedido-card.tsx` pone el botón "Folla .docx"
con la descarga del PDF. Si un pedido del puente aparece en `EN_REVISION`, reenviarlo lo sube.

### Detalles que importan
- **El secreto vive en el servidor.** `TREBELLO_INGEST_SECRET` + `TREBELLO_INGEST_URL` son
  secrets de las Edge Functions de GestionLab; al otro lado, `GESTIONLAB_INGEST_SECRET` es env
  var del proyecto `trebello` en Vercel. Los dos valores son el mismo. Nunca en el navegador
  ni en el repo — misma regla que la clave de Gemini. Copia local en
  `scripts/supabase_credentials.json` (`trebello_ingest_secret`), fuera de git.
- **Idempotente.** La clave es `papeleria_pedidos.gestionlab_pedido_id` = `ID_Pedido`.
  Reenviar actualiza la misma fila; no duplica. Las facturas usan un path determinista
  (`<pedido>/gestionlab/<nombre>`), así que reenviar las sobreescribe en vez de acumularlas.
  Un pedido ya `PAID` en Trebello devuelve **409** y no se toca.
- **Valida antes de enviar**, con el mismo criterio que Trebello exige para poder sacar el PDF
  (nº de factura + todas las líneas con precio). Mejor fallar aquí que crear allí un pedido
  del que no se puede sacar la hoja.
- **`doc_enviada_jefatura` deja de marcarse a mano** en los pedidos que pasan por el puente:
  lo escribe el servidor y solo si el envío respondió OK. Los pedidos antiguos (marcados a
  mano, sin `trebello_pedido_id`) siguen mostrando el checkbox editable de siempre.
- **Cada artículo necesita `id`.** Los `items` de `papeleria_pedidos` siguen el tipo
  `PedidoItem` de `lib/actions/pedidos.ts` en Trebello: `id`, `concepto`, `cantidade`,
  `unidade`, `prezo_sin_iva`, `iva_rate`, `received`, `solicitude_id`, `requester_name` (y
  `tipo: 'cargo_extra'` + `importe` para portes/tasas). El `id` **no es opcional aunque el
  tipo no lo grite**: el modal de la hoja indexa los precios por él (`prices[item.id]` en
  `components/compras/docx-modal.tsx`), así que sin id todos los artículos caen en la misma
  clave, el modal los muestra a `0,00` y no deja sacar el PDF. Se manda el `ID_Linea` de
  GestionLab, no un UUID al azar, para que reenviar no le cambie la identidad a cada artículo.
- **La unidad va solo en `unidade`**, nunca pegada al concepto: el generador ya la imprime
  junto a la cantidad, y duplicarla descuadra la tabla del Word.
- **Las observaciones NO viajan.** `pedido.observaciones` es la nota interna del pedido de
  laboratorio; en la hoja saldría impresa en **OBSERVACIÓNS**, que es un campo del documento
  oficial. El endpoint solo escribe `notes` si le llega algo, así que un reenvío tampoco pisa
  lo que la jefa haya escrito ahí a mano.
- **"Pagado por" va vacío.** Ese campo de la hoja (junto a "Pagar ao nº conta") es para
  reingresarle a alguien lo que adelantó de su bolsillo, así que solo se rellena con
  `reembolso = true`. Trebello lo ponía siempre con el nombre de la jefa; corregido el
  2026-09-24 en `lib/utils/pedido-data.ts` — afecta también a los pedidos nativos de Trebello,
  no solo a los del puente. Quien tramita ya figura en **PROFESOR/A** y en las firmas.
- **IVA:** `iva_rate` viaja a `null` a propósito — el default de los generadores de Trebello
  es 0.21, que es el que aplica GestionLab. Si algún día hay tipos reducidos, se manda.
- **Columnas nuevas en `pedidos`:** `trebello_pedido_id`, `fecha_envio_trebello`.
- **Facturas:** solo PDF/JPG/PNG y hasta 10 MB, como el resto de subidas de Trebello. Las que
  no pasan el filtro no bloquean el envío: el pedido llega igual y se avisa en el toast.

### ⚠ El puente viejo de Trebello sigue roto
`lib/gestionlab/sheets.ts` en Trebello (que alimenta `/api/gestionlab/material` y
`/api/gestionlab/stock`) lee **Google Sheets**, retirado en GestionLab el 2026-08-06. No tiene
nada que ver con este puente, que va por HTTP contra Postgres, pero conviene reescribirlo o
retirarlo cuando se toque ese módulo.

---

## Material común del departamento (2026-10-04)

Guantes, papel secante, algún EPI… se piden desde los laboratorios, **en la misma factura**
que lo demás (para no pedir facturas separadas a las casas comerciales), pero los usa todo el
departamento. La jefa no quería verlo imputado entero a "Laboratorios".

- **Se marca una vez, en la ficha del material**: casilla "🤝 Material común del departamento"
  (`material.material_comun`). En cada pedido no hay que hacer nada.
- **Cada línea lo hereda** (`lineas_pedido.material_comun` = `null`). El botón 🤝 de la línea
  en el detalle del pedido lo fuerza solo en esa línea (`accion: 'imputacion'` de
  `gestionar-linea-pedido`, permitido aunque la línea ya esté recibida: es contable). Si el
  valor coincide con el de la ficha se guarda `null`, para que vuelva a heredar.
  Usar siempre `lineaEsComun()` (`js/config.js`) / su espejo en `enviar-a-trebello`.
- **Contabilidad** (`js/contabilidad.js`): las líneas comunes salen del ciclo del pedido y van a
  la partida `CICLO_MATERIAL_COMUN` ("Material común"), al final de la lista. Los portes
  (`gasto_extra`) se quedan en la parte del laboratorio salvo que todo el pedido sea común.
- **Trebello: dos hojas, una factura.** `enviar-a-trebello` manda la parte del laboratorio con
  la clave de siempre (`ID_Pedido`, ciclo/módulo del pedido) y la parte común como **otro**
  pedido de Trebello con clave `ID_Pedido-COMUN`, ciclo `"Material común"`, sin módulo y las
  mismas facturas adjuntas. Su uuid va en `pedidos.trebello_pedido_comun_id`. Así la jefa firma
  dos hojas y cada una suma a lo suyo, sin que la casa comercial tenga que partir la factura.
- Si al reenviar una de las dos partes se ha quedado vacía, la hoja que ya estaba en Trebello
  **no se borra** (el endpoint de Trebello no tiene baja): el envío avisa para borrarla allí.
- **Lado Trebello (migración 075, 2026-10-04):** Contabilidade agrupa por `ciclo_id`, así que
  "Laboratorios" y "Material común" existen como filas de `ciclos` con
  `partida_contable = true` (ocultas en docencia/titoría/PCs/perfil/material). La ingesta
  `POST /api/gestionlab/pedidos` casa el texto `ciclo` con el nombre y rellena `ciclo_id`, sin
  pisarlo si la jefa ya lo reasignó a mano. ⚠ El `ciclo` que manda GestionLab tiene que
  coincidir **literalmente** con un nombre de `ciclos` de Trebello, o el pedido cae en
  "Sen ciclo asignado".

---

## Ficha del pedido: documentación (2026-11-04)

El bloque de documentación de `verDetallePedido` (solo Admin/Gestor) sigue el **orden real
del trámite** — no se puede hacer la hoja sin la factura:

1. **Documentación del proveedor** — 🔗 Link para proveedor, facturas subidas, lectura con IA.
2. **Hoja de pedido**
   - Acción: **💶 Precios**.
   - Decisión (selector `.toggle-source`, no botón): **¿Qué artículos salen en la hoja?**
     Las líneas del pedido / Los de la factura (`pedidos.hoja_factura`, ver arriba).
   - **¿Cómo se tramita?** Dos tarjetas alternativas; con una hecha, la otra se atenúa (sigue
     usable):
     - **📤 Por Trebello** — `📤 Enviar a Trebello` y listo: la hoja la genera y firma allí la
       jefa, aquí **no hace falta generarla**. Una vez enviado muestra «✓ Enviado · fecha»,
       «↗ Ver en Trebello» y un discreto **↻ Actualizar en Trebello** (misma función
       `enviarPedidoATrebello`, idempotente) para cuando el pedido cambia después.
     - **📄 Hoja a mano** — `📄 Generar hoja` (→ «Volver a generar» / «📥 Abrir hoja») y la
       casilla «📬 Ya la he enviado a secretaría» (`doc_enviada_jefatura`; el nombre de la
       columna se queda). La casilla no sale si el pedido ya está en Trebello.
3. **Tramitar = terminar.** Enviar a Trebello (el primer envío, no «↻ Actualizar») o marcar
   «📬 Ya la he enviado a secretaría» **archiva el pedido en ese momento, esté en el estado que
   esté** (`_darPedidoPorTerminado` en `js/pedidos-acciones.js`): en reparaciones y servicios
   el pedido se hace con la factura ya en la mano y nunca pasa por «Presupuesto aprobado» ni
   por la recepción. Solo pide confirmación si quedan líneas de material sin recibir (archivado
   ya no se puede registrar el albarán). La casilla ya no exige haber generado la hoja aquí.
   Si se canceló esa confirmación, el botón **📦 Archivar pedido** sigue en la ficha.
   (Antes solo se archivaba con `Recepción completa`.)
4. **↩︎ Desarchivar — excepcional a propósito.** Solo en la ficha de un pedido archivado,
   abajo del todo, en un recuadro rojo discontinuo «Solo en casos muy excepcionales». Pide
   confirmación y además teclear `DESARCHIVAR` (`desarchivarPedido`). No se guarda el estado
   previo: la acción `desarchivar` de `gestionar-pedido` lo deduce de las líneas (todas
   recibidas → Recepción completa; alguna → Recepción parcial; ninguna → Presupuesto
   aprobado, para poder recibir el albarán). No toca Trebello ni secretaría.

---

## Solicitudes de material no fungible y de servicios (2026-11-16)

El modal de solicitud empieza con **¿Qué necesitas?** (`setTipoSolicitud` en `js/pedidos-render.js`):
🧪 Material fungible (lo de siempre: catálogo o no catalogado, unidad obligatoria) ·
🧰 Material no fungible (micropipeta, pieza, pequeño aparato…) · 🔧 Servicio (reparación,
calibración, revisión…). Lo no fungible y los servicios son siempre **texto libre**, sin
unidad ni enlace al catálogo (`id_material = null`); el servicio propone cantidad 1.

**Un solo campo para el material: sin pestañas catálogo / no catalogado** (2026-11-26): en la
solicitud y en «Añadir línea al pedido» ya no están las pestañas «Buscar en catálogo» /
«Material no catalogado» («Material libre» en la línea); el estado vive en `_solFuente` /
`_lineaFuente` (`js/pedidos-render.js`). Solo hay el buscador:
- si lo escrito (6+ letras, `_NO_CAT_MIN_LETRAS`; la usuaria pidió más de 3 para no saltar a
  media palabra) no da ningún resultado, el formulario pasa solo a «no catalogado» con lo
  escrito como nombre y el foco en ese campo, para seguir tecleando sin cortar
  (`_materialSinResultados` / `_pasarANoCatalogado`);
- la lista acaba siempre con «➕ Pedir … como material no catalogado» (cuando hay resultados
  pero ninguno es, o con menos de 6 letras);
- en «no catalogado», debajo del nombre, «Buscar en el catálogo» devuelve el texto al buscador;
  tras volver ya no salta solo (rebotaría a cada tecla), solo queda el ➕.

La búsqueda no distingue tildes y busca palabra a palabra (`coincideBusqueda` en
`js/config.js`, ver `docs/patrones-ui.md`), para no saltar cuando sí estaba.

- Columna `solicitudes.tipo` (`'Material'` por defecto, `'No fungible'`, `'Servicio'`) →
  `Tipo` en `_solicitudSbToObj`. La tarjeta lleva la etiqueta 🔧 Servicio / 🧰 No fungible.
- Se añaden a cualquier pedido abierto, como las de material. La línea que nace de una
  solicitud no fungible o de servicio sale con `sin_inventario = true` (acción `crear` de
  `gestionar-linea-pedido`).
- Desde la ficha de un material (`openModalSolicitudMaterial`) no se ve el selector: es fungible.

## Recibido pero fuera del inventario (2026-11-16)

Para lo que llega pero no tiene que sumar stock ni tener ficha en el catálogo (piezas de otra
cosa, repuestos, lo no fungible…). Columna `lineas_pedido.sin_inventario` (boolean, default
false) → `Sin_Inventario` en `_lineaPedidoSbToObj`.

- Se marca con la casilla **🚫 No incluir en el inventario** en: añadir línea, ✏️ Editar línea,
  📥 recepción de una línea y la columna «🚫 Sin inventario» de la recepción por albarán. La
  casilla de la recepción viene marcada si la línea ya lo estaba, y se puede cambiar ahí mismo.
- Al recibir con la casilla marcada: se guarda cantidad recibida, estado de la línea, estado
  del pedido y solicitud de origen como siempre, pero `completarRecepcion` **no toca stock** y
  la recepción **no obliga a catalogar** el material (se salta el desvío a `openModalMaterial`).
  La ubicación se oculta.
- En el detalle del pedido la línea lleva la etiqueta gris «🚫 Sin inventario». En pedidos de
  tipo Servicio no aparece nada de esto (ya no tocan stock).

## El tipo es de cada línea: Material fungible / Equipo / Servicio (2026-11-19)

Un equipo y sus fungibles llegan a menudo en el mismo pedido, así que el tipo pasó de «Nueva
lista de pedido» a **«Añadir línea al pedido»** (`setTipoLinea` en `js/pedidos-render.js`).
Columna `lineas_pedido.tipo_linea` (`'Material'` | `'Equipo'` | `'Servicio'`, por defecto
`'Material'`; en la app `Tipo_Linea`). `pedidos.tipo` **queda sin uso**.

- **Material** — fungible; entra en el inventario al recibirlo (salvo «sin inventario»).
- **Equipo** — compra de un equipo. Al añadir la línea solo se describe (texto
  «Tipo · Marca · Modelo»); **la ficha en Equipos se da de alta al recibirlo** con 📥, cuando se
  ve el número de serie: el modal de recepción pide ID del activo, nº de serie, tipo, marca
  (obligatoria en `gestionar-equipo`), modelo y ubicación, y pone proveedor, fecha de adquisición
  y coste desde el pedido. Una unidad por recepción; la línea guarda en `id_equipo` la última
  ficha creada (`completarRecepcion(..., idEquipo)`). Sin ficha no sale en «Recibir albarán».
  Las líneas de antes que ya tenían ficha («En pedido») solo se confirman.
- **Servicio** — **la parte económica de una intervención** (la parte técnica), siempre
  sobre un equipo existente: `lineas_pedido.id_intervencion`. Al añadirlo se elige el equipo y
  una de sus intervenciones (también cerradas: la factura suele llegar después) o se crea una
  nueva, que queda planificada en el equipo con el proveedor del pedido.
  - Se da por **realizado al cerrar la actuación** en el hilo, y vuelve a pendiente si se
    reabre (`sincronizarLineasDeIntervencion` en `supabase/functions/_shared/pedidos.ts`,
    llamada desde `gestionar-intervencion`). No tiene 📥 ni sale en «Recibir albarán»; el
    servidor rechaza recibirlo a mano.
  - El **coste de la intervención sale del precio de sus líneas** (`sincronizarCosteIntervencion`,
    tras crear/editar/borrar/actualizar_precio/vincular). En el modal de la actuación el campo
    Coste queda de solo lectura.
  - Desde la ficha de la intervención: «💶 Pedir a la casa comercial» (`openModalPedirServicio`)
    la añade a un pedido abierto o a uno nuevo; si ya está en un pedido, la ficha lo enlaza con
    su factura.
  - Las de antes (y las que vienen de una solicitud de servicio) salen «⚠ Sin intervención ·
    🔗 Unir» (`openModalUnirIntervencion` → acción `vincular_intervencion`). Las tres
    reparaciones de PED28JXBPM se dejaron sin unir a propósito: cada equipo tiene una cadena de
    actuaciones y cuál factura cada línea lo decide la usuaria.

Lo que antes miraba el tipo del pedido ahora mira el de la línea: recepción, material común
(`lineaEsComun` en `js/config.js` y `enviar-a-trebello`: equipo o servicio nunca lo es),
archivar (solo avisa del material sin recibir) y las solicitudes de servicio (crean línea de
servicio). El pedido muestra «🔧 Equipo/servicio» si alguna línea lo es.

## Solicitudes automáticas de lo que está bajo mínimo (2026-12-01)

Al cargar la app, quien gestiona pedidos (`gestionarPedidos`, con Material y Solicitudes
encendidos) llama sin esperar a `sincronizarSolicitudesStockMinimo()` (`js/pedidos-acciones.js`,
como mucho cada 2 min por pestaña) → `gestionar-solicitud` acción `sincronizar_stock_minimo`
(solo Admin/Gestor). El cálculo es del **servidor** (`sincronizarStockMinimo`):

- **Bajo mínimo** = mismo criterio que `stockBajoMinimo()`, pero solo el formato con la
  **unidad del material**: si lo que está bajo mínimo son alícuotas (otra `unidad_lote`), no
  hay que comprar sino preparar más, y no se crea solicitud.
- **Cantidad** = óptimo − stock. Si el óptimo no está por encima del mínimo, lo justo para
  superar el mínimo (mínimo + 1 − stock). El `motivo` dice cuánto queda, el mínimo y el óptimo.
- **No se crea** si el material ya tiene una solicitud activa (`Pendiente`, `Añadida a pedido`,
  `En espera de recepción`) o una línea sin recibir en **cualquier** pedido, también uno
  «Archivado» (= tramitado, no recibido), por `id_material` o por nombre.
- Se crean con `solicitante = 'Automática · stock bajo mínimo'` (`SOLICITANTE_AUTO` /
  `SOLICITANTE_STOCK_AUTO`): es la marca, no hay columna propia (así no hubo migración).
- Si una automática sigue **Pendiente** y el material ya no está bajo mínimo, se **cancela**
  sola.
- **📦 Ya está pedido** (botón de la fila, solo en automáticas pendientes; acción `ya_pedido`):
  para lo pedido por otra vía (Trebello directo, por teléfono, una línea con otro nombre). La
  cancela y **no vuelve a salir hasta que entre stock** de ese material (movimiento `Entrada`:
  recepción, compra aparte…), aunque siga bajando mientras llega. Sin eso, se repediría y
  sobraría stock. Lo mismo al **rechazarla o cancelarla** a mano.
- Como la tabla no guarda cuándo se descartó, se deja en `observaciones`
  (`marcarDescartada`): `[Descartada:<ISO>]` para lo anterior (bloquea hasta una Entrada) y
  `[Sobraba:<ISO>]` cuando la cancela la app porque el material se recuperó (no bloquea).
- **Alícuotas** (formatos con otra `unidad_lote`): no generan solicitud. Salen en
  **🔄 Reparto de stock › 🧪 Alícuotas por preparar**, junto con los traslados sugeridos
  (ver `docs/modulo-reparto-stock.md`).
- El aviso 📉 del panel principal (ver «Visibilidad de notificaciones» en
  `docs/patrones-ui.md`) lista lo bajo mínimo sin pedir y lleva cada solicitud a un pedido.

## Email al proveedor (detalle de pedido)

Botón **✉️ Email al proveedor** en la cabecera de "Líneas del pedido" en `verDetallePedido` (`js/pedidos-render.js`), visible para Administrador/Gestor cuando el pedido tiene al menos una línea. Abre el modal `modal-email-pedido` (`html/modales-pedidos.html`).

- `generarTextoEmailPedido(pedidoId)` construye el texto: saludo "Hola, Lucía." (solo el **nombre de pila** de `Persona_Contacto` — se tutea a las comerciales; si no hay contacto, "Buenos días."), una línea por cada línea del pedido con material + cantidad + unidad (reutiliza `_unidadLineaPedido`, extraída de la lógica que ya usaba el listado de líneas), y cierre con "Muchas gracias." sin firma — la firma la añade el cliente de correo de la usuaria. ⚠ Saludo a la española: coma vocativa y **punto** al final, nunca coma.
- Encima del texto, **Para** (`Email_Contacto` del proveedor) y **Asunto** (`Nombre del pedido — CIFP Manuel Antonio, departamento de Sanidade`, sin la palabra "Pedido"; `(ampliación)` tras el nombre en el email de las líneas añadidas después), cada uno con su botón 📋 (`copiarCampoEmailPedido`). Más **📋 Copiar texto** (`copiarTextoEmailPedido`). No hay envío ni apertura directa del cliente de correo: la usuaria prefiere copiar, pegar y revisar antes de enviar.
