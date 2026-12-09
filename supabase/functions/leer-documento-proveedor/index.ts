// Lee con IA (Gemini) la factura del proveedor (la sube la casa comercial por
// el link público, ver pedido-publico, o Gestión desde la ficha) o, desde
// 2026-12-07, el PRESUPUESTO (lo sube Gestión; carpeta presupuestos-proveedor/).
// Del presupuesto no se toca el número/fecha de factura del pedido: su
// revisión (abrirModalRevisionPresupuesto) comprueba líneas, unidades y
// precios antes de aprobarlo. Extrae sus líneas de artículo, emparejándolas
// contra las líneas ya existentes en el pedido
// (lineas_pedido). Solo Admin/Gestor puede disparar la lectura, y solo se
// guarda el resultado; no toca cantidad_recibida/precio_unitario de ninguna
// línea — eso lo hace el Gestor a mano en el modal de revisión, precargado
// con lo detectado (gestionar-linea-pedido ya cubre esas escrituras).
//
// DOS llamadas a Gemini, no una — probado a mano contra una factura real
// (2026-08-19): pedirle en una sola llamada que extraiga del PDF Y empareje
// contra las líneas del pedido a la vez hacía que el modelo "pensara en voz
// alta" dentro de un campo string de la respuesta (p.ej. el campo "unidad"
// del primer artículo se llenaba con un vuelco de razonamiento tipo
// "Correct parse: 1. ... 2. ..." en vez del texto de unidad), rompiendo el
// JSON y dejando solo 1 de 14 artículos. Separando en dos llamadas simples
// —(1) extraer del PDF, sin matching; (2) emparejar los nombres ya
// extraídos contra la lista de líneas, sin el PDF— cada llamada es un
// problema de una sola cosa y Gemini responde limpio las dos veces. El
// emparejamiento no es comparación de texto local: facturas reales usan
// nombre comercial/marca muy distinto del nombre genérico interno (p.ej.
// "Aquatex 50 mL" = "Medio de montaje para muestras hidratadas") — hace
// falta el conocimiento de producto del modelo, no un umbral de similitud.
// El servidor nunca se fía a ciegas: resolverMatches descarta cualquier
// id_linea que no exista de verdad entre las líneas del pedido y resuelve
// duplicados si el modelo asigna la misma línea a dos artículos.
import { requireAdminOrGestor, jsonError, jsonOk, handleCorsPreflight } from "../_shared/auth.ts";

// gemini-1.5-flash y gemini-2.5-flash ya no están disponibles para claves
// nuevas (Google los retiró) — confirmado a mano contra la API el
// 2026-08-19; gemini-3.6-flash es el que Google recomienda en su lugar. Si
// esto vuelve a dar 404 "is not found for API version v1beta", comprobar
// modelos vigentes con GET /v1beta/models?key=... antes de asumir otra causa.
const GEMINI_MODELO = "gemini-3.6-flash";

function mimeDesdeNombre(nombre: string): string {
  const ext = nombre.toLowerCase().split(".").pop() || "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  return "application/pdf";
}

function arrayBufferABase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binario = "";
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binario += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binario);
}

// Presupuesto de tiempo de TODA la petición (extracción + emparejamiento).
// Una factura normal tarda ~45 s (medido 2026-11-19 con 19 artículos), pero
// bajo carga gemini-3.6-flash devuelve 503 "high demand" o se queda colgado.
// Antes había una sola llamada sin timeout: un 503 fallaba a la primera y un
// fetch colgado agotaba el límite del worker (150 s), con lo que la app no
// recibía ningún mensaje útil (visto el 2026-11-19 con la factura F2026-931).
// Ahora se reintenta, pero siempre dentro de este margen, para contestar
// antes de que Supabase mate el worker.
const PRESUPUESTO_MS = 140_000;

// Cadena de modelos (2026-11-19): ese día TODOS los "flash" (3.5, 3.6, 3.7,
// 3.8, flash-latest) se quedaban colgados a la vez, mientras que
// gemini-flash-lite-latest contestaba en ~7 s y gemini-3.5-flash-lite en ~35 s.
// Si el principal falla se pasa al siguiente. Los "pro" no valen: devuelven
// 429 de cuota con el plan de esta clave. Listado de modelos vigentes: GET
// /v1beta/models?key=... (gemini-2.5-flash ya da 404 a claves nuevas).
const INTENTOS_GEMINI = [
  { modelo: GEMINI_MODELO, timeoutMs: 65_000 },
  { modelo: "gemini-flash-lite-latest", timeoutMs: 45_000, esperaMs: 1000 },
  { modelo: "gemini-3.5-flash-lite", timeoutMs: 45_000, esperaMs: 1000 },
];

class GeminiSaturado extends Error {}

// Devuelve el JSON y el modelo que contestó (se guarda en el resultado para
// saber si una factura la leyó el modelo de respaldo).
// timeoutPrincipalMs: cuánto se espera al modelo principal antes de pasar al
// de respaldo (en la extracción más, porque leer el PDF lleva su tiempo; en el
// emparejamiento poco, que es texto corto).
async function llamarGemini(geminiKey: string, parts: unknown[], schema: unknown, limite: number, timeoutPrincipalMs: number): Promise<{ json: any; modelo: string }> {
  const cuerpo = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json", responseSchema: schema, temperature: 0.1,
      thinkingConfig: { thinkingLevel: "low" }, // tareas simples y ya separadas — no hace falta razonamiento largo, ahorra tokens/coste
    },
  });
  let ultimoError = "";
  let errorNoSaturacion = "";
  // Se da la vuelta a la cadena hasta 3 veces (con pausa entre vueltas) mientras
  // quede presupuesto: un 503 llega en segundos, y con los tres modelos
  // saturados a la vez (visto 2026-11-19) una sola vuelta se rendía a los 14 s.
  const ronda = (n: number) => INTENTOS_GEMINI.map((x, i) => ({ ...x, esperaMs: i === 0 && n > 0 ? 5000 * n : x.esperaMs }));
  for (const { modelo, timeoutMs, esperaMs } of [...ronda(0), ...ronda(1), ...ronda(2)]) {
    if (esperaMs) await new Promise((r) => setTimeout(r, esperaMs));
    const restante = limite - Date.now() - 2000;
    if (restante < 10_000) break; // no da tiempo a otro intento útil
    const ctrl = new AbortController();
    const espera = modelo === GEMINI_MODELO ? Math.min(timeoutMs, timeoutPrincipalMs) : timeoutMs;
    const timeoutId = setTimeout(() => ctrl.abort(), Math.min(espera, restante));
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
      // Otro error (p.ej. 404 si Google retira un modelo de la cadena): se
      // prueba el siguiente; si era el último, se informa tal cual.
      const detalle = await respuesta.text().catch(() => "");
      ultimoError = `${modelo} devolvió un error (${respuesta.status}): ${detalle.slice(0, 300)}`;
      errorNoSaturacion = ultimoError;
      continue;
    }
    try {
      const data = await respuesta.json();
      const texto = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!texto) throw new Error("Gemini no devolvió contenido interpretable");
      return { json: JSON.parse(texto), modelo };
    } catch (e) {
      // 200 pero vacío o cortado (pasa bajo carga): reintentar suele salir bien.
      ultimoError = e instanceof Error ? e.message : String(e);
      continue;
    }
  }
  // Si todos fallaron solo por sobrecarga/timeout, es saturación; si alguno
  // dio otro error y ninguno contestó, se informa ese error (puede ser config).
  if (errorNoSaturacion && ultimoError === errorNoSaturacion) throw new Error(ultimoError);
  throw new GeminiSaturado(ultimoError || "Gemini no disponible");
}

// ── Paso 1: extracción pura del documento, sin matching ────────────────
// Presupuesto: mismo esquema; "numero_factura"/"fecha_factura" son entonces
// el número y la fecha DEL PRESUPUESTO (se guardan como numero_presupuesto).
const PROMPT_PRESUPUESTO = `Eres un asistente que extrae las líneas de artículo de un PRESUPUESTO (oferta) de un proveedor de material de laboratorio clínico/sanitario.

Devuelve SOLO un objeto JSON. Reglas:
- "numero_factura": el número/identificador DEL PRESUPUESTO u oferta tal como figura en el documento. Cadena vacía si no aparece.
- "fecha_factura": la fecha del presupuesto, en formato "YYYY-MM-DD". Cadena vacía si no aparece o es ambigua.
- "items": un array con un objeto por cada línea de artículo ofertada (reactivos, material fungible, equipos, kits...). Ignora cabeceras, totales, subtotales, el IVA, condiciones y plazos — nunca los devuelvas como si fueran un artículo.
  - "material": el nombre del artículo tal como figura (incluye referencia/SKU si aparece), sin inventar nada.
  - "cantidad": número de unidades ofertadas en esa línea tal como lo indica el presupuesto (no lo recalcules), o null si no aparece.
  - "precio_unitario": el precio POR UNIDAD SIN IVA, con todos los decimales que imprima el documento; si hay descuento en la línea, el precio unitario YA DESCONTADO. Null si no se indica.
  - "unidad": texto breve de unidad si aparece (ej: "ud", "caja", "L", "kg"); si no aparece, cadena vacía.
  - "unidades_por_envase": si el nombre/descripción indica cuántas unidades trae cada paquete/caja/envase (ej. "pack 10 uds", "c/100 uds", "b/1000uds"), ese número tal cual; si no lo menciona, null. No lo calcules ni lo adivines.
- "cargo_extra": portes, transporte, envasado especial, tasas… que no son artículos ni IVA, como {"concepto": "...", "importe": número sin IVA}; varios, sumados en uno. Si no hay, null. Nunca dentro de "items".
- Si el presupuesto da UN solo precio para varios artículos, sin desglosarlo, ese precio es el de los artículos, NO un cargo_extra: deja "precio_unitario" a null en esos artículos y añade a "items" un renglón más con "material": "Importe global: " seguido de lo que cubre, "cantidad": 1 y "precio_unitario": ese importe sin IVA.
- No inventes artículos que no estén en el documento.`;

const PROMPT_EXTRACCION = `Eres un asistente que extrae las líneas de artículo de una factura de un proveedor de material de laboratorio clínico/sanitario.

Devuelve SOLO un objeto JSON. Reglas:
- "numero_factura": el número/identificador de la propia factura tal como figura en el documento (no el número de pedido ni de albarán del cliente). Cadena vacía si no aparece.
- "fecha_factura": la fecha DE LA FACTURA (fecha de emisión del documento, no la fecha de un albarán ni la de vencimiento), en formato "YYYY-MM-DD". Cadena vacía si no aparece o no se puede determinar sin ambigüedad.
- "items": un array con un objeto por cada línea de artículo del documento (reactivos, material fungible, equipos, kits...). Ignora completamente cabeceras, totales, subtotales y el IVA — nunca los devuelvas como si fueran un artículo.
  - "material": el nombre del artículo tal como figura en el documento (incluye referencia/SKU si aparece), sin inventar ni completar información que no esté.
  - "cantidad": número de unidades de esa línea tal como lo indica la factura (no lo recalcules), o null si no aparece.
  - "precio_unitario": el precio POR UNIDAD SIN IVA (la base imponible de esa línea, no el total de la línea ni el precio con IVA incluido). Null si no se indica.
  - "unidad": texto breve de unidad si aparece (ej: "ud", "caja", "L", "kg"); si no aparece, cadena vacía.
  - "unidades_por_envase": si el propio nombre/descripción del artículo indica cuántas unidades trae cada paquete/caja/envase (ej. "pack 10 uds", "c/100 uds", "c/480 uds"), extrae ese número tal cual aparece escrito. Si el texto no menciona ningún tamaño de envase, pon null. No hagas ningún cálculo ni intentes adivinarlo — solo repórtalo si está escrito explícitamente.
- "cargo_extra": si el documento tiene, aparte del listado de artículos, algún cargo que NO es un artículo del inventario ni el IVA — transporte, portes, envasado especial, hielo, tasas de manipulación, etc. — inclúyelo aquí como {"concepto": "...", "importe": número sin IVA}. Si hay varios, súmalos en uno solo con un concepto conjunto. Si no hay ninguno, "cargo_extra" debe ser null. Nunca metas estos cargos dentro de "items".
- Si la factura da UN solo importe para varios artículos, sin desglosarlo, ese importe es el de los artículos, NO un cargo_extra: deja "precio_unitario" a null en esos artículos y añade a "items" un renglón más con "material": "Importe global: " seguido de lo que cubre, "cantidad": 1 y "precio_unitario": ese importe sin IVA.
- No inventes artículos que no estén en el documento.`;

const ESQUEMA_EXTRACCION = {
  type: "OBJECT",
  properties: {
    numero_factura: { type: "STRING" },
    fecha_factura: { type: "STRING" },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          material: { type: "STRING" },
          cantidad: { type: "NUMBER", nullable: true },
          precio_unitario: { type: "NUMBER", nullable: true },
          unidad: { type: "STRING" },
          unidades_por_envase: { type: "NUMBER", nullable: true },
        },
        required: ["material"],
      },
    },
    cargo_extra: {
      type: "OBJECT",
      nullable: true,
      properties: {
        concepto: { type: "STRING" },
        importe: { type: "NUMBER" },
      },
    },
  },
  required: ["items"],
};

// ── Paso 2: emparejar los nombres ya extraídos contra las líneas del pedido ──
function construirPromptMatching(
  items: { material: string }[],
  lineas: { id_linea: string; material: string; cantidad_pedida: number | null; unidad?: string | null }[],
  documento = "factura",
): string {
  const listaLineas = lineas.map((l) => `- id_linea "${l.id_linea}": ${l.material} (cantidad pedida: ${l.cantidad_pedida ?? "?"}${l.unidad ? " " + l.unidad : ""})`).join("\n");
  const listaItems = items.map((it, idx) => `${idx}. ${it.material}`).join("\n");

  return `Tienes una lista de artículos detectados en un${documento === "factura" ? "a" : ""} ${documento} de proveedor de laboratorio, numerados, y una lista de líneas de un pedido interno con su id.

Líneas del pedido interno:
${listaLineas}

Artículos detectados en ${documento === "factura" ? "la factura" : "el " + documento}:
${listaItems}

Para cada artículo (por su índice numérico), indica qué id_linea del pedido interno le corresponde, si alguna. Usa tu conocimiento de productos de laboratorio: marcas comerciales, sinónimos y nombres técnicos equivalentes pueden ser el mismo producto aunque el texto no se parezca (ejemplo: "Aquatex" es un medio de montaje acuoso; "Calcofluor White Stain" es una tinción de blanco de calcoflúor). Si tienes dudas razonables o no hay ninguna línea que corresponda, usa null — mejor no emparejar que emparejar mal.

Es NORMAL y CORRECTO que dos o más artículos de la lista (filas distintas de la factura) apunten a la MISMA id_linea cuando son realmente el mismo material — por ejemplo porque la factura agrupa varios albaranes/entregas de un mismo pedido y ese material aparece repetido con distinta cantidad en cada uno. En ese caso asigna la misma id_linea a todas esas filas; no dejes ninguna en null solo porque ya hayas emparejado otra fila con esa línea. Usa null en vez de repetir la id_linea únicamente cuando de verdad se trate de dos PRODUCTOS DISTINTOS compitiendo por la misma línea y no puedas distinguir cuál es el correcto — ahí sí, quédate con el que tengas más confianza y deja el otro en null.

Devuelve SOLO un array JSON, uno por artículo en el mismo orden, con: indice (el número del artículo), id_linea (el id o null), confianza (0 a 1, 0 si id_linea es null).`;
}

const ESQUEMA_MATCHING = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      indice: { type: "INTEGER" },
      id_linea: { type: "STRING", nullable: true },
      confianza: { type: "NUMBER" },
    },
    required: ["indice", "confianza"],
  },
};

// El precio que factura el proveedor es por SU unidad de venta (el envase:
// "pack 10 uds", "c/100 uds"...), que no tiene por qué coincidir con la
// unidad en la que se pidió la línea internamente — a veces se pide por
// envase completo (p.ej. una caja de guantes) y a veces por unidad suelta
// aunque el proveedor solo venda por caja (p.ej. 10 pinzas, aunque solo se
// vendan en packs de 10). La propia factura no dice cuál de las dos es,
// pero SÍ es deducible sin adivinar comparando la cantidad pedida
// (cantidad_pedida, ya conocida en Lineas_Pedido) contra la cantidad
// detectada en la factura: si cantidad_pedida coincide con la cantidad de
// envases facturados, el precio de envase ya es el correcto tal cual; si en
// cambio coincide con esa cantidad multiplicada por el tamaño del envase,
// es que se pidió en unidades sueltas y el precio hay que dividirlo entre
// el tamaño del envase antes de aplicarlo. Si no encaja ninguna de las dos
// con margen de error, no se toca nada (mejor dejarlo para revisión manual
// que ajustar con una suposición sin base).
// Precios sin redondear a céntimos (2026-12-07): solo se quita el ruido de
// coma flotante (6 decimales). 32,40 € / 1000 bolsas = 0,0324, no 0,03.
function sinRuido(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

function ajustarPrecioPorEnvase(
  cantidadPedida: number | null,
  cantidadEnvasesFacturados: number | null,
  unidadesPorEnvase: number | null,
  precioUnitario: number | null,
): { precio: number | null; ajustadoPorEnvase: boolean } {
  if (precioUnitario == null || unidadesPorEnvase == null || unidadesPorEnvase <= 1 || cantidadPedida == null || cantidadEnvasesFacturados == null) {
    return { precio: precioUnitario, ajustadoPorEnvase: false };
  }
  const TOL = 0.01;
  const pedidoEnEnvases = Math.abs(cantidadPedida - cantidadEnvasesFacturados) < TOL;
  const pedidoEnUnidadSuelta = Math.abs(cantidadPedida - cantidadEnvasesFacturados * unidadesPorEnvase) < TOL;
  if (pedidoEnUnidadSuelta && !pedidoEnEnvases) {
    return { precio: sinRuido(precioUnitario / unidadesPorEnvase), ajustadoPorEnvase: true };
  }
  return { precio: precioUnitario, ajustadoPorEnvase: false };
}

// Nunca se fía a ciegas de lo que devuelva Gemini: descarta cualquier
// id_linea que no exista de verdad entre las líneas del pedido. Varios
// artículos de la factura pueden apuntar legítimamente a la misma línea del
// pedido — no es un error del modelo, es que un mismo material a veces se
// desdobla en varios albaranes/entregas dentro del mismo pedido (visto en
// una factura real: "Cuenta unidades manual" facturado 2 uds en un albarán y
// 3 uds en otro, mismo pedido). Antes esta función se quedaba solo con la
// ocurrencia de mayor confianza y mandaba la otra a sin_match, perdiendo
// unidades realmente entregadas — ahora se suman todas las ocurrencias
// asignadas a una misma línea en vez de descartar las demás.
function resolverMatches(
  items: any[],
  asignaciones: { indice: number; id_linea: string | null; confianza: number }[],
  lineas: any[],
) {
  const porId = new Map(lineas.map((l) => [l.id_linea, l]));
  const porLinea = new Map<string, { indices: number[]; confianzas: number[] }>();

  for (const a of asignaciones) {
    if (a.id_linea == null || !porId.has(a.id_linea) || a.indice == null || !items[a.indice]) continue;
    const actual = porLinea.get(a.id_linea) || { indices: [], confianzas: [] };
    actual.indices.push(a.indice);
    actual.confianzas.push(a.confianza);
    porLinea.set(a.id_linea, actual);
  }

  const indicesEmparejados = new Set<number>();
  const matches = Array.from(porLinea.entries()).map(([idLinea, { indices, confianzas }]) => {
    indices.forEach((i) => indicesEmparejados.add(i));
    const linea = porId.get(idLinea);
    const itemsDeLinea = indices.map((i) => items[i]);
    const cantidad = itemsDeLinea.some((it) => it.cantidad != null)
      ? itemsDeLinea.reduce((suma, it) => suma + (Number(it.cantidad) || 0), 0)
      : null;
    // El precio unitario debería ser el mismo en todas las ocurrencias del
    // mismo material — se promedia por si hay variación mínima de redondeo
    // entre albaranes, no porque se espere que difieran de verdad.
    const precios = itemsDeLinea.filter((it) => it.precio_unitario != null).map((it) => it.precio_unitario);
    const precioEnvase = precios.length
      ? sinRuido(precios.reduce((suma, p) => suma + p, 0) / precios.length)
      : null;
    const unidad = itemsDeLinea.find((it) => it.unidad)?.unidad || "";
    const unidades_por_envase = itemsDeLinea.find((it) => it.unidades_por_envase != null)?.unidades_por_envase ?? null;
    const { precio: precio_unitario, ajustadoPorEnvase } = ajustarPrecioPorEnvase(linea.cantidad_pedida, cantidad, unidades_por_envase, precioEnvase);
    return {
      id_linea: idLinea,
      material_linea: linea.material,
      cantidad_pedida: linea.cantidad_pedida,
      cantidad_recibida: linea.cantidad_recibida,
      item_detectado: { ...itemsDeLinea[itemsDeLinea.length - 1], cantidad, precio_unitario, precio_envase_original: ajustadoPorEnvase ? precioEnvase : null, unidad, unidades_por_envase },
      confianza: Math.round(Math.max(...confianzas) * 100) / 100,
    };
  });

  const sinMatch = items.filter((_, idx) => !indicesEmparejados.has(idx));
  // A qué línea va cada artículo, en el orden del documento (2026-12-07): la
  // revisión del presupuesto lo usa tal cual, sin deducirlo de "matches".
  const lineaPorItem: (string | null)[] = items.map(() => null);
  for (const [idLinea, { indices }] of porLinea.entries()) for (const i of indices) lineaPorItem[i] = idLinea;
  return { matches, sinMatch, lineaPorItem };
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonError("Método no permitido", 405);
  const limite = Date.now() + PRESUPUESTO_MS;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonError("Cuerpo inválido (se esperaba JSON)", 400);
  }

  const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
  if (authError) return authError;

  const idDocumento = String(body.id_documento || "").trim();
  if (!idDocumento) return jsonError("id_documento es obligatorio", 400);

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!geminiKey) return jsonError("La IA no está activada en esta instalación (falta la clave de Gemini en el servidor).", 503);

  const { data: doc } = await supabaseAdmin.from("documentos_proveedor").select("*").eq("id_documento", idDocumento).maybeSingle();
  if (!doc) return jsonError(`No se encontró el documento "${idDocumento}"`, 404);

  const esPresupuesto = String(doc.path || "").startsWith("presupuestos-proveedor/");
  const { data: lineas } = await supabaseAdmin.from("lineas_pedido").select("id_linea, material, cantidad_pedida, cantidad_recibida, unidad").eq("pedido", doc.pedido);

  const { data: archivo, error: descargaErr } = await supabaseAdmin.storage.from("documentos").download(doc.path);
  if (descargaErr || !archivo) return jsonError(`No se pudo leer el archivo: ${descargaErr?.message || "desconocido"}`, 400);

  const base64 = arrayBufferABase64(await archivo.arrayBuffer());
  const mimeType = mimeDesdeNombre(doc.nombre_archivo);

  let extraido: {
    items?: any[];
    cargo_extra?: { concepto: string; importe: number } | null;
    numero_factura?: string;
    fecha_factura?: string;
  };
  let modeloExtraccion = GEMINI_MODELO;
  try {
    const r = await llamarGemini(
      geminiKey,
      [{ text: esPresupuesto ? PROMPT_PRESUPUESTO : PROMPT_EXTRACCION }, { inline_data: { mime_type: mimeType, data: base64 } }],
      ESQUEMA_EXTRACCION,
      // Se reservan 30 s para el emparejamiento: el 2026-11-19 la extracción
      // por el modelo de respaldo agotó todo el presupuesto y la factura se
      // guardó con los 19 artículos "sin línea".
      limite - 30_000,
      45_000,
    );
    extraido = r.json;
    modeloExtraccion = r.modelo;
  } catch (e) {
    if (e instanceof GeminiSaturado) {
      return jsonError(`La IA de Google (Gemini) está saturada ahora mismo y no ha terminado de leer la factura — no es problema del documento. Vuelve a pulsar 🤖 dentro de unos minutos. (${e.message})`, 503);
    }
    return jsonError(`Error extrayendo el documento: ${(e as Error).message}`, 502);
  }

  // El precio unitario se guarda TAL CUAL lo imprime la factura (0,234 €):
  // como en las facturas, el único redondeo a céntimos es el del importe de
  // cada renglón (precio × cantidad), y lo hace quien suma (importeRenglon en
  // js/config.js). Redondearlo aquí a 2 decimales dejaba la hoja 0,40 € por
  // debajo de la factura (torniquete 0,234 × 100, 2026-12-07).
  const items = (Array.isArray(extraido.items) ? extraido.items : []).map((it) => ({
    ...it,
    precio_unitario: it.precio_unitario != null ? sinRuido(Number(it.precio_unitario)) : null,
  }));

  // Un solo precio para varios artículos, sin desglose: es el precio de los
  // artículos, no un cargo extra (portes, tasas…). Si la IA lo devolvió como
  // cargo_extra, pasa a ser un renglón «importe global» que en la revisión se
  // asigna a varias líneas y se reparte (2026-12-09: acababa en el Gasto extra
  // del pedido y se contaba dos veces). Mismo criterio y mismo texto que
  // importeGlobalComoRenglon() en js/sheets.js: si no, las asignaciones
  // guardadas no casarían.
  let cargoExtra = extraido.cargo_extra || null;
  if (cargoExtra && Number(cargoExtra.importe) > 0 && items.length) {
    const sinPrecios = items.every((it) => it.precio_unitario == null);
    const loDice = /importe global|precio global|sin desglos|precio total|importe total/i.test(cargoExtra.concepto || "");
    if (sinPrecios || loDice) {
      items.push({
        material: !cargoExtra.concepto ? "Importe global" : loDice ? cargoExtra.concepto : `Importe global: ${cargoExtra.concepto}`,
        cantidad: 1, unidad: "", unidades_por_envase: null,
        precio_unitario: sinRuido(Number(cargoExtra.importe)), importe_global: true,
      } as any);
      cargoExtra = null;
    }
  }

  let matches: any[] = [];
  let sinMatch = items;
  let lineaPorItem: (string | null)[] = items.map(() => null);
  if (items.length && (lineas || []).length) {
    try {
      const { json: asignaciones } = await llamarGemini(
        geminiKey,
        [{ text: construirPromptMatching(items, lineas || [], esPresupuesto ? "presupuesto" : "factura") }],
        ESQUEMA_MATCHING,
        limite,
        15_000,
      );
      ({ matches, sinMatch, lineaPorItem } = resolverMatches(items, Array.isArray(asignaciones) ? asignaciones : [], lineas || []));
    } catch {
      // Si falla el emparejamiento, no perdemos la extracción — se guarda
      // todo como sin_match y el Gestor puede aplicarlo a mano igualmente.
    }
  }

  // Validación mínima de forma (no de calendario real) — si Gemini devuelve
  // algo que no es YYYY-MM-DD se descarta en vez de guardar basura en un
  // campo "date" de Postgres o precargar una fecha inválida en el generador.
  const fechaFacturaValida = typeof extraido.fecha_factura === "string" && /^\d{4}-\d{2}-\d{2}$/.test(extraido.fecha_factura);

  const resultado = {
    tipo: esPresupuesto ? "presupuesto" : "factura",
    items,
    matches,
    sin_match: sinMatch,
    linea_por_item: lineaPorItem,
    cargo_extra: cargoExtra,
    // En un presupuesto, el número y la fecha son los suyos: no son de factura.
    numero_factura: esPresupuesto ? null : (extraido.numero_factura || null),
    fecha_factura: esPresupuesto ? null : (fechaFacturaValida ? extraido.fecha_factura : null),
    numero_presupuesto: esPresupuesto ? (extraido.numero_factura || null) : null,
    fecha_presupuesto: esPresupuesto && fechaFacturaValida ? extraido.fecha_factura : null,
    generado_en: new Date().toISOString(),
    // Qué modelo leyó la factura: si no es el principal, fue el de respaldo
    // (más ligero) por saturación — conviene revisar con más cuidado.
    modelo_ia: modeloExtraccion,
    // Al releer (🔄) se conservan los renglones asignados a mano en la revisión
    // (asignar_renglones de gestionar-pedido) que sigan en la nueva lectura.
    asignaciones_manuales: (Array.isArray(doc.datos_extraidos?.asignaciones_manuales) ? doc.datos_extraidos.asignaciones_manuales : [])
      .filter((a: { material?: string; k?: number }) => items.filter((i: { material?: string }) => i?.material === a?.material).length > (a?.k ?? 0)),
  };

  const { error: updateErr } = await supabaseAdmin
    .from("documentos_proveedor")
    .update({ datos_extraidos: resultado, extraido_en: new Date().toISOString() })
    .eq("id_documento", idDocumento);
  if (updateErr) return jsonError(`No se pudo guardar el resultado: ${updateErr.message}`, 400);

  // El número/fecha de factura detectados se guardan directamente en el
  // pedido — el mismo campo que ya se rellenaba a mano en "Generar hoja de
  // pedido" — para que no haga falta un paso manual aparte. Se sobrescribe
  // lo que hubiera antes porque el dato de la factura real es la fuente de
  // la verdad; si no se detecta alguno de los dos, no se toca ese campo.
  let pedidoActualizado: unknown = null;
  const camposPedido: Record<string, unknown> = {};
  if (resultado.numero_factura) camposPedido.numero_factura = resultado.numero_factura;
  if (resultado.fecha_factura) camposPedido.fecha_factura = resultado.fecha_factura;
  if (Object.keys(camposPedido).length) {
    const { data } = await supabaseAdmin.from("pedidos").update(camposPedido).eq("id_pedido", doc.pedido).select().maybeSingle();
    pedidoActualizado = data || null;
  }

  return jsonOk({ resultado, pedido: pedidoActualizado });
});
