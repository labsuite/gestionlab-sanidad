# Actualizaciones con aprobación de la administración del centro (PFFP)

Decidido por Paloma el 2026-12-10. Es un **diseño pendiente de poner a punto**: todavía no hay
código. Completa la tarea «Actualizaciones funcionando» del plan del PFFP (apartado 3.3, para el
12/04) y responde a la pregunta 7 de la especificación de actualizaciones («¿las actualizaciones
son obligatorias?»): **no; las aprueba la administración de cada centro.**

## La idea

1. Cada centro tiene **su propia instalación** (su *fork* en GitHub, su web en GitHub Pages y su
   Supabase) y, dentro de la app, **una persona administradora** (rol `ADMIN`).
2. Lo que se cambia en el repositorio común llega a cada instalación como **una propuesta de
   versión nueva**, que **todavía no ve nadie** del centro.
3. La administradora la revisa en la app (qué trae, si toca la base de datos) y pulsa
   **«Aprobar»**.
4. Desde ese momento, **todas las personas que usan la app de ese centro la ven actualizada al
   abrirla**, sin hacer nada (ni recargar a mano ni «actualizar la app»).
5. Si no la aprueba, todo el centro sigue con la versión anterior. Puede aprobarla más tarde.

## Por qué así

- Un error en el repositorio común no llega solo a todos los centros: pasa antes por una persona
  de cada centro.
- Nadie del centro tiene que hacer nada más que esa persona. El resto del profesorado nunca ve
  avisos de «actualiza la app».
- Encaja con lo ya decidido: *fork* por centro, rama `estable` y «Sync fork» (plan, propuesta 1).
  La aprobación **es** el «Sync fork», pero hecho desde la app y por quien administra.

## Piezas que hay que diseñar

- **Pantalla «Actualizaciones»** (solo `ADMIN`; la especificación ya la describe con sus cuatro
  bloques: versión, base de datos, configuración del servidor, historial). Se le añade:
  - «Hay una versión nueva: la X.Y», con la nota de la actualización (qué trae, si toca la base).
  - Botón **«Aprobar y publicar en el centro»** y, si hace falta, «Ahora no».
- **Cómo sabe la app que hay versión nueva**: consulta la rama `estable` del repositorio común
  (público, sin claves ni telemetría: la consulta va del centro a GitHub, nunca a Paloma). Compara
  con la versión que tiene su *fork*.
- **Qué hace «Aprobar»**: una Edge Function (solo `ADMIN`, comprobado en el servidor) que pide a
  GitHub sincronizar el *fork* del centro con `estable` (API `merge-upstream`). Necesita un token
  de GitHub del centro, **solo con permiso sobre su propio repositorio**, guardado como secreto de
  la función (nunca en el navegador ni en el repositorio). Alternativa sin token: el botón abre la
  página del *fork* en GitHub y la administradora pulsa «Sync fork»; peor, porque hay que tener
  sesión en GitHub.
- **Migraciones**: si la versión trae cambios de la base, se aplican en el mismo paso, todo o
  nada (integración de GitHub con Supabase si la prueba sale bien; si no, la pantalla
  «Actualizaciones» con su función con permisos). **Nunca** pantalla nueva con base vieja.
- **Que todos la vean sin hacer nada**: GitHub Pages publica el *fork* en uno o dos minutos. La app
  ya carga siempre el código más nuevo al abrirse (`sw.js`: primero la red). Falta: que una
  pestaña que lleva horas abierta se entere y se recargue sola en un momento seguro (por ejemplo,
  al volver a la pestaña y sin ningún formulario a medias), en vez de enseñar un aviso.
- **Historial**: qué versión se aprobó, cuándo y quién (con `nombreCorto()`; nunca una cuenta de
  grupo puede aprobar).

## Por decidir antes de programarlo

1. ¿Puede haber más de una persona que apruebe en un centro? (continuidad si la administradora
   falta).
2. ¿Se puede saltar una versión o hay que aprobarlas en orden? (Con migraciones, en orden.)
3. ¿Se puede volver atrás desde la app? (Código sí, volviendo a la versión anterior; la base no,
   por eso las migraciones son solo de añadir.)
4. ¿Qué pasa si un centro lleva muchas versiones sin aprobar? (Aviso a su administradora, no a
   Paloma.)

## Ramas: `main` y `estable` (desde 2026-12-30)

Mientras no exista lo de arriba, una actualización llega a un taller cuando pulsa «Sync fork» en
su copia. «Sync fork» trae la rama **del mismo nombre** del repositorio común; por eso hay dos:

- **`main`**: la web del CMA (GitHub Pages sale de `main` por su propia configuración, no por ser
  la rama principal). Aquí se trabaja como siempre.
- **`estable`**: la **rama principal** del repositorio en GitHub. Es la que copian los talleres
  («Copy the `estable` branch only» al hacer el *fork*), la de su GitHub Pages y la rama de
  producción de su integración con Supabase. Lo que llega a ella llega a todos los talleres:
  pantalla, funciones y migraciones a la vez.

Cómo se publica una actualización:

1. Se trabaja en una rama y se prueba en una instalación de prueba (un taller de prueba con su
   propia copia, su Supabase vacío y la integración conectada a `estable`).
2. Con el visto bueno de Paloma, se llevan a `estable` **solo los commits de ese cambio**
   (`git cherry-pick -x`). **Nunca se fusiona `main` entera** (arrastraría lo que es solo del CMA)
   **ni se trabaja directamente en `estable`.**
3. Se sube la versión en Configuración (`docs/configuracion.md`, «Versión de la instalación»),
   para que cada taller compruebe tras «Sync fork» que le llegó todo.
4. Lo que es solo del CMA se queda en `main` y se apunta en `docs/solo-cma.md`; si una migración llega a `estable`,
   en la base real del CMA se aplica a mano, como siempre (`docs/base-de-datos.md`).
