// ============================================================
// AYUDA — manual de uso por tareas de laboratorio, un manual por rol
// ============================================================
// Plan, catálogo de tareas y plantilla: «B. Laboratorio/Manual GestionLab/CLAUDE.md»
// (fuera del repo). Cada tarea se escribe UNA vez (AYUDA_TAREAS) con una versión por
// manual cuando cambia según el rol; cada manual (AYUDA_MANUALES) es la selección y el
// orden de las tareas de ese rol.
//
// - Cada rol ve solo su manual; Gestor y Administrador pueden abrir todos.
// - Botón «?» de la barra superior (abrirAyudaPantalla): tareas del manual de quien ha
//   entrado que pasan por la pantalla actual (campo `pantallas`, ids de showPage).
// - El contenido de laboratorio (Quién, Cuándo, Antes de empezar, Comprobación…) viene
//   del guion de cada tarea («guiones/<código>_*.md») y NO se reescribe aquí; los pasos y
//   las capturas los escribe Claude Code. Capturas en assets/ayuda/<código>/, generadas con
//   tools/capturas-ayuda/ (datos de ejemplo, sin nombres reales).
// - Marcado del texto: **negrita** y [[CÓDIGO|texto]] para enlazar otra tarea (si esa
//   tarea aún no está escrita, sale el texto sin enlace). Los códigos son internos: nunca
//   se enseñan.

const AYUDA_MANUALES = {
  Alumno: {
    titulo: 'Manual del alumnado',
    intro: 'Lo que hace tu grupo en GestionLab, contado como tareas de laboratorio. Entras con la cuenta del grupo, y lo que registras sale a nombre del grupo.',
    secciones: [
      { titulo: 'Al llegar', tareas: ['EMP-1', 'EMP-6'] },
      { titulo: 'Antes de usar un equipo', tareas: ['EQU-1', 'EQU-2', 'EQU-3', 'EQU-4'] },
      { titulo: 'Durante la práctica', tareas: ['USO-1', 'USO-2', 'MUE-1', 'MUE-2', 'STO-1', 'STO-2', 'STO-3'] },
      { titulo: 'Al recoger', tareas: ['RES-1', 'RES-2'] },
      { titulo: 'Cuando toca mantenimiento', tareas: ['MAN-1', 'MAN-2', 'MAN-10'] },
      { titulo: 'Si algo falla', tareas: ['INC-1', 'EMP-2', 'USO-3'] },
      { titulo: 'Cuando el profesorado os lo pida', tareas: ['INV-1', 'INV-2', 'INV-3'] },
    ],
  },
  // EMP-6, EMP-2, EQU-1 a EQU-4, USO-1, USO-2, MUE-1, MUE-2, STO-1, STO-3 y RES-1 son comunes a todos los roles (misma versión
  // en todos los manuales; STO-1 y STO-3 llevan además, solo en Gestor y Administrador, la
  // excepción del material común en la zona común). STO-2, RES-2, MAN-1/2, INC-1, USO-3 e
  // INV-1/2/3 de momento solo tienen la del alumnado. MAN-10 (Ⓥ), MAN-11 y MAN-12: verificación de
  // micropipetas (25/11/2026); MAN-11/12 solo en profesorado, gestión y administración.
  Profesor: { titulo: 'Manual del profesorado', intro: '', secciones: [{ titulo: 'Al llegar', tareas: ['EMP-6'] }, { titulo: 'Antes de usar un equipo', tareas: ['EQU-1', 'EQU-2', 'EQU-3', 'EQU-4'] }, { titulo: 'Durante la práctica', tareas: ['USO-1', 'USO-2', 'MUE-1', 'MUE-2', 'STO-1', 'STO-3'] }, { titulo: 'Al recoger', tareas: ['RES-1'] }, { titulo: 'Verificación de micropipetas', tareas: ['MAN-11', 'MAN-12', 'MAN-10'] }, { titulo: 'Si algo falla', tareas: ['EMP-2'] }] },
  Gestor: { titulo: 'Manual de gestión', intro: '', secciones: [{ titulo: 'Al llegar', tareas: ['EMP-6'] }, { titulo: 'Antes de usar un equipo', tareas: ['EQU-1', 'EQU-2', 'EQU-3', 'EQU-4'] }, { titulo: 'Durante la práctica', tareas: ['USO-1', 'USO-2', 'MUE-1', 'MUE-2', 'STO-1', 'STO-3'] }, { titulo: 'Al recoger', tareas: ['RES-1'] }, { titulo: 'Verificación de micropipetas', tareas: ['MAN-11', 'MAN-12', 'MAN-10'] }, { titulo: 'Si algo falla', tareas: ['EMP-2'] }] },
  Administrador: { titulo: 'Manual de administración', intro: '', secciones: [{ titulo: 'Al llegar', tareas: ['EMP-6'] }, { titulo: 'Antes de usar un equipo', tareas: ['EQU-1', 'EQU-2', 'EQU-3', 'EQU-4'] }, { titulo: 'Durante la práctica', tareas: ['USO-1', 'USO-2', 'MUE-1', 'MUE-2', 'STO-1', 'STO-3'] }, { titulo: 'Al recoger', tareas: ['RES-1'] }, { titulo: 'Verificación de micropipetas', tareas: ['MAN-11', 'MAN-12', 'MAN-10'] }, { titulo: 'Si algo falla', tareas: ['EMP-2'] }] },
};

const AYUDA_ORDEN_MANUALES = ['Alumno', 'Profesor', 'Gestor', 'Administrador'];

const _AYUDA_IMG = 'assets/ayuda/';

const AYUDA_TAREAS = {
  'MAN-2': {
    pantallas: ['equipos', 'mantenimiento'],
    versiones: {
      Alumno: {
        titulo: 'Hacer un mantenimiento y registrarlo paso a paso',
        quien: [
          'Tu grupo, con la cuenta del grupo. El registro sale a nombre del grupo: no hay que escribir nombres.',
          'El grupo puede hacer los mantenimientos internos que no lleven 🔒 «solo profesorado». Los que hace una empresa y los reservados al profesorado los registra un docente.',
          'Lo que finaliza el grupo no cuenta hasta que lo firma un docente: mientras, queda «⏳ Espera visto bueno».',
        ],
        cuando: [
          'Cuando el profesorado os encarga el mantenimiento de un equipo. Lo habitual: al inicio de una evaluación en que se usa el equipo (revisión anual de arranque; lectura de temperatura de estufas, incubadoras y baños) o al final de la última (revisión anual de cierre).',
          'En la app solo aparecen los mantenimientos que ya tocan; los de más adelante todavía no se ven.',
        ],
        antes: [
          '**El equipo delante** y el código de su etiqueta (por ejemplo, BAL-003).',
          '**Los pasos leídos enteros antes de tocar nada** («▸ Cómo»). Así se sabe qué material hace falta y cuánto tiempo lleva, y no se queda el equipo a medio revisar.',
          '**El protocolo del equipo abierto.** Muchos pasos citan un apartado entre paréntesis, por ejemplo «(6.2)»: está en el protocolo, en la tarjeta del equipo («📖 Protocolo de uso»). → [[EQU-2|Consultar cómo se usa un equipo]]',
          '**El material que piden los pasos**, reunido antes de empezar. Por ejemplo, el termómetro de referencia (TER-01 a TER-04) y el tacómetro (TAC-01), que están en la zona común (205-ZC), el almacén.',
          'Si no va a dar tiempo a terminar en la sesión, se puede guardar a medias y seguir otro día.',
        ],
        pasos: [
          {
            texto: '**Buscar el equipo y abrir su tarjeta.** Ir a «Equipos › Inventario» (en el móvil, abrir antes el menú con «☰»). Escribir el código de la etiqueta en «🔍 Buscar equipo...» y pulsar el equipo para desplegar su tarjeta. Es la entrada recomendada: en el laboratorio se está delante del equipo.',
            nota: 'Otra entrada: «Equipos › Mantenimiento», pestaña «Pendientes», botón «Registrar» de su fila ([[MAN-1|Ver qué mantenimientos tocan]]). En el móvil, esa tabla hay que desplazarla hacia la izquierda para llegar a «Registrar».',
            img: 'MAN-2/01-buscar-equipo.png',
            alt: 'Inventario de equipos con el código escrito en el buscador y la tarjeta del equipo señalada',
          },
          {
            texto: '**Abrir el mantenimiento que toca.** En la tarjeta, bajar hasta «Plan de mantenimiento». En la línea del mantenimiento, «▸ Cómo» enseña los pasos. Pulsar «Registrar», o «Continuar n/m» si estaba empezado.',
            img: 'MAN-2/02-plan-del-equipo.png',
            alt: 'Tarjeta del equipo con el plan de mantenimiento y el botón Registrar señalado',
          },
          {
            texto: '**Comprobar que es el equipo y el mantenimiento correctos**: arriba de la ventana «Ejecutar mantenimiento» están el código del equipo («Equipo»), la «Operación» y el periodo («Tipo»). Con equipos iguales (micropipetas, microscopios) es el error más fácil. Si no coincide, «Cancelar».',
            img: 'MAN-2/03-comprobar-equipo.png',
            alt: 'Ventana Ejecutar mantenimiento con los datos del equipo, la operación y el periodo señalados',
          },
          {
            texto: '**Si arriba sale un aviso de avería abierto, leerlo antes de seguir**:',
            lista: [
              '«No funciona / No se puede usar»: «Cancelar» y avisar al profesorado. El mantenimiento no se hace hasta que lo revise, aunque parezca que es justo lo que arreglaría el fallo: eso lo decide el profesorado.',
              '«Funciona, pero con limitaciones» o «Sí, funciona (pero hay algo que revisar)»: seguir con el mantenimiento. Si algo no cumple por lo mismo que dice el aviso, el mantenimiento sirve para confirmarlo.',
            ],
            img: 'MAN-2/03b-aviso-abierto.png',
            alt: 'Ventana Ejecutar mantenimiento con el recuadro rojo de un aviso abierto No funciona señalado',
          },
          {
            texto: '**Hacer cada paso en el equipo y marcarlo al terminarlo**, no antes ni todos al final: el registro tiene que decir lo que se hizo, y marcar de memoria al final acaba marcando pasos que no se hicieron. Los pasos que solo hay que hacer (limpiar, etiquetar, guardar) llevan casilla. Arriba a la derecha, el contador dice cuántos pasos van.',
          },
          {
            texto: '**En las comprobaciones** (revisar, comprobar, verificar, y los pasos que llevan «Criterio:» debajo), contestar lo que se ha encontrado: «✓ Correcto» o «⚠ Hay que actuar»; si llevan criterio, medir, comparar con el criterio y pulsar «✓ Cumple» o «✗ No cumple». Los pasos escritos como «Cambio de … si procede» o «Engrasar si procede» no mandan cambiar nada: piden mirar si hace falta («✓ No hacía falta» o «⚠ Hacía falta»). «No aplica», si ese paso no tiene sentido en este equipo (y explicarlo en Observaciones). Si el criterio lleva números, el paso trae 🧮 y pide lo que marca el equipo y lo que mide el instrumento de referencia: **anotar las dos lecturas completas, tal como salen (todos los decimales, sin redondear)**. En «Pantalla del equipo» va lo que marca la pantalla en ese momento (lo programado, solo si no tiene pantalla), y las dos lecturas se toman a la vez, con el equipo estable (el tiempo que diga el protocolo). La app hace la cuenta y decide sola si cumple; si no cumple, marca ella «✗ No cumple» y escribe las cifras en «¿Qué has visto?». Lo que no se mide con números aparece como «Comprueba tú: …»: mirarlo y pulsar «✓ Cumple» o «✗ No cumple». Si se pulsa el botón equivocado, pulsarlo otra vez lo desmarca.',
            img: 'MAN-2/04-comprobacion-con-calculadora.png',
            alt: 'Comprobación con calculadora: lectura del equipo y del termómetro de referencia, la app dice que cumple y se pulsa Cumple',
          },
          {
            texto: '**Si algo no está bien** («⚠» o «✗»), escribir «¿Qué has visto? *» y elegir en «¿Qué has hecho? *»: «🔧 Lo he corregido en el momento» (engrasar, limpiar, apretar: escribir qué), «🔩 He cambiado una pieza o ajustado el equipo» (elegir el tipo y escribir qué pieza; cuando el profesorado firme, queda también en el historial del equipo) o «🚨 Necesita reparación» (al finalizar se abre el aviso de avería). Ver también el bloque «Si una comprobación no cumple», más abajo.',
            img: 'MAN-2/05-no-cumple.png',
            alt: 'Comprobación marcada como No cumple, con lo que se ha visto escrito y «Necesita reparación» elegido en «¿Qué has hecho?»',
          },
          {
            texto: '**En las sustituciones programadas** (por ejemplo, «Sustitución de la tapa del rotor»): marcar la casilla al cambiar la pieza y escribir la pieza puesta (referencia o lote, si lo tiene). Cuando el profesorado firme, queda también en el historial del equipo.',
          },
          {
            texto: '**Marcar el resultado del mantenimiento**: «✓ Apto», «🔩 Apto tras intervención» (se ha cambiado una pieza o ajustado el equipo) o «✗ No apto» (necesita reparación). La app resalta con un borde discontinuo el que sale de los pasos, pero lo marca el grupo; si se marca otro, explicar por qué en Observaciones.',
            img: 'MAN-2/05b-resultado.png',
            alt: 'Bloque Resultado del mantenimiento con las opciones Apto, Apto tras intervención y No apto, esta última marcada',
          },
          {
            texto: '**Si hay que parar**: «💾 Guardar progreso». Otro día, en la tarjeta del equipo saldrá «Continuar n/m» con lo que ya estaba marcado. Lo puede continuar cualquier grupo: el progreso es del equipo, no del grupo.',
          },
          {
            texto: '**Escribir en «Observaciones»** el código del instrumento de referencia que se ha usado (por ejemplo, TER-02 o TAC-01), para saber qué comprobaciones revisar si un día ese instrumento resulta estar mal; y lo que no esté en los pasos, como un paso que no se pudo hacer y por qué, algo raro en el equipo o los valores medidos si el protocolo pide anotarlos. «Fecha de realización» ya trae la de hoy y «Realizado por» ya trae el nombre del grupo.',
            img: 'MAN-2/06-observaciones-y-finalizar.png',
            alt: 'Parte de abajo de la ventana: fecha, realizado por, observaciones, aviso de visto bueno y botón Finalizar señalado',
          },
          {
            texto: '**Pulsar «Finalizar».** Sin el resultado marcado no deja finalizar. Si queda un paso sin marcar, la app pide confirmación («Quedan … paso(s) sin marcar»): confirmar solo si ese paso no aplica a este equipo y está explicado en Observaciones. Al terminar sale «Registrado. Queda a la espera del visto bueno del profesorado.»',
          },
          {
            texto: '**Si en algún paso se eligió «🚨 Necesita reparación», se abre «Notificar aviso»** con la descripción ya rellenada. Elegir en «¿Se puede seguir usando el equipo?» si se puede seguir usando y pulsar «Enviar aviso». El aviso aparece en GestionLab al profesorado responsable del equipo y a quien abra el equipo; no se manda ningún correo.',
            nota: 'Si el equipo ya tenía un aviso abierto, se abre en cambio «Añadir al aviso abierto»: lo visto se añade a ese aviso («Añadir al aviso») y no se abre otro. Ahí se puede marcar que el equipo está peor que lo que decía el aviso, pero no mejor.',
            img: 'MAN-2/07-aviso-de-averia.png',
            alt: 'Ventana Notificar aviso con la descripción ya escrita y las opciones de si se puede seguir usando el equipo',
          },
        ],
        extras: [
          {
            titulo: 'Si una comprobación no cumple',
            numerada: true,
            items: [
              '**Antes de marcar «✗ No cumple», revisar cómo se ha hecho la comprobación**: lo que pida el protocolo (equipo nivelado o a temperatura, material de referencia correcto y limpio, lectura en las mismas unidades que el criterio). Si hay un error de procedimiento, corregirlo y repetir una vez. Si no lo hay, **no repetir hasta que salga bien ni cambiar las cifras para que la app diga «Cumple»**: un resultado que no cumple es un dato, y repetir o retocar hasta que cumpla lo esconde.',
              '**Completar «¿Qué has visto?»**. Si la app ha decidido con las cifras, ya las ha escrito ahí: añadir las condiciones (dónde estaba la sonda o la pesa, cuánto tiempo se dejó estabilizar, qué instrumento de referencia se usó). Si no, marcar «✗ No cumple» y escribir el valor medido, el criterio y las condiciones, con números, no «no va bien». Quien firma y quien repare el equipo trabajan con esos datos.',
              '**Seguir con los demás pasos, salvo que el fallo sea peligroso** (calor, presión, electricidad, piezas que giran) **o el protocolo diga parar**. En ese caso, dejar el equipo como indique el apartado 10 de su protocolo y llamar al profesorado antes de seguir.',
              '**Hacer lo que diga el apartado 10, «Resolución de problemas», del protocolo para ese fallo.** En muchos equipos incluye poner la etiqueta «NO USAR».',
              '**Cambiar una pieza solo si es sencilla y el protocolo dice cómo**: piezas de desgaste con repuesto en el laboratorio (una junta, una tapa, un filtro). Entonces cambiarla y elegir «🔩 He cambiado una pieza o ajustado el equipo», escribiendo qué pieza se ha puesto: al firmar el profesorado, queda en el historial del equipo. Cualquier otra cosa (abrir el equipo, ajustarlo, una pieza que no es de desgaste o de la que no hay repuesto) no la hace el grupo: elegir «🚨 Necesita reparación» y avisar al profesorado.',
              '**En el aviso de avería, elegir con criterio si se puede seguir usando**: si los resultados del equipo dejan de ser fiables (una balanza que pesa mal, una estufa fuera de temperatura), elegir «No funciona». Un equipo que mide mal no sirve aunque encienda. Si el equipo ya tenía un aviso abierto, lo visto se añade a ese aviso: no se abre otro por lo mismo.',
              '**Decírselo además en persona al profesorado.**',
            ],
          },
        ],
        comprobacion: [
          'El mantenimiento ya no aparece en «Pendientes», y en la tarjeta del equipo la línea pone «⏳ Espera visto bueno».',
          'Cuando un docente lo firma, pasa a «✓» con la fecha. Desde entonces cuenta como hecho y entra en el documento de Calidad.',
          'Si un docente lo devuelve, vuelve a salir «Continuar»; al abrirlo se ve «↩ Devuelto por …» con lo que hay que corregir. Corregirlo y finalizar otra vez.',
        ],
        comprobacionImg: { img: 'MAN-2/08-espera-visto-bueno.png', alt: 'Tarjeta del equipo con el mantenimiento en «Espera visto bueno»' },
        problemas: [
          ['No sale «Registrar», solo «Pendiente»', 'ese mantenimiento lo hace el profesorado (🔒 solo profesorado) o una empresa.'],
          ['El mantenimiento no está en la lista, o la tarjeta del equipo no enseña su plan de mantenimiento', 'puede que todavía no toque (solo salen los que ya han vencido), que otro grupo ya lo haya finalizado (está esperando el visto bueno), que el profesorado lo haya marcado como «no aplica» o lo haya aplazado, o que el equipo no esté en uno de vuestros laboratorios ni en la zona común, el almacén (sus mantenimientos los hace otro grupo o el profesorado).'],
          ['Estaba empezado', '«Continuar n/m» y seguir desde donde se dejó.'],
          ['Se ha marcado un paso por error', 'desmarcarlo antes de finalizar. Si ya está finalizado, decírselo al profesorado, que puede devolverlo para corregirlo.'],
          ['Un paso no se puede hacer (falta material, el equipo no tiene esa pieza)', 'si el equipo no tiene esa pieza, «No aplica» (en las comprobaciones) y explicarlo en Observaciones. Si falta material, no marcarlo, guardar el progreso, avisar al profesorado y terminar otro día.'],
          ['Al guardar sale «Tu sesión ha caducado»', 'volver a entrar con la misma cuenta del grupo. La ventana reaparece con lo marcado: pulsar otra vez el botón (→ [[EMP-2|La app te pide volver a entrar (sesión caducada)]]).'],
          ['En el móvil, «Registrar» queda fuera de la pantalla en «Pendientes»', 'desplazar la tabla hacia la izquierda, o entrar por la tarjeta del equipo.'],
        ],
        relacionado: [
          ['Antes', [['EQU-1', 'Encontrar un equipo'], ['MAN-1', 'Ver qué mantenimientos tocan'], ['EQU-2', 'Consultar cómo se usa un equipo']]],
          ['Después', [['INC-1', 'Avisar de una avería']]],
          ['Si falla la app', [['EMP-2', 'La app te pide volver a entrar (sesión caducada)']]],
        ],
      },
    },
  },

  // ── EMP-1 · versión alumnado (guion «EMP-1_entrar-y-que-puede-hacer.md», 23/11/2026) ──
  // Listas de «Qué puede hacer tu grupo» y del visto bueno contrastadas con lo que acepta el
  // servidor para una cuenta de grupo el 23/11/2026 (cambios respecto al guion: mantenimiento
  // y recuento acotados a sus laboratorios y la zona común; ubicaciones con doble
  // verificación; residuos sin «registrar igualmente»).
  'EMP-1': {
    pantallas: ['dashboard', 'perfil'],
    versiones: {
      Alumno: {
        titulo: 'Entrar en GestionLab y saber qué puede hacer tu grupo',
        quien: [
          'Tu grupo, con la cuenta del grupo (por ejemplo, «1º CS LCB»). La cuenta es de toda la clase: no hay cuentas personales del alumnado.',
          'La misma cuenta puede estar abierta a la vez en varios móviles y ordenadores.',
        ],
        cuando: [
          'La primera vez que vais a usar GestionLab en el curso, cuando el profesorado os da la cuenta y la contraseña del grupo.',
          'Después, en cada dispositivo la sesión se queda abierta y no hay que volver a escribir la contraseña. En los ordenadores del laboratorio que se comparten, se entra al empezar la práctica y se sale al terminarla (paso 5).',
        ],
        antes: [
          'El email de la cuenta del grupo y su contraseña, que os da el profesorado en clase. No es la contraseña de la Xunta: GestionLab tiene las suyas.',
        ],
        pasos: [
          {
            texto: '**Abrir GestionLab.** En el móvil, mejor instalada como app (→ [[EMP-6|Usar GestionLab en el móvil]]). En un ordenador, en el navegador: labsuite.github.io/gestionlab-sanidad.',
          },
          {
            texto: '**Escribir el email y la contraseña del grupo** en «Email» y «Contraseña» y pulsar «Iniciar sesión». Se abre el «Panel principal».',
            img: 'EMP-1/01-pantalla-de-entrada.png',
            alt: 'Pantalla de entrada con el email y la contraseña escritos y el botón Iniciar sesión señalado',
          },
          {
            texto: '**Qué se ve al entrar.** El «Panel principal» del grupo enseña lo que le atañe: sus mantenimientos pendientes y los equipos de sus laboratorios y de la zona común (el almacén, 205-ZC) que no se pueden usar o tienen un aviso de avería abierto. Arriba, dos cifras: «Preventivos pendientes» (los mantenimientos que tu grupo puede hacer ahora) y «Equipos con aviso o sin poder usarse». Debajo, el botón «Registrar consumo de material» («¿Has abierto un envase? Apúntalo ahora»), la lista de esos equipos (al pulsar uno se abre su tarjeta en el Inventario) y la de mantenimientos pendientes.',
            img: 'EMP-1/02-panel-principal.png',
            alt: 'Panel principal de una cuenta de grupo con sus dos cifras señaladas, la lista de equipos con aviso o sin poder usarse y la de mantenimientos pendientes',
          },
          {
            texto: '**Las secciones del grupo están en el menú** (en el móvil, se abre con «☰», arriba a la izquierda): «Panel principal»; «Equipos» (Inventario y Mantenimiento); «Material fungible» (Inventario); «Uso del laboratorio» (Reservas, Registros de uso y Muestras congeladas); «Residuos» (Guía de residuos y Contenedores); «Catálogo» (Ubicaciones); y «Mi cuenta» («Mi perfil» y «Ayuda»).',
            img: 'EMP-1/03-menu.png',
            alt: 'Menú lateral abierto en el móvil con las secciones de una cuenta de grupo',
          },
          {
            texto: '**Comprobar con qué cuenta se ha entrado** antes de registrar nada: al pie del menú salen el nombre del grupo y «Alumno» (también en «Mi cuenta › Mi perfil»). En un ordenador compartido puede seguir abierta la sesión del grupo anterior, y todo lo que se registre saldría a su nombre.',
            nota: 'En el móvil, el pie del menú queda debajo de «Ayuda»: hay que bajar hasta el final del menú.',
            imgs: [
              { img: 'EMP-1/04-pie-del-menu.png', alt: 'Pie del menú con el nombre del grupo, el rol Alumno y el botón de cerrar sesión', pie: 'Pie del menú: nombre del grupo, «Alumno» y «↩» para cerrar la sesión.' },
              { img: 'EMP-1/05-mi-perfil.png', alt: 'Mi perfil con el nombre del grupo, su email y el rol Alumno', pie: '«Mi perfil»: los datos de la cuenta con la que se ha entrado.' },
            ],
          },
          {
            texto: '**Al terminar la práctica en un ordenador compartido del laboratorio, cerrar la sesión**, para que el siguiente grupo no registre a vuestro nombre: botón «↩» al pie del menú, junto al nombre del grupo, y aceptar «¿Cerrar sesión en este dispositivo?». Solo se cierra en ese dispositivo: el resto de la clase sigue dentro. En el móvil propio, en cambio, dejarla abierta: las etiquetas NFC/QR solo registran con la sesión iniciada (→ [[EMP-6|Usar GestionLab en el móvil]]).',
            nota: 'En una tableta en horizontal el menú se queda estrecho, solo con iconos, y el «↩» no se ve: girar la tableta en vertical y abrir el menú con «☰».',
          },
        ],
        extras: [
          {
            titulo: 'Qué puede hacer tu grupo',
            intro: 'Cada punto enlaza a su tarea del manual.',
            items: [
              '**Equipos**: [[EQU-1|encontrarlos]], [[EQU-2|consultar su protocolo y su manual]], [[EQU-3|saber si se pueden usar]], [[EQU-4|reservarlos y empezar y terminar el uso de la reserva]].',
              '**Registros de uso**: [[USO-1|apuntar el trabajo en la cabina de bioseguridad y en la vitrina de gases]], y [[USO-2|cada ciclo de autoclave]].',
              '**Muestras congeladas**: [[MUE-1|encontrarlas]] y [[MUE-2|usarlas]] (sacar una bolita, gastar un tubo o tomar volumen). Un uso apuntado por error se puede deshacer durante 15 minutos; pasado ese tiempo, lo corrige el profesorado.',
              '**Material**: [[STO-1|encontrarlo]], [[STO-3|llevarlo del almacén (la zona común, 205-ZC) al laboratorio donde trabajáis]], y [[STO-2|apuntar el gasto en el momento de abrir un envase nuevo]] en vuestros laboratorios.',
              '**Residuos**: [[RES-1|consultar la Guía de residuos]] y [[RES-2|apuntar lo que se echa en cada contenedor]].',
              '**Mantenimiento**: [[MAN-2|hacer los mantenimientos internos]] que no están reservados al profesorado, de los equipos de vuestros laboratorios y de la zona común (el almacén).',
              '**Averías**: [[INC-1|avisar de que un equipo falla]].',
              '**Inventario**, cuando lo pide el profesorado: [[INV-1|ubicar equipos]], [[INV-2|contar el stock de un sitio]] de vuestros laboratorios o del almacén de la zona común (si el grupo tiene permiso) e [[INV-3|inventariar material que no está en la app]].',
            ],
          },
          {
            titulo: 'Qué necesita el visto bueno del profesorado',
            items: [
              'Los mantenimientos que finaliza el grupo.',
              'En el inventario: las ubicaciones de equipos que propone el grupo (salvo que otro grupo haya propuesto exactamente la misma: entonces se aplica sin esperar), los recuentos de stock y el material nuevo inventariado.',
              'Las reservas, solo si coinciden con otra: entonces las decide Gestión.',
            ],
            nota: 'Hasta que llega el visto bueno, lo registrado no cuenta como hecho, pero tampoco hay que repetirlo.',
          },
          {
            titulo: 'Lo que no hace el grupo (y a quién pedirlo)',
            items: [
              'Guardar muestras nuevas en el congelador, descartar tubos o cajas, cerrar un contenedor lleno, pedir material o compras: al profesorado.',
              'Apuntar en un contenedor un residuo que la app no admite. Si la app dice que no va ahí, no se tira: preguntar al profesorado.',
              'Si se ha olvidado o ha cambiado la contraseña del grupo: la da el profesorado. No hay botón «He olvidado la contraseña».',
            ],
          },
          {
            titulo: 'Normas de la cuenta del grupo',
            items: [
              '**La contraseña es solo para la clase.** No se le da a nadie de fuera del grupo. Si creéis que la sabe alguien que no debe, decídselo al profesorado, que la cambia.',
              '**Lo que registráis sale a nombre del grupo, no de una persona, y está hecho así a propósito.** No escribáis nombres de personas en observaciones, notas ni descripciones.',
              '**Registrad solo lo que se ha hecho de verdad.** El registro es la prueba de que se hizo, y lo que firma el profesorado se apoya en él.',
            ],
          },
        ],
        comprobacion: [
          'Se ve el Panel principal, y al pie del menú salen el nombre de vuestro grupo y «Alumno».',
        ],
        problemas: [
          ['«Email o contraseña incorrectos»', 'revisar mayúsculas y espacios. Si sigue, pedir la contraseña al profesorado (puede haber cambiado al empezar el curso).'],
          ['«🔒 Acceso no autorizado»', 'la cuenta no está dada de alta en GestionLab. Avisar al profesorado.'],
          ['Al pie del menú sale otro grupo', 'cerrar la sesión y entrar con la vuestra.'],
          ['La app vuelve sola a la pantalla de entrada, o sale «Tu sesión ha caducado»', 'volver a entrar con la misma cuenta (→ [[EMP-2|La app te pide volver a entrar (sesión caducada)]]).'],
          ['No aparece una sección que esperabais', 'el grupo no la tiene; mirar «Qué puede hacer tu grupo» y «Lo que no hace el grupo».'],
        ],
        relacionado: [
          ['Después', [['EMP-6', 'Usar GestionLab en el móvil'], ['EQU-1', 'Encontrar un equipo']]],
          ['Si falla la app', [['EMP-2', 'La app te pide volver a entrar (sesión caducada)']]],
        ],
      },
    },
  },

  // ── EMP-6 · común a todos los roles (guion «EMP-6_movil-y-etiquetas.md», 23/11/2026) ──
  'EMP-6': {
    pantallas: ['registros-uso', 'congelados', 'material', 'residuos-contenedores', 'perfil'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena justo debajo
  },

  // ── EMP-2 · común a todos los roles (guion «EMP-2_sesion-caducada.md», 23/11/2026) ──
  'EMP-2': {
    pantallas: ['dashboard', 'perfil'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena justo debajo
  },

  // ── STO-1 · común (guion «STO-1_encontrar-material.md», 23/11/2026) ──
  'STO-1': {
    pantallas: ['material'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },

  // ── STO-2 · versión alumnado (guion «STO-2_apuntar-gasto.md», normas de Paloma del 23/11/2026) ──
  'STO-2': {
    pantallas: ['dashboard', 'material'],
    versiones: {
      Alumno: {
        titulo: 'Apuntar el gasto al abrir un envase nuevo',
        quien: [
          'Tu grupo, con la cuenta del grupo. El gasto queda a nombre del grupo.',
          'Solo de los botes de vuestros laboratorios. **La zona común (205-ZC) es un almacén**: lo que hay allí no se gasta allí, se lleva al laboratorio donde se trabaja (→ [[STO-3|Llevar material de un sitio a otro]]), y desde la zona común no se apunta gasto.',
        ],
        cuando: [
          '**En el momento de abrir un envase que estaba sin abrir** (un bote, una bolsa, una caja). No al final de la práctica: si se deja para luego, se olvida.',
        ],
        extrasAntes: [
          {
            titulo: 'Qué se apunta',
            items: [
              '**El envase que se abre, entero.** No se apuntan fracciones (mililitros, gramos, puntas sueltas): lo que se va usando de un envase abierto no se apunta. El siguiente gasto se apunta cuando se abra el siguiente envase.',
              '**Si el material se cuenta por unidades** (por ejemplo, tubos o placas que vienen en caja), al abrir la caja se apuntan todas las unidades que traía: la app las pide como «Unidades del envase abierto».',
              '**El material reutilizable no se gasta** (vidrio, gradillas, objetos: los que llevan «♻️ Reutilizable»). No se apunta gasto. Si se rompe o se pierde, avisar al profesorado.',
            ],
          },
        ],
        antes: [
          'El envase nuevo en el laboratorio. Si estaba en el almacén, primero se traslada al laboratorio (→ [[STO-3|Llevar material de un sitio a otro]]).',
        ],
        pasos: [
          {
            texto: '**Al abrir el envase, abrir el registro de consumo.** En el «Panel principal», botón «📦 Registrar consumo de material» («¿Has abierto un envase? Apúntalo ahora»). O en «Material fungible › Inventario»: desplegar el material y pulsar «📦» en la línea del bote que se ha abierto; así el material y el bote ya van elegidos.',
          },
          {
            texto: '**Elegir el material y el bote del que se ha cogido**, es decir, el sitio del laboratorio donde estaba: escribir el nombre en «Material» y elegirlo de la lista. Si el material está en más de un sitio de vuestros laboratorios, sale «¿De dónde has cogido el envase?»: elegir ese sitio. El stock se lleva por sitio: si se elige otro bote, un sitio queda con más de lo que hay y otro con menos. Si solo está en un sitio, la app lo elige sola.',
            img: 'STO-2/01-registro-de-consumo.png',
            alt: 'Registrar consumo con el material elegido, el sitio de donde se ha cogido el envase y 1 envase abierto señalados',
          },
          {
            texto: '**La cantidad**: en «Envases abiertos», los envases que se han abierto (viene con 1 puesto). Si el material se cuenta por unidades, el campo se llama «Unidades del envase abierto»: todas las que traía.',
          },
          {
            texto: '**En «Motivo», la práctica.** Sin nombres de personas.',
          },
          {
            texto: '**Pulsar «Registrar consumo».** Sale «Gasto apuntado» con el stock que queda del material.',
          },
        ],
        comprobacion: [
          'El stock de ese bote ha bajado en los envases abiertos, y en el historial del material aparece el gasto a nombre del grupo (en «Material fungible › Inventario», desplegar el material y pulsar «ver historial»: la línea «📦 Salida» con la cantidad, el motivo y el nombre del grupo).',
        ],
        comprobacionImg: { img: 'STO-2/02-historial.png', alt: 'Historial del material con el gasto del grupo señalado: Salida, 1, Práctica de PCR y el nombre del grupo' },
        problemas: [
          ['«Este material solo está en el almacén (zona común)»', 'el envase está en el almacén: trasladarlo antes a vuestro laboratorio (→ [[STO-3|Llevar material de un sitio a otro]]) y apuntarlo allí al abrirlo.'],
          ['«Este material no está disponible en tus ubicaciones asignadas»', 'ese envase es de otro laboratorio. Avisar al profesorado.'],
          ['Se ha apuntado mal (cantidad, material o bote)', 'avisar al profesorado para que lo corrija.'],
          ['El stock de la app no llega (el bote nunca baja de cero)', 'apuntarlo igualmente y avisar al profesorado. El stock no cuadraba.'],
          ['Era el último envase', 'avisar al profesorado, que es quien lo pide.'],
        ],
        relacionado: [
          ['Antes', [['STO-3', 'Llevar material de un sitio a otro'], ['STO-1', 'Encontrar un material']]],
          ['Cuando lo pide el profesorado', [['INV-2', 'Contar el stock de un sitio']]],
        ],
      },
    },
  },

  // ── STO-3 · común (guion «STO-3_llevar-material.md», 23/11/2026) ──
  'STO-3': {
    pantallas: ['material'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },

  // ── RES-1 · común (guion «RES-1_a-que-contenedor.md», 25/11/2026) ──
  // Los vídeos de residuos (VIDEOS_RESIDUOS en js/residuos.js) se enlazan desde el paso 1.
  'RES-1': {
    pantallas: ['residuos-guia'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },

  // ── RES-2 · versión alumnado (guion «RES-2_echar-residuo.md», 25/11/2026) ──
  // Sin «La IA se equivoca — registrar igualmente» ni «Registrar sin comprobar» para el
  // grupo (decisiones de Paloma del 23 y el 25/11/2026; lo impone también gestionar-residuo).
  'RES-2': {
    pantallas: ['residuos-contenedores'],
    versiones: {
      Alumno: {
        titulo: 'Echar un residuo en un contenedor y apuntarlo',
        quien: ['Tu grupo, con la cuenta del grupo. Lo apuntado queda a nombre del grupo.'],
        cuando: [
          'Cada vez que se echa algo en un contenedor de residuos del laboratorio (bidones, garrafas, contenedores de punzantes, de biológicos, bolsas…).',
          'Lo que según la guía va a la basura normal o al fregadero no tiene contenedor y no se apunta.',
        ],
        antes: [
          '**Saber a qué contenedor va**, por la guía (→ [[RES-1|Saber a qué contenedor va un residuo]]).',
          'El residuo preparado como diga la guía para ese contenedor (cerrado, en bolsa, etc.).',
          'Los guantes y gafas que pida el residuo.',
        ],
        pasos: [
          {
            texto: '**Ir al contenedor y comprobar que es el que dice la guía**: su categoría en la etiqueta del contenedor y en la app. En «Residuos › Contenedores» (en el móvil, menú «☰»), cada tarjeta dice la categoría, el laboratorio, el sitio y el formato.',
          },
          {
            texto: '**Mirar su nivel**, en el contenedor y en su tarjeta («Vacío», «25%», «50%», «75%», «Lleno»). Si está lleno, o se llenaría por encima de su marca, no se echa: ni apretar ni empujar. Avisar al profesorado, que es quien lo cierra y pone otro.',
            img: 'RES-2/01-contenedor.png',
            alt: 'Tarjeta de un contenedor de residuos con su categoría, laboratorio, sitio y nivel',
          },
          {
            texto: '**Apuntarlo antes de echarlo**: leer la etiqueta NFC/QR del contenedor (→ [[EMP-6|Usar GestionLab en el móvil: etiquetas]]) o pulsar «+ Añadir residuo» en su tarjeta. Se abre «Añadir residuo»:',
            lista: [
              '«Residuo que vas a echar»: escribirlo y elegirlo de la lista. Si no está en la lista, describirlo en «…o descríbelo (si no está en la lista)» con todos sus datos (qué lleva, de qué práctica sale).',
              '«Nivel en que quedará el contenedor al echarlo»: mirándolo de verdad.',
              '«Observaciones»: la práctica y la cantidad. Sin nombres de personas.',
            ],
            nota: 'Por qué **antes** de echarlo: la comprobación de la app sirve para no echar algo que no va ahí. Si se echa primero, ya no tiene arreglo.',
            img: 'RES-2/02-anadir-residuo.png',
            alt: 'Ventana Añadir residuo con un residuo de la lista elegido, el nivel en que quedará y las observaciones',
          },
          {
            texto: '**Pulsar «Registrar».** La app comprueba si se puede echar ahí: si es de otro contenedor, si reacciona con lo que ya hay dentro, y lo revisa con IA. Si lo admite, sale «Registrado: ya puedes echarlo en el contenedor».',
          },
          {
            texto: '**Si la app lo admite, echarlo. Si lo bloquea o la IA no lo recomienda, no se echa**: pulsar «Entendido, no lo tiro» si sale, dejar el residuo cerrado y rotulado, y preguntar al profesorado. La app dice a qué contenedor debería ir: comprobarlo en la guía.',
            imgs: [
              { img: 'RES-2/03-bloqueo.png', alt: 'Mensaje rojo No se puede añadir: el contenedor tiene algo ácido y la lejía con un ácido desprende cloro', pie: 'Bloqueo: «No se puede añadir…». No se salta nunca.' },
              { img: 'RES-2/04-ia-no-lo-recomienda.png', alt: 'Recuadro La IA no recomienda tirarlo en este contenedor, con el contenedor adecuado y el botón Entendido, no lo tiro', pie: '«⛔ La IA no recomienda tirarlo en este contenedor»: «Entendido, no lo tiro».' },
            ],
          },
          {
            texto: '**Dejar el contenedor como diga su aviso de seguridad** (el recuadro amarillo de su tarjeta). Garrafas y bidones, con su tapón puesto. **Los contenedores con tapa de cierre definitivo (como el azul y el negro) no se cierran: la tapa se apoya, sin hacer presión.** Una vez cerrada, no se vuelve a abrir nunca (ni siquiera la empresa de residuos) y el contenedor queda inservible. El cierre definitivo lo hace el profesorado cuando está lleno.',
          },
        ],
        comprobacion: [
          'El residuo está en el contenedor, el contenedor queda como dice su aviso (tapón puesto, o tapa apoyada sin cerrar si es de cierre definitivo), y en su tarjeta aparece la adición a nombre del grupo («Historial de adiciones») con el nivel actualizado.',
        ],
        comprobacionImg: { img: 'RES-2/05-adicion-registrada.png', alt: 'Tarjeta del contenedor con el nivel actualizado, el historial de adiciones y el mensaje Registrado: ya puedes echarlo' },
        problemas: [
          ['La app lo bloquea porque va a otro contenedor, o porque reacciona con lo que ya hay dentro («No se puede añadir…»)', 'no echarlo. Estos bloqueos no se saltan nunca. Volver a la guía (→ [[RES-1|Saber a qué contenedor va un residuo]]).'],
          ['«⛔ La IA no recomienda tirarlo en este contenedor»', 'no echarlo. Preguntar al profesorado: si la IA se equivoca, es el profesorado quien lo registra.'],
          ['«No se ha podido comprobar con la IA en este momento» (con un residuo descrito con palabras propias)', 'el grupo no puede registrarlo sin comprobar. No echarlo: volver a intentarlo más tarde o preguntar al profesorado. Si el residuo está en la lista, elegirlo de la lista: así la app lo comprueba con sus reglas aunque la IA no responda.'],
          ['«No se encontró un contenedor activo…» al leer la etiqueta', 'el contenedor se ha cerrado y no se ha puesto el de recambio. No dejar el residuo encima: guardarlo cerrado y rotulado y avisar al profesorado.'],
          ['Se ha echado algo donde no iba', 'no intentar sacarlo. Avisar al profesorado en ese momento, diciendo qué y cuánto.'],
          ['El contenedor está lleno', 'avisar al profesorado. No dejar residuos en el suelo ni al lado.'],
          ['Se ha cerrado del todo, sin querer, la tapa de un contenedor de cierre definitivo', 'no intentar abrirla. Avisar al profesorado: ese contenedor ya no admite más residuos.'],
        ],
        relacionado: [
          ['Antes', [['RES-1', 'Saber a qué contenedor va un residuo'], ['EMP-6', 'Usar GestionLab en el móvil: etiquetas de contenedor']]],
        ],
      },
    },
  },

  // ── MAN-1 · versión alumnado (guion «MAN-1_que-mantenimientos-tocan.md», 25/11/2026) ──
  'MAN-1': {
    pantallas: ['dashboard', 'mantenimiento'],
    versiones: {
      Alumno: {
        titulo: 'Ver qué mantenimientos tocan en tu laboratorio',
        quien: [
          'Tu grupo, con la cuenta del grupo. Solo salen los mantenimientos que puede hacer el grupo: los internos que no están reservados al profesorado, de los equipos de vuestros laboratorios y de la zona común.',
        ],
        cuando: [
          '**Al inicio de cada evaluación**: es cuando salen los mantenimientos nuevos (las revisiones anuales de arranque de los equipos que se usan en esa evaluación y las lecturas de temperatura de estufas, incubadoras y baños).',
          '**Al final de la última evaluación en que se usa un equipo**: salen sus revisiones de cierre.',
          'Cuando el profesorado reparte los mantenimientos entre los grupos.',
        ],
        antes: ['Nada: entrar con la cuenta del grupo.'],
        pasos: [
          {
            texto: '**El «Panel principal» dice cuántos mantenimientos pendientes tiene el grupo**: la cifra «Preventivos pendientes» y, más abajo, la tarjeta «Mantenimientos pendientes» con el equipo, la operación y el periodo.',
            img: 'MAN-1/01-panel-principal.png',
            alt: 'Panel principal con la cifra Preventivos pendientes señalada y la tarjeta Mantenimientos pendientes',
          },
          {
            texto: '**La lista de pendientes enseña cuáles son**: «Equipos › Mantenimiento» (en el móvil, menú «☰»), pestaña «Pendientes». Cada fila es un mantenimiento: equipo, tipo, periodicidad, periodo y operación. Se puede filtrar por laboratorio («Todos los labs») y por periodo («Todos los períodos»), o buscar un equipo por su código.',
            img: 'MAN-1/02-lista-de-pendientes.png',
            alt: 'Mantenimientos pendientes con el buscador y los filtros de laboratorio y periodo señalados',
          },
          {
            texto: '**Leer qué lleva cada uno antes de que os lo encarguen**: «▸ Cómo» despliega sus pasos debajo de la fila. Así se sabe qué material y cuánto tiempo hace falta.',
          },
          {
            texto: '**Fijarse en las marcas de cada fila**:',
            lista: [
              '«▶ En curso n/m»: alguien lo empezó y lo dejó a medias (lleva n pasos de m). Se continúa («Continuar n/m»), no se empieza otro igual.',
              '«📅 Aplazado (previsto …)»: el profesorado lo ha movido a otra fecha.',
            ],
            img: 'MAN-1/03-en-curso-y-como.png',
            alt: 'Fila de un mantenimiento con la marca En curso 1/3 señalada y sus pasos desplegados con Cómo',
          },
          {
            texto: '**El grupo hace los que le encarga el profesorado**, no los que elija por su cuenta: el profesorado reparte para que no coincidan dos grupos en el mismo equipo y para que cada uno tenga el material y el tiempo.',
          },
          {
            texto: 'Para hacerlo, «Registrar» (o «Continuar») en su fila: → [[MAN-2|Hacer un mantenimiento y registrarlo paso a paso]].',
          },
        ],
        comprobacion: ['Se sabe qué mantenimientos tiene el grupo, cuáles están empezados y qué necesita cada uno.'],
        problemas: [
          ['Un mantenimiento que esperabais no sale', 'puede que todavía no toque (solo salen los que ya han vencido), que lo haya finalizado otro grupo (espera el visto bueno), que el profesorado lo haya marcado «no aplica» o lo haya aplazado, que sea solo del profesorado o de una empresa, o que el equipo no esté en vuestros laboratorios ni en la zona común.'],
          ['En el móvil, la tabla no cabe', 'desplazarla de lado para llegar a «▸ Cómo» y «Registrar», o entrar por la tarjeta del equipo (→ [[MAN-2|Hacer un mantenimiento y registrarlo]]).'],
        ],
        relacionado: [
          ['Después', [['MAN-2', 'Hacer un mantenimiento y registrarlo']]],
          ['Antes', [['EQU-1', 'Encontrar un equipo']]],
        ],
      },
    },
  },

  // ── INC-1 · versión alumnado (guion «INC-1_avisar-averia.md», 25/11/2026) ──
  // El 🚨 sobre un equipo con un aviso abierto añade a ese aviso (abrirAvisoAlumno, 25/11/2026).
  'INC-1': {
    pantallas: ['equipos', 'dashboard'],
    versiones: {
      Alumno: {
        titulo: 'Avisar de una avería',
        quien: ['Tu grupo, con la cuenta del grupo. El aviso sale a nombre del grupo.'],
        cuando: [
          'Cuando un equipo falla, da un mensaje de error, hace algo raro (ruido, olor, calentamiento, fuga), mide mal o le falta o se ha roto una pieza.',
          'Cuando una comprobación de un mantenimiento no cumple: entonces el aviso se abre solo al finalizar (→ [[MAN-2|Hacer un mantenimiento y registrarlo]]).',
        ],
        antes: [
          '**Primero, la seguridad. Si hay peligro** (humo, olor a quemado, chispas, calor anormal, fuga de líquido o de gas, cristal roto, una pieza que gira descontrolada): parar el equipo, apagarlo y desenchufarlo si se puede hacer sin riesgo, apartarse y **avisar en ese momento, en persona, al profesorado presente**. La app va después.',
          '**Mirar el apartado 10, «Resolución de problemas», del protocolo del equipo** (→ [[EQU-2|Consultar cómo se usa un equipo]]). Si el fallo es de uso (una tapa mal cerrada, un ajuste mal puesto) y el protocolo dice cómo resolverlo sin herramientas, resolverlo. Nunca abrir el equipo, cambiar fusibles ni tocar la parte eléctrica: eso es del profesorado o del servicio técnico.',
          '**Si el protocolo lo indica, poner la etiqueta «NO USAR»** en el equipo.',
        ],
        pasos: [
          {
            texto: '**Buscar el equipo** en «Equipos › Inventario» (→ [[EQU-1|Encontrar un equipo]]) **y pulsar 🚨 («Notificar aviso») en su fila.**',
            img: 'INC-1/01-boton-aviso.png',
            alt: 'Inventario de equipos con el botón de aviso de la fila del equipo señalado',
          },
          {
            texto: '**Si el equipo ya tiene un aviso abierto, la ventana se abre como «Añadir al aviso abierto»** y enseña ese aviso. Si es por lo mismo, lo que se escriba se añade a ese aviso («Añadir al aviso»): no se abre otro. Si es un problema distinto, pulsar «Es otro problema: abrir un aviso nuevo». Al añadir se puede marcar que el equipo está peor de lo que decía el aviso, pero no mejor.',
            img: 'INC-1/03-anadir-al-aviso-abierto.png',
            alt: 'Ventana Añadir al aviso abierto con el aviso que ya tenía el equipo y el botón Es otro problema: abrir un aviso nuevo',
          },
          {
            texto: '**En «¿Se puede seguir usando el equipo?», elegir con criterio**:',
            lista: [
              '«No funciona / No se puede usar»: no enciende, no hace lo que tiene que hacer, es peligroso, **o sus resultados ya no son fiables** (una balanza que pesa mal, una estufa fuera de temperatura). Un equipo que mide mal no sirve aunque encienda.',
              '«Funciona, pero con limitaciones»: se puede usar para algunas cosas y no para otras. Decir para cuáles no.',
              '«Sí, funciona (pero hay algo que revisar)»: se puede usar con normalidad, pero hay algo que mirar.',
            ],
            img: 'INC-1/02-ventana-del-aviso.png',
            alt: 'Ventana Notificar aviso con No funciona elegido y una descripción con el error, desde cuándo y qué se ha hecho',
          },
          {
            texto: '**Describir el problema con datos** en «Descripción del problema»: qué se estaba haciendo, qué ha pasado, el mensaje de error tal como sale en la pantalla, desde cuándo, y qué se ha hecho ya (por ejemplo, «apagado y desenchufado; etiqueta NO USAR puesta»). Sin nombres de personas.',
          },
          {
            texto: '**Pulsar «Enviar aviso»** («Añadir al aviso» si se añade a uno abierto). Sale: «Aviso enviado. Le aparece en GestionLab al profesorado responsable del equipo (o, si no tiene, a la gestión del laboratorio), y quien abra el equipo verá el aviso. No se manda ningún correo: díselo también en persona.»',
          },
          {
            texto: '**Decírselo además en persona al profesorado**, sobre todo si es «No funciona».',
          },
        ],
        comprobacion: [
          'En la tarjeta del equipo aparece el aviso abierto con lo que se ha elegido, y el equipo sale en el «Panel principal» de los grupos que lo usan («Equipos de tus laboratorios con aviso o sin poder usarse»).',
        ],
        comprobacionImg: { img: 'INC-1/04-aviso-enviado.png', alt: 'Tarjeta del equipo con el recuadro Aviso abierto: No funciona y el mensaje Aviso enviado' },
        problemas: [
          ['No se sabe qué elegir en «¿Se puede seguir usando?»', 'elegir la opción más prudente y explicarlo en la descripción.'],
          ['El equipo no aparece (no está en la app o no tiene etiqueta)', 'avisar al profesorado en persona.'],
          ['Se ha enviado con un error', 'decírselo al profesorado.'],
        ],
        relacionado: [
          ['Antes', [['EQU-1', 'Encontrar un equipo'], ['EQU-2', 'Consultar cómo se usa: apartado 10 del protocolo'], ['EQU-3', 'Saber si se puede usar']]],
          ['Desde un mantenimiento', [['MAN-2', 'Hacer un mantenimiento y registrarlo']]],
        ],
      },
    },
  },

  // ── USO-3 · versión alumnado (guion «USO-3_sesiones-abiertas.md», 25/11/2026) ──
  // Gestión (Gestor/Administrador) corrige una sesión cerrada dejando constancia (desde el 25/11/2026).
  'USO-3': {
    pantallas: ['registros-uso', 'dashboard'],
    versiones: {
      Alumno: {
        titulo: 'Cerrar las sesiones de cabina o vitrina que se quedaron abiertas',
        quien: ['Tu grupo, con la cuenta del grupo: solo las sesiones del grupo.'],
        cuando: [
          'Al entrar en la app sale «Tienes N sesiones de uso sin cerrar de días anteriores».',
          'En el menú, «Registros de uso» lleva un número: las sesiones del grupo que siguen abiertas.',
          'Cuando alguien del grupo se ha ido sin terminar su sesión.',
        ],
        antes: ['Saber quién del grupo usó el equipo y qué hizo. Es quien tiene que cerrarla o, al menos, quien tiene que dar los datos.'],
        pasos: [
          {
            texto: '**Ir a «Uso del laboratorio › Registros de uso»** (en el móvil, menú «☰») y elegir la pestaña del equipo: «🧫 Cabina de bioseguridad» o «🌫️ Vitrina de gases».',
            imgs: [
              { img: 'USO-3/01-aviso-sesiones-sin-cerrar.png', alt: 'Panel principal con el aviso Tienes 1 sesión de uso sin cerrar de días anteriores', pie: 'El aviso al entrar.' },
              { img: 'USO-3/02-menu-registros-de-uso.png', alt: 'Menú con el número de sesiones abiertas junto a Registros de uso señalado', pie: 'El número junto a «Registros de uso».' },
            ],
          },
          {
            texto: '**En «Sesiones abiertas» están las del grupo**, con el equipo, el día y la hora de inicio. Pulsar «■ Cerrar sesión» en la que se va a cerrar.',
            img: 'USO-3/03-sesiones-abiertas.png',
            alt: 'Registros de uso de la cabina con una sesión abierta de otro día y su botón Cerrar sesión señalados',
          },
          {
            texto: '**Cerrarla con lo que se hizo de verdad ese día**, como al terminar una sesión normal (→ [[USO-1|Apuntar un uso de la cabina o de la vitrina]]). **«Hora fin» trae la hora de ahora: cambiarla por la hora real en que se terminó.**',
            img: 'USO-3/04-cerrar-con-la-hora-real.png',
            alt: 'Ventana Cerrar sesión con la hora de fin cambiada señalada y la nota cerrada después; hora de fin aproximada en Incidencias',
          },
          {
            texto: '**Lo que no se sepa no se inventa.** Si no se sabe con seguridad la hora de fin o algún dato, poner lo más aproximado y escribir en «Incidencias» «cerrada después; hora de fin aproximada» (o qué dato falta). Después, «Guardar y cerrar sesión».',
          },
          {
            texto: '**Si la sesión se abrió por error y no hubo uso**, no se cierra como si lo hubiera habido: avisar al profesorado, que pide a Gestión que la descarte.',
          },
        ],
        comprobacion: ['La sesión sale cerrada en el «Historial» del equipo, y el número de «Registros de uso» ha bajado.'],
        problemas: [
          ['Nadie del grupo sabe qué se hizo en esa sesión', 'no cerrarla con datos inventados. Avisar al profesorado.'],
          ['La sesión no es del grupo', 'el grupo solo ve las suyas; las de otros las cierra Gestión.'],
          ['Se ha cerrado con un dato mal', 'avisar al profesorado. Gestión lo corrige, y queda constancia del cambio.'],
        ],
        relacionado: [
          ['Antes', [['USO-1', 'Apuntar un uso de la cabina o de la vitrina']]],
        ],
      },
    },
  },
  // ── USO-1 y USO-2 · comunes (guiones «USO-1_cabina-y-vitrina.md» y «USO-2_ciclo-autoclave.md»,
  // 23/11/2026), con los registros que sustituyen a las hojas en papel (en la app desde el 25/11/2026)
  'USO-1': {
    pantallas: ['registros-uso'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'USO-2': {
    pantallas: ['registros-uso'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },

  // ── INV-1 · versión alumnado (guion «INV-1_ubicar-equipos.md», 25/11/2026) ──
  'INV-1': {
    pantallas: ['equipos', 'ubicar-equipos'],
    versiones: {
      Alumno: {
        titulo: 'Ubicar los equipos de un laboratorio, o avisar de que falta uno',
        quien: ['Tu grupo, con la cuenta del grupo, en los laboratorios del grupo.'],
        cuando: ['Cuando el profesorado os pide revisar dónde está cada equipo de un laboratorio (inventario).'],
        antes: [
          'El móvil con la sesión del grupo abierta: esta tarea se hace recorriendo el laboratorio.',
          'Tiempo para hacerlo armario a armario, sin prisa. Un equipo mal ubicado se busca después donde no está.',
        ],
        pasos: [
          {
            texto: '**Abrir «📍 Ubicar equipos»**, en «Equipos › Inventario» (en el móvil, menú «☰»). Si el grupo tiene más de un laboratorio, elegirlo arriba, en «🔎 Ubicar equipos».',
          },
          {
            texto: '**Ponerse delante de un sitio** (un armario, una balda, una mesa) y elegirlo en «1 · ¿Dónde estás ahora?». El sitio se elige por su localización («Poyata 1 · Encima»), que es lo que se ve en el laboratorio. Debajo sale «✓ Estás en …».',
            img: 'INV-1/01-elegir-sitio.png',
            alt: 'Ubicar equipos con el sitio elegido en ¿Dónde estás ahora? señalado',
          },
          {
            texto: '**Marcar solo los equipos que se ven en ese sitio, comprobando el código de su etiqueta** (con equipos iguales, como micropipetas o microscopios, es el error más fácil). Lo que se recuerde o se suponga, no se marca. «Buscar por tipo, marca o ID…» ayuda a encontrarlos en la lista.',
          },
          {
            texto: '**Pulsar «📍 Están aquí (n)»**, abajo, y pasar al sitio siguiente.',
            img: 'INV-1/02-marcar-y-estan-aqui.png',
            alt: 'Lista de equipos con uno marcado y el botón Están aquí señalado',
          },
          {
            texto: '**No mover equipos para que cuadren con la app**: se apunta dónde están, no dónde deberían estar.',
          },
          {
            texto: '**Si un equipo de la lista no aparece en el laboratorio**: pulsar ❓ («No lo encuentro») en su fila y escribir en la nota dónde se ha buscado. No adivinar dónde está.',
            img: 'INV-1/03-no-lo-encuentro.png',
            alt: 'Fila de un equipo con el botón No lo encuentro señalado',
          },
          {
            texto: '**Si hay un equipo sin etiqueta o con una etiqueta que no está en la app**: no marcarlo como otro. Avisar al profesorado.',
          },
        ],
        comprobacion: [
          'En «📨 Lo que has propuesto», cada propuesta sale «Pendiente de validar» (o «Aceptada», si otra cuenta propuso el mismo sitio). La barra de progreso sube cuando el profesorado las acepta.',
        ],
        comprobacionImg: { img: 'INV-1/04-lo-que-has-propuesto.png', alt: 'Lo que has propuesto con propuestas pendientes, aceptadas y no aceptadas' },
        problemas: [
          ['El sitio no está en la lista', 'elegir el más cercano que exista y decirlo en la nota, o avisar al profesorado, que crea las ubicaciones.'],
          ['Una propuesta sale «No aceptada»', 'leer el motivo que ha escrito el profesorado, debajo.'],
          ['Se ha marcado un equipo en el sitio equivocado', 'volver a ese sitio, marcar «Mostrar también los que ya tienen ubicación concreta (para corregirla)» y marcarlo en el correcto.'],
        ],
        relacionado: [
          ['Antes', [['EQU-1', 'Encontrar un equipo'], ['EMP-6', 'Usar GestionLab en el móvil']]],
        ],
      },
    },
  },

  // ── INV-2 · versión alumnado (guion «INV-2_contar-stock.md», 25/11/2026) ──
  'INV-2': {
    pantallas: ['ubicaciones', 'material'],
    versiones: {
      Alumno: {
        titulo: 'Contar el stock de un sitio',
        quien: ['Tu grupo, si el profesorado le ha dado permiso para contar stock. Solo en sitios de vuestros laboratorios y del almacén (zona común, 205-ZC).'],
        cuando: ['Cuando el profesorado os pide contar un armario o una balda.'],
        antes: [
          'El permiso del grupo (sin él, no sale el botón de contar).',
          'Guantes si hay reactivos.',
        ],
        extrasTrasAntes: [
          {
            titulo: 'Qué se cuenta',
            items: [
              '**Solo los envases cerrados**, en la misma unidad que usa la app para ese material (envases, cajas o unidades). Los envases abiertos no se cuentan: se apuntaron como gastados al abrirlos.',
              '**El material reutilizable** (♻️: vidrio, gradillas, objetos) se cuenta entero, porque no se gasta.',
              '**Solo lo que hay en ese sitio**, no lo de otros armarios.',
            ],
          },
        ],
        pasos: [
          {
            texto: '**Ponerse delante del sitio y buscarlo en «Ubicaciones»**: escribir su código o algo que haya dentro («puntas», «205-1.7»). **Pulsar «🔢 Contar»**, debajo del código del sitio.',
            img: 'INV-2/01-boton-contar.png',
            alt: 'Lista de Ubicaciones con el botón Contar bajo el código de un sitio señalado',
          },
          {
            texto: '**Contar lo que se ve, no lo que dice la app.** Sale todo lo que la app cree que hay en ese sitio, con «En la app» al lado. En cada línea, escribir lo que hay de verdad, aunque no coincida; si es lo mismo, pulsar el botón **«=»**, que copia lo de la app. Lo que no se haya contado, en blanco. La ventana lo recuerda: «Cuenta solo los envases cerrados».',
            img: 'INV-2/02-ventana-de-recuento.png',
            alt: 'Ventana Contar un sitio con la lista del material del sitio, lo que dice la app y la cantidad real de cada línea',
          },
          {
            texto: '**En 💬, lo que ayude a entender una diferencia**, con hechos: «2 cajas caducadas», «1 frasco roto». Sin nombres de personas.',
          },
          {
            texto: '**Si hay algo que no sale en la lista**, pulsar «➕ Hay algo más aquí», buscarlo por su nombre y contarlo en la línea nueva.',
          },
          {
            texto: '**Pulsar «Enviar recuento».** Solo se envía lo que no coincide con la app (lo que coincide no hay que corregirlo), y el aviso dice cuántas líneas han ido al profesorado. **No mover material mientras se cuenta**: si algo está fuera de sitio, se dice en observaciones. El sitio queda marcado «✓ Contado».',
            img: 'INV-2/03-enviado.png',
            alt: 'Aviso Recuento enviado y el sitio marcado como contado en la lista de Ubicaciones',
          },
          {
            texto: 'Para contar **un solo material**, también vale el 🔢 de la línea de su bote en «Material fungible › Inventario» (→ [[STO-1|Encontrar un material]]).',
          },
          {
            texto: 'Si hay material que no está en la app, eso no se cuenta aquí: se inventaría (→ [[INV-3|Inventariar material que no está en la app]]). En «➕ Hay algo más aquí», el botón «📸 No está en la app: inventariarlo» lleva ahí con el sitio ya elegido.',
          },
        ],
        comprobacion: ['El recuento queda enviado y pendiente de que lo aplique un docente. Cuando lo aplica, el stock de ese sitio pasa a ser lo contado.'],
        problemas: [
          ['No sale el botón «🔢 Contar»', 'el grupo no tiene permiso para contar, o ese sitio no es de vuestros laboratorios ni del almacén.'],
          ['Algo ya pone «ya enviado, sin revisar»', 'ya se contó y el profesorado aún no lo ha aplicado. No hace falta volver a contarlo.'],
          ['Se ha enviado un número mal', 'avisar al profesorado antes de que lo aplique.'],
          ['Hay envases caducados o deteriorados', 'contarlos, decirlo en observaciones y avisar al profesorado. No tirarlos por vuestra cuenta (→ [[RES-1|Saber a qué contenedor va un residuo]]).'],
        ],
        relacionado: [
          ['Antes', [['STO-1', 'Encontrar un material']]],
          ['Junto a esta', [['INV-3', 'Inventariar material que no está en la app']]],
        ],
      },
    },
  },

  // ── INV-3 · versión alumnado (guion «INV-3_inventariar-material-nuevo.md», 25/11/2026) ──
  'INV-3': {
    pantallas: ['material', 'inventariar-material'],
    versiones: {
      Alumno: {
        titulo: 'Inventariar material que no está en la app',
        quien: ['Tu grupo, con la cuenta del grupo.'],
        cuando: ['Cuando el profesorado os pide inventariar un armario y aparece material que no está en la app.'],
        antes: [
          'El móvil con la sesión del grupo abierta y la cámara permitida. Si la app se abre dentro de otra aplicación (Classroom, Instagram…), abrirla en el navegador: dentro de esas aplicaciones la cámara suele estar bloqueada.',
          'Guantes si hay reactivos.',
        ],
        extrasTrasAntes: [
          {
            titulo: 'Normas que no cambian',
            items: [
              '**Un producto sin etiqueta o con la etiqueta ilegible no se inventaría ni se abre para ver qué es.** Apartarlo y avisar al profesorado: un producto desconocido es un problema de seguridad y de residuos, no de inventario.',
              '**Nada se abre para inventariarlo.** Se trabaja con lo que pone el envase por fuera.',
            ],
          },
        ],
        pasos: [
          {
            texto: '**Abrir «🧴 Inventariar material nuevo»**, en «Material fungible › Inventario», y **elegir el sitio donde se está** en «📍 ¿Dónde estás inventariando?»: el laboratorio y el armario o la balda. Todo lo que se envíe se guarda en ese sitio (lo dice debajo: «✓ Todo lo que envíes se guardará en …»): cambiarlo al pasar a otro armario.',
            img: 'INV-3/01-elegir-sitio.png',
            alt: 'Tarjeta ¿Dónde estás inventariando? con el laboratorio y el armario elegidos',
          },
          {
            texto: '**Comprobar antes que no está ya en la app** (→ [[STO-1|Encontrar un material]]). Si está, no se inventaría: se cuenta (→ [[INV-2|Contar el stock de un sitio]]).',
          },
          {
            texto: '**Fotografiar la etiqueta** entera y legible: «📷 Hacer una foto» (o «🖼️ Elegir una foto ya hecha»). Es obligatoria: es lo que mira el profesorado para validar.',
          },
          {
            texto: '**Elegir la categoría y el tipo de producto**, en «2 · ¿Qué es?». «✨ Leer la etiqueta» rellena los datos con IA: **comprobar cada dato con la etiqueta** y corregir lo que esté mal. Lo que no se ve en la foto se deja en blanco: la app lo marca con «no se ve en la foto».',
            imgs: [
              { img: 'INV-3/02-foto-de-la-etiqueta.png', alt: 'Foto de la etiqueta subida, con la categoría y el tipo elegidos y el botón Leer la etiqueta', pie: 'La foto, la categoría y el tipo; después, «✨ Leer la etiqueta».' },
              { img: 'INV-3/03-datos-leidos.png', alt: 'Datos leídos de la etiqueta con un dato marcado como no se ve en la foto, y la cantidad', pie: 'Lo leído, con lo que «no se ve en la foto» en blanco.' },
            ],
          },
          {
            texto: '**El nombre no se escribe: la app lo compone.** Lo que pone la etiqueta (marca, referencia) va en «Lo que pone en la etiqueta».',
          },
          {
            texto: '**Cantidad, en «4 · ¿Cuánto hay?»: los envases cerrados**, en su unidad. Si hay alguno abierto, decirlo en observaciones.',
          },
          {
            texto: '**En observaciones, la caducidad si ya ha pasado o el estado del envase si está deteriorado.**',
          },
          {
            texto: '**Pulsar «📨 Enviar propuesta».** Si la app avisa de que se parece a algo que ya existe («⚠️ Se parece a …»), mirar si es lo mismo; si hay duda, enviarlo igual con su foto.',
          },
        ],
        comprobacion: ['En «📨 Lo que has propuesto» sale «Pendiente de validar». Cuando el profesorado lo valida, pasa a «Aceptada» o «Ya existía»; si no, «No aceptada» con el motivo.'],
        comprobacionImg: { img: 'INV-3/05-lo-que-has-propuesto.png', alt: 'Lo que has propuesto con una propuesta pendiente, una que ya existía y una aceptada' },
        problemas: [
          ['No se puede enviar', 'falta la foto, la categoría o el tipo.'],
          ['El tipo de producto no está en la lista', 'elegir «No está en la lista» y escribir el nombre común (no el comercial).'],
          ['La cámara no se abre', 'dar permiso a la cámara, o abrir la app en el navegador en vez de dentro de otra aplicación. También vale elegir una foto ya hecha.'],
        ],
        relacionado: [
          ['Antes', [['STO-1', 'Encontrar un material']]],
          ['Junto a esta', [['INV-2', 'Contar el stock de un sitio'], ['INV-1', 'Ubicar los equipos de un laboratorio']]],
        ],
      },
    },
  },

  // ── EQU-1 a EQU-4, MUE-1 y MUE-2 · comunes (guiones del 23/11/2026) ──
  'EQU-1': {
    pantallas: ['equipos', 'ubicaciones'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'EQU-2': {
    pantallas: ['equipos', 'mantenimiento'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'EQU-3': {
    pantallas: ['equipos', 'dashboard'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'EQU-4': {
    pantallas: ['reservas'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'MUE-1': {
    pantallas: ['congelados'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
  'MUE-2': {
    pantallas: ['congelados'],
    versiones: {},   // la misma versión en los cuatro manuales: se rellena más abajo
  },
};

(() => {
  const sto1 = {
    titulo: 'Encontrar un material y ver cuánto hay y dónde',
    quien: ['Cualquier cuenta.'],
    cuando: [
      'Antes de una práctica, para saber si hay bastante de un reactivo o de un fungible y dónde está.',
      'Cuando no se encuentra algo en el armario donde se esperaba.',
    ],
    antes: ['El nombre del material, su categoría o su referencia.'],
    pasos: [
      {
        texto: '**Buscar el material** en «Material fungible › Inventario»: escribir el nombre en «Buscar material...» (busca también por categoría, código y referencia del proveedor). Para ver solo lo de un sitio, escribir el laboratorio o el código en «Filtrar por ubicación...» (por ejemplo, 203 o 205-ZC).',
        nota: '**La zona común (205-ZC) es un almacén**: lo que hay allí se lleva al laboratorio para usarlo (→ [[STO-3|Llevar material de un sitio a otro]]).',
        img: 'STO-1/01-buscar-material.png',
        alt: 'Inventario de material fungible con «puntas» escrito en el buscador y el material encontrado señalado',
      },
      {
        texto: '**Leer la barra de stock**: verde, hay bastante; ámbar, está en el mínimo o por debajo; rojo, no queda. Al lado de la barra, lo que hay en total; a la derecha, el mínimo y el óptimo. **El stock son los envases cerrados**: los abiertos ya se apuntaron como gastados al abrirlos. El material reutilizable (♻️) cuenta entero.',
        img: 'STO-1/02-barra-de-stock.png',
        alt: 'Tres materiales con la barra de stock señalada: verde, ámbar y roja',
      },
      {
        texto: '**Pulsar el material para desplegarlo y ver cada bote**: una línea por sitio, con «📍», el código del sitio, dónde está (laboratorio, armario y balda, por ejemplo «Armario 1 · Balda 1») y qué se guarda en él («Puntas y guantes»), cuánto hay en cada uno y «☣️ ESTÉRIL» si es de uso estéril. Los botes del almacén llevan «Zona común» delante. El material reutilizable lleva «♻️ Reutilizable» junto a lo que hay en total.',
        img: 'STO-1/03-material-desplegado.png',
        alt: 'Material desplegado con una línea por bote y la línea de antigüedad señaladas',
      },
      {
        texto: '**Coger primero lo más antiguo**: la última línea, «🗓 Antigüedad», dice desde cuándo está cada tanda (por ejemplo, «sept 2026 (3 caja/s)»). Antes de usarlo, mirar la caducidad en el envase.',
        nota: 'La antigüedad es del material entero, no de cada bote: la app no sabe en qué sitio está cada tanda. El envase sí lo dice. «ver historial» enseña cada entrada, traslado y gasto del material.',
      },
    ],
    comprobacion: ['Se sabe en qué sitio está el bote que se va a usar, y en ese sitio está.'],
    problemas: [
      ['No aparece', 'probar con otro nombre, con la categoría o con la referencia del envase. Y comprobar que no queda nada escrito en «Filtrar por ubicación...».'],
      ['No está en la app pero sí en el laboratorio', 'cuando el profesorado lo pida, se inventaría (→ [[INV-3|Inventariar material que no está en la app]]).'],
      ['La app dice que hay y no hay, o al revés', 'no cambiar nada por vuestra cuenta. Avisar al profesorado: es un fallo del stock, que se corrige con un recuento.'],
      ['Está en ámbar o en rojo, o se ha acabado', 'avisar al profesorado, que es quien lo pide.'],
    ],
    relacionado: [
      ['Después', [['STO-3', 'Llevar material de un sitio a otro'], ['STO-2', 'Apuntar el gasto al abrir un envase nuevo']]],
      ['Cuando lo pide el profesorado', [['INV-2', 'Contar el stock de un sitio'], ['INV-3', 'Inventariar material nuevo']]],
    ],
  };
  const sto3 = {
    titulo: 'Llevar material de un sitio a otro (y apuntarlo)',
    quien: ['Cualquier cuenta. Con la cuenta de un grupo, el traslado queda a nombre del grupo.'],
    cuando: [
      '**Cada vez que se coge material del almacén para llevarlo al laboratorio donde se trabaja.** La zona común (205-ZC) es un almacén: lo que hay allí no se gasta allí, se lleva al laboratorio. El gasto se apunta después, en el laboratorio, al abrir el envase (→ [[STO-2|Apuntar el gasto al abrir un envase nuevo]]).',
      'Cada vez que un material cambia de sitio dentro del laboratorio (de un armario a otro).',
      'Si no se apunta, el siguiente lo busca donde ya no está y el stock de cada sitio queda mal.',
    ],
    antes: ['El sitio exacto donde se va a dejar (el armario, no solo el laboratorio).'],
    pasos: [
      {
        texto: '**Leer la etiqueta del armario de donde se coge** (→ [[EMP-6|Usar GestionLab en el móvil]]): se abre «¿Qué te llevas?» con lo que hay en ese armario. Es la forma más rápida.',
        nota: 'Sin etiqueta: en «Material fungible › Inventario», desplegar el material y pulsar «🔀» en la línea del bote del que se coge. Se abre «🔀 Trasladar material», con un solo material; el resto es igual.',
      },
      {
        texto: '**Marcar lo que se coge y cuánto**: «+» en cada material hasta lo que te llevas. Lo que no se coge se deja en 0.',
        img: 'STO-3/01-que-te-llevas.png',
        alt: '¿Qué te llevas? desde un armario del almacén (zona común), con 2 cajas de puntas de pipeta marcadas',
      },
      {
        texto: '**Elegir el destino donde se deja de verdad**, en «¿A dónde los llevas?». Si ese material ya está en algún sitio, la app propone esos sitios primero («📍 Donde ya hay — toca para elegirlo»): dejarlo junto a lo que ya hay, para no repartir el mismo material por varios armarios. Si no, «➕ Otro sitio (donde aún no hay)» y elegir el laboratorio y el sitio.',
        nota: 'Desde el almacén (la zona común) solo se puede llevar material a un laboratorio: la zona común no sale como destino.',
        img: 'STO-3/02-destino-donde-ya-hay.png',
        alt: 'Destino del traslado con los sitios donde ya hay de ese material señalados',
      },
      {
        texto: '**Pulsar «✅ Confirmar traslado»** («🔀 Trasladar» si se entró por el bote). La app comprueba todo antes de mover nada: si de algo no hay bastante, no traslada ninguno. Sale el aviso del traslado con el sitio de destino.',
        img: 'STO-3/03-traslado-confirmado.png',
        alt: 'Material desplegado tras el traslado: el bote del almacén ha bajado y el del laboratorio ha subido, con el aviso de traslado abajo',
      },
    ],
    comprobacion: [
      'En el inventario de material, ese material aparece en el sitio de destino con lo que se ha llevado, y en el de origen ha bajado. En su historial, la línea «🔀 Traslado» con quien lo hizo.',
    ],
    problemas: [
      ['«No hay bastante» y no se traslada nada', 'revisar las cantidades. Si la app tiene menos de lo que hay de verdad, avisar al profesorado: el stock no cuadraba.'],
      ['El sitio de destino no está en la app', 'elegir el más cercano que exista y avisar al profesorado, que crea las ubicaciones.'],
      ['Se ha llevado al sitio equivocado', 'hacer otro traslado al sitio correcto.'],
    ],
    relacionado: [
      ['Antes', [['EMP-6', 'Usar GestionLab en el móvil: etiquetas de armario'], ['STO-1', 'Encontrar un material']]],
      ['Después', [['STO-2', 'Apuntar el gasto al abrir un envase nuevo']]],
    ],
  };
  // Solo en los manuales de Gestor y Administrador (decisión de Paloma, 25/11/2026): el
  // material común del departamento sí se apunta como gasto desde la zona común. Al alumnado
  // y al profesorado no se les cuenta. Guiones: apartado «Solo en los manuales de Gestor y
  // Administrador» de STO-1 y STO-3. Regla de la app: gastoBloqueadoEnAlmacen() (js/config.js).
  const excepcionComun = '**Solo para gestión: el material común del departamento.** El que tiene marcada en su ficha la casilla «🤝 Material común del departamento» (guantes, papel…) **sí** se puede apuntar como gasto desde la zona común, porque de allí se lo llevan otros ciclos: sus botes del almacén tienen «📦». Los manuales del alumnado y del profesorado no lo cuentan.';
  const sto1Gestion = { ...sto1, pasos: sto1.pasos.map((p, i) => i === 0 ? { ...p, nota: p.nota + ' ' + excepcionComun } : p) };
  const sto3Gestion = { ...sto3, cuando: [sto3.cuando[0], excepcionComun, ...sto3.cuando.slice(1)] };
  AYUDA_ORDEN_MANUALES.forEach(r => {
    const gestion = r === 'Gestor' || r === 'Administrador';
    AYUDA_TAREAS['STO-1'].versiones[r] = gestion ? sto1Gestion : sto1;
    AYUDA_TAREAS['STO-3'].versiones[r] = gestion ? sto3Gestion : sto3;
  });
})();

// ── REP-1 · Reparto de stock (01/12/2026) ──
// Sin guion de laboratorio: Paloma pidió que Claude Code escribiera la tarea entera a partir
// de sus decisiones del mismo día (docs/modulo-reparto-stock.md). Dos versiones: profesorado
// (zona común → sus laboratorios; ver alícuotas, no prepararlas) y gestión/administración
// (también entre laboratorios, y preparar alícuotas con ✂️). El alumnado no ve la página.
(() => {
  const comunPrincipio = {
    titulo: 'Reponer material sin comprar: Reparto de stock',
    cuando: [
      'Cuando el «Panel principal» avisa «🔀 … sitio(s) bajo mínimo que se cubren con un traslado» o «🧪 … alícuota(s) bajo mínimo por preparar».',
      'Al preparar una práctica, **antes de pedir nada**: si en la zona común hay, no hace falta comprar.',
    ],
    antes: [
      'Tener a mano el material: la sugerencia dice de qué sitio sale y a cuál va.',
    ],
  };
  const pasoAbrir = {
    texto: '**Abrir el reparto**: pulsar el aviso «🔀» del «Panel principal», o en el menú «Material fungible › 🔄 Reparto de stock». El número junto a la entrada del menú es lo que hay pendiente.',
    img: 'REP-1/01-aviso-panel.png',
    alt: 'Panel principal con el aviso de sitios bajo mínimo que se cubren con un traslado señalado',
  };
  const pasoTrasladar = [
    {
      texto: '**Coger el material del sitio de origen y llevarlo al de destino.** El traslado se apunta cuando el material ya está en su sitio, no antes.',
    },
    {
      texto: '**Pulsar «🔀 Trasladar N»** en esa fila: se abre el traslado ya relleno con el destino (marcado con ✓) y la cantidad. Si se ha llevado otra cantidad, cambiarla. Pulsar «🔀 Trasladar».',
      img: 'REP-1/03-traslado-relleno.png',
      alt: 'Trasladar material con el destino y la cantidad ya rellenos, señalados',
    },
  ];
  const comprobacion = [
    'La sugerencia ya no sale en la lista. En «Material fungible › Inventario», el sitio de destino tiene el material y el de origen ha bajado; en el historial del material, la línea «🔀 Traslado».',
  ];
  const relacionado = [
    ['Antes', [['STO-1', 'Encontrar un material']]],
    ['Lo mismo, sin sugerencia', [['STO-3', 'Llevar material de un sitio a otro']]],
    ['Después', [['STO-2', 'Apuntar el gasto al abrir un envase nuevo']]],
  ];

  const profesorado = {
    ...comunPrincipio,
    quien: [
      'Profesorado, para **sus** laboratorios (los asignados en su ficha).',
      'Solo salen traslados **desde la zona común (205-ZC)** o desde otro sitio **del mismo laboratorio**. De un laboratorio ajeno no se puede sacar material: la app no lo deja. Si hace falta, se le pide a Gestión.',
    ],
    pasos: [
      pasoAbrir,
      {
        texto: '**En «🔀 Traslados sugeridos», leer cada fila**: qué material, cuánto llevar, a qué sitio (con lo que queda y su mínimo) y desde dónde (con lo que hay). 🔴 = en ese sitio no queda nada.',
        img: 'REP-1/02-traslados-sugeridos.png',
        alt: 'Traslados sugeridos: llevar 4 cajas de portaobjetos de la zona común al 205, con el botón Trasladar 4 señalado',
      },
      ...pasoTrasladar,
      {
        texto: '**En «🧪 Alícuotas por preparar»**, las alícuotas de tus laboratorios que están bajo su mínimo (goteros, frascos de uso…), cuánto falta y de qué bote madre salen. Registrarlas en la app (✂️) lo hace Gestión: si las preparas, avisa de cuántas y dónde las has dejado.',
        img: 'REP-1/04-alicuotas-profesorado.png',
        alt: 'Alícuotas por preparar: faltan 3 goteros de azul de metileno, con el bote madre en la zona común',
      },
    ],
    comprobacion,
    problemas: [
      ['No sale el botón «🔀 Trasladar»', 'el origen es de otro laboratorio. Pedírselo a Gestión.'],
      ['«Solo puedes sacar material de la zona común o de tus laboratorios»', 'lo mismo: ese material es de otro laboratorio. Pedírselo a Gestión.'],
      ['En el sitio de origen no hay lo que dice la app', 'llevar lo que haya de verdad, cambiar la cantidad en el traslado y avisar a Gestión: el stock no cuadraba.'],
      ['Un sitio bajo mínimo no sale en la lista', 'no hay de dónde sacarlo sin comprar: lo pide Gestión (Solicitudes).'],
    ],
    relacionado,
  };

  const gestion = {
    ...comunPrincipio,
    quien: [
      'Gestión y administración: ven **todas** las sugerencias, también las de un laboratorio a otro.',
      'El profesorado ve solo las de sus laboratorios, desde la zona común o dentro del mismo laboratorio, y no puede sacar material de un laboratorio ajeno: esos traslados los decide y los hace Gestión.',
    ],
    pasos: [
      pasoAbrir,
      {
        texto: '**En «🔀 Traslados sugeridos», leer cada fila**: qué material, cuánto llevar, a qué sitio y desde dónde. Primero se propone la zona común; **si en la zona común hay de ese material, no se propone sacarlo de otro laboratorio**. Las que van de un laboratorio a otro llevan «🏷️ entre laboratorios»: decidir si se mueve, porque ese laboratorio se queda con menos.',
        img: 'REP-1/02-traslados-sugeridos.png',
        alt: 'Traslados sugeridos: llevar 4 cajas de portaobjetos de la zona común al 205, con el botón Trasladar 4 señalado',
      },
      ...pasoTrasladar,
      {
        texto: '**Preparar las alícuotas** en «🧪 Alícuotas por preparar»: cada fila dice cuántas faltan, dónde van y de qué bote madre salen. Preparar las alícuotas en el laboratorio y pulsar «✂️ Preparar N».',
        img: 'REP-1/05-alicuotas-gestion.png',
        alt: 'Alícuotas por preparar con el botón Preparar 3 goteros señalado',
      },
      {
        texto: '**Revisar la subdivisión, que se abre ya rellena** con el sitio, la cantidad y la unidad de las alícuotas. **«A descontar del bote madre» viene con todo lo que hay en la madre: poner solo lo que se ha gastado** (por ejemplo, 1 si se ha decantado una botella entera). Dejar «Mínimo» y «Óptimo» vacíos: los de ese formato ya están en el bote que había, y si se repiten se suman. Pulsar «✂️ Subdividir».',
        img: 'REP-1/06-subdivision-rellena.png',
        alt: 'Subdividir/alicuotar con «A descontar del bote madre» y la fila del destino señalados',
      },
    ],
    comprobacion: [
      ...comprobacion,
      'Las alícuotas preparadas ya no salen en «🧪 Alícuotas por preparar», y el bote madre ha bajado solo en lo que se puso en «A descontar».',
    ],
    problemas: [
      ['«A descontar» se dejó con toda la madre', 'corregir el stock del bote madre desde la ficha del material.'],
      ['Una alícuota sale con «⚠️ No queda bote madre»', 'hay que pedir el material: si ya está solicitado, lo dice al lado.'],
      ['En el sitio de origen no hay lo que dice la app', 'llevar lo que haya de verdad, cambiar la cantidad en el traslado y recontar ese sitio.'],
      ['Un sitio bajo mínimo no sale en la lista', 'no hay de dónde sacarlo sin comprar: va por Solicitudes (las solicitudes automáticas de stock bajo mínimo).'],
    ],
    relacionado,
  };

  AYUDA_TAREAS['REP-1'] = { pantallas: ['dashboard', 'reparto-stock'], versiones: {
    Profesor: profesorado, Gestor: gestion, Administrador: gestion,
  } };
  ['Profesor', 'Gestor', 'Administrador'].forEach(r => {
    AYUDA_MANUALES[r].secciones.push({ titulo: 'Reponer material', tareas: ['REP-1'] });
  });
})();

// ── RES-1 · común a todos los roles (guion «RES-1_a-que-contenedor.md», 25/11/2026) ──
// Qué va a cada contenedor lo dice la Guía de residuos (catálogo y normas del gestor): aquí
// solo se enseña a encontrarlo y qué hacer si no se encuentra, sin copiar las normas.
(() => {
  const res1 = {
    titulo: 'Saber a qué contenedor va un residuo, y qué hacer si no está en la guía',
    quien: ['Cualquier cuenta.'],
    cuando: [
      '**Antes de tirar cualquier cosa que no sea basura normal**, aunque se crea saber dónde va. En el laboratorio, la mayoría de los errores con los residuos son de quien estaba seguro.',
      'Antes de empezar una práctica que va a generar un residuo nuevo: así el contenedor se localiza antes de necesitarlo.',
    ],
    antes: [
      'Qué es el residuo: qué lleva (reactivos, muestra biológica, formol, disolventes…), de qué práctica sale y en qué estado está (sólido, líquido, punzante).',
      'Si es un reactivo o lleva reactivos: su etiqueta y, si hace falta, su ficha de datos de seguridad.',
    ],
    extrasTrasAntes: [
      {
        titulo: 'Normas que no cambian',
        items: [
          '**No mezclar residuos** salvo que la guía lo diga. Mezclar lo que no debe juntarse puede reaccionar (por ejemplo, lejía con un ácido desprende cloro).',
          '**Los frascos de reactivos que se desechan no se vacían**: van cerrados, tal cual, a donde diga la guía.',
          '**Al fregadero, nada**, salvo lo que la guía diga expresamente que puede ir.',
          '**El bidón «Reactivos de laboratorio» no es el contenedor de las dudas.** Es para lo que la guía manda allí (lo que tiene dos naturalezas, lo que tiene que ir solo o lo que no se puede clasificar), no para lo que no se sabe dónde va.',
          '**Si hay un derrame, olor o alguien se ha expuesto**: no consultar la app; avisar en ese momento al profesorado presente.',
        ],
      },
    ],
    pasos: [
      {
        texto: '**Buscarlo en la Guía de residuos**: «Residuos › Guía de residuos» (en el móvil, menú «☰»). En «Buscar residuo, descripción o contenedor…» escribir el nombre, una palabra de lo que es («tinción», «formol») o el peligro («Inflamable»). Los resultados salen agrupados por contenedor: el título de cada grupo es el contenedor al que van.',
        nota: '**Los vídeos de residuos**: arriba de la Guía, «▶ Ver el vídeo completo, con su índice» recorre los contenedores del centro explicados en el laboratorio; en el índice se pulsa lo que se quiere tirar y el vídeo salta a esa explicación. Cada contenedor que sale en el vídeo tiene además su trozo («▶ Vídeo: …») en la lista de la Guía, en el asistente y en «Añadir residuo». Todos llevan subtítulos.',
        imgs: [
          { img: 'RES-1/01-buscar-en-la-guia.png', alt: 'Guía de residuos con «tinción» escrito en el buscador y los residuos encontrados bajo su contenedor', pie: 'El buscador de la Guía.' },
          { img: 'RES-1/00-videos.png', alt: 'Cabecera de la Guía de residuos con el botón Ver el vídeo completo, con su índice', pie: 'Los vídeos, arriba de la Guía.' },
        ],
      },
      {
        texto: '**Si no aparece, o no se está seguro: el asistente «🧭 ¿Dónde lo tiro?»**, en la misma página. Hace una pregunta cada vez: pulsar la respuesta que corresponde a lo que el residuo es de verdad, no a lo que se supone. «← Atrás» deshace la última respuesta y «Empezar de nuevo» vuelve al principio.',
        img: 'RES-1/02-asistente.png',
        alt: 'Asistente ¿Dónde lo tiro? a mitad de camino, con la pregunta ¿De dónde sale el líquido? y sus respuestas',
      },
      {
        texto: '**Al final, el asistente dice el contenedor** y por qué, con los contenedores de ese tipo que hay en el centro: laboratorio, sitio y nivel. «Qué residuos del catálogo van aquí» enseña los de la guía que van en él.',
        img: 'RES-1/03-asistente-resultado.png',
        alt: 'Resultado del asistente: Contenedor negro (autoclave), el porqué y el contenedor del laboratorio 207 con su nivel',
      },
      {
        texto: '**Leer también las «📋 Normas generales del gestor de residuos»** (pulsar para desplegarlas): son las reglas acordadas con la empresa de residuos y mandan sobre todo lo demás.',
        img: 'RES-1/04-normas-del-gestor.png',
        alt: 'Normas generales del gestor de residuos desplegadas',
      },
      {
        texto: '**Si sigue sin estar claro: el consultorio de residuos**, con «💬 Abrir consultorio de residuos» (arriba de la página). Elegir en «¿En qué laboratorio estás ahora mismo?» el laboratorio en el que se está y describir el residuo con todos los datos de «Antes de empezar». Si su respuesta no coincide con la guía, manda la guía.',
        img: 'RES-1/05-consultorio.png',
        alt: 'Consultorio de residuos con el laboratorio elegido y la caja Describe el residuo',
      },
      {
        texto: '**Si un reactivo no aparece en la guía**: mirar en su ficha de datos de seguridad el apartado 13, «Consideraciones relativas a la eliminación», y con eso volver a la guía o preguntar.',
      },
      {
        texto: '**Si después de todo sigue la duda, no tirarlo.** Dejarlo en su envase, cerrado y rotulado con lo que es, y preguntar al profesorado o avisar a la gestora desde la guía: el botón «Avisar a la gestora» sale cuando el buscador no encuentra el residuo y cuando el asistente no llega a un contenedor. En «¿Qué quieres tirar?», qué es; en «¿Dónde lo has dejado?», dónde se ha dejado; y «Enviar aviso». La consulta queda en GestionLab para la gestión del laboratorio: no se manda ningún correo.',
        img: 'RES-1/06-avisar-a-la-gestora.png',
        alt: 'Ventana Avisar a la gestora con qué se quiere tirar y dónde se ha dejado',
      },
      {
        texto: '**Con el contenedor claro, ir a echarlo y apuntarlo** (→ [[RES-2|Echar un residuo y apuntarlo]]). Si el contenedor está en otro laboratorio, se lleva allí.',
      },
    ],
    comprobacion: [
      'Se sabe a qué contenedor va y en qué laboratorio está, y lo dice la guía (no una suposición). O el residuo está cerrado, rotulado y avisado.',
    ],
    problemas: [
      ['«No hemos encontrado ese residuo»', 'no tirarlo todavía. Seguir con el asistente y el consultorio, o avisar a la gestora.'],
      ['El asistente dice que no hay ningún contenedor activo de ese tipo', 'dejarlo en su envase, cerrado y rotulado, y avisar a la gestora.'],
      ['El consultorio no responde («La IA de Google está saturada ahora mismo y no ha contestado»)', 'volver a intentarlo más tarde o preguntar al profesorado. Mientras, el residuo no se tira.'],
      ['La guía y el contenedor físico no coinciden (el contenedor que dice la guía no está donde dice, o tiene otra etiqueta)', 'no tirarlo y avisar al profesorado.'],
    ],
    relacionado: [['Después', [['RES-2', 'Echar un residuo y apuntarlo']]]],
  };
  AYUDA_ORDEN_MANUALES.forEach(r => { AYUDA_TAREAS['RES-1'].versiones[r] = res1; });
})();

// ── USO-1 y USO-2 · comunes a todos los roles (guiones del 23/11/2026) ──
(() => {
  const uso1 = {
    titulo: 'Apuntar un uso de la cabina de seguridad biológica o de la vitrina de gases',
    quien: ['Cualquier cuenta. Con la cuenta de un grupo, la sesión es del grupo: que la empiece y la termine la misma persona, que es quien sabe lo que se ha hecho.'],
    cuando: ['Cada vez que se trabaja en la cabina de seguridad biológica (CAB-03) o en una vitrina de gases (CAB-01, CAB-02, CAB-04). Este registro sustituye a la hoja en papel.'],
    antes: [
      '**El equipo adecuado**: la cabina es para trabajo biológico (cultivos, muestras humanas), y solo con agentes de los grupos de riesgo 1 y 2, porque los laboratorios son de nivel de contención 2. La vitrina es para productos químicos que desprenden vapores, y en ella nada de cultivos abiertos.',
      '**En la vitrina de carbón activo (CAB-02)**: que los productos estén entre los admitidos de su etiqueta y que el filtro esté en fecha.',
      '**El protocolo del equipo**: apartado 2 (seguridad), 4 (comprobaciones previas) y 7 (procedimiento de uso) (→ [[EQU-2|Consultar cómo se usa un equipo]]).',
      'La práctica que se va a hacer y, en la cabina, el grupo de riesgo del agente; en la vitrina, los productos.',
    ],
    pasos: [
      { texto: '**Encender el equipo y hacer las comprobaciones previas del apartado 4** de su protocolo, antes de abrir nada.' },
      {
        texto: '**Empezar la sesión**: leer la etiqueta del equipo con el móvil (→ [[EMP-6|Usar GestionLab en el móvil: etiquetas]]) o, en «Uso del laboratorio › Registros de uso», elegir la pestaña («🧫 Cabina de bioseguridad» o «🌫️ Vitrina de gases») y el equipo, y pulsar «▶ Empezar sesión». Si se ha empezado por error, «Deshacer» durante unos segundos.',
        imgs: [
          { img: 'USO-1/01-empezar-sesion.png', alt: 'Registros de uso de la cabina con el botón Empezar sesión señalado', pie: '«▶ Empezar sesión».' },
          { img: 'USO-1/02-sesion-empezada.png', alt: 'Sesión empezada con el aviso y su botón Deshacer, y el botón Terminar mi sesión señalado', pie: 'La sesión empezada: el botón pasa a «■ Terminar mi sesión».' },
        ],
      },
      { texto: 'Trabajar según el apartado 7 del protocolo.' },
      { texto: 'Al terminar, recoger y desinfectar como dice el protocolo. En la cabina, la UV solo con el frontal cerrado y sin nadie delante; nunca sustituye a la desinfección.' },
      {
        texto: '**Terminar la sesión** (leer otra vez la etiqueta, o «■ Terminar mi sesión») y rellenar con lo que se ha hecho de verdad. «Hora fin» trae la hora de ahora.',
        lista: [
          '**Cabina**: «Práctica / técnica» · «Grupo de riesgo del agente» · «Minutos de UV (si se ha usado)» · las casillas «Comprobaciones previas hechas (apartado 4 del protocolo)», «Desinfección inicial hecha» y «Desinfección final hecha» · en «Alarmas e incidencias», las alarmas que hayan saltado y los derrames.',
          '**Vitrina**: «Práctica / técnica» · «Productos / reactivos manipulados» · las casillas «Comprobaciones previas hechas (apartado 4 del protocolo)» y «Limpieza y retirada de material al terminar» · «Incidencias».',
        ],
        nota: 'Después, «Guardar y cerrar sesión».',
        imgs: [
          { img: 'USO-1/03-terminar-cabina.png', alt: 'Ventana Cerrar sesión de la cabina con la práctica, el grupo de riesgo, los minutos de UV y las tres casillas', pie: 'Cabina.' },
          { img: 'USO-1/04-terminar-vitrina.png', alt: 'Ventana Cerrar sesión de la vitrina con la práctica, los productos y las dos casillas', pie: 'Vitrina.' },
        ],
      },
      { texto: '**Si se olvidó empezar la sesión**: «📝 Registrar sesión completa» ese mismo día, con las horas reales.' },
    ],
    comprobacion: [
      'La sesión sale cerrada en el «Historial» del equipo, con los datos rellenados.',
      'La cuenta no tiene ninguna sesión abierta en ese equipo.',
    ],
    comprobacionImg: { img: 'USO-1/05-historial.png', alt: 'Historial de la cabina con la sesión cerrada y sus datos' },
    problemas: [
      ['Salta una alarma mientras se trabaja', 'parar y seguir el apartado 10 del protocolo; apuntarla en «Alarmas e incidencias». Si el equipo falla, avisar (→ [[INC-1|Avisar de una avería]]).'],
      ['Derrame', 'actuar según el apartado 2 del protocolo, apuntarlo en incidencias y avisar al profesorado.'],
      ['Se olvidó terminar la sesión', 'la app avisa al entrar. Cerrarla con los datos de ese día (→ [[USO-3|Cerrar las sesiones que se quedaron abiertas]]).'],
      ['Se ha apuntado algo mal en una sesión ya cerrada', 'avisar al profesorado. Gestión lo corrige, y queda constancia del cambio.'],
      ['Hay una reserva del equipo', 'la reserva no es el registro. Hay que apuntar el uso igualmente.'],
    ],
    relacionado: [
      ['Antes', [['EQU-2', 'Consultar cómo se usa'], ['EMP-6', 'Usar GestionLab en el móvil: etiquetas'], ['EQU-4', 'Reservar un equipo']]],
      ['Después', [['USO-3', 'Cerrar las sesiones que se quedaron abiertas'], ['INC-1', 'Avisar de una avería']]],
      ['Cepas del grupo 2', [['MUE-2', 'Usar una muestra congelada']]],
    ],
  };

  const uso2 = {
    titulo: 'Apuntar un ciclo de autoclave',
    quien: ['Cualquier cuenta.'],
    cuando: [
      'En cada ciclo de cualquiera de los dos autoclaves del 205 (AUTC-001 y AUTC-002, el grande de 75 l): al arrancarlo y al terminar.',
      'Si el ciclo llevaba indicador biológico, también al leerlo, 24–48 h después.',
      'Este registro sustituye a la hoja del autoclave.',
    ],
    antes: [
      '**El protocolo del autoclave**: apartados 2 (seguridad), 4 (comprobaciones previas) y 7 (procedimiento de uso, con los programas por tipo de carga) (→ [[EQU-2|Consultar cómo se usa un equipo]]).',
      '**La carga preparada como dice el apartado 7**: cinta indicadora en cada paquete o bolsa, e integrador químico en el centro de la carga.',
      'El programa (temperatura y minutos) y el tipo de carga: material, medios o residuos.',
    ],
    pasos: [
      { texto: 'Hacer las comprobaciones previas del apartado 4 y cargar.' },
      {
        texto: '**Arrancar el ciclo y apuntarlo en ese momento**: con la etiqueta del autoclave (→ [[EMP-6|Usar GestionLab en el móvil: etiquetas]]) o en «Uso del laboratorio › Registros de uso», pestaña «♨️ Autoclave», «▶ Arrancar ciclo». En «Arrancar ciclo»: la hora de inicio, el «Programa (temperatura y minutos)», el «Tipo de carga» y, si la carga lleva indicador biológico, la casilla «Lleva indicador biológico». Pulsar «Arrancar ciclo».',
        img: 'USO-2/01-arrancar-ciclo.png',
        alt: 'Ventana Arrancar ciclo con el programa, el tipo de carga y la casilla del indicador biológico',
      },
      { texto: '**Al terminar, antes de abrir**: leer en el panel la temperatura y la presión máximas alcanzadas. Abrir solo como dice el protocolo (manómetro a 0 bar, cara apartada).' },
      {
        texto: '**Comprobar la cinta y el integrador, y completar el registro**: «■ Completar ciclo» (o leer otra vez la etiqueta). «Hora fin», «Temperatura máxima alcanzada (°C)», «Presión máxima alcanzada (bar)», «Cinta indicadora» e «Integrador químico» («Viró», «No viró» o «No se puso»), e incidencias. Pulsar «Guardar y completar el ciclo».',
        nota: 'Mientras dura, el ciclo sale en «Ciclos en marcha». Un ciclo en marcha lo completa quien abre el autoclave, aunque lo haya arrancado otra persona o grupo: el ciclo es del autoclave.',
        imgs: [
          { img: 'USO-2/02-ciclo-en-marcha.png', alt: 'Pestaña del autoclave con el ciclo en marcha y el botón Completar ciclo señalado', pie: 'El ciclo en marcha: «■ Completar ciclo».' },
          { img: 'USO-2/03-completar-ciclo.png', alt: 'Ventana Completar ciclo con la temperatura y la presión máximas y los dos indicadores', pie: 'Temperatura, presión e indicadores.' },
        ],
      },
      {
        texto: '**Si la carga llevaba indicador biológico**: el ciclo queda en «Indicadores biológicos por leer». Cuando se lea tras incubar (24–48 h a 56 °C, junto con su control positivo sin autoclavar), «🧫 Apuntar resultado» y elegir «Negativo» o «Positivo».',
        nota: 'Si es positivo, la app abre el aviso de avería del autoclave ya escrito (→ [[INC-1|Avisar de una avería]]).',
        imgs: [
          { img: 'USO-2/04-biologico-por-leer.png', alt: 'Indicadores biológicos por leer con el ciclo y el botón Apuntar resultado', pie: '«Indicadores biológicos por leer».' },
          { img: 'USO-2/05-resultado-biologico.png', alt: 'Ventana Resultado del indicador biológico con Negativo elegido', pie: 'El resultado, en ese mismo ciclo.' },
        ],
      },
    ],
    extras: [
      {
        titulo: 'Si el ciclo no sale bien',
        items: [
          '**Integrador sin virar, o temperatura o presión por debajo de lo previsto**: la carga no se da por tratada. El material no se usa y los residuos no se sacan como tratados. Seguir el apartado 10 del protocolo (recargar bien y repetir) y avisar al profesorado.',
          '**Indicador biológico positivo**: el autoclave pasa a «NO USAR». Avisar al profesorado y abrir un aviso de avería (→ [[INC-1|Avisar de una avería]]).',
          '**Mensaje de error en el panel**: apuntar el código tal como sale en incidencias y buscarlo en el apartado 10 del protocolo.',
        ],
      },
    ],
    comprobacion: ['El ciclo sale en el «Historial» del autoclave con todos sus datos: programa, carga, temperatura y presión máximas, indicadores y, cuando toque, el resultado del biológico.'],
    comprobacionImg: { img: 'USO-2/06-historial.png', alt: 'Historial del autoclave con la temperatura, la presión y la cinta del ciclo' },
    problemas: [
      ['Se ha apuntado algo mal', 'avisar al profesorado. Gestión lo corrige, y queda constancia del cambio.'],
      ['No se apuntó al arrancar', 'apuntarlo en cuanto se pueda, con la hora real de inicio: «📝 Registrar ciclo completo».'],
    ],
    relacionado: [
      ['Antes', [['EQU-2', 'Consultar cómo se usa'], ['EMP-6', 'Usar GestionLab en el móvil: etiquetas'], ['EQU-4', 'Reservar un equipo']]],
      ['Después', [['INC-1', 'Avisar de una avería'], ['RES-2', 'Echar un residuo y apuntarlo']]],
    ],
  };
  AYUDA_ORDEN_MANUALES.forEach(r => {
    AYUDA_TAREAS['USO-1'].versiones[r] = uso1;
    AYUDA_TAREAS['USO-2'].versiones[r] = uso2;
  });
})();

// ── EQU-1 a EQU-4, MUE-1 y MUE-2 · comunes a todos los roles (guiones del 23/11/2026) ──
(() => {
  const equ1 = {
    titulo: 'Encontrar un equipo por su código, tipo o laboratorio, y saber dónde está',
    quien: ['Cualquier cuenta. Todas ven el inventario completo de equipos.'],
    cuando: [
      'Antes de usar un equipo, de hacerle un mantenimiento o de avisar de una avería: todo empieza por encontrarlo en la app.',
      'Cuando hace falta saber dónde se guarda un equipo (laboratorio y armario).',
    ],
    antes: ['El código de la etiqueta del equipo (por ejemplo, BAL-003, CEN-08 o MIC12). Si no tiene etiqueta o no se lee: su tipo, el laboratorio donde está y, si hace falta, marca, modelo o número de serie.'],
    pasos: [
      { texto: '**Ir a «Equipos › Inventario»** (en el móvil, menú «☰»).' },
      {
        texto: '**Escribir el código tal como aparece en la etiqueta**, en «Buscar equipo...». Los códigos no tienen todos el mismo formato: unos llevan guion y otros no, y unos tienen dos cifras y otros tres (BAL-003, CEN-08, MIC12). El buscador acepta también tipo, marca, modelo, número de serie, ubicación y responsable.',
        img: 'EQU-1/01-buscar-codigo.png',
        alt: 'Inventario de equipos con el código escrito en el buscador y el equipo encontrado',
      },
      {
        texto: '**Si no se sabe el código**, escribir el laboratorio en «Filtrar por ubicación...» (por ejemplo, 203) y buscar por tipo en «Buscar equipo...» («centrífuga», «balanza»…).',
        img: 'EQU-1/02-filtrar-por-laboratorio.png',
        alt: 'Inventario de equipos filtrado por el laboratorio 203 y buscando centrífuga',
      },
      {
        texto: '**Leer dónde está**: en la lista, debajo del nombre, y en «Ubicación» al desplegar su tarjeta: el código del sitio, la zona, el armario o la balda si consta, y lo que se guarda ahí. La **zona común (205-ZC) es un almacén**, una ubicación propia distinta del laboratorio 205. Allí se guardan, por ejemplo, las balanzas, los termómetros de referencia y el tacómetro.',
        img: 'EQU-1/03-donde-esta.png',
        alt: 'Tarjeta del equipo desplegada con su ubicación señalada',
      },
      {
        texto: '**Para ver todo lo que hay en un sitio concreto** (un armario, un laboratorio): «Catálogo › Ubicaciones». Desplegar el laboratorio y pulsar, en la fila del sitio, lo que tiene («N ítems», «N equipos»).',
        img: 'EQU-1/04-que-hay-en-un-sitio.png',
        alt: 'Catálogo de ubicaciones con un sitio de la zona común desplegado y sus equipos',
      },
    ],
    comprobacion: ['El código que se ve en la app es el mismo de la etiqueta del equipo que tienes delante. Con equipos iguales (micropipetas, microscopios), si hay duda, comprobar también el número de serie.'],
    problemas: [
      ['No aparece', 'revisar cómo está escrito el código (guion, ceros). Probar buscando por tipo y laboratorio.'],
      ['El equipo no tiene etiqueta, o su etiqueta no coincide con la app', 'no adivinar cuál es. Avisar al profesorado: es un fallo del inventario.'],
      ['La ubicación de la app no es donde está el equipo', 'no moverlo para que cuadre. Avisar al profesorado (o, cuando os lo pida, ubicarlo desde la app → [[INV-1|Ubicar los equipos de un laboratorio]]).'],
      ['No aparecen los equipos dados de baja', 'es lo normal. El filtro de estados no los ofrece.'],
    ],
    relacionado: [
      ['Después', [['EQU-2', 'Consultar cómo se usa'], ['EQU-3', 'Saber si se puede usar'], ['MAN-2', 'Hacer un mantenimiento'], ['INC-1', 'Avisar de una avería']]],
      ['Cuando lo pide el profesorado', [['INV-1', 'Ubicar los equipos de un laboratorio']]],
    ],
  };

  const equ2 = {
    titulo: 'Consultar cómo se usa un equipo: su protocolo y el manual del fabricante',
    quien: ['Cualquier cuenta.'],
    cuando: [
      'Antes de usar un equipo por primera vez y cada vez que haya dudas.',
      'Durante un mantenimiento, cuando un paso cita un apartado del protocolo, por ejemplo «(6.2)».',
      'Cuando algo falla o la pantalla del equipo da un mensaje de error.',
    ],
    antes: ['El equipo encontrado en la app (→ [[EQU-1|Encontrar un equipo]]).'],
    pasos: [
      { texto: '**Desplegar la tarjeta del equipo** (pulsarlo en «Equipos › Inventario») **y abrir su protocolo de uso**: el recuadro «📖» con el nombre del protocolo y «12 apartados».' },
      {
        texto: '**Ir al apartado que hace falta** con el índice (los botones con el número y el título de cada apartado). Todos los protocolos tienen los mismos 12 apartados, con el mismo número, aunque el título cambie un poco según el equipo: ver «Qué apartado mirar», más abajo.',
        img: 'EQU-2/01-protocolo-indice.png',
        alt: 'Protocolo de uso desplegado con el índice de sus 12 apartados señalado',
      },
      {
        texto: '**Buscar dentro del protocolo** cuando se busca algo concreto, en «🔍 Buscar en el protocolo…»: un mensaje de error de la pantalla tal como sale (por ejemplo, «E1»), «fusible», «aceite»… Debajo dice cuántas coincidencias hay y en qué apartados, y el índice deja solo esos.',
        img: 'EQU-2/02-buscar-en-el-protocolo.png',
        alt: 'Buscador del protocolo con una palabra escrita, el número de coincidencias y los apartados donde están',
      },
      {
        texto: '«⤢ Ampliar» para leerlo a pantalla completa, sobre todo en el móvil («✕ Cerrar» para volver).',
        img: 'EQU-2/03-ampliado.png',
        alt: 'Protocolo ampliado a pantalla completa',
      },
      {
        texto: '**Mirar la versión en la tabla del principio** («Versión del protocolo»). Si pone **0.9**, el protocolo es provisional: falta la documentación del fabricante. Seguir lo que dice y no hacer nada que no diga (ningún ajuste, ningún autoclavado).',
        img: 'EQU-2/04-version-del-protocolo.png',
        alt: 'Tabla del principio del protocolo con la fila de la versión señalada',
      },
      { texto: 'El manual del fabricante, si el equipo lo tiene, se abre desde la tarjeta: «📄 Ver manual», en «Manual / Ficha técnica». La tabla del principio del protocolo dice también cuál es y dónde está.' },
    ],
    extras: [
      {
        titulo: 'Qué apartado mirar',
        tabla: {
          cabeceras: ['Para…', 'Apartado'],
          filas: [
            ['Usarlo por primera vez', '2 Seguridad y riesgos · 3 Puesto de trabajo, o principio y elección · 4 Comprobaciones previas · 7 Procedimiento de uso'],
            ['Usarlo cada vez', '4 Comprobaciones previas · 7 Procedimiento de uso'],
            ['Elegir entre equipos parecidos', '3'],
            ['Limpiarlo y dejarlo recogido', '9 Limpieza y mantenimiento'],
            ['Un fallo o un mensaje en la pantalla del equipo', '10 Resolución de problemas'],
            ['Un paso de mantenimiento que cita un apartado, p. ej. «(6.2)»', 'El que cita (el 6 es ajuste y verificación)'],
          ],
        },
      },
    ],
    comprobacion: ['El protocolo abierto es el de ese equipo: la tabla del principio recoge su código o su familia, y su marca y modelo.'],
    problemas: [
      ['El equipo no tiene protocolo', 'avisar al profesorado y no usarlo sin sus indicaciones.'],
      ['No sale el botón del manual («📄 Ver manual»)', 'no hay manual adjuntado en la app. La tabla del principio del protocolo y el apartado 12, «Fuentes», dicen cuál es.'],
      ['El manual no se abre en el móvil', 'se abre en otra pestaña, y el navegador puede bloquearla. Permitir las ventanas emergentes de GestionLab.'],
      ['El protocolo dice una cosa y el equipo o su manual otra', 'hacer caso a lo que sea más seguro y avisar al profesorado, que lo corrige.'],
    ],
    relacionado: [
      ['Antes', [['EQU-1', 'Encontrar un equipo']]],
      ['Después', [['EQU-3', 'Saber si se puede usar'], ['MAN-2', 'Hacer un mantenimiento']]],
    ],
  };

  const equ3 = {
    titulo: 'Saber si un equipo se puede usar: estado, avisos abiertos y si está fuera del centro',
    quien: ['Cualquier cuenta.'],
    cuando: ['Antes de usar un equipo, y siempre que su aspecto o su comportamiento haga dudar.'],
    antes: ['El equipo encontrado en la app (→ [[EQU-1|Encontrar un equipo]]) y, a ser posible, delante.'],
    extrasTrasAntes: [
      {
        titulo: 'Qué hacer según lo que se ve',
        tabla: {
          cabeceras: ['Lo que se ve', 'Qué hacer'],
          filas: [
            ['Verde, «Operativo», sin ⚠️', 'Se puede usar, después de hacer sus comprobaciones previas (apartado 4 del protocolo)'],
            ['Aviso abierto «No funciona / No se puede usar»', 'No usar hasta que el profesorado lo revise'],
            ['Aviso abierto «Funciona, pero con limitaciones»', 'Leer el aviso. Usarlo solo si la limitación no afecta a lo que se va a hacer; si hay duda, preguntar al profesorado'],
            ['Aviso abierto «Sí, funciona (pero hay algo que revisar)»', 'Se puede usar. Leer el aviso por si afecta a lo que se va a hacer'],
            ['Naranja, «Operativo con fallos» o «En revisión»', 'Solo con el permiso del profesorado'],
            ['Azul, «Revisión planificada»', 'Se puede usar hasta la fecha de la revisión, salvo que el profesorado diga otra cosa'],
            ['Rojo, «No operativo» o «Averiado»; gris, «Fuera de servicio»', 'No usar'],
            ['«📦 Fuera del centro»', 'No está en el laboratorio: lo tiene el servicio técnico'],
          ],
        },
      },
    ],
    pasos: [
      {
        texto: '**Mirar el estado del equipo en el inventario** («Equipos › Inventario»): la etiqueta de color junto a su código y, si las tiene, la del aviso abierto («No funciona (aviso)», «Uso limitado (aviso)» o «Aviso abierto»), la fecha de la revisión planificada o «📦 Fuera del centro». Decidir con la tabla de arriba. Al desplegar la tarjeta, el recuadro del aviso dice cuál es y qué hacer.',
        imgs: [
          { img: 'EQU-3/01-estados.png', alt: 'Inventario de equipos con un equipo en cada estado, con avisos y uno fuera del centro', pie: 'Los estados en el inventario.' },
          { img: 'EQU-3/02-aviso-abierto.png', alt: 'Tarjeta del equipo con el recuadro de un aviso abierto y su consejo', pie: 'El recuadro del aviso, en la tarjeta.' },
          { img: 'EQU-3/03-fuera-del-centro.png', alt: 'Equipo con la etiqueta Fuera del centro y el recuadro de quién lo retiró y cuándo', pie: '«📦 Fuera del centro».' },
        ],
      },
      { texto: '**La etiqueta física manda sobre la app.** Si el equipo lleva puesta la etiqueta «NO USAR», no se usa aunque la app diga «Operativo»: puede que la app no esté al día.' },
      { texto: '**El estado de la app no sustituye a las comprobaciones previas.** Si al hacerlas algo falla, no se usa y se avisa (→ [[INC-1|Avisar de una avería]]), aunque la app diga «Operativo».' },
      { texto: 'La columna de mantenimiento («N pendiente(s)») dice si tiene mantenimientos por hacer. Por sí sola **no impide usarlo**.' },
      {
        texto: '**Con la cuenta de un grupo, mirar el Panel principal al empezar la práctica**: «Equipos de tus laboratorios con aviso o sin poder usarse» avisa de los equipos de vuestros laboratorios y de la zona común que no se pueden usar o tienen un aviso de avería abierto.',
        img: 'EQU-3/04-panel-principal.png',
        alt: 'Panel principal con la tarjeta Equipos de tus laboratorios con aviso o sin poder usarse',
      },
    ],
    comprobacion: ['Se ha decidido si usarlo con la tabla, con la etiqueta física y con las comprobaciones previas, no solo con el color de la app.'],
    problemas: [
      ['La app y el equipo no coinciden (la app dice que funciona y no funciona, o al revés)', 'no usarlo y avisar.'],
      ['No se entiende lo que dice el aviso, o no se sabe si la limitación afecta a la práctica', 'preguntar al profesorado antes de usarlo.'],
    ],
    relacionado: [
      ['Antes', [['EQU-1', 'Encontrar un equipo'], ['EQU-2', 'Consultar cómo se usa']]],
      ['Después', [['EQU-4', 'Reservar un equipo'], ['INC-1', 'Avisar de una avería']]],
    ],
  };

  const equ4 = {
    titulo: 'Reservar un equipo, ver si está libre, empezar y terminar su uso y anular la reserva',
    quien: [
      'Cualquier cuenta. Con la cuenta de un grupo, la reserva es **del grupo**: cualquier persona del grupo puede empezar el uso, terminarlo o anular la reserva.',
      'Solo se reservan los equipos que Gestión ha preparado para reservar.',
      'Si la reserva coincide con otra, queda pendiente hasta que la decide Gestión. Si no coincide, queda confirmada sin más.',
    ],
    cuando: [
      'Cuando hace falta un equipo compartido en un tramo concreto (una incubación, un ciclo largo) y hay que asegurarse de que esté libre.',
      'Al empezar y al terminar de usarlo.',
      'En cuanto se sabe que ya no hace falta, para anularla.',
    ],
    antes: [
      'Qué equipo, de qué hora a qué hora y para qué práctica.',
      'En los equipos que se comparten por condiciones (por ejemplo, una incubadora con varias reservas a la vez), las condiciones que necesita la práctica: temperatura, CO₂…',
    ],
    pasos: [
      {
        texto: '**Ver si está libre**: «Uso del laboratorio › Reservas», pestaña «Disponibilidad», elegir el equipo. El calendario enseña los próximos 14 días, de 07:00 a 22:00, con cada reserva en el color de su estado («Pendiente», «Confirmada», «Activa», «En conflicto»); «Libre» si no hay ninguna.',
        img: 'EQU-4/01-calendario.png',
        alt: 'Calendario de reservas de una incubadora para los próximos 14 días',
      },
      { texto: '**Pedir la reserva**: «+ Nueva reserva». Fecha y hora de inicio y de fin, «Propósito / uso previsto» y, si el equipo las pide, las «Condiciones requeridas» (temperatura, CO₂…). En el propósito, la práctica y el módulo, sin nombres de personas.' },
      {
        texto: '**Leer el aviso de la ventana antes de guardar**: «✓ Disponible», «✗ Ocupado» o «✗ Incompatible». Si está ocupado, elegir otro tramo u otro equipo del mismo tipo (→ [[EQU-1|Encontrar un equipo]]). Después, «Solicitar reserva».',
        img: 'EQU-4/02-nueva-reserva.png',
        alt: 'Ventana Nueva reserva con las fechas, las horas, el propósito, las condiciones y el aviso Disponible',
      },
      { texto: '**Respetar la duración máxima y la antelación mínima** aunque la app solo avise («La duración supera el máximo configurado», «Se requieren … de antelación mínima»): son las normas del equipo.' },
      {
        texto: '**Al empezar a usarlo, «▶ Iniciar uso»; al terminar, «■ Finalizar»**, en la pestaña «Mis reservas». La reserva no cambia sola de estado, y así los demás saben cuándo queda libre de verdad.',
        img: 'EQU-4/03-mis-reservas.png',
        alt: 'Mis reservas: una en uso con Finalizar, una confirmada con Iniciar uso y Cancelar, y una pendiente',
      },
      {
        texto: '**Si ya no hace falta, anularla en cuanto se sepa**, para dejar el tramo libre: «Cancelar», en «Mis reservas».',
        nota: '«Cancelar» sale mientras no ha llegado la hora de inicio de la reserva.',
      },
    ],
    extras: [
      {
        titulo: 'Normas del laboratorio',
        items: [
          '**En un equipo compartido por condiciones, no cambiar la temperatura ni el CO₂**, porque dentro hay muestras de otros. Si la práctica necesita otras condiciones, eso es otra reserva y hay que hablarlo con el profesorado.',
          '**La reserva no es el registro de uso.** En la cabina, la vitrina y el autoclave hay que apuntar además el uso (→ [[USO-1|Apuntar un uso de la cabina o de la vitrina]], [[USO-2|Apuntar un ciclo de autoclave]]).',
        ],
      },
    ],
    comprobacion: [
      'En «Mis reservas», la reserva sale **Confirmada**. Si sale **Pendiente**, todavía no está asegurada: espera a que decida Gestión.',
      'Al terminar, la reserva pasa a **Completada** en el historial («Historial», al final de «Mis reservas»).',
    ],
    problemas: [
      ['El equipo no aparece para reservar', 'no está preparado como reservable. Preguntar al profesorado.'],
      ['Pendiente o En conflicto', 'hasta que Gestión decida, contar con que puede no estar libre.'],
      ['Rechazada', 'la tarjeta lleva la nota de Gestión con el motivo.'],
      ['En el móvil, el texto de cada bloque del calendario sale recortado', 'el resumen de reservas (y «Mis reservas») dice quién reservó y para qué.'],
    ],
    relacionado: [
      ['Antes', [['EQU-1', 'Encontrar un equipo'], ['EQU-3', 'Saber si se puede usar']]],
      ['Después', [['USO-1', 'Apuntar un uso de la cabina o de la vitrina'], ['USO-2', 'Apuntar un ciclo de autoclave']]],
    ],
  };

  const mue1 = {
    titulo: 'Encontrar una muestra congelada y ver de dónde procede',
    quien: ['Cualquier cuenta.'],
    cuando: [
      'Antes de una práctica que necesita una cepa, una alícuota o un reactivo congelado.',
      'Para saber si queda bastante, o de qué pase es una cepa.',
    ],
    antes: ['El nombre o la abreviatura de la muestra (por ejemplo, «E. coli ATCC 25922»), o la etiqueta de su caja o de su congelador.'],
    pasos: [
      {
        texto: '**Localizarla en la app antes de abrir el congelador**: en «Uso del laboratorio › Muestras congeladas», con «🔍 Buscar muestra…» (nombre, abreviatura, especie, código de colección, lote…), o leyendo la etiqueta del congelador o de la caja (→ [[EMP-6|Usar GestionLab en el móvil: etiquetas]]). Cada vez que se abre un congelador, sube la temperatura de todo lo que hay dentro: la puerta abierta, el menor tiempo posible, y sabiendo ya qué caja y qué casilla se buscan.',
        img: 'MUE-1/01-buscador.png',
        alt: 'Muestras congeladas con «coli» en el buscador y los tubos encontrados',
      },
      {
        texto: '**Abrir la ficha del tubo** (pulsarlo en el resultado o en la caja) y leer lo que importa para usarlo:',
        lista: [
          '**Queda**: cuánto queda; con borde rojo en la caja, y «queda poco» en la ficha.',
          '**Caducidad**: si pone «caducado», no usarlo y avisar al profesorado.',
          '**Descongelaciones** (formato volumen): cuántas veces se ha descongelado.',
          '**Pase y Procedencia** (cepas): de qué pase es, desde la cepa de referencia. Si avisa de «último pase permitido» o de que «supera el máximo», avisar al profesorado: con ese tubo no se hace otro stock (la norma ISO 11133 admite como máximo 5 pases desde la cepa de referencia).',
        ],
        imgs: [
          { img: 'MUE-1/02-caja-abierta.png', alt: 'Caja del congelador abierta con un tubo elegido, marcado con borde rojo de queda poco', pie: 'La caja, con el tubo elegido.' },
          { img: 'MUE-1/03-ficha-de-la-cepa.png', alt: 'Ficha de una cepa con lo que queda, el pase con último pase permitido y la procedencia', pie: 'La ficha: queda, pase y procedencia.' },
        ],
      },
      { texto: 'Anotar la caja y la casilla (la letra y el número, por ejemplo A3), y ir a por ella.' },
    ],
    comprobacion: ['Se sabe la caja y la casilla. Al abrir la caja, la etiqueta del tubo de esa casilla coincide con la de la app.'],
    problemas: [
      ['No aparece en el buscador', 'probar con la abreviatura o con otro dato. Los tubos agotados o descartados no salen.'],
      ['En la caja real no está donde dice la app (o hay otro tubo)', 'no usar otro «parecido». Avisar al profesorado: el registro de esa caja no cuadra.'],
      ['En el móvil, la caja no cabe', 'desplazar la cuadrícula de lado. Para ver lo que hay en una casilla, pulsar el tubo: en una pantalla táctil no sale el texto que aparece al pasar el ratón.'],
    ],
    relacionado: [
      ['Después', [['MUE-2', 'Usar una muestra']]],
      ['Antes', [['EMP-6', 'Usar GestionLab en el móvil: etiquetas de caja y congelador']]],
    ],
  };

  const mue2 = {
    titulo: 'Usar una muestra congelada (sacar una bolita, gastar un tubo o tomar volumen) y deshacerlo si te equivocas',
    quien: [
      'Cualquier cuenta. Con la cuenta de un grupo, el uso queda a nombre del grupo.',
      'Deshacer un uso: quien lo apuntó (el mismo grupo), en los 15 minutos siguientes y si es el último uso de ese tubo. Después, la cantidad la corrige el profesorado.',
    ],
    cuando: ['Cada vez que se saca algo de un tubo congelado: una bolita, un tubo entero o un volumen.'],
    antes: [
      '**El puesto preparado antes de abrir el congelador**: placa o caldo, bloque frío o hielo, y el mechero o la cabina, según lo que diga «📋 Cómo se usa» del tubo. Las cepas del grupo de riesgo 2 se trabajan en la cabina de bioseguridad.',
      '**«📋 Cómo se usa» del tubo leído**: está en su ficha.',
      'La caja y la casilla del tubo (→ [[MUE-1|Encontrar una muestra]]).',
    ],
    pasos: [
      {
        texto: 'Abrir la ficha del tubo, desde el buscador o desde la etiqueta de la caja. «📋 Cómo se usa» se despliega al pulsarlo.',
        img: 'MUE-2/01-como-se-usa.png',
        alt: 'Ficha del tubo con Cómo se usa desplegado',
      },
      { texto: 'Sacar el tubo y **comprobar que su etiqueta es la que dice la app** antes de abrirlo.' },
      { texto: 'Hacer el uso como dice «📋 Cómo se usa». Con bolitas, el tubo no puede descongelarse: unos minutos fuera como máximo. Con volumen, todo en hielo, y lo que sobra nunca vuelve al tubo.' },
      { texto: '**Devolver el tubo enseguida a su misma casilla.**' },
      {
        texto: '**Apuntar el uso en ese momento, no al final de la práctica**: primero el tubo vuelve al congelador y después se apunta. En la ficha, el botón «🧊 Usar…» (dice qué se apunta: «sacar 1 bolita», «Usar este tubo» o «apuntar lo gastado»). En «Apuntar uso», elegir «¿Para qué?» y, en el formato volumen, escribir en «¿Cuánto has gastado?» lo que de verdad se ha tomado. Pulsar «Apuntar uso».',
        imgs: [
          { img: 'MUE-2/02-apuntar-uso-bolitas.png', alt: 'Ventana Apuntar uso de un tubo de bolitas con Para qué elegido', pie: 'Bolitas: se saca una.' },
          { img: 'MUE-2/03-apuntar-uso-volumen.png', alt: 'Ventana Apuntar uso de un tubo de volumen con la cantidad gastada señalada', pie: 'Volumen: lo que de verdad se ha tomado.' },
        ],
      },
      {
        texto: 'Si se ha apuntado mal: «↩︎ Deshacer», en el aviso que sale al momento o, durante 15 minutos, en la ficha del tubo («✓ Has apuntado un uso…»).',
        img: 'MUE-2/04-deshacer.png',
        alt: 'Ficha del tubo con el aviso Has apuntado un uso y el botón Deshacer, y el aviso de abajo con Deshacer',
      },
    ],
    comprobacion: [
      'En la ficha del tubo, «Queda» ha bajado: una bolita menos, el volumen descontado (con una descongelación más) o, si se ha gastado entero, el tubo ya no está y la casilla queda libre.',
      'En el historial del stock aparece el uso a nombre de la cuenta (el grupo).',
    ],
    problemas: [
      ['«Alguien acaba de usar este tubo; recarga y vuelve a intentarlo»', 'recargar, mirar cuánto queda ahora y apuntar el uso si sigue faltando.'],
      ['No sale «Deshacer»', 'han pasado más de 15 minutos, ya hay un uso posterior o se está en otra pestaña del navegador. Pedir al profesorado que corrija la cantidad.'],
      ['La etiqueta del tubo no coincide con la app', 'no usarlo. Devolverlo a su casilla y avisar al profesorado.'],
      ['El tubo de bolitas se ha descongelado', 'devolverlo y avisar al profesorado. Puede que ese stock ya no sirva.'],
      ['Queda poco (borde rojo)', 'avisar al profesorado para preparar más.'],
    ],
    relacionado: [
      ['Antes', [['MUE-1', 'Encontrar una muestra'], ['EMP-6', 'Usar GestionLab en el móvil: etiquetas de caja']]],
      ['Cepas del grupo de riesgo 2', [['USO-1', 'Apuntar un uso de la cabina']]],
    ],
  };

  const comunes = { 'EQU-1': equ1, 'EQU-2': equ2, 'EQU-3': equ3, 'EQU-4': equ4, 'MUE-1': mue1, 'MUE-2': mue2 };
  Object.entries(comunes).forEach(([cod, v]) => AYUDA_ORDEN_MANUALES.forEach(r => { AYUDA_TAREAS[cod].versiones[r] = v; }));
})();

(() => {
  const emp2 = {
    titulo: 'La app te pide volver a entrar (sesión caducada)',
    quien: ['Cualquier cuenta.'],
    cuando: [
      'Al abrir la app sale la pantalla de entrada, aunque en ese dispositivo ya se había entrado.',
      'Al pulsar «Guardar» (o «Finalizar», «Registrar»…) sale «Tu sesión ha caducado. Vuelve a entrar para guardar cambios.» y se abre la pantalla de entrada.',
      'La app vuelve sola a la pantalla de entrada mientras estaba abierta.',
      'En los tres casos, la sesión de ese dispositivo ha dejado de valer. Sin sesión, la app no enseña datos ni guarda nada.',
    ],
    antes: [
      'El email y la contraseña de la cuenta con la que se estaba trabajando. Con la cuenta de un grupo, los del grupo.',
    ],
    pasos: [
      {
        texto: '**No cerrar la app ni recargar la página.** Lo que estaba a medio rellenar solo está en esa pantalla: si se cierra o se recarga, se pierde.',
      },
      {
        texto: '**Entrar con la misma cuenta** con la que se estaba trabajando: email, contraseña e «Iniciar sesión». Si había una ventana a medio rellenar, la pantalla de entrada lo recuerda: «Vuelve a entrar con la misma cuenta: lo que estabas rellenando sigue ahí y podrás guardarlo». Si no, pone solo «Tu sesión ha caducado. Vuelve a entrar.»',
        img: 'EMP-2/01-entrada-sesion-caducada.png',
        alt: 'Pantalla de entrada con el aviso de sesión caducada señalado y el mensaje Tu sesión ha caducado abajo',
      },
      {
        texto: '**Revisar que está todo y pulsar otra vez el botón** («Guardar», «Finalizar», «Registrar»…). Reaparece la ventana con todo lo rellenado y el aviso «Ya has vuelto a entrar: pulsa otra vez el botón para guardar». Hasta ese momento, no se ha guardado nada.',
        nota: 'En el móvil, ese aviso tapa unos segundos los botones de abajo de la ventana: esperar a que desaparezca.',
        img: 'EMP-2/02-ventana-reaparece.png',
        alt: 'La ventana del mantenimiento vuelve a aparecer con las observaciones escritas y el aviso Ya has vuelto a entrar',
      },
      {
        texto: '**Si se entra con otra cuenta, lo rellenado se pierde**: la app lo avisa («Has entrado con otra cuenta: lo que estaba sin guardar se ha descartado»). En un dispositivo del laboratorio, entrar con la cuenta del grupo que estaba trabajando, no con otra.',
      },
    ],
    comprobacion: [
      'Tras pulsar otra vez el botón, sale el mensaje de confirmación de siempre y lo registrado aparece donde tiene que estar. Por ejemplo, un mantenimiento finalizado por un grupo sale «⏳ Espera visto bueno» en la tarjeta del equipo.',
    ],
    problemas: [
      ['No se sabe la contraseña', 'la del grupo la da el profesorado; la personal, la restablece Gestión.'],
      ['Lo rellenado no reaparece', 'volver a rellenarlo. En registros largos, como un mantenimiento, conviene «💾 Guardar progreso» de vez en cuando: así, si la sesión cae, se pierde poco.'],
    ],
    relacionado: [
      ['Antes', [['EMP-1', 'Entrar en GestionLab']]],
    ],
  };
  AYUDA_ORDEN_MANUALES.forEach(r => { AYUDA_TAREAS['EMP-2'].versiones[r] = emp2; });
})();

(() => {
  const emp6 = {
    titulo: 'Usar GestionLab en el móvil: instalarla y leer las etiquetas NFC/QR',
    quien: [
      'Cualquier cuenta: la del grupo o la tuya. Una etiqueta no da más permisos que los que ya tiene la cuenta con la que se lee.',
    ],
    cuando: [
      '**Una vez**: al empezar a usar GestionLab en tu móvil, para instalarla.',
      '**Cada vez** que vayas a usar algo que lleva etiqueta: la cabina de bioseguridad, la vitrina de gases, el autoclave, una caja o un congelador de muestras, un armario del que te llevas material o un contenedor de residuos.',
    ],
    antes: [
      'El móvil con conexión. Sin conexión, la app abre, pero sin datos.',
      'El NFC del móvil activado, si lo tiene. Si no tiene NFC, la cámara para leer el QR.',
      'La sesión de GestionLab iniciada en ese móvil (→ [[EMP-1|Entrar en GestionLab]]).',
    ],
    pasos: [
      {
        texto: '**Instalar (una vez).** Abrir GestionLab en el navegador del móvil (labsuite.github.io/gestionlab-sanidad) y añadirla a la pantalla de inicio. En Chrome o Edge, menú «⋮» → «Instalar aplicación» o «Añadir a pantalla de inicio»; en iPhone, con Safari, «Compartir» → «Añadir a pantalla de inicio». Queda con su icono, se abre sin la barra del navegador y se actualiza sola.',
      },
      {
        texto: '**Entrar y dejar la sesión abierta en ese móvil.** Las etiquetas solo registran con la sesión iniciada. Si no la hay, al leer la etiqueta se abre la pantalla de entrada: al entrar, la app hace lo que pedía la etiqueta. En el móvil propio, no cerrar la sesión con «↩».',
        img: 'EMP-1/01-pantalla-de-entrada.png',
        alt: 'Pantalla de entrada de GestionLab, la que sale al leer una etiqueta sin sesión',
      },
      {
        texto: '**Leer la etiqueta**: acercar la parte de atrás del móvil a la pegatina NFC, o enfocar el QR con la cámara.',
      },
      {
        texto: '**Comprobar en la pantalla que se ha abierto lo que esperabas** (el equipo, la caja o el contenedor correctos) antes de seguir. Lo que abre cada etiqueta está en la tabla de abajo.',
        imgs: [
          { img: 'EMP-6/01-cabina-sesion-empezada.png', alt: 'Registros de uso de la cabina con la sesión recién empezada y el aviso con el botón Deshacer', pie: 'Cabina o vitrina: la sesión empezada, con «Deshacer» durante unos segundos.' },
          { img: 'EMP-6/02-autoclave-registro.png', alt: 'Ventana Arrancar ciclo del autoclave con el equipo ya elegido', pie: 'Autoclave: «Arrancar ciclo», con el autoclave ya elegido (si tiene un ciclo en marcha, «Completar ciclo»).' },
          { img: 'EMP-6/03-caja-de-muestras.png', alt: 'Caja del congelador abierta con sus tubos', pie: 'Caja de muestras: la caja abierta, para buscar y usar el tubo.' },
          { img: 'EMP-6/04-armario-que-te-llevas.png', alt: 'Ventana ¿Qué te llevas? con el material del armario', pie: 'Armario: «¿Qué te llevas?», con el material de ese armario.' },
          { img: 'EMP-6/05-contenedor-anadir-residuo.png', alt: 'Ventana Añadir residuo del contenedor biosanitario del laboratorio 205', pie: 'Contenedor: «Añadir residuo» del contenedor de esa categoría en ese laboratorio.' },
        ],
      },
    ],
    extras: [
      {
        titulo: 'Qué hace cada etiqueta',
        tabla: {
          cabeceras: ['Etiqueta', 'Qué abre', 'Tarea'],
          filas: [
            ['Cabina de bioseguridad, vitrina de gases', 'La primera lectura **empieza** la sesión de trabajo en ese equipo; la siguiente abre el formulario para **terminarla**', '[[USO-1|Apuntar un uso de la cabina o de la vitrina]]'],
            ['Autoclave', '«Arrancar ciclo», o «Completar ciclo» si el autoclave tiene un ciclo en marcha', '[[USO-2|Apuntar un ciclo de autoclave]]'],
            ['Caja o congelador de muestras', 'La caja, lista para buscar el tubo y usarlo (con la del congelador, todas sus cajas)', '[[MUE-1|Encontrar una muestra]] · [[MUE-2|Usar una muestra]]'],
            ['Armario', '«¿Qué te llevas?»: el material de ese armario, para llevarlo a otro sitio', '[[STO-3|Llevar material de un sitio a otro]]'],
            ['Contenedor de residuos', '«Añadir residuo» del contenedor de esa categoría en ese laboratorio', '[[RES-2|Echar un residuo y apuntarlo]]'],
          ],
        },
        nota: 'Los equipos no tienen etiqueta que abra su ficha: se buscan por el código (→ [[EQU-1|Encontrar un equipo]]).',
      },
    ],
    comprobacion: [
      'La app instalada se abre desde su icono, sin la barra del navegador.',
      'Al leer una etiqueta se abre la ventana de la tabla, con el equipo, la caja, el armario o el contenedor de esa etiqueta.',
    ],
    problemas: [
      ['Al acercar el móvil no pasa nada', 'el NFC está desactivado, el móvil no tiene NFC o la antena está en otra zona del móvil (probar moviéndolo despacio por la parte de atrás). Si no hay manera, leer el QR con la cámara.'],
      ['Se abre la pantalla de entrada', 'no había sesión. Entrar; la app hace después lo que pedía la etiqueta.'],
      ['Cabina o vitrina con la cuenta del grupo', 'la app distingue por cuenta, no por persona. Si otra persona del grupo lee la etiqueta mientras el grupo tiene una sesión abierta en ese equipo, se abre el formulario para terminarla. Si no era para terminar, «Cancelar». Que en cada grupo empiece y termine la sesión la misma persona, que es quien sabe lo que se ha hecho en la cabina. Si se ha empezado por error, «Deshacer» durante unos segundos.'],
      ['«No se encontró un contenedor activo…»', 'el contenedor de esa categoría se ha cerrado y no se ha puesto el de recambio. Avisar al profesorado.'],
      ['En el laboratorio 203, la etiqueta de aguas pide elegir la garrafa', 'hay dos (tinciones y equipos); elegir a mano la que corresponde y avisar al profesorado de que esa etiqueta hay que regrabarla.'],
      ['«Esa caja ya no existe en la app»', 'avisar al profesorado.'],
      ['Recargar la página después de leer una etiqueta', 'no repite lo que hizo: no se duplica el registro.'],
    ],
    relacionado: [
      ['Antes', [['EMP-1', 'Entrar en GestionLab']]],
      ['Después', [['USO-1', 'Apuntar un uso de la cabina o de la vitrina'], ['USO-2', 'Apuntar un ciclo de autoclave'], ['MUE-2', 'Usar una muestra'], ['STO-3', 'Llevar material de un sitio a otro'], ['RES-2', 'Echar un residuo y apuntarlo']]],
    ],
  };
  AYUDA_ORDEN_MANUALES.forEach(r => { AYUDA_TAREAS['EMP-6'].versiones[r] = emp6; });
})();

// ── MAN-10 Ⓥ, MAN-11 y MAN-12 · verificación de micropipetas (guiones del 25/11/2026) ──
// MAN-10: cuerpo del alumnado en todos los manuales; Profesor, Gestor y Administrador llevan además
// «Solo en el manual del profesorado» (con la verificación extraordinaria tras una reparación).
// MAN-11 y MAN-12: solo profesorado, Gestor y Administrador. Capturas con los datos de ejemplo del
// apartado 11 del encargo (tools/capturas-ayuda/_demo-pipetas.js).
(() => {
  const I = 'MAN-10/';
  const man10 = {
    titulo: 'Verificar una micropipeta en su revisión anual',
    quien: [
      'Tu grupo, con la cuenta del grupo, o el profesorado.',
      'Se hace siempre en una **sesión de verificación** que lleva el profesorado: la abre, deja preparada la recta del día y comprueba las disoluciones (→ [[MAN-12|Llevar una sesión de verificación de micropipetas]]). Sin sesión válida, la app no deja guardar la verificación.',
      'Lo que finaliza el grupo queda «⏳ Espera visto bueno» hasta que lo firma un docente.',
      'Ajustar una pipeta, o decidir qué se hace con una que no cumple, es del profesorado.',
    ],
    cuando: [
      'En la revisión anual de arranque de la pipeta: al inicio de la primera evaluación en que se usa. La verificación es parte de esa revisión, después del desmontaje, la revisión de juntas y la prueba de estanqueidad.',
      'Lo habitual es verificar varias pipetas en la misma sesión, cada grupo las suyas.',
    ],
    antes: [
      '**La pipeta y el código de su etiqueta** (PIP-…). Hay muchas pipetas iguales: es fácil apuntar en la que no es.',
      '**Los pasos anteriores de la revisión hechos**, y la prueba de estanqueidad superada. Si la pipeta gotea, no se verifica ([[MAN-2|Hacer un mantenimiento y registrarlo paso a paso]] y apartado 10 de su protocolo).',
      '**Qué volúmenes se prueban y cómo**: los dice la app al abrir la verificación, y la tabla 6.4 de su protocolo. Hasta 300 µl, con colorante amarillo (tartrazina) y el espectrofotómetro FOT-06; de 500 µl en adelante, pesando el agua en la balanza BTC-223 (BAL-003).',
      '**Material**: puntas nuevas de la marca validada para esa pipeta; para el método con colorante, microtubos de 1,5 ml con tapa (de 2 ml para 300 µl), rotulador, gradilla, la disolución de colorante que indique la app (S-A, S-B o S-C) a la temperatura de la sala, agua destilada y la balanza de 1 mg que os asigne el profesorado; para el método de pesada, un vaso de pesada y el agua de ensayo en la sala desde 2 h antes.',
    ],
    pasos: [
      {
        texto: '**Entrar por la pipeta** y abrir su revisión anual, como en [[MAN-2|Hacer un mantenimiento y registrarlo paso a paso]] («Registrar» o «Continuar»). **Comprobar que es la pipeta correcta**: código, operación y periodo.',
      },
      {
        texto: '**Hacer los pasos del mantenimiento anteriores a la verificación** como en [[MAN-2|Hacer un mantenimiento]]: limpieza, desmontaje, juntas, estanqueidad, puntas.',
      },
      {
        texto: '**Abrir la verificación**: en el recuadro «🧪 Verificación de la pipeta», pulsar «Abrir la verificación».',
        img: I + '01-abrir-verificacion.png',
        alt: 'Ventana Ejecutar mantenimiento de PIP-035 con el recuadro Verificación de la pipeta y el botón Abrir la verificación señalado',
      },
      {
        texto: '**Por cada volumen, la app enseña su método, la disolución, la masa de agua de cada tubo y los límites. Eso no se cambia.** Elegir en «Sesión en que se mide *» la sesión de hoy: si sale «✗ (no vale para este volumen)», o no hay ninguna, parar y avisar al profesorado.',
        img: I + '02-volumen-y-sesion.png',
        alt: 'Volumen de 200 µl con su método, disolución, masa de agua y límites, y el desplegable Sesión en que se mide señalado',
      },
      {
        texto: '**Con colorante (volúmenes hasta 300 µl), por cada volumen:**',
        lista: [
          '**Preparar 4 tubos**: rotularlos del 1 al 4; en la balanza de 1 mg, tarar con el tubo abierto, echar agua hasta la masa que indica la app (no hace falta clavarla: basta con ± 0,05 g) y **anotar en «Agua del tubo (g)» la masa exacta de cada tubo, con sus tres decimales**. Tapar. Todos los tubos de una pipeta, en la misma balanza.',
          '**Preparar la pipeta**: ajustar el volumen girando hacia abajo desde un valor superior; punta nueva; prehumedecer 3 veces con la disolución de colorante.',
          '**Echar el colorante en cada tubo**, con la técnica directa del apartado 7 del protocolo: aspirar despacio y en vertical, expulsar siempre igual en toda la serie, golpe final y retirar la punta deslizándola por la pared. Cerrar el tubo y mezclar: **10 inversiones o 3 s de vórtex**. Sin mezclar bien, el colorante se queda abajo y parece que la pipeta entrega menos.',
          '**Leer los 4 tubos en el FOT-06**: enjuagar la cubeta dos veces con cada tubo, sin burbujas, siempre en la misma orientación. **Anotar cada absorbancia en «A del tubo»**, con sus tres decimales.',
          '**Mirar lo que dice la app** debajo de las réplicas: el volumen de cada una, el error sistemático, los CV y la decisión. «OK»: pasar al siguiente volumen.',
        ],
        img: I + '03-colorante-ok.png',
        alt: 'Volumen de 200 µl con las cuatro masas de agua y absorbancias y el resultado OK señalado',
      },
      {
        texto: '**«Completar»**: preparar los tubos 5 a 10 («+ Hasta 10 réplicas») y repetir con **punta nueva** prehumedecida, en la misma sesión; la app decide con los 10.',
        img: I + '04-completar.png',
        alt: 'Volumen de 20 µl con cuatro réplicas, la decisión COMPLETAR hasta 10 réplicas y el enlace Hasta 10 réplicas señalado',
      },
      {
        texto: '**Pesando el agua (volúmenes de 500 µl o más), por cada volumen**: tarar el vaso de pesada en la BTC-223; punta nueva y prehumedecer 3 veces; hacer 4 entregas contra la pared del vaso, anotando en «Masa entregada (g)» cada masa con sus tres decimales (tarar entre entrega y entrega, o restar la lectura anterior). Si la app dice «Completar», punta nueva y entregas 5 a 10.',
        img: I + '05-pesada.png',
        alt: 'Volumen de 1 000 µl por balanza con las cuatro masas entregadas y el resultado OK',
      },
      {
        texto: '**Multicanal (PIPR-009, PIPR-010)**: cada canal es una pipeta. Los ocho tubos de una réplica se ponen en fila en la gradilla y cada canal echa en el suyo; la app pide los datos canal por canal (botones 1 a 8 encima de las réplicas).',
      },
      {
        texto: '**Según el «Resultado de la pipeta»** (al final de la verificación):',
        lista: [
          '**OK**: etiqueta en la pipeta con la fecha y «OK», y guardarla vertical en su soporte.',
          '**Ajustar** o **Retirar**: llamar al profesorado. El grupo no ajusta la pipeta. Si es «Retirar», poner la etiqueta «NO USAR»: la app ya ha abierto el aviso de avería.',
        ],
        img: I + '06-resultado.png',
        alt: 'Resultado de la pipeta: OK',
      },
      {
        texto: '**Escribir en «Observaciones de la verificación»** lo que haya pasado durante la serie (un tubo que se volcó, una lectura que hubo que repetir y por qué). La balanza y la sesión las guarda la app.',
      },
      {
        texto: '**«Volver a la revisión»**: los pasos con 🧪 los ha marcado la app con el resultado (no se marcan a mano). Terminar los pasos que quedan (etiqueta, guardar).',
        img: I + '07-pasos-marcados.png',
        alt: 'Pasos de la revisión marcados por la app: sesión, los dos volúmenes, Completar y Resultado',
      },
      {
        texto: '**Marcar el resultado del mantenimiento** (la app lo sugiere):',
        lista: [
          '**Apto**: la verificación salió OK y no hubo que cambiar ninguna pieza en la revisión.',
          '**Apto tras intervención**: salió OK, pero antes hubo que cambiar una pieza (por ejemplo, la junta tórica) o el profesorado ajustó la pipeta.',
          '**No apto**: el resultado es «Retirar».',
        ],
      },
      {
        texto: '**Finalizar.** Con algún volumen a medias («Completar» o faltan réplicas), la app no deja finalizar: «💾 Guardar progreso» y terminar en la misma sesión.',
      },
    ],
    extras: [
      {
        titulo: 'Si un resultado no es OK',
        numerada: true,
        items: [
          '**Antes de completar, repasar la técnica**: punta bien puesta y de la marca validada, prehumedecido, inmersión de 2–3 mm, tubos bien mezclados, cubeta enjuagada y sin burbujas. Son las causas más habituales de un «Completar» que no es culpa de la pipeta.',
          '**No repetir hasta que salga OK ni cambiar un dato**: un resultado que no cumple es un dato. Si en un tubo hubo un fallo claro (se derramó, se expulsó fuera del agua), no se borra: se explica en Observaciones y se avisa al profesorado, que decide si se repite el volumen entero.',
          '**Si la app no acepta una absorbancia** (fuera de 0,10–1,20): casi siempre es la disolución equivocada (S-B en lugar de S-C, o al revés) o una masa de agua que no es la de la tabla. Comprobarlo y repetir la serie de ese volumen con lo correcto.',
          '**«CV orientativo» y «Resultado orientativo (menos de 5 µl)» no son fallos**: avisan de que en ese volumen el método no puede afinar más. El resultado de la pipeta es el que da la app.',
        ],
      },
    ],
    comprobacion: [
      'Cada volumen tiene su resultado en la app, y los pasos de verificación están marcados por la app (no se marcan a mano).',
      'La revisión sale «⏳ Espera visto bueno» (grupo) o finalizada (profesorado). Cuando está firmada, la ficha de la pipeta muestra la fecha y el resultado de la última verificación, que coinciden con su etiqueta.',
    ],
    problemas: [
      ['La app dice que no hay sesión válida', 'el profesorado tiene que abrir la sesión del día y dejar bien la recta y las comprobaciones ([[MAN-12|Llevar una sesión de verificación de micropipetas]]).'],
      ['La app dice que falta el rango de la pipeta', 'no se puede verificar todavía. Avisar al profesorado (está en la página de pendientes del laboratorio).'],
      ['No deja finalizar', 'falta algún volumen, o hay uno en «Completar». Terminar las réplicas en la misma sesión; si no da tiempo, guardar y avisar al profesorado: en otra sesión se repite el volumen entero.'],
      ['Sin conexión en el laboratorio', 'si el profesorado os ha dado la página de recogida (se descarga desde la app), apuntar allí los datos y entregarle el archivo; se importa después («📥 Importar de la página de recogida») y se revisa antes de guardar.'],
      ['Al guardar sale «Tu sesión ha caducado»', 'volver a entrar con la misma cuenta (→ [[EMP-2|La app te pide volver a entrar (sesión caducada)]]).'],
    ],
    relacionado: [
      ['Antes', [['MAN-1', 'Ver qué mantenimientos tocan'], ['MAN-2', 'Hacer un mantenimiento paso a paso'], ['EQU-2', 'Consultar cómo se usa un equipo']]],
      ['Lo hace antes el profesorado', [['MAN-12', 'Llevar una sesión de verificación de micropipetas']]],
      ['Si no es OK', [['INC-1', 'Avisar de una avería']]],
    ],
  };
  // Profesorado, Gestor y Administrador: «Solo en el manual del profesorado» del guion, y la
  // verificación extraordinaria tras una reparación (hecha en la app el 25/11/2026).
  const man10Prof = {
    ...man10,
    extras: [
      ...man10.extras,
      {
        titulo: 'Solo para el profesorado',
        items: [
          '**Lo que finaliza el profesorado no espera visto bueno.** Al firmar lo de un grupo se ven los datos, los cálculos y el resultado de cada volumen.',
          '**Ajustar**: el docente ajusta la pipeta según el apartado 6.3 de su protocolo, pulsa «🔧 He ajustado la pipeta» y, **en la misma revisión**, repite los dos volúmenes con 10 réplicas (la app ya no hace cribado). El ajuste queda además como intervención «Calibración» de la pipeta. Si después del ajuste sigue sin cumplir, «Retirar».',
          '**Pipetas que no se ajustan en el laboratorio**: en las Gilson Pipetman Classic, la app convierte «Ajustar» en «Retirar y enviar al servicio técnico». En las Huawei, Lan Technics y Nahita pregunta si la pipeta tiene tornillo de ajuste bajo la tapa del émbolo: contestar mirándolo («Sí, tiene» / «No tiene»); si no lo tiene, se retira.',
          '**PIP-005**: elegir el volumen bajo (100 o 200 µl) según lo grabado en la pipeta.',
          '**Retirar**: la pipeta queda fuera de servicio y con el aviso abierto. Tras repararla, vuelve a estar operativa solo con una verificación extraordinaria que salga OK (bloque siguiente).',
        ],
      },
      {
        titulo: 'Verificación extraordinaria tras una reparación (solo profesorado)',
        items: [
          '**Cuándo**: después de reparar una pipeta que tiene una incidencia abierta: junta o pistón cambiados, una caída, líquido o vapores corrosivos en el cilindro, o un «Retirar» de su revisión anual. Sin ella, la pipeta no puede volver a estar operativa (decisión de Paloma, 25/11/2026).',
          '**Dónde**: desde el hilo de la incidencia de la pipeta, «🧪 Hacer la verificación extraordinaria»; o desde «Verificación de pipetas» → «🔧 Verificaciones extraordinarias» → «+ Nueva».',
          '**Cómo**: el mismo formulario y los mismos cálculos que en la revisión anual, pero **sin cribado: 10 réplicas a cada volumen**, cambiando de punta tras la 5.ª. Si algún volumen es con colorante, hace falta una sesión válida ese día ([[MAN-12|Llevar una sesión de verificación de micropipetas]]). «💾 Guardar progreso» para seguir otro rato; «Finalizar la verificación» cuando haya resultado.',
          '**Resultado**: queda añadido a la incidencia. **OK**: se puede cerrar la incidencia como resuelta y dejar la pipeta «Operativo»; etiqueta con la fecha y «OK». **No OK**: la pipeta sigue fuera de servicio y la incidencia, abierta: otra reparación, el servicio técnico o la baja.',
          '**Al cerrar la incidencia**: la app no deja cerrarla como resuelta con la pipeta «Operativo» sin una verificación extraordinaria OK. Sí deja descartarla (si al final no había avería) o cerrarla dejando la pipeta fuera de servicio.',
        ],
      },
    ],
  };
  // Las capturas del bloque del profesorado van como pasos finales de su versión.
  man10Prof.pasos = [
    ...man10.pasos,
    {
      texto: '**Solo profesorado — tornillo de ajuste.** Si la app pregunta «¿Tiene tornillo de ajuste bajo la tapa del émbolo?», mirarlo y contestar.',
      img: I + '08-tornillo.png',
      alt: 'Resultado de la pipeta AJUSTAR con la pregunta del tornillo de ajuste y los botones Sí, tiene y No tiene',
    },
    {
      texto: '**Solo profesorado — tras una reparación.** En el hilo de la incidencia de la pipeta, «🧪 Hacer la verificación extraordinaria». Mientras no haya una que salga OK, el cierre propone dejar la pipeta como está.',
      img: I + '09-extra-hilo.png',
      alt: 'Hilo de la incidencia de PIP-035 con el recuadro Verificación extraordinaria y su botón señalados',
    },
    {
      texto: '**La verificación extraordinaria** se rellena como la anual, con 10 réplicas a cada volumen; arriba dice a qué incidencia va.',
      img: I + '10-extra-formulario.png',
      alt: 'Verificación extraordinaria de PIP-035 con el aviso de la incidencia INC-EJ5 y las diez filas de réplicas',
    },
  ];
  man10Prof.relacionado = [
    ...man10.relacionado.slice(0, 2),
    ['Si no es OK', [['INC-1', 'Avisar de una avería']]],
    ['Antes de la primera sesión', [['MAN-11', 'Preparar las disoluciones de verificación del curso']]],
  ];

  const man11 = {
    titulo: 'Preparar las disoluciones de verificación de micropipetas del curso',
    quien: ['Profesorado, Gestor y Administrador. El alumnado puede hacer las pesadas como práctica, con el docente presente; lo registra el docente.'],
    cuando: [
      '**Una vez por curso**, antes de la primera sesión de verificación: antes del inicio de la primera evaluación en que arrancan micropipetas.',
      'Además, si a mitad de curso se acaba la disolución S-C o una disolución no pasa su comprobación (se prepara otro lote de esa).',
    ],
    antes: [
      '**Cuántos bloques de verificación tendrá el curso**: uno por cada evaluación en cuyo inicio arrancan micropipetas (sus evaluaciones de uso). Cada bloque necesita su propio juego de tubos.',
      '**Tartrazina** en polvo, agua destilada, la balanza BTC-223 (BAL-003) encendida 30 min antes y el espectrofotómetro FOT-06 encendido 20 min antes (para comprobar S-A).',
      '**Frascos para preparar** (dos de 50–100 ml, uno de 250 ml de plástico para S-C, siete de 25–50 ml) y, **para congelar**, por cada bloque, 3 tubos de 50 ml y 5 de 15 ml de polipropileno con tapón de rosca, más una caja para el congelador. Nada de vidrio en el congelador.',
      '**Rotulador** y etiquetas: cada tubo lleva disolución, bloque y fecha.',
      'Una hora y media.',
      'El procedimiento completo (cantidades, cálculos, criterios) está en el anexo A de los protocolos de micropipetas, apartados 2.2, 4.2 y 5.1.',
    ],
    pasos: [
      { texto: '**Preparar S-A** (disolución de colorante concentrada): unos 0,1 g de tartrazina y agua hasta unos 50 g, en frasco tarado, anotando las dos masas con sus tres decimales. Disolver dándole la vuelta al frasco: se disuelve enseguida.' },
      { texto: '**Preparar D1 y D2** (diluciones de S-A) y **comprobar S-A** leyendo D2 en el FOT-06: tiene que dar una absorbancia de 1,0 ± 0,2. Si no, añadir agua o colorante a S-A, volver a pesar y repetir.' },
      { texto: '**Preparar S-B, S-C y los cinco puntos de la recta (P1–P5)** con las masas de las tablas 2.2 y 4.2 del anexo A, anotando cada masa real con sus tres decimales. No hace falta clavar las masas: lo que importa es anotar las que han salido.' },
      {
        texto: '**Abrir la preparación en GestionLab**: «Equipos › Mantenimiento», última pestaña, «🧪 Verificación de pipetas».',
        img: 'MAN-11/01-entrar.png',
        alt: 'Pestañas de Mantenimiento con Verificación de pipetas señalada',
      },
      {
        texto: 'En «Preparación del curso», pulsar «+ Registrar la preparación» (si ya está, «✏️ Editar la preparación»).',
        img: 'MAN-11/02-registrar.png',
        alt: 'Página Verificación de micropipetas con el botón Registrar la preparación señalado',
      },
      {
        texto: '**Meter todas las masas.** La app calcula los factores de S-B y S-C y la fracción de cada punto de la recta. S-B debe salir cerca de 5 y S-C cerca de 20: si sale muy distinto, hay una masa mal anotada.',
        imgs: [
          { img: 'MAN-11/03-disoluciones-y-factores.png', alt: 'Tabla de disoluciones con las masas y los factores calculados F_B 4,99900 y F_C 19,99800', pie: 'Disoluciones y factores.' },
          { img: 'MAN-11/04-puntos-de-la-recta.png', alt: 'Tabla de los puntos de la recta P1 a P5 con sus masas y la f calculada', pie: 'Puntos de la recta.' },
        ],
      },
      { texto: '**Repartir en tubos, un juego por bloque**: S-A, S-B y S-C en tubos de 50 ml; P1 a P5 en tubos de 15 ml. Dejar aire en cada tubo: el agua se expande al congelarse.' },
      {
        texto: '**Pesar cada tubo vacío y después lleno y cerrado**, y anotar las dos masas en «Tubos congelados» («+ Tubos de un bloque» añade el juego de 8). Con ellas se sabrá si un tubo ha perdido agua antes de usarlo. Después, «Guardar la preparación».',
        img: 'MAN-11/05-tubos.png',
        alt: 'Tubos congelados del bloque 1 con la masa del tubo vacío y lleno y cerrado',
      },
      { texto: '**Etiquetar cada tubo** (disolución, bloque, fecha) y **congelarlos juntos en la caja**, que además los tiene a oscuras.' },
      { texto: 'D1 y D2 solo hacían falta para preparar: se desechan (la tartrazina diluida va al desagüe con agua abundante).' },
    ],
    comprobacion: [
      'En «Verificación de pipetas», la preparación del curso aparece con su fecha, los factores de S-B y S-C y los tubos de cada bloque.',
      'En el congelador hay un juego completo de 8 tubos etiquetados por cada bloque.',
    ],
    problemas: [
      ['D2 no da 1,0 ± 0,2', 'S-A está demasiado concentrada o diluida. Corregirla (añadir agua o colorante) y volver a pesar antes de preparar las demás.'],
      ['La balanza no admite el frasco de S-C', 'frasco y contenido no deben pasar de 220 g, el máximo de la BTC-223. Usar un frasco de plástico ligero.'],
      ['Se acaba S-C a mitad de curso', 'preparar un 2.º lote igual y meterlo en la app como 2.º lote («S-C, 2.º lote»); tiene su propio factor y cada verificación guarda qué lote usó.'],
      ['Se ha anotado una masa mal', 'corregirla en la app antes de la primera sesión. Si ya se ha usado, avisar a Gestión: las verificaciones de esas sesiones pueden estar mal calculadas.'],
    ],
    relacionado: [
      ['Después', [['MAN-12', 'Llevar una sesión de verificación de micropipetas'], ['MAN-10', 'Verificar una micropipeta']]],
    ],
  };

  const man12 = {
    titulo: 'Llevar una sesión de verificación de micropipetas',
    quien: ['Profesorado, Gestor y Administrador. La sesión la abre y la cierra un docente; las pipetas las verifican los grupos o el propio docente (→ [[MAN-10|Verificar una micropipeta en su revisión anual]]).'],
    cuando: [
      'Cada día que se verifican micropipetas por el método del colorante. Si ese día solo se verifican volúmenes de 500 µl o más (por pesada), basta con la temperatura del agua y la balanza.',
      '**Primer día de cada bloque**: sacar del congelador el juego de tubos de ese bloque al menos 2 h antes y dejarlo descongelar **cerrado**.',
      '**Primera sesión del curso**: además, la validación del método (anexo A, apartado 8). Se repite si se repara el FOT-06, se le cambia la lámpara o se estrenan cubetas.',
    ],
    antes: [
      'El espectrofotómetro FOT-06 encendido 20 min antes, a 427 nm; las balanzas de 1 mg encendidas 30 min antes: la BTC-223 (BAL-003) y, si ya tienen comprobada su repetibilidad, BAL-001 y BAL-005.',
      'Las dos cubetas (blanco y muestras), papel óptico, agua destilada a la temperatura de la sala y un termómetro en ella.',
      'Los tubos de disoluciones del bloque, ya a la temperatura de la sala.',
      'Qué pipetas se verifican hoy y qué disoluciones van a hacer falta (S-A, S-B o S-C, según los volúmenes: los dice la app en cada pipeta).',
      'El procedimiento completo está en el anexo A de los protocolos de micropipetas, apartados 4.3, 5.1 y 8.',
    ],
    pasos: [
      {
        texto: '**Abrir la sesión**: «Equipos › Mantenimiento» → «🧪 Verificación de pipetas» → «+ Nueva sesión».',
        img: 'MAN-12/01-nueva-sesion.png',
        alt: 'Página Verificación de micropipetas con el botón Nueva sesión señalado',
      },
      {
        texto: '**Fecha, bloque, quién la dirige, temperatura del agua (en grados enteros) y balanzas** que se usan para los tubos. Arriba, la app va diciendo si la parte fotométrica y la gravimétrica son válidas y qué disoluciones se pueden pipetear hoy.',
        img: 'MAN-12/02-datos-y-validez.png',
        alt: 'Datos de la sesión: fecha, bloque, temperatura con su Z, balanzas y la validez de la sesión',
      },
      {
        texto: '**Pesar cada tubo de disolución cerrado antes de abrirlo** y anotarlo en «Masa ahora»: la app dice si ha perdido agua (más de un 0,1 % de su contenido) y hay que desecharlo. Después, darle la vuelta 10 veces (20 si se acaba de descongelar: el colorante se concentra al congelarse).',
        img: 'MAN-12/03-tubos.png',
        alt: 'Tubos de disoluciones del bloque con la masa ahora y la pérdida OK de cada uno',
      },
      { texto: '**Blanco**: cero con la cubeta de blanco llena de agua; leer la cubeta de muestras llena de agua y anotarlo en «Blanco al empezar» (tiene que dar 0,000 ± 0,003).' },
      {
        texto: '**Recta del día**: leer P1 a P5, de menor a mayor, enjuagando la cubeta dos veces con cada uno, y anotar las absorbancias. La app calcula la recta y dice si es válida.',
        img: 'MAN-12/04-recta.png',
        alt: 'Blanco y recta del día con las absorbancias de P1 a P5 y la recta Válida señalada',
      },
      {
        texto: '**Diluciones de comprobación**: de cada disolución que se vaya a usar hoy, una dilución recién pesada (anexo A, 4.3); leerla y anotar masas y absorbancia. La app dice si la disolución sigue bien (± 0,5 %). **CV de lectura**: leer diez veces la dilución de comprobación de S-C (o la de S-B, si hoy no se usa S-C), vaciando y rellenando la cubeta, y anotar las lecturas.',
        img: 'MAN-12/05-comprobaciones-y-cv.png',
        alt: 'Diluciones de comprobación de S-A, S-B y S-C en OK y CV de lectura OK',
      },
      { texto: '**Primera sesión del curso: validación del método** (las cinco pruebas del anexo A, apartado 8), en el bloque «Validación del método» del final. Si alguna no cumple, ese día no se verifica ninguna pipeta por colorante.' },
      { texto: '**Guardar la sesión** y **repartir el trabajo**: cuando la app da la sesión por válida, los grupos verifican sus pipetas ([[MAN-10|Verificar una micropipeta en su revisión anual]]). Asignar a cada grupo una balanza y que no la cambie con la misma pipeta.' },
      { texto: '**Al terminar**: volver a leer el blanco y anotarlo en «Blanco al final»; pesar cada tubo de disolución cerrado y anotarlo en «Al cerrarlo al final» (será la masa de partida de la próxima sesión); guardar los tubos en el armario a oscuras, **sin volver a congelarlos**; guardar la sesión.' },
      { texto: '**Al acabar el bloque**: desechar lo que sobre de ese juego. El bloque siguiente usa su propio juego congelado.' },
    ],
    comprobacion: [
      'La sesión sale válida en «Verificación de pipetas», con la recta, las comprobaciones y el CV de lectura dentro de criterio, y con la lista de pipetas verificadas en ella.',
      'Los tubos de disolución tienen anotada su masa al cerrar.',
    ],
    problemas: [
      ['La recta no es válida', 'revisar cubetas (limpias, secas por fuera, misma orientación), burbujas, mezcla y lecturas, y volver a leer los puntos. Si sigue sin valer, rehacer P1–P5 ([[MAN-11|Preparar las disoluciones de verificación del curso]]) antes de verificar.'],
      ['Falla la comprobación de una disolución', 'esa no se usa hoy («✗ No vale hoy»); preparar otra de esa disolución (con su nuevo factor) o usar un tubo de reserva. **Si fallan todas en el mismo sentido**, lo que ha cambiado probablemente es la recta: rehacer P1–P5.'],
      ['Un tubo ha perdido agua', 'desecharlo y usar uno de reserva, o preparar otro.'],
      ['El CV de lectura pasa de 0,3 %', 'cubetas sucias o rayadas, burbujas, cubeta girada, lámpara del FOT-06 sin estabilizar. Corregirlo y repetir las diez lecturas.'],
      ['El blanco del final se ha movido más de 0,003', 'las verificaciones por colorante de esa sesión quedan marcadas «a repetir».'],
      ['Sin conexión', 'la página de recogida se descarga antes desde la app («⬇️ Página para recoger datos sin conexión»); los datos de la sesión se apuntan en ella y se importan después («📥 Importar de la página de recogida»), revisándolos antes de guardar.'],
    ],
    extras: [
      {
        titulo: 'Si una comprobación no cumple',
        items: ['La app lo marca «✗ No vale hoy» y esa disolución no se puede pipetear en la sesión.'],
        nota: '',
      },
    ],
    relacionado: [
      ['Antes', [['MAN-11', 'Preparar las disoluciones de verificación del curso']]],
      ['Durante', [['MAN-10', 'Verificar una micropipeta en su revisión anual']]],
    ],
  };
  // La captura de la comprobación que no cumple va en «Si una comprobación no cumple».
  man12.pasos.splice(6, 0, {
    texto: 'Si una comprobación no cumple, la app la marca «✗ No vale hoy»: esa disolución no se pipetea hoy (ver «Si algo no sale»).',
    img: 'MAN-12/06-comprobacion-no-cumple.png',
    alt: 'Comprobación de S-B con −3,74 % marcada No vale hoy',
  });
  delete man12.extras;

  AYUDA_TAREAS['MAN-10'] = { pantallas: ['mantenimiento', 'equipos', 'verif-pipetas'], versiones: {} };
  AYUDA_TAREAS['MAN-11'] = { pantallas: ['verif-pipetas'], versiones: {} };
  AYUDA_TAREAS['MAN-12'] = { pantallas: ['verif-pipetas'], versiones: {} };
  AYUDA_ORDEN_MANUALES.forEach(r => {
    AYUDA_TAREAS['MAN-10'].versiones[r] = r === 'Alumno' ? man10 : man10Prof;
    if (r !== 'Alumno') { AYUDA_TAREAS['MAN-11'].versiones[r] = man11; AYUDA_TAREAS['MAN-12'].versiones[r] = man12; }
  });
})();

// ── Estado de la página ────────────────────────────────────────────
let _ayudaManual = null;     // rol cuyo manual se está viendo
let _ayudaTarea = null;      // código de la tarea abierta, o null (índice del manual)
let _ayudaPantalla = null;   // si se llegó con «?», la pantalla de origen
let _ayudaPantallaTitulo = '';  // y su título, tomado antes de cambiar de página

function _ayudaRolPropio() {
  const r = getUserRole();
  return AYUDA_MANUALES[r] ? r : 'Alumno';
}

/** Gestor y Administrador ven todos los manuales; los demás, solo el suyo. */
function _ayudaVeTodos() {
  const r = getUserRole();
  return r === 'Gestor' || r === 'Administrador';
}

function _ayudaManualesVisibles() {
  return _ayudaVeTodos() ? AYUDA_ORDEN_MANUALES : [_ayudaRolPropio()];
}

/** Tareas (códigos) de un manual, en su orden. */
function _ayudaTareasDe(rol) {
  return (AYUDA_MANUALES[rol]?.secciones || []).flatMap(s => s.tareas)
    .filter(c => AYUDA_TAREAS[c]?.versiones?.[rol])
    // Sin las tareas de los módulos apagados en Configuración (js/configuracion.js)
    .filter(c => typeof tareaAyudaVisible !== 'function' || tareaAyudaVisible(AYUDA_TAREAS[c].pantallas || []));
}

function _ayudaEsc(t) {
  // textoConMarca: el manual dice «GestionLab»; se muestra con el nombre de esta instalación.
  return textoConMarca(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** **negrita** y [[COD|texto]] → enlace a la tarea si está en el manual que se ve. */
function _ayudaTxt(t) {
  return _ayudaEsc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[([A-Z]{3}-\d+)\|(.+?)\]\]/g, (_, cod, txt) =>
      _ayudaTareasDe(_ayudaManual).includes(cod)
        ? `<a href="#" onclick="abrirTareaAyuda('${cod}');return false">${txt}</a>`
        : `<em>${txt}</em>`);
}

function _ayudaLista(items, numerada) {
  const tag = numerada ? 'ol' : 'ul';
  return `<${tag} class="ayuda-lista">${items.map(i => `<li>${_ayudaTxt(i)}</li>`).join('')}</${tag}>`;
}

function _ayudaImg(img, alt) {
  const src = _AYUDA_IMG + img;
  return `<a class="ayuda-captura" href="${src}" target="_blank" rel="noopener" title="Abrir la imagen a tamaño completo">
    <img src="${src}" alt="${_ayudaEsc(alt)}" loading="lazy"></a>`;
}


// ── Render ─────────────────────────────────────────────────────────
function renderAyuda() {
  const cont = document.getElementById('page-ayuda');
  if (!cont) return;
  const visibles = _ayudaManualesVisibles();
  if (!_ayudaManual || !visibles.includes(_ayudaManual)) _ayudaManual = _ayudaRolPropio();
  if (_ayudaTarea && !AYUDA_TAREAS[_ayudaTarea]?.versiones?.[_ayudaManual]) _ayudaTarea = null;

  const selector = visibles.length > 1 ? `
    <label class="ayuda-selector">Ver el manual de
      <select onchange="_ayudaCambiarManual(this.value)">
        ${visibles.map(r => `<option value="${r}" ${r === _ayudaManual ? 'selected' : ''}>${_ayudaEsc(AYUDA_MANUALES[r].titulo.replace(/^Manual (del |de la |de )/, '').replace(/^./, c => c.toUpperCase()))}${r === _ayudaRolPropio() ? ' (el tuyo)' : ''}</option>`).join('')}
      </select>
    </label>` : '';

  cont.innerHTML = `<div class="ayuda">${selector}${_ayudaTarea ? _ayudaHtmlTarea(_ayudaTarea) : _ayudaHtmlIndice()}</div>`;
}

function _ayudaHtmlIndice() {
  const man = AYUDA_MANUALES[_ayudaManual];
  const codigos = _ayudaTareasDe(_ayudaManual);
  let filtro = '';
  let lista = codigos;
  if (_ayudaPantalla) {
    lista = codigos.filter(c => AYUDA_TAREAS[c].pantallas.includes(_ayudaPantalla));
    filtro = `<div class="ayuda-filtro">Tareas que pasan por «${_ayudaEsc(_ayudaPantallaTitulo || _ayudaPantalla)}»
      · <a href="#" onclick="_ayudaQuitarFiltro();return false">ver el manual entero</a></div>`;
  }
  const secciones = (man.secciones || []).map(s => {
    const t = s.tareas.filter(c => lista.includes(c));
    if (!t.length) return '';
    return `<div class="ayuda-seccion"><div class="ayuda-seccion-titulo">${_ayudaEsc(s.titulo)}</div>
      ${t.map(c => `<a href="#" class="ayuda-tarea-enlace" onclick="abrirTareaAyuda('${c}');return false">
        ${_ayudaEsc(AYUDA_TAREAS[c].versiones[_ayudaManual].titulo)}<span>›</span></a>`).join('')}</div>`;
  }).join('');
  const vacio = !codigos.length
    ? `<p class="ayuda-vacio">Este manual todavía está en preparación.${_ayudaVeTodos() ? ' Mientras, puedes ver el manual del alumnado en «Ver el manual de».' : ''}</p>`
    : (!lista.length ? `<p class="ayuda-vacio">Todavía no hay tareas de esta pantalla en este manual.</p>` : '');
  return `<div class="card ayuda-card">
    <h2 class="ayuda-h1">📘 ${_ayudaEsc(man.titulo)}</h2>
    ${man.intro ? `<p class="ayuda-intro">${_ayudaEsc(man.intro)}</p>` : ''}
    ${filtro}${secciones}${vacio}
  </div>`;
}

function _ayudaHtmlTarea(cod) {
  const v = AYUDA_TAREAS[cod].versiones[_ayudaManual];
  const bloque = (titulo, html) => html ? `<section class="ayuda-bloque"><h3>${titulo}</h3>${html}</section>` : '';
  const pasos = `<ol class="ayuda-pasos">${v.pasos.map(p => `<li>
      <div>${_ayudaTxt(p.texto)}</div>
      ${(p.lista || []).length ? _ayudaLista(p.lista) : ''}
      ${p.nota ? `<div class="ayuda-nota">${_ayudaTxt(p.nota)}</div>` : ''}
      ${p.img ? _ayudaImg(p.img, p.alt) : ''}
      ${(p.imgs || []).length ? `<div class="ayuda-galeria">${p.imgs.map(i => `<figure>${_ayudaImg(i.img, i.alt)}<figcaption>${_ayudaTxt(i.pie)}</figcaption></figure>`).join('')}</div>` : ''}
    </li>`).join('')}</ol>`;
  // Bloques extra del guion: una lista (items) o una tabla (tabla: { cabeceras, filas }),
  // con una nota opcional debajo.
  const tabla = t => `<div class="ayuda-tabla-wrap"><table class="ayuda-tabla"><thead><tr>${t.cabeceras.map(c => `<th>${_ayudaEsc(c)}</th>`).join('')}</tr></thead>
    <tbody>${t.filas.map(f => `<tr>${f.map(c => `<td>${_ayudaTxt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  // `extrasAntes` va después de «Cuándo» (p. ej. «Qué se apunta» de STO-2); `extrasTrasAntes`,
  // después de «Antes de empezar» («Normas que no cambian» de RES-1); `extras`, tras los pasos.
  const extrasDe = lista => (lista || []).map(x => bloque(_ayudaEsc(x.titulo),
    (x.intro ? `<p class="ayuda-p">${_ayudaTxt(x.intro)}</p>` : '') +
    (x.tabla ? tabla(x.tabla) : _ayudaLista(x.items, x.numerada)) +
    (x.nota ? `<p class="ayuda-p">${_ayudaTxt(x.nota)}</p>` : ''))).join('');
  const extras = extrasDe(v.extras);
  const problemas = (v.problemas || []).length ? `<ul class="ayuda-lista">${v.problemas.map(([q, r]) =>
    `<li><strong>${_ayudaTxt(q)}</strong>: ${_ayudaTxt(r)}</li>`).join('')}</ul>` : '';
  const relacionado = (v.relacionado || []).length ? `<ul class="ayuda-lista ayuda-relacionado">${v.relacionado.map(([etq, refs]) =>
    `<li><span>${_ayudaEsc(etq)}:</span> ${refs.map(([c, t]) => _ayudaTxt(`[[${c}|${t}]]`)).join(' · ')}</li>`).join('')}</ul>` : '';
  const volver = _ayudaPantalla
    ? `<a href="#" onclick="_ayudaVolverIndice();return false">← Tareas de esta pantalla</a>`
    : `<a href="#" onclick="_ayudaVolverIndice();return false">← ${_ayudaEsc(AYUDA_MANUALES[_ayudaManual].titulo)}</a>`;
  return `<div class="ayuda-volver">${volver}</div>
    <article class="card ayuda-card ayuda-articulo">
      <h2 class="ayuda-h1">${_ayudaEsc(v.titulo)}</h2>
      ${bloque('Quién', _ayudaLista(v.quien))}
      ${bloque('Cuándo', _ayudaLista(v.cuando))}
      ${extrasDe(v.extrasAntes)}
      ${bloque('Antes de empezar', _ayudaLista(v.antes))}
      ${extrasDe(v.extrasTrasAntes)}
      ${bloque('Pasos', pasos)}
      ${extras}
      ${bloque('Comprobación', _ayudaLista(v.comprobacion) + (v.comprobacionImg ? _ayudaImg(v.comprobacionImg.img, v.comprobacionImg.alt) : ''))}
      ${bloque('Si algo no sale', problemas)}
      ${bloque('Relacionado', relacionado)}
    </article>`;
}

// ── Navegación ─────────────────────────────────────────────────────
function abrirTareaAyuda(cod) {
  if (!AYUDA_TAREAS[cod]?.versiones?.[_ayudaManual]) return;
  _ayudaTarea = cod;
  renderAyuda();
  document.querySelector('.main')?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
}

function _ayudaVolverIndice() {
  _ayudaTarea = null;
  renderAyuda();
  window.scrollTo(0, 0);
}

function _ayudaQuitarFiltro() {
  _ayudaPantalla = null;
  _ayudaTarea = null;
  renderAyuda();
}

function _ayudaCambiarManual(rol) {
  _ayudaManual = rol;
  _ayudaTarea = null;
  renderAyuda();
}

/** Entrada por el menú lateral: el manual propio, desde el principio. */
function _ayudaAlEntrarPorMenu() {
  _ayudaPantalla = null;
  _ayudaTarea = null;
  _ayudaManual = _ayudaRolPropio();
}

/** Botón «?» de la barra superior: tareas del manual propio que pasan por la pantalla
 *  actual. Si hay una sola, se abre directamente. */
function abrirAyudaPantalla() {
  const actual = document.querySelector('.page.active')?.id.replace(/^page-/, '');
  if (actual === 'ayuda') return;
  _ayudaManual = _ayudaRolPropio();
  _ayudaPantalla = actual || null;
  _ayudaPantallaTitulo = document.getElementById('page-title')?.textContent || '';
  const deEsta = _ayudaTareasDe(_ayudaManual).filter(c => AYUDA_TAREAS[c].pantallas.includes(actual));
  _ayudaTarea = deEsta.length === 1 ? deEsta[0] : null;
  showPage('ayuda', { desdeBotonAyuda: true });
}
