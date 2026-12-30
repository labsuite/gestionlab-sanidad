# Módulos propios de un taller (desde 2026-12-30)

Cada instalación puede **añadir** lo que quiera sin tocar el código común. Así sigue recibiendo
las actualizaciones con «Sync fork» sin conflictos. Código: `js/modulos-propios.js`.

## Qué se puede tocar en la copia de un taller

| Qué | Dónde |
|---|---|
| El módulo | `modulos-propios/<id>/` |
| Encenderlo | su archivo de `config/`: `modulosPropios: ['<id>'],` |
| Sus tablas | un archivo **nuevo**: `supabase/migrations/AAAAMMDDHHMMSS_local_<id>.sql` |

**Nada más.** Si hace falta cambiar cualquier otro archivo, no se hace: es una propuesta para el
repositorio común, o se apaga el módulo común y se escribe una versión propia.

## Cómo se hace

1. Copiar `docs/ejemplo-modulo-propio/modulo.js` a `modulos-propios/<id>/modulo.js`. El `id`,
   en minúsculas, números y guiones, es el nombre de la carpeta.
2. Si guarda datos, copiar `docs/ejemplo-modulo-propio/base.sql` a `supabase/migrations/` con la
   fecha y la hora de ese momento, y cambiar el nombre de la tabla y sus reglas.
3. Añadir el `id` a `modulosPropios` en el archivo de `config/`.

Aparece en el menú, en «Propios del taller», y en ⚙️ Configuración se apaga y se renombra como
los demás. Si un módulo falla al cargar, la app sigue y Configuración dice cuál y por qué.

## `TALLER`: lo único que usa un módulo propio

| Función | Para qué |
|---|---|
| `TALLER.registrar({ id, nombre, icono, que, roles, pintar })` | Dar de alta el módulo. `pintar(cont)` dibuja la pantalla dentro de `cont` cada vez que se entra |
| `TALLER.leer(tabla, { donde, orden, ascendente, limite })` | Filas de una tabla `local_` |
| `TALLER.anadir(tabla, fila)` · `.cambiar(tabla, id, cambios)` · `.borrar(tabla, id)` | Escribir en una tabla `local_` (con columna `id`) |
| `TALLER.datos.equipos()` · `.ubicaciones()` · `.material()` | Datos comunes, solo para leer |
| `TALLER.leerComun(tabla, opciones)` | Filas de una tabla común, solo para leer. Para réplicas (ver abajo) |
| `TALLER.rol()` | `'Alumno'`, `'Profesor'`, `'Gestor'` o `'Administrador'` |
| `TALLER.texto(x)` | Escapar un texto antes de meterlo en el HTML |
| `TALLER.fecha(d)` · `.aviso(mensaje, 'success' \| 'error')` · `.repintar(id)` | Fechas, avisos y volver a dibujar |

Y los estilos `card`, `card-header`, `card-title`, `btn`, `btn-primary`, `btn-secondary`,
`form-group`, `form-label`, `form-input` y `empty-state`. **Cualquier otra función o variable de
la app puede cambiar sin avisar**: no usarla.

⚠ **Para quien mantiene el código común:** a `TALLER` y a esos estilos se les añade, pero no se
les quita ni se les cambia nada. Romperían en silencio los módulos de los talleres.

## Réplica de un módulo común

Cuando un taller necesita un módulo común distinto y su propuesta no entra para todos:

1. **Mirar antes si llega con menos:** ocultar o renombrar campos, campos propios, o un módulo
   pequeño que complete el común. Los módulos del núcleo no se pueden apagar ni sustituir.
2. Apagar el módulo común en ⚙️ Configuración (solo se oculta: sus datos siguen ahí).
3. Escribir la versión propia en `modulos-propios/`, con otro nombre. Del código común se puede
   **copiar**, nunca llamar a sus funciones internas.
4. Los datos del módulo original se **leen** con `TALLER.datos` o, si no llega, con
   `TALLER.leerComun()`. **No se escribe en las tablas comunes ni se cambia su estructura**: lo
   nuevo va en tablas `local_`, con el identificador de la fila común en una columna.
5. Avisar a quien lo pide de lo que asume: esa versión ya no recibe las mejoras del módulo común, y
   hay que **comprobarla después de cada actualización**, porque las tablas comunes pueden cambiar.

## Reglas de seguridad

- **Sin `roles`, el alumnado no ve el módulo.** Abrírselo es una decisión.
- `roles` solo **oculta** la pantalla. Quien protege los datos son las **reglas de acceso de la
  tabla** (RLS). Toda tabla las lleva en el mismo archivo que la crea; a `anon`, nada.
- Las reglas van **por filas, no por columnas**: lo que el alumnado no deba ver (p. ej., notas del
  profesorado) va en **otra tabla**, con su propia regla.
- **Quién y cuándo los pone la base**, no el navegador, como en el ejemplo. Del profesorado, sin el
  último apellido; del alumnado, su cuenta de grupo. Ningún otro dato personal del alumnado.
- `TALLER.texto()` con todo lo que venga de la base o de un formulario.
- Nada de claves ni contraseñas en el módulo: el repositorio es público.
- Una Edge Function propia obligaría a tocar `supabase/config.toml`, que es común: no se hace.

## Las tablas propias y las actualizaciones

- El nombre de la tabla empieza por `local_`, y el del archivo lleva `_local_`: nunca coinciden con
  los del código común.
- Aunque una actualización traiga una migración con fecha **anterior** a la de una tabla propia,
  Supabase la aplica igual y lo deja en un aviso.
- ⚠ **Una migración aplicada no se borra ni se cambia nunca**, aunque se quite el módulo. Si falta
  su archivo, Supabase para la actualización siguiente. Para cambiar la tabla, otro archivo nuevo.
  ([Documentación de Supabase](https://supabase.com/docs/guides/deployment/branching/github-integration))
- ⚠ En «Sync fork», pulsar siempre **«Update branch»**, nunca **«Discard commits»**: borraría de la
  copia los módulos propios y su configuración.
