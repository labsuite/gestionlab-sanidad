# Material: categorías, inventario, almacén y laboratorios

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
- **Zonas (2026-12-07, migración `20261207120000_zonas_laboratorio.sql`, aplicada a la base real
  el mismo día):** `laboratorios.zonas` = lista ordenada `[{nombre, descripcion}]`, editable en la
  ficha (↑ ↓, + Añadir zona; 🔒 en las que tienen sitios). La zona de un sitio sigue siendo el
  **primer tramo de `ubicaciones.zona`** (sin columna nueva): en la ficha del sitio se elige de un
  desplegable (`_rellenarZonasUbi`) y la posición va aparte; se guardan juntas «Zona · posición».
  `guardar_laboratorio` recibe cada zona con `original`: si cambia el nombre, reescribe ese primer
  tramo en sus sitios (devuelve `sitios_cambiados`); dos con el mismo nombre se juntan; rechaza
  quitar una zona con sitios. `crear`/`actualizar` de un sitio rechazan una zona que no esté en la
  ficha (si la ficha tiene zonas). En pantalla: `zonasLaboratorio(lab)`, `ordenarZonas(lab, nombres)`
  y `descripcionZona(lab, zona)` (`js/config.js`); el selector de ubicaciones y los desplegables
  agrupados siguen el orden de la ficha, y el buscador encuentra por la descripción de la zona. La
  migración dio a cada laboratorio las zonas que ya usaban sus sitios, en el orden de sus códigos.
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
El sitio se elige con el selector de `js/ubic-picker.js` (buscador por código y descripción;
arriba, donde ya hay botes), limitado a los sitios del grupo con la opción `permitidas`
(2026-12-07). Si en ese sitio hay madre y alícuota, debajo sale un desplegable para elegir el bote.

**Contar un sitio entero (2026-12-03).** Para ir armario a armario, el mismo grupo tiene
**«🔢 Contar» bajo el código de cada sitio en Ubicaciones** (solo en los suyos + zona común:
`puedeContarSitio()` en `js/material.js`). Abre la lista de lo que la app cree que hay ahí
(`_ubiContenido`), se escribe lo real en cada línea («=» copia lo de la app), con nota
opcional por línea y «➕ Hay algo más aquí» para material del catálogo que no consta en ese
sitio. Al enviar, **cada línea que no coincide es una `revision_crear` normal** (no hay acción
nueva en el servidor): el profesorado las aplica desde el panel de siempre. **Lo que coincide no
se envía.** Tarea INV-2 de la Ayuda.

## Compras del material y cuánto trae cada envase (2026-12-07)

**Lo que trae cada envase es de cada compra, no del material** (Paloma: una vez cajas de 10, otra
de 100). Por eso no hay campo en la ficha: se añadió (`20261207150000_material_contenido_envase`)
y se quitó el mismo día (`20261207170000_quitar_material_contenido_envase`), sin llegar a tener
datos. Va en la compra: `historico_precio.unidades_por_envase`
(`20261207180000_historico_unidades_por_envase`; las tres aplicadas a la base real el 7/12).
Paloma: «toda información verificada es información válida»; la fila se queda aunque la línea
desaparezca en una versión siguiente del presupuesto (dice cómo estaba el mercado).

- **Se guarda:** al aprobar un presupuesto (`actualizar_precio` con `unidades_por_envase`, desde
  `data-envase` de cada fila) y al corregirlo a mano: «la vez anterior traía…» en la revisión del
  presupuesto o la casilla de la lista de compras (Admin/Gestor; `envase_historico` de
  `gestionar-linea-pedido`, `guardarEnvaseCompra`).
- **De dónde sale, por orden:** lo guardado en la compra; su factura (o presupuesto) leída
  (`unidades_por_envase` del renglón, `_unidadesSueltasDeLineaPasada`); como pista, lo apuntado al inventariar:
  «caja de 10», «500 uds por bolsa» o «c/100 uds» en la unidad o las observaciones
  (`_unidadesPorEnvaseDeMaterial`, en `js/pedidos-render.js`), marcado «(según el inventario)».
  No es un bote ni una ubicación: dos bolsas con distinto contenido en el mismo sitio siguen
  siendo el mismo bote.
- **Dónde se ve:** en el historial del material (🕐), a la vista, «🧾 Compras y precio por unidad»
  (`_bloqueComprasMaterial`): fecha · casa · precio del envase · cada envase trae · precio por
  unidad, sin IVA. Y en la revisión del presupuesto, para comparar por unidad suelta (ver
  `docs/modulo-pedidos.md`). En la tabla del inventario no sale, a propósito.
