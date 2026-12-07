// ============================================================
// APUNTAR UN CONSUMO — una sola puerta con las normas de gasto
// ============================================================
// Lo usan `gestionar-material` (accion=consumo, el 📦 de la app) y `puerta-apps`
// (registrar_consumo, la preparación de material de Trebello). Por eso vive aquí:
// si cada una tuviera su copia, una acabaría saltándose alguna norma.
//
// Normas de material de Paloma (docs/modulo-material.md):
// - el material reutilizable no se gasta (2026-11-24);
// - si el material tiene botes, hay que decir de qué bote sale;
// - la zona común es un almacén: desde allí no se apunta gasto, salvo el material
//   «🤝 común del departamento» (2026-11-23 y 2026-11-25);
// - una cuenta de grupo solo gasta en sus laboratorios (`alAlcance`, lo decide quien llama).
// El gasto es el envase entero: la cantidad la manda quien llama, como hasta ahora.
import { esUbicacionAlmacen } from "./almacen.ts";

export const MSG_DESDE_ALMACEN = "La zona común es un almacén: desde allí no se apunta gasto. " +
  "Lleva antes el envase al laboratorio donde trabajas (🔀 Trasladar) y apúntalo allí al abrirlo.";
export const MSG_REUTILIZABLE = "Es material reutilizable: no se gasta, así que no se apunta consumo. " +
  "Si se rompe o se pierde, avisa al profesorado.";

export function genIdMovimiento(): string {
  return "MOV" + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase();
}

export type ResultadoConsumo =
  | { error: string; status: number }
  | { material: any; lote: any; movimiento: any };

/**
 * ¿Se puede apuntar gasto de este material desde ese sitio? Devuelve el motivo si no,
 * o null si se puede. No mira el alcance de una cuenta de grupo (eso va aparte).
 * La usa también la puerta de Trebello para marcar qué botes se pueden gastar.
 */
export async function motivoSinGasto(supabaseAdmin: any, mat: any, idUbicacion: string | null): Promise<string | null> {
  if (mat?.reutilizable === true) return MSG_REUTILIZABLE;
  if (mat?.material_comun !== true && await esUbicacionAlmacen(supabaseAdmin, idUbicacion)) return MSG_DESDE_ALMACEN;
  return null;
}

/**
 * Apunta el gasto: comprueba las normas, guarda el movimiento «Salida» y descuenta
 * del bote y del total del material. Devuelve lo que cambia, para que la pantalla
 * no tenga que recargarlo todo.
 */
export async function apuntarConsumo(supabaseAdmin: any, o: {
  mat: any;
  loteId: string | null;
  cantidad: number;
  autor: string;
  motivo: string;
  observaciones: string;
  /** Para cuentas de grupo: ¿ese sitio es de sus laboratorios? Sin ella, no se comprueba. */
  alAlcance?: (idUbicacion: string | null) => Promise<boolean>;
  /** ID fijo del movimiento (la puerta de Trebello lo usa para no apuntar dos veces lo mismo). */
  idMovimiento?: string;
}): Promise<ResultadoConsumo> {
  const { mat, cantidad } = o;
  if (!cantidad || !(cantidad > 0)) return { error: "Introduce una cantidad válida", status: 400 };
  // Decisión de Paloma (2026-11-24): el material reutilizable no se gasta.
  if (mat.reutilizable === true) return { error: MSG_REUTILIZABLE, status: 400 };

  const { data: lotesData } = await supabaseAdmin.from("material_ubicaciones").select("*").eq("id_material", mat.id_material);
  const lotes = lotesData || [];
  const loteElegido = o.loteId ? lotes.find((l: any) => l.id === o.loteId) : null;
  if (lotes.length > 0 && !loteElegido) return { error: "Selecciona una ubicación", status: 400 };

  // Norma de Paloma (2026-11-23): la zona común es un almacén. Lo que hay allí se lleva al
  // laboratorio donde se trabaja y el gasto se apunta allí, al abrir el envase. Para todos
  // los roles: desde la zona común solo se traslada. Excepción (2026-11-25): el material
  // marcado como común del departamento (material_comun) sí se gasta desde allí, porque de
  // la zona común se lo llevan otros ciclos. Espejo: gastoBloqueadoEnAlmacen() en js/config.js.
  const ubicacionGasto = loteElegido ? loteElegido.id_ubicacion : mat.ubicacion;
  // Las dos comprobaciones de sitio a la vez
  const [enAlmacen, alAlcance] = await Promise.all([
    mat.material_comun === true ? false : esUbicacionAlmacen(supabaseAdmin, ubicacionGasto),
    o.alAlcance ? o.alAlcance(ubicacionGasto) : true,
  ]);
  if (enAlmacen) return { error: MSG_DESDE_ALMACEN, status: 400 };
  if (!alAlcance) return { error: "Este material no está en los laboratorios de tu grupo", status: 403 };

  // Movimiento y stock a la vez. Con botes, el total del material es la suma de los botes
  // ya leídos con el nuevo valor de este (sin volver a leerlos).
  let nuevoLocal = 0;
  let nuevoStock: number;
  if (loteElegido) {
    nuevoLocal = Math.max(0, (Number(loteElegido.stock_local) || 0) - cantidad);
    nuevoStock = lotes.reduce((s: number, l: any) => s + (l.id === loteElegido.id ? nuevoLocal : (Number(l.stock_local) || 0)), 0);
  } else {
    nuevoStock = Math.max(0, (Number(mat.stock_actual) || 0) - cantidad);
  }
  // `id_material` además del nombre: es lo que mantiene el historial enganchado si se renombra.
  const datosMovimiento = {
    id_movimiento: o.idMovimiento || genIdMovimiento(), material: mat.nombre || "", id_material: mat.id_material || null,
    tipo: "Salida", cantidad, usuario: o.autor, motivo: o.motivo, observaciones: o.observaciones,
  };
  const [movRes, loteRes, matRes] = await Promise.all([
    supabaseAdmin.from("movimientos").insert(datosMovimiento).select().maybeSingle(),
    loteElegido
      ? supabaseAdmin.from("material_ubicaciones").update({ stock_local: nuevoLocal }).eq("id", loteElegido.id).select().maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabaseAdmin.from("material").update({ stock_actual: nuevoStock }).eq("id_material", mat.id_material).select().maybeSingle(),
  ]);
  if (loteRes.error || matRes.error) {
    return { error: `No se pudo apuntar el gasto: ${(loteRes.error || matRes.error).message}`, status: 500 };
  }
  return { material: matRes.data || { ...mat, stock_actual: nuevoStock }, lote: loteRes.data, movimiento: movRes.data };
}
