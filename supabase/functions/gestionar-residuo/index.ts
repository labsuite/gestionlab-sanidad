// Módulo Residuos. "añadir_adicion" (registrar un residuo en un contenedor) y
// "crear_consulta" (avisar a la gestora de un residuo desconocido) están
// abiertas a cualquier sesión válida — ver los botones sin gating de rol en
// renderResiduosContenedores/renderResiduosGuia (js/residuos.js). El resto
// (tipos de residuo) es Admin/Gestor, y los contenedores (crear/editar/cerrar/
// eliminar/recogida) también son Admin/Gestor (canEdit en
// renderResiduosContenedores; el Profesor solo puede "+ Añadir residuo").
// "resolver_consulta" es Admin/Gestor.
import { requireValidSession, requireAdminOrGestor, autorRegistro, identificarUsuario, nombreCorto, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";

function generarId(prefijo: string): string {
  return prefijo + Date.now().toString(36).toUpperCase().slice(-6);
}

// gemini-1.5-flash y gemini-2.5-flash ya no están disponibles para claves nuevas (Google
// los retiró) — mismo modelo ya confirmado en supabase/functions/leer-documento-proveedor
// el 2026-08-19. Si esto vuelve a dar 404 "is not found for API version v1beta", comprobar
// modelos vigentes con GET /v1beta/models?key=... antes de asumir otra causa.
const GEMINI_MODELO = "gemini-3.6-flash";

// La clave nunca sale de este servidor — el chat del consultorio de residuos
// (js/residuos.js) manda aquí el historial y solo recibe el texto de vuelta.
// Cadena de modelos por uso. Si el principal se cuelga o está saturado, se
// pasa al siguiente, siempre dentro del presupuesto total.
// · Chat: la persona espera con el modal abierto. Respaldo con modelos "lite"
//   (2026-11-19: todos los "flash" se colgaban a la vez y
//   gemini-flash-lite-latest contestaba en ~7 s; los "pro" dan 429 de cuota).
// · Comprobación al añadir a un contenedor: SOLO el modelo principal. Decide si
//   algo se puede tirar ahí y, si la IA no contesta, ya hay alternativa segura
//   (validación determinista o preguntar al profesorado); no se deja ese
//   veredicto a un modelo más ligero.
type IntentoGemini = { modelo: string; timeoutMs: number; esperaMs?: number };
type TiemposGemini = { presupuestoMs: number; intentos: IntentoGemini[] };
const TIEMPOS_CHAT: TiemposGemini = {
  presupuestoMs: 60_000,
  intentos: [
    { modelo: GEMINI_MODELO, timeoutMs: 20_000 },
    { modelo: "gemini-flash-lite-latest", timeoutMs: 20_000, esperaMs: 500 },
    { modelo: "gemini-3.5-flash-lite", timeoutMs: 20_000, esperaMs: 500 },
  ],
};
const TIEMPOS_COMPROBACION: TiemposGemini = {
  presupuestoMs: 35_000,
  intentos: [
    { modelo: GEMINI_MODELO, timeoutMs: 25_000 },
    { modelo: GEMINI_MODELO, timeoutMs: 25_000, esperaMs: 2000 },
  ],
};

async function llamarGeminiChat(history: unknown, tiempos: TiemposGemini = TIEMPOS_CHAT): Promise<string> {
  const limite = Date.now() + tiempos.presupuestoMs;
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) throw new Error("Falta configurar GEMINI_API_KEY en los secretos del proyecto");
  const cuerpo = JSON.stringify({
    contents: history,
    // thinkingLevel "low": sin esto, gemini-3.6-flash gasta una parte variable del
    // presupuesto de tokens en "pensar" internamente antes de responder, y con
    // maxOutputTokens ajustado el texto visible puede quedar cortado a media frase
    // (visto en pruebas reales) — mismo ajuste ya usado en leer-documento-proveedor.
    generationConfig: { maxOutputTokens: 2048, temperature: 0.2, thinkingConfig: { thinkingLevel: "low" } },
  });

  // Timeout explícito por intento: si Gemini no responde, el worker de Supabase
  // acaba matando todo el isolate con WORKER_RESOURCE_LIMIT (un 546 sin cuerpo
  // útil) en vez de dejar que este throw lo capture el llamador.
  let ultimoError = "";
  for (const { modelo, timeoutMs, esperaMs } of tiempos.intentos) {
    if (esperaMs) await new Promise((r) => setTimeout(r, esperaMs));
    const restante = limite - Date.now();
    if (restante < 5000) break; // no da tiempo a otro intento útil
    const ctrl = new AbortController();
    const timeoutId = setTimeout(() => ctrl.abort(), Math.min(timeoutMs, restante));
    let respuesta: Response;
    try {
      respuesta = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${geminiKey}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal, body: cuerpo },
      );
    } catch (e) {
      ultimoError = e instanceof DOMException && e.name === "AbortError"
        ? "Gemini no respondió a tiempo"
        : (e instanceof Error ? e.message : String(e));
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
    if (respuesta.status === 503 || respuesta.status === 429 || respuesta.status === 500) {
      ultimoError = `Gemini devolvió ${respuesta.status} (sobrecarga temporal)`;
      await respuesta.body?.cancel().catch(() => {});
      continue;
    }
    if (!respuesta.ok) {
      // p.ej. 404 si Google retira un modelo de la cadena: probar el siguiente.
      const detalle = await respuesta.text().catch(() => "");
      ultimoError = `${modelo} devolvió un error (${respuesta.status}): ${detalle.slice(0, 300)}`;
      continue;
    }
    try {
      return extraerTextoGemini(await respuesta.json());
    } catch (e) {
      // 200 pero sin texto aprovechable (respuesta vacía / cortada por MAX_TOKENS
      // gastado en "pensar" bajo carga) — reintentar, suele salir bien al segundo.
      ultimoError = e instanceof Error ? e.message : String(e);
      continue;
    }
  }
  throw new Error(ultimoError || "Gemini no disponible tras varios intentos");
}

function extraerTextoGemini(
  data: { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[] },
): string {
  const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  const finishReason = data?.candidates?.[0]?.finishReason;
  if (!texto) throw new Error(`Gemini no devolvió contenido interpretable (finishReason: ${finishReason || "desconocido"})`);
  if (finishReason === "MAX_TOKENS") throw new Error("La respuesta de Gemini se cortó por longitud (MAX_TOKENS) — sube maxOutputTokens");
  return texto;
}

// ── Compatibilidad de residuos dentro de un mismo contenedor ──
// Valores idénticos letra por letra a las claves de _GHS en js/residuos.js.
const GHS_INCOMPATIBLES: [string, string][] = [
  ["Comburente", "Inflamable"],
  ["Comburente", "Explosivo"],
  ["Corrosivo", "Comburente"],
  ["Explosivo", "Inflamable"],
  ["Explosivo", "Corrosivo"],
];
// Ya no hay categorías "exclusivas" (CMR/citotóxico solos en su contenedor): esa
// regla era de la app, no del gestor, y chocaba con sus normas de 2026-10-01
// (agua con formol en Inertes, tinciones mezcladas en Aguas).

// La matriz solo tiene sentido donde el contenido se MEZCLA de verdad (líquido a
// granel en garrafa). En bidones azules, bolsas, cubos y punzantes cada cosa va en
// su propio envase cerrado: ahí no hay reacción posible y la matriz bloqueaba sin
// motivo (p. ej. etanol:éter en el salvavidas después de un permanganato).
const CATEGORIAS_A_GRANEL = ["Aguas Laboratorio - Tinciones", "Aguas Laboratorio - Equipos", "Bidón no halogenados", "Bidón ácidos", "Bidón halogenados", "Garrafa 5 L - Etanol", "Garrafa 5 L - X-Free", "Garrafa 5 L - Parafina"];
function contenidoSeMezcla(categoria: string | null, formato: string | null): boolean {
  const f = (formato || "").toLowerCase();
  if (f.includes("garrafa")) return true;
  if (["bidón", "bidon", "bolsa", "cubo", "rígido", "rigido", "punzantes", "ballesta"].some((k) => f.includes(k))) return false;
  return CATEGORIAS_A_GRANEL.includes(categoria || "");
}

// Lejía/hipoclorito + ácido desprende cloro. Los pictogramas GHS no lo distinguen
// (los dos son "Corrosivo"), así que se reconoce por el texto de la ficha o el que
// escribe la persona. Solo cuenta donde el contenido se mezcla (contenidoSeMezcla).
const RE_HIPOCLORITO = /hipoclorito|lej[ií]a/i;
const RE_ACIDO = /[áa]cid|\bhcl\b|h2so4|acidific/i;
const RE_ACIDOS_NUCLEICOS = /[áa]cidos? nucleicos?/gi;
function claseCloro(texto: string): "hipoclorito" | "acido" | null {
  const t = (texto || "").replace(RE_ACIDOS_NUCLEICOS, "");
  if (RE_HIPOCLORITO.test(t)) return "hipoclorito";
  if (RE_ACIDO.test(t)) return "acido";
  return null;
}

function parseRiesgo(riesgo: string | null): string[] {
  return (riesgo || "").split(",").map((s) => s.trim()).filter(Boolean);
}

function chequearIncompatibilidad(
  riesgosNuevo: string[],
  riesgosExistentes: string[][],
): string | null {
  for (const [a, b] of GHS_INCOMPATIBLES) {
    const nuevoTieneA = riesgosNuevo.includes(a);
    const nuevoTieneB = riesgosNuevo.includes(b);
    const existeA = riesgosExistentes.some((r) => r.includes(a));
    const existeB = riesgosExistentes.some((r) => r.includes(b));
    if ((nuevoTieneA && existeB) || (nuevoTieneB && existeA)) {
      return `el contenedor ya tiene un residuo "${nuevoTieneA ? b : a}" y el nuevo es "${nuevoTieneA ? a : b}"`;
    }
  }
  return null;
}

// ── Comprobación con IA al añadir a un contenedor concreto ──
// Segunda capa, por encima de la validación determinista de arriba: Gemini revisa
// si el residuo (del catálogo o descrito en texto libre) encaja de verdad en ESE
// contenedor, teniendo en cuenta lo que ya lleva dentro. Devuelve [OK] o
// [BLOQUEO|categoria=..|contenedor_sugerido=..]. La clave nunca sale del servidor.

// Réplica de _WARNINGS_FORMATO en js/residuos.js (matching parcial, minúsculas).
const WARNINGS_FORMATO: { match: string; texto: string }[] = [
  { match: "bidón azul", texto: "Los líquidos van en su propio bote cerrado y rotulado dentro del bidón; no verter directamente." },
  { match: "cubo con tapa", texto: "No cerrar la tapa hasta que esté lleno y listo para Consenur; dejarla apoyada." },
  { match: "contenedor rígido", texto: "No cerrar la tapa hasta que esté lleno y listo para Consenur; dejarla apoyada." },
  { match: "bolsa plástica", texto: "Las tres bolsas de químicos son iguales: cada una lleva marcada con una X para qué es (envases de plástico, envases metálicos, o guantes/papel/absorbentes); aquí SOLO lo de su casilla. Que no se acumule líquido en el fondo (frascos bien cerrados); lo manchado de disolventes volátiles, antes en bolsa zip." },
  { match: "garrafa", texto: "Mantener bien cerrada entre adiciones; zona ventilada, lejos de calor e ignición." },
];
// Normas generales del gestor de residuos (2026-10-01). Réplica de _NORMAS_GESTOR
// en js/residuos.js (consultorio y tarjeta de la Guía): mantener las dos iguales.
const NORMAS_GESTOR = `- Aguas de laboratorio: las mezclas acuosas, en DOS garrafas. TINCIONES: todo lo de las tinciones, incluidas las fracciones con etanol o metanol, las ácidas y las de fenol, y los kits de tinción aunque no se sepa qué lleva cada bote: el protocolo ya las mezcla en el cristalizador y pueden ir juntas mientras no reaccionen entre sí (el gestor separa luego las fases, que decantan por densidad). EQUIPOS: lo que generan los aparatos automáticos de diagnóstico (autoanalizadores, citómetro, coagulómetros, la botella del lavador de placas del ELISA), restos de kits de diagnóstico, tampones, medios… La de Equipos lleva la lejía de la limpieza de los aparatos: por eso NADA ácido va en ella, y lo ácido (las tinciones) va siempre a la de Tinciones.
- Muestras en formol — contenedor cuadrado azul (va a incinerar): SOLO formol o etanol CON muestras dentro (y los citotóxicos, que casi no usamos). Va a incinerar porque en el autoclave u otros tratamientos el formol se libera y daña ojos y pulmones de quien trabaja. OJO: Formol SIN muestras (aunque las haya tenido) y el agua con restos de formol → bidón de no halogenados ("Bidón no halogenados"). El etanol sin muestra, a su garrafa de 5 L de etanol ("Garrafa 5 L - Etanol").
- Garrafas de 5 L — etanol, X-Free y parafina, cada una para una cosa ("Garrafa 5 L - Etanol", "Garrafa 5 L - X-Free", "Garrafa 5 L - Parafina"): gastamos mucho etanol, X-Free y parafina (anatomía patológica): no merece la pena hacer botecitos para los bidones. Sus restos se vierten en garrafas de 5 L, las mismas en que viene el etanol, y se cierran con parafilm. Como las bolsas, cada garrafa es para UNA sola cosa: una de etanol, otra de X-Free y otra de parafina; no se mezclan. OJO: solo valen garrafas con el símbolo UN (las del etanol); las de X-Free no sirven, son de un plástico peor.
- Bidón de envases de vidrio vacíos ("Bidón vidrio vacío"): bidón de ballesta del 207 para los envases de vidrio vacíos que contuvieron productos químicos.
- Bolsas de químicos — tres bolsas, cada una para una cosa: las bolsas son iguales, pero cada una se marca con una X en su etiqueta para UNA sola cosa: (1) envases de plástico vacíos que contuvieron sustancias peligrosas ("Bolsa químicos - Envases de plástico"); (2) envases metálicos (aluminio) vacíos que las contuvieron ("Bolsa químicos - Envases metálicos"); (3) guantes, papel, filtros, absorbentes, ropa de protección… manchados con sustancias peligrosas ("Bolsa químicos - Guantes, papel y absorbentes"). La casilla de decapado y pintura no nos toca. OJO: mira la X antes de echar nada: la misma bolsa NO vale para las tres cosas. Que NO se acumule líquido en el fondo: los frascos, botellas y botes, bien cerrados. Los guantes o el papel manchados de disolventes volátiles, antes en una bolsa zip (la bolsa va abierta). Un guante que no ha tocado nada peligroso no va aquí.
- Cómo reconocer los contenedores por el color: contenedores rígidos que se cierran para siempre: NEGROS → van a autoclavar; AZULES del mismo estilo → van a incinerar. Los AZULES DE BALLESTA y las BOLSAS → químicos.
- Punzantes — contenedor amarillo: puede ir cualquier punzante, esté contaminado o no. Bisturís y cuchillas de microtomo, siempre aquí: son muy cortantes. OJO: para que nos cobren menos, los portas NO contaminados (con el material ya fijado) pueden seguir yendo a la basura, protegidos para que nadie se corte (categoría "Basura normal"); los que no puedan ir a la basura, aquí. Las secciones histológicas y los bloques de parafina solo llevan trazas de X-Free: a la basura sin más.
- El salvavidas: bote azul de ballesta "Reactivos de laboratorio": para cantidades pequeñas (menos de 1 L, más o menos) de algo que no tienes claro dónde meter — p. ej. permanganato, β-mercaptoetanol. En el catálogo es la categoría "Reactivos de laboratorio" (antes "Frasco Propio"). OJO: siempre dentro de un frasco bien, bien cerrado y resistente (un Falcon, un frasco de plástico) o de vidrio protegido.
- Fregadero: La lejía diluida (desinfección de superficies) va al fregadero con abundante agua, sola: nunca la mezcles antes con ácidos ni con otros residuos (desprende cloro). La lejía concentrada, al salvavidas.`;

// Por qué existe cada categoría (palabras del gestor), para que el bloqueo fijo de
// Nivel 1 no se quede en un "no coinciden" sin explicación.
const MOTIVO_CATEGORIA: Record<string, string> = {
  "Aguas Laboratorio - Tinciones": "La garrafa de Tinciones recoge todo lo de las tinciones, que suele ser ácido: por eso no va con la de Equipos, que lleva lejía.",
  "Aguas Laboratorio - Equipos": "La garrafa de Equipos recoge lo que generan los aparatos de diagnóstico (incluida la botella del lavador del ELISA), kits y tampones; lleva la lejía de su limpieza, así que nada ácido.",
  "Bidón no halogenados": "El bidón de no halogenados recoge los disolventes sin cloro, también el formol sin muestra; el etanol, el X-Free y la parafina van cada uno a su garrafa de 5 L.",
  "Bidón halogenados": "El bidón de halogenados es solo para disolventes con cloro (cloroformo, Carnoy…).",
  "Bidón ácidos": "El bidón de ácidos recoge los ácidos que no son de tinción.",
  "Bidón vidrio vacío": "El bidón de vidrio es solo para envases de vidrio vacíos que contuvieron productos químicos.",
  "Garrafa 5 L - Etanol": "Esta garrafa de 5 L es solo para restos de etanol; el X-Free y la parafina van cada uno a su garrafa.",
  "Garrafa 5 L - X-Free": "Esta garrafa de 5 L es solo para restos de X-Free; el etanol y la parafina van cada uno a su garrafa.",
  "Garrafa 5 L - Parafina": "Esta garrafa de 5 L es solo para la parafina usada; el etanol y el X-Free van cada uno a su garrafa.",
  "Contenedor negro (autoclave)": "El contenedor negro, con bolsa de autoclave, es para residuos biosanitarios: cultivos, muestras, material que las tocó y ropa o EPI con sangre.",
  "Muestras en formol": "El contenedor cuadrado azul es SOLO para formol o etanol con la muestra dentro: va a incinerar.",
  "Bolsa químicos - Envases de plástico": "Esta bolsa está marcada solo para envases de plástico vacíos que contuvieron químicos; los metálicos y los guantes o papel van cada uno a su bolsa.",
  "Bolsa químicos - Envases metálicos": "Esta bolsa está marcada solo para envases metálicos (aluminio) vacíos que contuvieron químicos; los de plástico van a la otra bolsa.",
  "Bolsa químicos - Guantes, papel y absorbentes": "Esta bolsa está marcada solo para guantes, papel, filtros y absorbentes manchados de químicos; los envases vacíos van a su bolsa de plástico o de metálicos.",
  "Reactivos de laboratorio": "El salvavidas es para cantidades pequeñas de químicos, cada uno en su frasco bien cerrado (oxidantes incluidos).",
  "Residuo Cortante": "Lo que corta o pincha va siempre al contenedor amarillo de punzantes.",
  "Basura normal": "Esto no va a ningún contenedor: a la basura normal (los portas, protegidos para que nadie se corte).",
  "Fregadero": "Esto no va a ningún contenedor: al fregadero con abundante agua, solo.",
};

function getWarningFormato(formato: string | null): string | null {
  const f = (formato || "").toLowerCase();
  if (!f) return null;
  return WARNINGS_FORMATO.find((w) => f.includes(w.match))?.texto || null;
}

interface ContextoIA {
  contenedor: { categoria: string; lab: string; formato: string | null; seMezcla: boolean };
  contenidoActual: { nombre: string; riesgo: string; detalle: string }[];
  itemCatalogo: { nombre: string; riesgo: string; contenedorTipo: string; detalle: string } | null;
  textoLibre: string | null;
  catalogo: { nombre: string; riesgo: string; contenedorTipo: string; detalle: string }[];
  contenedoresActivos: { categoria: string; lab: string; formato: string | null }[];
  excepciones: { que: string; motivo: string }[];
}

function construirHistoryComprobacionIA(ctx: ContextoIA): unknown[] {
  const cont = ctx.contenedor;
  const aviso = getWarningFormato(cont.formato);
  const dentro = ctx.contenidoActual.length
    ? ctx.contenidoActual.map((t) => `- ${t.nombre} | Riesgo GHS: ${t.riesgo || "ninguno"}${t.detalle ? " | Detalle: " + t.detalle : ""}`).join("\n")
    : "(el contenedor está vacío o no tiene adiciones registradas)";
  const aAnadir = ctx.itemCatalogo
    ? `- Tipo del catálogo: ${ctx.itemCatalogo.nombre} | Riesgo GHS: ${ctx.itemCatalogo.riesgo || "ninguno"} | Contenedor asignado en el catálogo: ${ctx.itemCatalogo.contenedorTipo || "sin asignar"}${ctx.itemCatalogo.detalle ? " | Detalle: " + ctx.itemCatalogo.detalle : ""}`
    : "";
  const aAnadirLibre = ctx.textoLibre ? `- Descrito por la persona en texto libre: "${ctx.textoLibre}"` : "";
  // El catálogo completo con todos los Detalle son ~23k caracteres y hace que
  // gemini-3.6-flash tarde mucho o devuelva 503 bajo carga. Se manda el Detalle
  // solo de los tipos que importan para este contenedor (misma categoría de
  // destino o ya presentes dentro); del resto basta nombre|riesgo|contenedor
  // para poder señalar a dónde llevarlo si no encaja aquí.
  const dentroNombres = new Set(ctx.contenidoActual.map((t) => t.nombre));
  const catalogo = ctx.catalogo
    .map((t) => {
      const relevante = t.contenedorTipo === ctx.contenedor.categoria || dentroNombres.has(t.nombre);
      const detalle = relevante && t.detalle ? " | Detalle: " + t.detalle : "";
      return `- ${t.nombre} | Riesgo: ${t.riesgo || "ninguno"} | Contenedor: ${t.contenedorTipo || "sin asignar"}${detalle}`;
    })
    .join("\n");
  const activos = ctx.contenedoresActivos.length
    ? ctx.contenedoresActivos.map((c) => `- Lab ${c.lab} · ${c.categoria}${c.formato ? " (" + c.formato + ")" : ""}`).join("\n")
    : "(no hay contenedores activos registrados)";
  const excepciones = ctx.excepciones.length
    ? ctx.excepciones.map((e) => `- ${e.que}${e.motivo ? ` (se había objetado: ${e.motivo})` : ""}`).join("\n")
    : "(ninguno)";

  const systemText = `Eres el validador de residuos de un laboratorio de FP sanitaria (CIFP Manuel Antonio). Alguien está a punto de tirar un residuo en un contenedor concreto. Tu única tarea es decir si es correcto tirarlo ahí o no.

CONTENEDOR DE DESTINO:
- Categoría: ${cont.categoria || "sin categoría"}
- Laboratorio: ${cont.lab || "?"}
- Formato: ${cont.formato || "sin especificar"}${aviso ? `\n- Aviso de formato: ${aviso}` : ""}
- ${cont.seMezcla ? "El contenido SE MEZCLA (líquido a granel): comprueba que no reaccione con lo que ya hay dentro." : "Cada residuo va en su propio envase cerrado: el contenido NO se mezcla, así que lo de dentro no importa para la reacción química; comprueba solo que el residuo corresponde a este contenedor y que va bien cerrado."}

LO QUE YA HAY DENTRO DE ESTE CONTENEDOR (tipos distintos ya registrados):
${dentro}

CATÁLOGO COMPLETO DE TIPOS DE RESIDUO DEL CENTRO (para localizar el contenedor correcto si este no lo es; usa el Detalle para desambiguar):
${catalogo}

CONTENEDORES ACTIVOS EN EL CENTRO:
${activos}

CASOS YA REVISADOS Y APROBADOS POR GESTIÓN para contenedores de categoría "${cont.categoria}". Si lo que se quiere añadir coincide claramente con uno de estos, considéralo COMPATIBLE y responde [OK]:
${excepciones}

NORMAS GENERALES DEL GESTOR DE RESIDUOS (acordadas con la empresa gestora; para juzgar un texto libre mandan sobre lo que sugiera el catálogo; algunos de estos contenedores existen aunque no estén en la lista de activos):
${NORMAS_GESTOR}

KITS DE TINCIÓN cuyos botes no se sabe qué llevan (todo acaba junto en el cristalizador): por defecto van a la garrafa de Tinciones. Pregunta antes qué kit/tinción es, y si en su ficha de seguridad aparece algo de esto, sepáralo: oxidantes (ácido peryódico, permanganato), ácido pícrico/Bouin o DAB → salvavidas "Reactivos de laboratorio"; xileno o formol (pasos del procesado, no tinción) → Bidón no halogenados; el X-Free → Garrafa 5 L - X-Free. Los kits que lleven plata, mercurio o cromo/dicromato son kits diagnósticos y van también a la garrafa de Tinciones (decisión de Gestión, 2026-10).

REGLAS:
- El residuo debe corresponder a la categoría del contenedor de destino. Si es un tipo del catálogo cuyo "Contenedor asignado" NO coincide con la categoría del contenedor de destino, es INCOMPATIBLE (salvo que esté en los casos aprobados de arriba).
- Solo si el contenido SE MEZCLA: el gestor permite juntar residuos distintos mientras no reaccionen entre sí (p. ej. las tinciones juntas en aguas de laboratorio, o el agua con formol en no halogenados). Lo que sí es INCOMPATIBLE: Comburente con Inflamable o con Explosivo; Corrosivo con Comburente; Explosivo con Inflamable o con Corrosivo; y lejía/hipoclorito con cualquier ácido (desprende cloro). Ser Cancerígeno / CMR o Citotóxico NO impide por sí solo compartir contenedor.
- Si la descripción en texto libre es ambigua entre varios tipos con contenedor distinto, o no describe un residuo real, es INCOMPATIBLE: mejor parar y que lo revise una persona.
- Nunca propongas verter por el desagüe ni tirar a la basura general, salvo que el "Detalle" del tipo del catálogo coincidente lo indique explícitamente o sean portas NO contaminados con el material ya fijado (norma del gestor: basura, protegidos).
- Si detectas un riesgo agudo (derrame, presión/burbujeo, olor fuerte, mezcla accidental de incompatibles), es INCOMPATIBLE y dilo con claridad.

FORMATO DE RESPUESTA — OBLIGATORIO. Tu respuesta debe EMPEZAR exactamente con una de estas dos etiquetas, sin ningún texto antes, y ser BREVE (2 a 4 frases, sin listas largas):
- [OK] → el residuo puede ir en ese contenedor. Añade una frase diciendo POR QUÉ va ahí y el aviso de formato si aplica.
- [BLOQUEO|categoria=<una de: Tóxico, Nocivo / Irritante, Inflamable, Comburente, Corrosivo, Cancerígeno / CMR, Peligroso para el medio ambiente, Explosivo, Gas comprimido, Citotóxico, Desconocido>|contenedor_sugerido=<la categoría de contenedor correcta, o "ninguno">] → el residuo NO puede ir ahí. Explica por qué NO puede ir aquí y por qué el correcto es el otro, y di a qué contenedor y laboratorio llevarlo (si existe uno activo compatible en el centro); si no existe ninguno, di que lo deje en su propio envase cerrado y rotulado en la zona de residuos pendientes y avise a su profesor/a.

SIEMPRE explica el PORQUÉ con algo concreto de este residuo — qué lleva, con qué reaccionaría, o qué norma del gestor lo decide —, no solo "no es compatible" o "va ahí": que quien lo lea entienda la razón y no lo confunda con el contenedor de al lado. P. ej.: "el agua con restos de formol ya no lleva la muestra: por eso va a no halogenados (Bidón no halogenados) y no al contenedor cuadrado azul, que es solo para formol con la muestra dentro".

Nunca uses otra etiqueta ni añadas texto antes de la etiqueta. Nunca omitas la etiqueta inicial.`;

  // El historial DEBE terminar en un turno "user" (Gemini rechaza con 400
  // "Requests ending with a model turn are not supported."): el caso concreto a
  // evaluar va como último mensaje del usuario, no dentro del systemText.
  const casoText = `CASO A EVALUAR — se quiere añadir al contenedor de categoría "${cont.categoria || "sin categoría"}" (Lab ${cont.lab || "?"}):\n${[aAnadir, aAnadirLibre].filter(Boolean).join("\n") || "(no se ha indicado qué se quiere añadir)"}`;

  return [
    { role: "user", parts: [{ text: systemText }] },
    { role: "model", parts: [{ text: "Entendido. Dame el caso a evaluar." }] },
    { role: "user", parts: [{ text: "CASO A EVALUAR — se quiere añadir al contenedor de categoría \"Aguas Laboratorio - Equipos\" (Lab 203):\n- Descrito por la persona en texto libre: \"PBS diluido sobrante de lavados, sin nada tóxico\"" }] },
    { role: "model", parts: [{ text: "[OK] El PBS diluido es un tampón acuoso de bajo riesgo, no es ácido ni reacciona con la lejía de la limpieza de los equipos: va bien en la garrafa de Equipos. Mantén la garrafa cerrada entre adiciones." }] },
    { role: "user", parts: [{ text: "CASO A EVALUAR — se quiere añadir al contenedor de categoría \"Aguas Laboratorio - Equipos\" (Lab 203):\n- Descrito por la persona en texto libre: \"formol sobrante de un bote de biopsia, ya sin la muestra\"" }] },
    { role: "model", parts: [{ text: "[BLOQUEO|categoria=Cancerígeno / CMR|contenedor_sugerido=Bidón no halogenados] El formol sin muestra no va en Aguas de Laboratorio: va a disolventes no halogenados, que en este centro es el Bidón no halogenados. Si no hay ninguno activo, déjalo en su envase cerrado y rotulado en la zona de residuos pendientes y avisa a tu profesor/a." }] },
    { role: "user", parts: [{ text: casoText }] },
  ];
}

function parseRespuestaComprobacionIA(texto: string): { ok: boolean; categoria: string; contenedorSugerido: string; cuerpo: string } {
  const limpio = (texto || "").trim();
  if (/^\[OK\]/i.test(limpio)) {
    return { ok: true, categoria: "", contenedorSugerido: "", cuerpo: limpio.replace(/^\[OK\]\s*/i, "") };
  }
  const m = /^\[BLOQUEO\|categoria=([^|\]]+)\|contenedor_sugerido=([^\]]*)\]/i.exec(limpio);
  if (m) {
    return { ok: false, categoria: m[1].trim(), contenedorSugerido: m[2].trim(), cuerpo: limpio.replace(/^\[BLOQUEO\|[^\]]*\]\s*/i, "") };
  }
  // Fail-safe: la IA respondió pero sin respetar el formato → bloquear (más seguro
  // que dejar pasar sin verificar; la persona siempre puede forzar el registro).
  return { ok: false, categoria: "Desconocido", contenedorSugerido: "ninguno", cuerpo: limpio || "No se ha podido interpretar la comprobación de la IA." };
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonError("Método no permitido", 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError("Cuerpo inválido (se esperaba JSON)", 400);
  }

  const accion = String(body.accion || "");
  const hoy = () => new Date().toISOString().split("T")[0];

  // ── Añadir residuo a un contenedor (actualiza nivel del contenedor) ──
  if (accion === "añadir_adicion") {
    const { error: authError, email, supabaseAdmin } = await requireValidSession(req);
    if (authError) return authError;

    const idContenedor = String(body.id_contenedor || "").trim();
    const idResiduo = String(body.id_residuo || "").trim();
    const descripcionLibre = String(body.descripcion_libre || "").trim();
    const nivel = String(body.nivel || "").trim();
    // Quién firma la adición lo decide el servidor, no el navegador: el
    // alumnado queda como "Alumnado" (RGPD, ver docs/proteccion-datos.md).
    const { autor: usuario } = await autorRegistro(supabaseAdmin, email, body.usuario);
    // "registrar igualmente" tras un bloqueo de la IA: salta SOLO la capa IA,
    // nunca la validación determinista de Nivel 1/2 de abajo.
    const iaOverride = body.ia_override === true;
    // El alumnado nunca salta la comprobación de la IA (ni «La IA se equivoca — registrar
    // igualmente» ni «Registrar sin comprobar»): si duda, llama al profesorado.
    // Decisiones de Paloma del 23 y el 25/11/2026: sin la IA, un residuo descrito con
    // palabras propias no lo registra un grupo (uno de la lista sí, con las reglas de abajo).
    const { rol: rolSesion } = await identificarUsuario(supabaseAdmin, email);
    const esGrupo = rolSesion === "Alumno";
    if (iaOverride && esGrupo) {
      return jsonError("Tu grupo no puede registrarlo sin la comprobación de la IA. No lo eches: pregunta al profesorado.", 403);
    }
    // true solo cuando el override viene de un bloqueo real de la IA (no de "IA no
    // disponible"): así queda registrado en excepciones_residuo_ia y alimenta el prompt.
    const registrarExcepcion = body.registrar_excepcion === true;
    const motivoIa = String(body.motivo_ia || "").trim();

    if (!idContenedor || !nivel || (!idResiduo && !descripcionLibre)) {
      return jsonError("id_contenedor, nivel y (id_residuo o descripcion_libre) son obligatorios", 400);
    }

    const { data: contenedorActual, error: errContActual } = await supabaseAdmin
      .from("contenedores_residuo").select("id_contenedor, categoria, lab, formato")
      .eq("id_contenedor", idContenedor).single();
    if (errContActual || !contenedorActual) return jsonError(`No se encontró el contenedor "${idContenedor}"`, 400);

    type TipoResiduo = { id_residuo: string; contenedor_tipo: string | null; riesgo: string | null; nombre: string; descripcion: string | null };
    let residuo: TipoResiduo | null = null;
    if (idResiduo) {
      const { data, error: errResiduo } = await supabaseAdmin
        .from("tipos_residuo").select("id_residuo, nombre, descripcion, contenedor_tipo, riesgo")
        .eq("id_residuo", idResiduo).single();
      if (errResiduo || !data) return jsonError(`No se encontró el tipo de residuo "${idResiduo}"`, 400);
      residuo = data as TipoResiduo;

      // ── Nivel 1 (determinista, bloqueo duro): categoría del contenedor ──
      if ((residuo.contenedor_tipo || "") !== (contenedorActual.categoria || "")) {
        return jsonError(
          `Esto no va aquí: según el catálogo, "${residuo.nombre}" va a "${residuo.contenedor_tipo || "sin categoría"}", no a "${contenedorActual.categoria || "sin categoría"}".` +
            (MOTIVO_CATEGORIA[residuo.contenedor_tipo || ""] ? ` ${MOTIVO_CATEGORIA[residuo.contenedor_tipo || ""]}` : ""),
          400,
        );
      }
    }

    // ── Contenido actual del contenedor (para Nivel 2 y para la IA) ──
    const { data: adicionesExistentes, error: errAdicExist } = await supabaseAdmin
      .from("adiciones_residuo").select("id_residuo, descripcion_libre").eq("id_contenedor", idContenedor);
    if (errAdicExist) return jsonError(`No se pudo comprobar el contenido actual del contenedor: ${errAdicExist.message}`, 400);

    const idsExistentesDistintos = [...new Set((adicionesExistentes || []).map((a: { id_residuo: string | null }) => a.id_residuo).filter(Boolean))]
      .filter((id) => id !== idResiduo);

    type TipoContenido = { id_residuo: string; nombre: string; descripcion: string | null; riesgo: string | null };
    let tiposExistentes: TipoContenido[] = [];
    if (idsExistentesDistintos.length > 0) {
      const { data } = await supabaseAdmin
        .from("tipos_residuo").select("id_residuo, nombre, descripcion, riesgo")
        .in("id_residuo", idsExistentesDistintos);
      tiposExistentes = (data || []) as TipoContenido[];
    }

    // ── Nivel 2 (determinista, bloqueo duro): incompatibilidad GHS — solo si hay tipo del catálogo ──
    const seMezcla = contenidoSeMezcla(contenedorActual.categoria, contenedorActual.formato);
    if (residuo && seMezcla && idsExistentesDistintos.length > 0) {
      const riesgosNuevo = parseRiesgo(residuo.riesgo);
      const riesgosExistentes = (tiposExistentes || []).map((t) => parseRiesgo(t.riesgo));
      const conflicto = chequearIncompatibilidad(riesgosNuevo, riesgosExistentes);
      if (conflicto) return jsonError(`No se puede añadir este residuo a este contenedor: ${conflicto}.`, 400);
    }

    // ── Nivel 2b (determinista): lejía/hipoclorito nunca con un ácido (cloro) ──
    if (seMezcla) {
      const claseNuevo = claseCloro(residuo ? `${residuo.nombre} ${residuo.descripcion || ""}` : descripcionLibre);
      if (claseNuevo) {
        const dentro = [
          ...tiposExistentes.map((t) => `${t.nombre} ${t.descripcion || ""}`),
          ...(adicionesExistentes || []).map((a: { descripcion_libre: string | null }) => a.descripcion_libre || ""),
        ];
        const opuesta = claseNuevo === "hipoclorito" ? "acido" : "hipoclorito";
        if (dentro.some((t) => claseCloro(t) === opuesta)) {
          return jsonError(
            claseNuevo === "hipoclorito"
              ? "No se puede añadir: este contenedor ya tiene algo ácido, y la lejía/hipoclorito con un ácido desprende cloro. Llévalo a otra garrafa sin ácidos o al salvavidas, en su frasco cerrado."
              : "No se puede añadir: este contenedor ya tiene lejía/hipoclorito, y con un ácido desprende cloro. Llévalo a otra garrafa sin lejía o al salvavidas, en su frasco cerrado.",
            400,
          );
        }
      }
    }

    // ── Capa IA: ¿de verdad se puede tirar esto en ESTE contenedor? ──
    if (!iaOverride) {
      const [{ data: catalogo }, { data: contenedoresActivos }, { data: excepcionesFilas }] = await Promise.all([
        supabaseAdmin.from("tipos_residuo").select("nombre, riesgo, contenedor_tipo, descripcion"),
        supabaseAdmin.from("contenedores_residuo").select("categoria, lab, formato").eq("estado", "activo"),
        // Solo los registros forzados que Gestión ha APROBADO enseñan a la IA
        // (decisión de Paloma, 2026-11-23); los pendientes y descartados, no.
        supabaseAdmin.from("excepciones_residuo_ia").select("id_residuo, descripcion_libre, motivo_ia")
          .eq("categoria_contenedor", contenedorActual.categoria || "").eq("estado", "aprobada"),
      ]);

      const excepcionesTipoIds = [...new Set((excepcionesFilas || []).map((e: { id_residuo: string | null }) => e.id_residuo).filter(Boolean))];
      const nombreExcepcion = new Map<string, string>();
      if (excepcionesTipoIds.length) {
        const { data: excepcionesTipos } = await supabaseAdmin
          .from("tipos_residuo").select("id_residuo, nombre").in("id_residuo", excepcionesTipoIds);
        for (const t of (excepcionesTipos || []) as { id_residuo: string; nombre: string }[]) nombreExcepcion.set(t.id_residuo, t.nombre);
      }

      const ctx: ContextoIA = {
        contenedor: { categoria: contenedorActual.categoria || "", lab: String(contenedorActual.lab || ""), formato: contenedorActual.formato, seMezcla },
        contenidoActual: (tiposExistentes || []).map((t) => ({ nombre: t.nombre, riesgo: t.riesgo || "", detalle: t.descripcion || "" })),
        itemCatalogo: residuo
          ? { nombre: residuo.nombre || "", riesgo: residuo.riesgo || "", contenedorTipo: residuo.contenedor_tipo || "", detalle: residuo.descripcion || "" }
          : null,
        textoLibre: descripcionLibre || null,
        catalogo: (catalogo || []).map((t) => ({ nombre: t.nombre, riesgo: t.riesgo || "", contenedorTipo: t.contenedor_tipo || "", detalle: t.descripcion || "" })),
        contenedoresActivos: (contenedoresActivos || []).map((c) => ({ categoria: c.categoria || "", lab: String(c.lab || ""), formato: c.formato })),
        excepciones: (excepcionesFilas || []).map((e) => ({
          que: e.id_residuo ? (nombreExcepcion.get(e.id_residuo) || e.id_residuo) : (e.descripcion_libre || "(sin descripción)"),
          motivo: e.motivo_ia || "",
        })),
      };

      let respuestaIa: string | null = null;
      try {
        respuestaIa = await llamarGeminiChat(construirHistoryComprobacionIA(ctx), TIEMPOS_COMPROBACION);
      } catch (e) {
        // IA no disponible: si hay tipo del catálogo, ya ha pasado la validación
        // determinista (Nivel 1/2) y se permite; si es solo texto libre, no hay
        // nada que lo respalde, así que se devuelve "no verificado" y decide la persona.
        const detalle = e instanceof Error ? e.message : String(e);
        console.error("Comprobación IA no disponible:", detalle);
        if (!residuo) {
          // Instalación sin IA (capa 2 apagada): no es «en este momento», es siempre.
          const sinIa = !Deno.env.get("GEMINI_API_KEY");
          return jsonOk({
            ia_no_verificado: true,
            ia_desactivada: sinIa || undefined,
            // El residuo se apunta ANTES de echarlo (25/11/2026): si no se puede comprobar, no se echa.
            mensaje: sinIa
              ? (esGrupo
                ? "Esta instalación no tiene la IA activada, así que un residuo descrito con palabras propias no se puede comprobar y tu grupo no puede registrarlo. No lo eches: elígelo de la lista (la app lo comprueba con sus reglas) o pregunta al profesorado."
                : "Esta instalación no tiene la IA activada, así que un residuo descrito con palabras propias no se puede comprobar. Si estás seguro de que va aquí, puedes registrarlo sin comprobar; si no, no lo eches: elígelo de la lista o déjalo cerrado y rotulado.")
              : esGrupo
              ? "No se ha podido comprobar con la IA en este momento, y sin esa comprobación tu grupo no puede registrar un residuo descrito con palabras propias. No lo eches: vuelve a intentarlo más tarde o pregunta al profesorado. Si el residuo está en la lista, elígelo de la lista: la app lo comprueba con sus reglas aunque la IA no responda."
              : "No se ha podido comprobar con la IA en este momento. Si estás seguro de que va aquí, puedes registrarlo sin comprobar; si no, no lo eches: déjalo cerrado y rotulado y vuelve a intentarlo más tarde.",
            detalle: body.debug === true ? detalle : undefined,
          });
        }
      }

      if (respuestaIa !== null) {
        const veredicto = parseRespuestaComprobacionIA(respuestaIa);
        if (!veredicto.ok) {
          return jsonOk({
            ia_bloqueo: true,
            mensaje: veredicto.cuerpo,
            categoria_ia: veredicto.categoria,
            contenedor_sugerido: veredicto.contenedorSugerido,
          });
        }
      }
    }

    // ── Registro de la adición ──
    const fecha = hoy();
    const datosAdicion = {
      id_adicion: generarId("AD"), id_contenedor: idContenedor,
      id_residuo: idResiduo || null,
      descripcion_libre: idResiduo ? null : (descripcionLibre || null),
      fecha, usuario: usuario || null,
      observaciones: body.observaciones ? String(body.observaciones) : null,
    };
    const { data: adicion, error: errAdicion } = await supabaseAdmin
      .from("adiciones_residuo").insert(datosAdicion).select().single();
    if (errAdicion) return jsonError(`No se pudo registrar la adición: ${errAdicion.message}`, 400);

    let excepcion = null;
    if (iaOverride && registrarExcepcion) {
      const { data: exc } = await supabaseAdmin.from("excepciones_residuo_ia").insert({
        id_excepcion: generarId("EXC"),
        id_contenedor: idContenedor,
        categoria_contenedor: contenedorActual.categoria || null,
        id_residuo: idResiduo || null,
        descripcion_libre: idResiduo ? null : (descripcionLibre || null),
        motivo_ia: motivoIa || null,
        usuario: usuario || null,
        fecha: new Date().toISOString(),
      }).select().single();
      excepcion = exc || null;
    }

    const { data: contenedor, error: errCont } = await supabaseAdmin
      .from("contenedores_residuo")
      .update({ nivel, fecha_actualizacion: fecha, actualizado_por: usuario || null })
      .eq("id_contenedor", idContenedor).select().single();
    if (errCont) return jsonError(`Adición guardada pero no se pudo actualizar el nivel: ${errCont.message}`, 400);

    return jsonOk({ adicion, contenedor, excepcion });
  }

  // ── Consultorio de residuos: proxy del chat con Gemini (cualquier sesión válida) ──
  if (accion === "consultar_ia") {
    const { error: authError } = await requireValidSession(req);
    if (authError) return authError;

    if (!Deno.env.get("GEMINI_API_KEY")) return jsonError("La IA no está activada en esta instalación (falta la clave de Gemini en el servidor).", 503);
    const history = body.history;
    if (!Array.isArray(history) || !history.length) {
      return jsonError("history es obligatorio (array de turnos role/parts)", 400);
    }
    try {
      const texto = await llamarGeminiChat(history, TIEMPOS_CHAT);
      return jsonOk({ texto });
    } catch (e) {
      const detalle = e instanceof Error ? e.message : "Error al consultar la IA";
      console.error("Chat de residuos: Gemini no disponible:", detalle);
      return jsonError(`La IA de Google (Gemini) está saturada ahora mismo y no ha contestado. Vuelve a enviar la pregunta dentro de un momento. (${detalle})`, 503);
    }
  }

  // ── Consulta de residuo desconocido (cualquiera puede avisar) ──
  if (accion === "crear_consulta") {
    const { error: authError, email, supabaseAdmin } = await requireValidSession(req);
    if (authError) return authError;

    const descripcion = String(body.descripcion || "").trim();
    const ubicacionDejado = String(body.ubicacion_dejado || "").trim();
    if (!descripcion || !ubicacionDejado) {
      return jsonError("descripcion y ubicacion_dejado son obligatorios", 400);
    }
    const prioridad = String(body.prioridad || "Normal").trim();
    // Igual que en las adiciones: el alumnado consulta como "Alumnado". La
    // consulta ya lleva `ubicacion_dejado`, que es lo que Gestión necesita.
    const { autor } = await autorRegistro(supabaseAdmin, email, body.usuario);
    const datos = {
      id_consulta: generarId("CR-"), fecha: hoy(),
      usuario: autor,
      descripcion, ubicacion_dejado: ubicacionDejado, estado: "Pendiente",
      categoria_ia: body.categoria_ia ? String(body.categoria_ia) : null,
      guia_provisional: body.guia_provisional ? String(body.guia_provisional) : null,
      prioridad: prioridad === "Alta" ? "Alta" : "Normal",
    };
    const { data, error } = await supabaseAdmin.from("consultas_residuo").insert(datos).select().single();
    if (error) return jsonError(`No se pudo enviar el aviso: ${error.message}`, 400);
    return jsonOk({ consulta: data });
  }

  // ── Contenedores: crear/editar/cerrar/eliminar/recogida (Admin/Gestor) ──
  if (["crear_contenedor", "actualizar_contenedor", "cerrar_contenedor", "eliminar_contenedor", "registrar_recogida"].includes(accion)) {
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    const usuario = String(body.usuario || "").trim() || null;
    const fecha = hoy();

    if (accion === "crear_contenedor" || accion === "actualizar_contenedor") {
      const categoria = String(body.categoria || "").trim();
      const lab = String(body.lab || "").trim();
      if (!categoria || !lab) return jsonError("categoria y lab son obligatorios", 400);
      const datos = {
        categoria, lab,
        zona: body.zona ? String(body.zona) : null,
        formato: body.formato ? String(body.formato) : null,
        fecha_actualizacion: fecha, actualizado_por: usuario,
      };
      if (accion === "crear_contenedor") {
        const { data, error } = await supabaseAdmin.from("contenedores_residuo").insert({
          id_contenedor: generarId("RC"), nivel: body.nivel ? String(body.nivel) : "vacío",
          estado: "activo", fecha_apertura: fecha, ...datos,
        }).select().single();
        if (error) return jsonError(`No se pudo crear el contenedor: ${error.message}`, 400);
        return jsonOk({ contenedor: data });
      } else {
        const idContenedor = String(body.id_contenedor || "").trim();
        if (!idContenedor) return jsonError("id_contenedor es obligatorio para actualizar", 400);
        const { data, error } = await supabaseAdmin.from("contenedores_residuo")
          .update(datos).eq("id_contenedor", idContenedor).select().single();
        if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);
        if (!data) return jsonError(`No se encontró el contenedor "${idContenedor}"`, 404);
        return jsonOk({ contenedor: data });
      }
    }

    const idContenedor = String(body.id_contenedor || "").trim();
    if (!idContenedor) return jsonError("id_contenedor es obligatorio", 400);

    if (accion === "cerrar_contenedor") {
      const { data: cerrado, error: errCierre } = await supabaseAdmin.from("contenedores_residuo")
        .update({ estado: "cerrado", fecha_cierre: fecha, fecha_actualizacion: fecha, actualizado_por: usuario })
        .eq("id_contenedor", idContenedor).select().single();
      if (errCierre) return jsonError(`No se pudo cerrar el contenedor: ${errCierre.message}`, 400);
      if (!cerrado) return jsonError(`No se encontró el contenedor "${idContenedor}"`, 404);

      const { data: nuevo, error: errNuevo } = await supabaseAdmin.from("contenedores_residuo").insert({
        id_contenedor: generarId("RC"), categoria: cerrado.categoria, lab: cerrado.lab, zona: cerrado.zona,
        nivel: "vacío", estado: "activo", fecha_apertura: fecha, fecha_actualizacion: fecha, actualizado_por: usuario,
      }).select().single();
      if (errNuevo) return jsonError(`Contenedor cerrado pero no se pudo crear el nuevo: ${errNuevo.message}`, 400);
      return jsonOk({ cerrado, nuevo });
    }

    if (accion === "registrar_recogida") {
      // Se elimina físicamente tras la recogida (mismo comportamiento que la app ya tenía en Sheets).
      const { error } = await supabaseAdmin.from("contenedores_residuo").delete().eq("id_contenedor", idContenedor);
      if (error) return jsonError(`No se pudo registrar la recogida: ${error.message}`, 400);
      return jsonOk({ recogido: idContenedor });
    }

    if (accion === "eliminar_contenedor") {
      const { error } = await supabaseAdmin.from("contenedores_residuo").delete().eq("id_contenedor", idContenedor);
      if (error) return jsonError(`No se pudo eliminar: ${error.message}`, 400);
      return jsonOk({ eliminado: idContenedor });
    }
  }

  // ── Tipos de residuo (Admin/Gestor) ──
  const { error: authError, user: usuarioGestion, supabaseAdmin } = await requireAdminOrGestor(req);
  if (authError) return authError;

  if (accion === "crear_tipo" || accion === "actualizar_tipo") {
    const nombre = String(body.nombre || "").trim();
    if (!nombre) return jsonError("nombre es obligatorio", 400);
    const datos = {
      nombre,
      descripcion: body.descripcion ? String(body.descripcion) : null,
      riesgo: body.riesgo ? String(body.riesgo) : null,
      contenedor_tipo: body.contenedor_tipo ? String(body.contenedor_tipo) : null,
    };
    if (accion === "crear_tipo") {
      const { data, error } = await supabaseAdmin.from("tipos_residuo")
        .insert({ id_residuo: generarId("RES"), ...datos }).select().single();
      if (error) return jsonError(`No se pudo crear: ${error.message}`, 400);
      return jsonOk({ tipo: data });
    } else {
      const idResiduo = String(body.id_residuo || "").trim();
      if (!idResiduo) return jsonError("id_residuo es obligatorio para actualizar", 400);
      const { data, error } = await supabaseAdmin.from("tipos_residuo")
        .update(datos).eq("id_residuo", idResiduo).select().single();
      if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);
      if (!data) return jsonError(`No se encontró el tipo "${idResiduo}"`, 404);
      return jsonOk({ tipo: data });
    }
  }

  if (accion === "eliminar_tipo") {
    const idResiduo = String(body.id_residuo || "").trim();
    if (!idResiduo) return jsonError("id_residuo es obligatorio", 400);
    const { error } = await supabaseAdmin.from("tipos_residuo").delete().eq("id_residuo", idResiduo);
    if (error) {
      if (error.code === "23503") return jsonError("No se puede eliminar: hay adiciones registradas con este tipo de residuo", 400);
      return jsonError(`No se pudo eliminar: ${error.message}`, 400);
    }
    return jsonOk({ eliminado: idResiduo });
  }

  // Revisión de un registro forzado contra la IA: «aprobada» lo convierte en ejemplo
  // para la IA; «descartada» lo deja solo como auditoría. Lo decide Gestión.
  if (accion === "revisar_excepcion_ia") {
    const idExcepcion = String(body.id_excepcion || "").trim();
    if (!idExcepcion) return jsonError("id_excepcion es obligatorio", 400);
    const estado = body.aprobar === true ? "aprobada" : "descartada";
    const { data, error } = await supabaseAdmin.from("excepciones_residuo_ia")
      .update({
        estado,
        revisado_por: nombreCorto(usuarioGestion?.nombre || "") || usuarioGestion?.email || null,
        fecha_revision: new Date().toISOString(),
      })
      .eq("id_excepcion", idExcepcion).select().single();
    if (error) return jsonError(`No se pudo revisar: ${error.message}`, 400);
    if (!data) return jsonError(`No se encontró el registro "${idExcepcion}"`, 404);
    return jsonOk({ excepcion: data });
  }

  if (accion === "resolver_consulta") {
    const idConsulta = String(body.id_consulta || "").trim();
    if (!idConsulta) return jsonError("id_consulta es obligatorio", 400);
    const { data, error } = await supabaseAdmin.from("consultas_residuo")
      .update({ estado: "Resuelta" }).eq("id_consulta", idConsulta).select().single();
    if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);
    if (!data) return jsonError(`No se encontró la consulta "${idConsulta}"`, 404);
    return jsonOk({ consulta: data });
  }

  return jsonError("accion no reconocida", 400);
});
