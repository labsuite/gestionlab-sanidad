# Configuración del centro y de la instalación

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
