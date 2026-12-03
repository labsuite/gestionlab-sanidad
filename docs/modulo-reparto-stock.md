# Reparto de stock (desde 2026-12-01)

Material fungible › **🔄 Reparto de stock** (`page-reparto-stock`, `js/reparto-stock.js`).
Reúne lo que se resuelve **sin comprar**: mover material de donde sobra a donde falta, y
preparar alícuotas del bote madre. Todo se calcula en directo desde el stock (no hay tabla
propia): al trasladar o subdividir, la sugerencia desaparece sola.

Lo que **sí** hay que comprar va por Solicitudes (solicitudes automáticas de stock bajo
mínimo, ver `docs/modulo-pedidos.md`). La compra mira el **total** de cada formato sumando
todos los sitios; por eso un laboratorio vacío con material de sobra en otro sitio no
generaba ningún aviso. Ese hueco es el que cubre este módulo.

## Pestaña «🔀 Traslados sugeridos» — `trasladosSugeridos()`

- **Destino:** un bote con mínimo local y stock ≤ mínimo, **fuera de la zona común**. El
  almacén se repone comprando, no vaciando laboratorios.
- **Origen:** mismo formato (unidad), otro sitio. La **zona común da todo lo que tenga**,
  aunque se quede bajo su mínimo: está para surtir a los laboratorios, y su reposición la
  cubre la compra. Un laboratorio solo da lo que le sobra (lo que pasa de su óptimo local, o
  de su mínimo si no tiene óptimo; sin ninguno de los dos, todo su stock) y si no está él
  mismo bajo mínimo. Primero la zona común, luego el que más sobra.
- **Si en la zona común hay de ese formato, no se sugiere sacarlo de otro laboratorio**
  (Paloma, 2026-12-01): se va al almacén. Dentro del mismo laboratorio, sí.
- **Cantidad:** hasta el óptimo del destino (o lo justo para superar su mínimo), sin pasar
  de lo que sobra en el origen. Un mismo origen no se reparte dos veces.
- **🔀 Trasladar N** abre el traslado de siempre (`openModalTrasladoLote`) con destino y
  cantidad ya puestos (`prepararTraslado`).
- La etiqueta **🏷️ entre laboratorios** sale cuando origen y destino son laboratorios distintos.

## Pestaña «🧪 Alícuotas por preparar» — `alicuotasBajoMinimo()` (`js/config.js`)

Formatos de uso (otra `unidad_lote`: goteros, turulos…) bajo su mínimo. Cuánto queda, cuánto
falta y de qué bote madre sale. **✂️ Preparar** (con `editarMaterial`) abre la subdivisión
sobre el bote madre, ya rellena con sitio, cantidad y unidad, y **sin mínimo ni óptimo**: los
del formato ya están en el bote existente, y si se repitieran se sumarían. Estuvo unas horas
como pestaña de Solicitudes; se mudó aquí el mismo día.

## Quién ve qué, y el cerrojo del servidor

Decisión de Paloma (2026-12-01): el profesorado tiende a coger material del laboratorio de
otra persona en vez de ir a la zona común.

- **Servidor** (`traslado` y `transferencia_masiva` —el «¿Qué te llevas?» de la etiqueta del
  armario— en `gestionar-material`): **Profesor y Alumno solo SACAN material
  de la zona común o de sus propios laboratorios** (`ubicacionAlAlcanceDeGrupo`, que lee
  `usuarios.ubicaciones_asignadas`). Dejarlo en otro laboratorio sí; llevárselo de uno ajeno,
  no (403 «pídeselo a Gestión»). Gestor y Administrador, sin límite. Espejo en la pantalla:
  `puedoSacarDe()` en `js/config.js`, que quita el 🔀 de los botes de laboratorios ajenos.
  **Cualquier sitio nuevo que ofrezca trasladar, que lo condicione a `puedoSacarDe()`.**
- **Ubicaciones (2026-12-03):** el profesorado tiene, como Gestión, «+ Añadir aquí» (recuento
  directo: lo contado sustituye al stock del sitio) y «📍 Mover» (corregir dónde está) en el
  **material** de la zona común y de sus laboratorios (`puedeCorregirStockUbi()` en
  `js/ubicaciones.js`). El servidor lo exige en `anadir_en_ubicacion` (el sitio) y
  `corregir_ubicacion` (el origen; el destino, cualquiera, porque es una corrección). Mover
  equipos y dar de alta material o equipos nuevos sigue siendo de Gestión: al profesorado le
  sale «📸 Inventariarlo», que lleva a Inventariar material con el sitio ya elegido.
- **Página:** la ven Profesor, Gestor y Administrador (no el alumnado). El profesorado solo
  ve traslados hacia **sus** laboratorios, y solo **desde la zona común o desde otro sitio del
  mismo laboratorio**. Los traslados de un laboratorio a otro solo los ve Gestión, que decide
  si se mueve. Las alícuotas, las de sus laboratorios (o de la zona común).
- **Panel principal:** avisos 🔀 (traslados) y 🧪 (alícuotas) para quien ve la página, con
  el mismo filtro. Badge en el menú con la suma de las dos listas.

La página es del módulo «Material fungible» (`MODULOS_APP` en `js/configuracion.js`): si se
apaga, desaparece con él.

## Ayuda

Tarea **REP-1** «Reponer material sin comprar: Reparto de stock» (`js/ayuda.js`), sección
«Reponer material» de los manuales de profesorado, gestión y administración. Sin guion de
laboratorio: la escribió Claude Code el 2026-12-01 a partir de estas decisiones. Capturas:
`node tools/capturas-ayuda/capturar.js REP-1`.
