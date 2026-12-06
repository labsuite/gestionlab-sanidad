# Arquitectura general y notas de diseño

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

## Notas de diseño importantes

- Los **protocolos de uso** NO generan alertas; se muestran solo al expandir la card del equipo.
- Las **temporadas** son las evaluaciones en que se usa cada equipo: las marca el profesorado responsable (o Admin/Gestor) en la ficha; las fechas de las evaluaciones, Admin/Gestor una vez por curso.
- El **lavador de microplacas** tiene operación específica: limpieza periódica con disolución agua+lejía.
- Equipos muy específicos de una especialidad → estacionales. Equipos de uso general → periódicos.
- El modelo de calidad se entrega una vez al año; la app debe poder generarlo por curso académico.
- Las **categorías de contenedor de residuos** son dinámicas: emergen de los valores únicos de `Contenedor_Tipo` en Tipos_Residuo.
