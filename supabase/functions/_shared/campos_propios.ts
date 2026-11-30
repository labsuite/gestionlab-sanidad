// Valores de los campos propios del centro (columna `extra` de equipos, material y
// ubicaciones; definición en la tabla campos_propios, ver js/configuracion.js).
//
// La app manda el objeto ENTERO de esa ficha (lo que ya había más lo del formulario).
// Ausente ≠ vacío: si no viene `extra`, la función no la toca (así una instalación sin la
// columna, o una llamada que no sabe de campos propios, no borra nada).

/** undefined = no tocar; { valor } = guardar; { error } = rechazar. */
export function leerExtra(v: unknown): undefined | { valor: Record<string, unknown> } | { error: string } {
  if (v === undefined) return undefined;
  if (v === null || typeof v !== "object" || Array.isArray(v)) return { error: "Campos propios: formato no válido" };
  const entradas = Object.entries(v as Record<string, unknown>);
  if (entradas.length > 60) return { error: "Campos propios: demasiados valores" };
  const valor: Record<string, unknown> = {};
  for (const [k, x] of entradas) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(k)) return { error: `Campos propios: identificador no válido (${k})` };
    if (x === null || x === undefined || x === "") continue;
    if (typeof x === "boolean") valor[k] = x;
    else if (typeof x === "number" && Number.isFinite(x)) valor[k] = x;
    else if (typeof x === "string") {
      if (x.length > 1000) return { error: "Campos propios: un valor pasa de 1000 caracteres" };
      valor[k] = x;
    } else return { error: `Campos propios: valor no válido en ${k}` };
  }
  return { valor };
}
