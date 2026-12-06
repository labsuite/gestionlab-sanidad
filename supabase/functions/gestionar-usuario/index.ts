// Módulo Usuarios (catálogo de la app, hoja Usuarios histórica) — ver
// docs/modulo-usuarios.md. NO confundir con la tabla `users` (esa es solo
// las cuentas con login real de Supabase Auth para verificar rol
// server-side, ver comentario en schema.sql).
//
// crearUsuarios (crear) es solo Admin/Gestor. Profesor puede "usuarios"
// (ver la página) pero solo editar filas con Rol=Alumno, y no puede
// cambiarles el rol — antes esto solo se comprobaba en el cliente
// (js/ubicaciones.js `guardarUsuario`), aquí se fuerza también server-side.
import { requireAdmin, requireAdminOrGestor, requireStaff, jsonError, jsonOk, passwordDesdeEmail, passwordDeGrupo, esCuentaDeGrupo, idsDeMisGrupos, nombreCorto, handleCorsPreflight, DOMINIO_GRUPOS_ALUMNADO } from "../_shared/auth.ts";
import { cifrar, descifrar, hayClaveDeCifrado } from "../_shared/secretos.ts";

function genId(prefix: string): string {
  return prefix + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase();
}

const strField = (v: unknown) => (v === "" || v === null || v === undefined) ? null : String(v);

/** Mínimo que acepta Supabase Auth; es también el mínimo al escribir una a mano. */
const MIN_PASSWORD = 6;

/** id de Supabase Auth a partir del email: primero `users`, y si no está, el listado de Auth. */
async function authIdDeEmail(supabaseAdmin: any, email: string): Promise<string | null> {
  const { data: perfil } = await supabaseAdmin.from("users").select("id").eq("email", email).maybeSingle();
  if (perfil?.id) return perfil.id;
  const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  return lista?.users?.find((u: { email?: string }) =>
    String(u.email || "").toLowerCase().trim() === email
  )?.id ?? null;
}

/**
 * Pone `email` en el login de Supabase Auth y en su perfil de public.users.
 * Devuelve el mensaje de error, o null si todo fue bien.
 */
async function alinearEmailLogin(supabaseAdmin: any, authId: string, email: string): Promise<string | null> {
  const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(authId, { email, email_confirm: true });
  if (authErr) return authErr.message;
  const { error: perfilErr } = await supabaseAdmin.from("users").update({ email }).eq("id", authId);
  return perfilErr?.message ?? null;
}

/**
 * Copia cifrada de la contraseña de una cuenta de GRUPO, para poder consultarla
 * después (ver _shared/secretos.ts). Solo se llama con cuentas de grupo: la
 * contraseña de una persona no se guarda nunca.
 */
async function guardarCopiaPassword(
  supabaseAdmin: any, idUsuario: string, password: string, autor: string,
): Promise<string | null> {
  if (!hayClaveDeCifrado()) return "falta el secreto GRUPO_PASSWORD_KEY";
  const { error } = await supabaseAdmin.from("credenciales_grupo").upsert({
    id_usuario: idUsuario,
    password_cifrada: await cifrar(password),
    actualizado_en: new Date().toISOString(),
    actualizado_por: autor,
  });
  return error?.message ?? null;
}

/**
 * Depura la lista de grupos asignados a un docente: se queda solo con IDs que
 * existan de verdad y sean cuentas de GRUPO del alumnado. Que llegue basura del
 * navegador no debe dejar la ficha apuntando a un grupo inventado, porque de esta
 * lista sale qué contraseñas ve cada profe en "Mis grupos".
 *
 * Los roles sin grupos (Alumno, Administrador) se guardan siempre a null: el
 * campo es solo para quien da clase.
 */
async function gruposAsignadosLimpios(
  supabaseAdmin: any, raw: unknown, rol: string,
): Promise<string | null> {
  if (rol !== "Profesor" && rol !== "Gestor") return null;
  const pedidos = String(raw || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!pedidos.length) return null;

  const { data: filas } = await supabaseAdmin.from("usuarios")
    .select("id_usuario, email, rol").in("id_usuario", pedidos);
  const validos = (filas ?? [])
    .filter((f: { email?: string; rol?: string }) => f.rol === "Alumno" && esCuentaDeGrupo(String(f.email || "")))
    .map((f: { id_usuario: string }) => f.id_usuario);

  // Se respeta el orden en que llegaron, para que la ficha no baile al guardar.
  const orden = pedidos.filter((id) => validos.includes(id));
  return orden.length ? orden.join(",") : null;
}

/**
 * Un Profesor solo puede ver y cambiar la contraseña de los grupos que tiene
 * asignados en su ficha (`usuarios.grupos_asignados`). Administrador y Gestor
 * llegan a todos: son quienes administran las cuentas y quienes reparten los
 * grupos, y tienen que poder rescatar a un grupo cuyo docente no esté.
 *
 * Devuelve null si puede seguir, o la respuesta de error si no.
 */
async function requiereGrupoPropio(
  supabaseAdmin: any, user: { email?: string; rol?: string } | undefined, idGrupo: string,
): Promise<Response | null> {
  if (user?.rol !== "Profesor") return null;

  const email = String(user?.email || "").toLowerCase().trim();
  const { ids: mios, sinFicha } = await idsDeMisGrupos(supabaseAdmin, email);

  // Sin ficha en el catálogo no hay forma de saber qué grupos lleva. Pasa cuando
  // el email del login no coincide con el del catálogo: mejor decirlo que dejar
  // pasar a todos por no encontrar la fila.
  if (sinFicha) {
    return jsonError(
      "No encontramos tu ficha de usuario, así que no podemos saber qué grupos llevas. Avisa a un administrador.",
      403,
    );
  }

  if (!mios.includes(idGrupo)) {
    return jsonError(
      "Solo puedes ver la contraseña de los grupos que tienes asignados. Si te falta alguno, pídeselo a un administrador.",
      403,
    );
  }
  return null;
}

/**
 * Comprueba que la fila existe y que es de verdad una cuenta de grupo. Quien
 * pregunta ya viene filtrado por requireStaff: la contraseña de un grupo la
 * pueden ver y cambiar Administrador, Gestor y Profesor (la usan en clase).
 */
async function grupoDelBody(supabaseAdmin: any, body: Record<string, unknown>) {
  const idUsuario = String(body.id_usuario || "").trim();
  if (!idUsuario) return { error: jsonError("id_usuario es obligatorio", 400) };

  const { data: fila } = await supabaseAdmin.from("usuarios")
    .select("id_usuario, nombre, email, rol").eq("id_usuario", idUsuario).maybeSingle();
  if (!fila) return { error: jsonError(`No se encontró el usuario "${idUsuario}"`, 404) };

  const email = String(fila.email || "").toLowerCase().trim();
  if (!esCuentaDeGrupo(email)) {
    return {
      error: jsonError(
        "Solo se puede consultar la contraseña de una cuenta de grupo. " +
          "La de una persona no se guarda en ningún sitio: hay que restablecerla.",
        400,
      ),
    };
  }
  return { fila, email };
}

// Acciones en bloque: aceptan `ids: [...]` o un único `id_usuario`.
const _idsDelBody = (body: Record<string, unknown>): string[] =>
  (Array.isArray(body.ids) ? body.ids : [body.id_usuario])
    .map((x) => String(x || "").trim()).filter(Boolean);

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

  // ── Eliminar: una persona vive en TRES sitios y hay que quitarla de los tres ──
  // `usuarios` (catálogo que lee el navegador), `public.users` (rol que miran las
  // Edge Functions) y la cuenta de Supabase Auth (login). Si solo se borra el
  // catálogo, esa persona sigue pudiendo entrar y getRealUserRole() la trata como
  // Alumno (ver js/ui.js) — un medio-borrado confuso.
  if (accion === "eliminar") {
    const { error: authError, user, supabaseAdmin } = await requireAdmin(req);
    if (authError) return authError;

    const idUsuario = String(body.id_usuario || "").trim();
    if (!idUsuario) return jsonError("id_usuario es obligatorio", 400);

    const { data: existente } = await supabaseAdmin.from("usuarios").select("*").eq("id_usuario", idUsuario)
      .maybeSingle();
    if (!existente) return jsonError(`No se encontró el usuario "${idUsuario}"`, 404);

    const emailObjetivo = String(existente.email || "").toLowerCase().trim();
    if (emailObjetivo && emailObjetivo === String(user?.email || "").toLowerCase().trim()) {
      return jsonError("No puedes eliminar tu propia cuenta", 400);
    }

    // Igual que un proveedor con pedidos: si es responsable de equipos no se borra,
    // porque `equipos.responsable` guarda el NOMBRE y quedaría apuntando a nadie.
    const nombreObjetivo = String(existente.nombre || "").trim();
    if (nombreObjetivo) {
      const { data: equipos } = await supabaseAdmin.from("equipos").select("id_activo, responsable")
        .ilike("responsable", `%${nombreObjetivo}%`);
      const suyos = (equipos || []).filter((e: { responsable: string | null }) =>
        String(e.responsable || "").split(",").map((x) => x.trim()).includes(nombreObjetivo)
      );
      if (suyos.length) {
        return jsonError(
          `No se puede eliminar: es responsable de ${suyos.length} equipo(s). ` +
            `Reasígnalos a otra persona antes de borrarle.`,
          400,
        );
      }
    }

    // Orden: primero el login (lo que da acceso), luego permisos, luego catálogo.
    let avisoAuth: string | null = null;
    if (emailObjetivo) {
      const { data: perfil } = await supabaseAdmin.from("users").select("id").eq("email", emailObjetivo)
        .maybeSingle();
      let authId: string | null = perfil?.id ?? null;
      if (!authId) {
        // Sin fila en `users` hay que buscar la cuenta por email en Auth
        const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        authId = lista?.users?.find((u: { email?: string }) =>
          String(u.email || "").toLowerCase().trim() === emailObjetivo
        )?.id ?? null;
      }
      if (authId) {
        const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(authId);
        if (authDelErr) avisoAuth = `no se pudo borrar la cuenta de acceso: ${authDelErr.message}`;
      }
      await supabaseAdmin.from("users").delete().eq("email", emailObjetivo);
    }

    const { error: delErr } = await supabaseAdmin.from("usuarios").delete().eq("id_usuario", idUsuario);
    if (delErr) return jsonError(`No se pudo eliminar: ${delErr.message}`, 400);

    return jsonOk({ eliminado: idUsuario, aviso: avisoAuth });
  }

  // ── Revisar inventario en bloque ──────────────────────────────────────────
  // Mismo dato que la casilla "Puede revisar inventario de material fungible" del
  // modal de usuario, pero para varios alumnos de una vez (botones Todos/Ninguno de
  // cada grupo en la pestaña Alumnos). La casilla individual del modal sigue viajando
  // por la acción `actualizar`, que no se toca.
  if (accion === "revisar_inventario") {
    const { error: authError, user, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;

    const ids = _idsDelBody(body);
    if (!ids.length) return jsonError("No se indicó ningún usuario", 400);
    const valor = body.valor === true || body.valor === "TRUE";

    const { data: filas } = await supabaseAdmin.from("usuarios").select("id_usuario, email, rol").in("id_usuario", ids);
    if (!filas?.length) return jsonError("No se encontró ningún usuario", 404);
    // Un Profesor solo puede tocar alumnado, igual que en `actualizar`
    if (user?.rol === "Profesor" && filas.some((f: { rol: string }) => f.rol !== "Alumno")) {
      return jsonError("Solo puedes modificar usuarios con rol Alumno", 403);
    }

    const idsReales = filas.map((f: { id_usuario: string }) => f.id_usuario);
    const { error } = await supabaseAdmin.from("usuarios")
      .update({ puede_revisar_inventario: valor }).in("id_usuario", idsReales);
    if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);

    // Se replica en public.users por lo mismo que en `actualizar`: es la tabla que
    // miran las Edge Functions, el catálogo solo lo lee el navegador.
    const emails = filas.map((f: { email: string | null }) => String(f.email || "").toLowerCase().trim()).filter(Boolean);
    if (emails.length) {
      const { error: syncError } = await supabaseAdmin.from("users")
        .update({ puede_revisar_inventario: valor }).in("email", emails);
      if (syncError) console.error(`No se pudo sincronizar public.users: ${syncError.message}`);
    }

    return jsonOk({ actualizados: idsReales, valor });
  }

  // ── Contraseña de una cuenta de GRUPO: consultarla ────────────────────────
  // La cuenta de un grupo es compartida a propósito, así que su contraseña no es
  // un secreto personal: el profesorado tiene que poder dictársela a su grupo.
  // Como Auth solo guarda el hash, se guarda aparte una copia cifrada
  // (`credenciales_grupo`, ver _shared/secretos.ts) que solo se descifra aquí.
  if (accion === "ver_password_grupo") {
    const { error: authError, user, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;

    const g = await grupoDelBody(supabaseAdmin, body);
    if ("error" in g) return g.error;

    const vetado = await requiereGrupoPropio(supabaseAdmin, user, g.fila.id_usuario);
    if (vetado) return vetado;

    if (!hayClaveDeCifrado()) {
      return jsonError("Falta el secreto GRUPO_PASSWORD_KEY en las Edge Functions", 500);
    }

    const { data: cred } = await supabaseAdmin.from("credenciales_grupo")
      .select("password_cifrada, actualizado_en, actualizado_por")
      .eq("id_usuario", g.fila.id_usuario).maybeSingle();

    // Los grupos creados antes de esto (scripts/crear_grupos_alumnado.py) no
    // tienen copia guardada: no hay forma de recuperar la que tengan, solo poner
    // una nueva.
    if (!cred) return jsonOk({ sin_guardar: true });

    try {
      return jsonOk({
        password: await descifrar(cred.password_cifrada),
        actualizado_en: cred.actualizado_en,
        actualizado_por: cred.actualizado_por,
      });
    } catch {
      return jsonError("No se pudo descifrar la contraseña guardada", 500);
    }
  }

  // ── Contraseña de una cuenta de GRUPO: cambiarla ──────────────────────────
  // Sin `password` genera una nueva dictable ("praza-verde-482"); con `password`
  // guarda la que haya escrito el profesorado.
  if (accion === "cambiar_password_grupo") {
    const { error: authError, user, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;

    const g = await grupoDelBody(supabaseAdmin, body);
    if ("error" in g) return g.error;

    const vetado = await requiereGrupoPropio(supabaseAdmin, user, g.fila.id_usuario);
    if (vetado) return vetado;

    if (!hayClaveDeCifrado()) {
      return jsonError("Falta el secreto GRUPO_PASSWORD_KEY en las Edge Functions", 500);
    }

    const nueva = String(body.password || "").trim() || passwordDeGrupo();
    if (nueva.length < MIN_PASSWORD) {
      return jsonError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres`, 400);
    }

    const authId = await authIdDeEmail(supabaseAdmin, g.email);
    if (!authId) return jsonError(`${g.fila.nombre} no tiene cuenta de acceso`, 404);

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(authId, { password: nueva });
    if (updErr) return jsonError(`No se pudo cambiar la contraseña: ${updErr.message}`, 400);

    // Si la copia falla, la contraseña YA cambió: hay que devolverla igualmente o
    // el grupo se queda fuera sin que nadie sepa cuál es la nueva.
    const aviso = await guardarCopiaPassword(
      supabaseAdmin, g.fila.id_usuario, nueva, nombreCorto(String(user?.nombre || "")),
    );
    return jsonOk({ password: nueva, aviso });
  }

  // ── Restablecer contraseña ────────────────────────────────────────────────
  // Deja la contraseña de Supabase Auth en la parte del email anterior a "@" (misma
  // convención que TRebello y que el import de alumnado), y la devuelve para poder
  // dictarla en clase. No manda ningún correo: el alumnado no siempre puede leer su
  // buzón de la Xunta desde el aula.
  // ── Ciclos y módulos de la pestaña de Usuarios (propuesta 3 del PFFP, 2026-11-30) ──
  // Tablas propias ciclos / modulos / modulo_ciclo. Solo Admin/Gestor. Donde hay
  // Trebello, los datos vienen de allí y aquí no se editan: cuando esté su «puerta»
  // (secreto TREBELLO_PUERTA_URL), estas acciones se rechazan, para que cada dato se
  // edite en un solo sitio. Renombrar arrastra el nombre a las fichas que lo usan
  // (usuarios.ciclo_principal, usuarios.modulo, equipos.modulos_responsables, que lo
  // guardan como texto); borrar algo que alguna ficha usa se rechaza.
  if (["guardar_ciclo", "eliminar_ciclo", "guardar_modulo_ciclo", "eliminar_modulo_ciclo"].includes(accion)) {
    const { error: authError, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    if (String(Deno.env.get("TREBELLO_PUERTA_URL") || "").trim()) {
      return jsonError("Esta instalación toma los ciclos y módulos de Trebello: se cambian allí", 409);
    }
    const limpio = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
    const id = limpio(body.id);

    // Cambia `viejo` por `nuevo` en una columna de texto con nombres separados por comas
    const renombrarEnLista = async (tabla: string, pk: string, columna: string, viejo: string, nuevo: string) => {
      const { data: filas } = await supabaseAdmin.from(tabla).select(`${pk}, ${columna}`).ilike(columna, `%${viejo}%`);
      for (const f of (filas || []) as Record<string, string>[]) {
        const texto = String(f[columna] || "");
        const sep = texto.includes(", ") ? ", " : ",";
        const partes = texto.split(",").map((p) => p.trim());
        if (!partes.includes(viejo)) continue;
        await supabaseAdmin.from(tabla).update({ [columna]: partes.map((p) => p === viejo ? nuevo : p).join(sep) }).eq(pk, f[pk]);
      }
    };
    const usosEnLista = async (tabla: string, columna: string, nombre: string) => {
      const { data: filas } = await supabaseAdmin.from(tabla).select(columna).ilike(columna, `%${nombre}%`);
      return (filas || []).filter((f: Record<string, string>) => String(f[columna] || "").split(",").map((p) => p.trim()).includes(nombre)).length;
    };
    // Laboratorios (2026-12-06): `laboratorios.modulos` guarda [{ciclo, modulo}]. Sin la
    // tabla (base sin la migración 20261206120000) no hay nada que arrastrar ni contar.
    const renombrarEnLaboratorios = async (campo: "ciclo" | "modulo", viejo: string, nuevo: string) => {
      const { data: labs, error } = await supabaseAdmin.from("laboratorios").select("nombre, modulos");
      if (error) return;
      for (const l of (labs || []) as { nombre: string; modulos: Record<string, string>[] }[]) {
        const mods = Array.isArray(l.modulos) ? l.modulos : [];
        if (!mods.some((m) => m?.[campo] === viejo)) continue;
        await supabaseAdmin.from("laboratorios")
          .update({ modulos: mods.map((m) => m?.[campo] === viejo ? { ...m, [campo]: nuevo } : m) }).eq("nombre", l.nombre);
      }
    };
    const usosEnLaboratorios = async (campo: "ciclo" | "modulo", nombre: string) => {
      const { data: labs, error } = await supabaseAdmin.from("laboratorios").select("modulos");
      if (error) return 0;
      return (labs || []).filter((l: { modulos: Record<string, string>[] }) =>
        (Array.isArray(l.modulos) ? l.modulos : []).some((m) => m?.[campo] === nombre)).length;
    };

    if (accion === "guardar_ciclo") {
      const nombreCiclo = limpio(body.nombre);
      if (!nombreCiclo || nombreCiclo.length > 120) return jsonError("El nombre del ciclo es obligatorio", 400);
      if (!id) {
        const { data, error } = await supabaseAdmin.from("ciclos").insert({ nombre: nombreCiclo }).select().single();
        if (error) return jsonError(error.code === "23505" ? "Ya hay un ciclo con ese nombre" : `No se pudo crear: ${error.message}`, 400);
        return jsonOk({ ciclo: data });
      }
      const { data: previo } = await supabaseAdmin.from("ciclos").select("nombre").eq("id", id).maybeSingle();
      if (!previo) return jsonError("Ese ciclo ya no existe", 404);
      const { data, error } = await supabaseAdmin.from("ciclos").update({ nombre: nombreCiclo }).eq("id", id).select().single();
      if (error) return jsonError(error.code === "23505" ? "Ya hay un ciclo con ese nombre" : `No se pudo guardar: ${error.message}`, 400);
      if (previo.nombre !== nombreCiclo) {
        await supabaseAdmin.from("usuarios").update({ ciclo_principal: nombreCiclo }).eq("ciclo_principal", previo.nombre);
        await renombrarEnLaboratorios("ciclo", previo.nombre, nombreCiclo);
      }
      return jsonOk({ ciclo: data });
    }

    if (accion === "eliminar_ciclo") {
      const { data: previo } = await supabaseAdmin.from("ciclos").select("nombre").eq("id", id).maybeSingle();
      if (!previo) return jsonError("Ese ciclo ya no existe", 404);
      const { count } = await supabaseAdmin.from("usuarios").select("id_usuario", { count: "exact", head: true }).eq("ciclo_principal", previo.nombre);
      if (count) return jsonError(`No se puede borrar: ${count} ficha(s) de usuario tienen este ciclo. Cámbialo antes en ellas.`, 409);
      const enLabs = await usosEnLaboratorios("ciclo", previo.nombre);
      if (enLabs) return jsonError(`No se puede borrar: ${enLabs} laboratorio(s) tienen módulos de este ciclo. Quítalos antes en Ubicaciones.`, 409);
      const { error } = await supabaseAdmin.from("ciclos").delete().eq("id", id);
      if (error) return jsonError(`No se pudo borrar: ${error.message}`, 400);
      return jsonOk({ ok: true });
    }

    if (accion === "guardar_modulo_ciclo") {
      const nombreMod = limpio(body.nombre);
      if (!nombreMod || nombreMod.length > 120) return jsonError("El nombre del módulo es obligatorio", 400);
      if (nombreMod.includes(",")) return jsonError("El nombre del módulo no puede llevar comas", 400);
      const datosMod = { nombre: nombreMod, lab_teoria: limpio(body.lab_teoria) || null, lab_practicas: limpio(body.lab_practicas) || null };
      const ciclosIds = (Array.isArray(body.ciclos) ? body.ciclos : []).map((c) => limpio(c)).filter(Boolean);
      let modulo;
      if (!id) {
        const { data: dup } = await supabaseAdmin.from("modulos").select("id").eq("nombre", nombreMod).maybeSingle();
        if (dup) return jsonError("Ya hay un módulo con ese nombre", 409);
        const { data, error } = await supabaseAdmin.from("modulos").insert(datosMod).select().single();
        if (error) return jsonError(`No se pudo crear: ${error.message}`, 400);
        modulo = data;
      } else {
        const { data: previo } = await supabaseAdmin.from("modulos").select("nombre").eq("id", id).maybeSingle();
        if (!previo) return jsonError("Ese módulo ya no existe", 404);
        const { data: dup } = await supabaseAdmin.from("modulos").select("id").eq("nombre", nombreMod).neq("id", id).maybeSingle();
        if (dup) return jsonError("Ya hay otro módulo con ese nombre", 409);
        const { data, error } = await supabaseAdmin.from("modulos").update(datosMod).eq("id", id).select().single();
        if (error) return jsonError(`No se pudo guardar: ${error.message}`, 400);
        modulo = data;
        if (previo.nombre !== nombreMod) {
          await renombrarEnLista("usuarios", "id_usuario", "modulo", previo.nombre, nombreMod);
          await renombrarEnLista("equipos", "id_activo", "modulos_responsables", previo.nombre, nombreMod);
          await renombrarEnLaboratorios("modulo", previo.nombre, nombreMod);
        }
      }
      // Ciclos en que se imparte: se sustituyen enteros
      await supabaseAdmin.from("modulo_ciclo").delete().eq("modulo_id", modulo.id);
      if (ciclosIds.length) {
        const { error } = await supabaseAdmin.from("modulo_ciclo").insert(ciclosIds.map((c: string) => ({ ciclo_id: c, modulo_id: modulo.id })));
        if (error) return jsonError(`Módulo guardado, pero no sus ciclos: ${error.message}`, 400);
      }
      return jsonOk({ modulo, ciclos: ciclosIds });
    }

    // eliminar_modulo_ciclo
    const { data: previo } = await supabaseAdmin.from("modulos").select("nombre").eq("id", id).maybeSingle();
    if (!previo) return jsonError("Ese módulo ya no existe", 404);
    const usos = (await usosEnLista("usuarios", "modulo", previo.nombre)) + (await usosEnLista("equipos", "modulos_responsables", previo.nombre))
      + (await usosEnLaboratorios("modulo", previo.nombre));
    if (usos) return jsonError(`No se puede borrar: ${usos} ficha(s) de usuario, de equipo o de laboratorio lo usan. Quítalo antes de ellas.`, 409);
    const { error } = await supabaseAdmin.from("modulos").delete().eq("id", id);
    if (error) return jsonError(`No se pudo borrar: ${error.message}`, 400);
    return jsonOk({ ok: true });
  }

  // ── Alta de una CUENTA DE GRUPO desde la app (2026-11-30) ──────────────────
  // Lo mismo que hacía scripts/crear_grupos_alumnado.py, en un paso y sin Python: ficha
  // del catálogo, login, perfil con el rol y la copia cifrada de la contraseña. El email
  // lo compone AQUÍ el servidor (parte local + DOMINIO_GRUPOS_ALUMNADO): así nunca puede
  // quedar una cuenta que el servidor no reconozca como de grupo. Solo Admin/Gestor.
  if (accion === "crear_grupo") {
    const { error: authError, user, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;

    const nombreGrupo = String(body.nombre || "").replace(/\s+/g, " ").trim();
    const local = String(body.cuenta || "").toLowerCase().trim();
    if (!nombreGrupo || nombreGrupo.length > 60) return jsonError("El nombre del grupo es obligatorio (como mucho 60 caracteres)", 400);
    if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(local)) {
      return jsonError("La cuenta solo puede llevar letras sin tilde, números, punto, guion y guion bajo (de 2 a 30)", 400);
    }
    const emailGrupo = local + DOMINIO_GRUPOS_ALUMNADO;
    const ciclo = strField(String(body.ciclo_principal ?? "").trim());
    const labs = strField(String(body.ubicaciones_asignadas ?? "").replace(/\s+/g, ""));
    const revisa = body.puede_revisar_inventario !== false;

    const { data: yaFicha } = await supabaseAdmin.from("usuarios").select("id_usuario").ilike("email", emailGrupo).maybeSingle();
    if (yaFicha) return jsonError(`Ya existe la cuenta ${emailGrupo}`, 409);
    if (await authIdDeEmail(supabaseAdmin, emailGrupo)) return jsonError(`Ya existe un acceso con ${emailGrupo}`, 409);

    // 1. Ficha del catálogo
    const idUsuario = genId("USR-");
    const { data: ficha, error: fichaErr } = await supabaseAdmin.from("usuarios").insert({
      id_usuario: idUsuario, nombre: nombreGrupo, email: emailGrupo, rol: "Alumno", activo: true,
      ubicaciones_asignadas: labs, modulo: "", ciclo_principal: ciclo, puede_revisar_inventario: revisa,
    }).select().single();
    if (fichaErr) return jsonError(`No se pudo crear la ficha: ${fichaErr.message}`, 400);
    const deshacerFicha = () => supabaseAdmin.from("usuarios").delete().eq("id_usuario", idUsuario);

    // 2. Login, con contraseña aleatoria y dictable (nunca derivada del email)
    const password = passwordDeGrupo();
    const { data: creado, error: crearErr } = await supabaseAdmin.auth.admin.createUser({
      email: emailGrupo, password, email_confirm: true,
    });
    if (crearErr || !creado?.user) {
      await deshacerFicha();
      return jsonError(`No se pudo crear el acceso: ${crearErr?.message ?? "error desconocido"}`, 400);
    }

    // 3. Perfil con el rol (lo que comprueban las Edge Functions), con su ciclo
    let cicloId: string | null = null;
    if (ciclo) {
      const { data: c } = await supabaseAdmin.from("ciclos").select("id").eq("nombre", ciclo).maybeSingle();
      if (c) cicloId = c.id;
      else {
        const { data: nuevo } = await supabaseAdmin.from("ciclos").insert({ nombre: ciclo }).select("id").single();
        cicloId = nuevo?.id ?? null;
      }
    }
    const { error: perfilErr } = await supabaseAdmin.from("users").insert({
      id: creado.user.id, gestionlab_id: idUsuario, nombre: nombreGrupo, email: emailGrupo,
      rol: "Alumno", activo: true, ciclo_principal_id: cicloId, puede_revisar_inventario: revisa,
    });
    if (perfilErr) {
      await supabaseAdmin.auth.admin.deleteUser(creado.user.id);
      await deshacerFicha();
      return jsonError(`No se pudo crear el perfil: ${perfilErr.message}`, 400);
    }

    // 4. Copia consultable (🔑 y «Mis grupos»). Sin la clave de cifrado no se guarda:
    // la cuenta vale igual, pero solo se ve ahora.
    const avisoCopia = await guardarCopiaPassword(supabaseAdmin, idUsuario, password, nombreCorto(String(user?.nombre || "")));
    return jsonOk({ usuario: ficha, email: emailGrupo, password, copia_guardada: !avisoCopia });
  }

  if (accion === "resetear_password") {
    const { error: authError, user, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;

    const ids = _idsDelBody(body);
    if (!ids.length) return jsonError("No se indicó ningún usuario", 400);

    const { data: filas } = await supabaseAdmin.from("usuarios").select("id_usuario, nombre, email, rol").in("id_usuario", ids);
    if (!filas?.length) return jsonError("No se encontró ningún usuario", 404);
    if (user?.rol === "Profesor" && filas.some((f: { rol: string }) => f.rol !== "Alumno")) {
      return jsonError("Solo puedes restablecer contraseñas de alumnado", 403);
    }
    // Restablecer la contraseña de alguien es poder entrar como esa persona: un
    // Gestor no puede hacerlo con una cuenta de Administrador.
    if (user?.rol !== "Administrador" && filas.some((f: { rol: string }) => f.rol === "Administrador")) {
      return jsonError("Solo un Administrador puede restablecer la contraseña de otro Administrador", 403);
    }

    // Restablecer una cuenta de grupo la deja con contraseña nueva y refresca la
    // copia consultable: es la misma operación que cambiar_password_grupo por otra
    // puerta, así que se restringe igual. Si no, un Profesor podría dejar fuera a
    // un grupo que no lleva.
    for (const f of filas) {
      if (!esCuentaDeGrupo(String(f.email || ""))) continue;
      const vetado = await requiereGrupoPropio(supabaseAdmin, user, f.id_usuario);
      if (vetado) return vetado;
    }

    // Los ids de Auth se resuelven primero por public.users (una sola consulta);
    // solo si alguien no está ahí se pide el listado completo de Auth, y una vez.
    const emails = filas.map((f: { email: string | null }) => String(f.email || "").toLowerCase().trim()).filter(Boolean);
    const { data: perfiles } = await supabaseAdmin.from("users").select("id, email").in("email", emails);
    const authPorEmail = new Map<string, string>(
      (perfiles ?? []).map((p: { id: string; email: string }) => [String(p.email || "").toLowerCase().trim(), p.id]),
    );
    let listadoAuth: Array<{ id: string; email?: string }> | null = null;

    const resultados: Array<
      { nombre: string; email: string; ok: boolean; password?: string; motivo?: string; creada?: boolean }
    > = [];

    for (const f of filas) {
      const nombreU = String(f.nombre || "").trim();
      const emailU = String(f.email || "").toLowerCase().trim();
      if (!emailU) {
        resultados.push({ nombre: nombreU, email: "(sin email)", ok: false, motivo: "No tiene email" });
        continue;
      }
      let authId = authPorEmail.get(emailU) ?? null;
      if (!authId) {
        if (!listadoAuth) {
          const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
          listadoAuth = lista?.users ?? [];
        }
        authId = listadoAuth.find((u) => String(u.email || "").toLowerCase().trim() === emailU)?.id ?? null;
      }
      // Su login puede estar con un email ANTIGUO: si se le cambió el email en la
      // ficha antes de que «actualizar» lo propagase, el perfil sigue enlazado por
      // gestionlab_id pero con el email viejo (caso de una docente, 2026-11-19:
      // crear uno nuevo chocaba con users_gestionlab_id_key). Se alinea con el
      // de la ficha.
      if (!authId) {
        const { data: perfilPorId } = await supabaseAdmin.from("users")
          .select("id, email").eq("gestionlab_id", f.id_usuario).maybeSingle();
        if (perfilPorId?.id) {
          const alinear = await alinearEmailLogin(supabaseAdmin, perfilPorId.id, emailU);
          if (alinear) {
            resultados.push({ nombre: nombreU, email: emailU, ok: false,
              motivo: `Su cuenta de acceso está con otro email (${perfilPorId.email}) y no se pudo cambiar: ${alinear}` });
            continue;
          }
          authId = perfilPorId.id;
        }
      }
      // Dar de alta a alguien desde la app («Nuevo usuario») solo crea la ficha del
      // catálogo, no el login: hasta ahora la 🔑 respondía "No tiene cuenta de
      // acceso" y no había forma de darle entrada desde la app (caso de una
      // docente, 2026-11-19). Ahora se le crea aquí mismo, con la contraseña
      // provisional.
      if (!authId) {
        const esGrupoNuevo = esCuentaDeGrupo(emailU);
        const password = (esGrupoNuevo || f.rol !== "Alumno") ? passwordDeGrupo() : passwordDesdeEmail(emailU);
        const { data: creado, error: crearErr } = await supabaseAdmin.auth.admin.createUser({
          email: emailU, password, email_confirm: true,
        });
        if (crearErr || !creado?.user) {
          resultados.push({ nombre: nombreU, email: emailU, ok: false,
            motivo: `No tenía cuenta de acceso y no se pudo crear: ${crearErr?.message ?? "error desconocido"}` });
          continue;
        }
        const { error: perfilErr } = await supabaseAdmin.from("users").insert({
          id: creado.user.id, gestionlab_id: f.id_usuario, nombre: nombreU, email: emailU,
          rol: f.rol, activo: true,
        });
        if (perfilErr) {
          await supabaseAdmin.auth.admin.deleteUser(creado.user.id);
          resultados.push({ nombre: nombreU, email: emailU, ok: false,
            motivo: `No se pudo crear su perfil: ${perfilErr.message}` });
          continue;
        }
        if (esGrupoNuevo && hayClaveDeCifrado()) {
          await guardarCopiaPassword(supabaseAdmin, f.id_usuario, password, nombreCorto(String(user?.nombre || "")));
        }
        resultados.push({ nombre: nombreU, email: emailU, ok: true, password, creada: true });
        continue;
      }
      // Las cuentas de grupo y las del personal llevan contraseña aleatoria y
      // dictable: derivarla del email sería publicarla (la parte local es el nombre
      // del grupo, o el usuario de la Xunta de la docente). La del personal es
      // temporal: se la cambia ella misma desde "Mi perfil".
      const esGrupo = esCuentaDeGrupo(emailU);
      const password = (esGrupo || f.rol !== "Alumno") ? passwordDeGrupo() : passwordDesdeEmail(emailU);
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(authId, { password });
      if (updErr) {
        resultados.push({ nombre: nombreU, email: emailU, ok: false, motivo: updErr.message });
        continue;
      }
      // La copia consultable de los grupos se actualiza también por aquí: si no,
      // "Ver contraseña" seguiría enseñando la anterior, que ya no vale.
      if (esGrupo && hayClaveDeCifrado()) {
        await guardarCopiaPassword(supabaseAdmin, f.id_usuario, password, nombreCorto(String(user?.nombre || "")));
      }
      resultados.push({ nombre: nombreU, email: emailU, ok: true, password });
    }

    return jsonOk({ resultados });
  }

  const nombre = String(body.nombre || "").trim();
  const email = String(body.email || "").trim();
  if (!nombre || !email) return jsonError("Nombre y email son obligatorios", 400);

  const datosBase = {
    nombre, email,
    rol: String(body.rol || "Alumno"),
    ubicaciones_asignadas: strField(body.ubicaciones_asignadas),
    modulo: strField(body.modulo),
    ciclo_principal: strField(body.ciclo_principal),
    puede_revisar_inventario: body.puede_revisar_inventario === true || body.puede_revisar_inventario === "TRUE",
  };

  if (accion === "crear") {
    const { error: authError, user, supabaseAdmin } = await requireAdminOrGestor(req);
    if (authError) return authError;
    // Solo el Administrador reparte los roles de gestión: el Gestor da de alta
    // profesorado y alumnado, nunca otra cuenta de Gestor o Administrador.
    if (user?.rol !== "Administrador" && datosBase.rol !== "Profesor" && datosBase.rol !== "Alumno") {
      return jsonError("Solo un Administrador puede dar de alta cuentas de Gestor o Administrador", 403);
    }
    const datos = {
      id_usuario: genId("USR-"), activo: true, ...datosBase,
      grupos_asignados: await gruposAsignadosLimpios(supabaseAdmin, body.grupos_asignados, datosBase.rol),
    };
    const { data, error } = await supabaseAdmin.from("usuarios").insert(datos).select().single();
    if (error) return jsonError(`No se pudo crear: ${error.message}`, 400);
    return jsonOk({ usuario: data });
  }

  if (accion === "actualizar") {
    const { error: authError, user, supabaseAdmin } = await requireStaff(req);
    if (authError) return authError;
    const idUsuario = String(body.id_usuario || "").trim();
    if (!idUsuario) return jsonError("id_usuario es obligatorio", 400);

    const { data: existente } = await supabaseAdmin.from("usuarios").select("*").eq("id_usuario", idUsuario).maybeSingle();
    if (!existente) return jsonError(`No se encontró el usuario "${idUsuario}"`, 404);

    const datos = { ...datosBase, grupos_asignados: null as string | null };
    if (user?.rol === "Profesor") {
      if (existente.rol !== "Alumno") return jsonError("Solo puedes modificar usuarios con rol Alumno", 403);
      datos.rol = "Alumno"; // un Profesor no puede cambiarle el rol a nadie, aunque lo mande en el body
    }
    // Cambiar el rol de una ficha existente es solo del Administrador: el Gestor puede
    // editar el resto de la ficha, pero el rol se queda como estaba aunque lo mande.
    if (user?.rol !== "Administrador") datos.rol = String(existente.rol);
    // Repartir grupos entre el profesorado es de Admin/Gestor: un Profesor solo
    // llega aquí editando filas de Alumno, que nunca llevan grupos asignados.
    datos.grupos_asignados = await gruposAsignadosLimpios(
      supabaseAdmin, body.grupos_asignados, datos.rol || String(existente.rol),
    );

    const { data, error } = await supabaseAdmin.from("usuarios").update(datos).eq("id_usuario", idUsuario).select().single();
    if (error) return jsonError(`No se pudo actualizar: ${error.message}`, 400);

    // Las Edge Functions comprueban el rol contra `public.users` (ver _shared/auth.ts),
    // no contra este catálogo. Si no se replica aquí, promover a alguien a Gestor desde
    // la app le cambia el rol en la UI pero el servidor lo sigue tratando como Profesor
    // y le rechaza con 403 todo lo que sea de Admin/Gestor. Pasó de verdad con las
    // Gestoras importadas de Sanidad CMA (2026-09-14).
    const { error: syncError } = await supabaseAdmin
      .from("users")
      .update({
        nombre: datos.nombre,
        rol: datos.rol,
        puede_revisar_inventario: datos.puede_revisar_inventario,
      })
      .eq("email", existente.email);
    // Que no exista fila en `users` es normal si la persona aún no tiene cuenta de
    // acceso: el catálogo manda igual, así que no se aborta la actualización.
    if (syncError) console.error(`No se pudo sincronizar public.users para ${existente.email}: ${syncError.message}`);

    // Cambio de email en la ficha: el login tiene que pasar al email nuevo, o la
    // persona sigue entrando con el viejo y la 🔑 ya no la encuentra.
    let aviso: string | null = null;
    const emailViejo = String(existente.email || "").toLowerCase().trim();
    const emailNuevo = email.toLowerCase().trim();
    if (emailNuevo && emailNuevo !== emailViejo) {
      let { data: perfil } = await supabaseAdmin.from("users").select("id").eq("email", emailViejo).maybeSingle();
      if (!perfil) {
        ({ data: perfil } = await supabaseAdmin.from("users").select("id").eq("gestionlab_id", idUsuario).maybeSingle());
      }
      if (perfil?.id) {
        const err = await alinearEmailLogin(supabaseAdmin, perfil.id, emailNuevo);
        if (err) aviso = `La ficha se guardó, pero su cuenta de acceso sigue con ${emailViejo}: ${err}`;
      }
    }

    return jsonOk({ usuario: data, aviso });
  }

  return jsonError(
    "accion no reconocida (crear, actualizar, eliminar, revisar_inventario, resetear_password, " +
      "ver_password_grupo, cambiar_password_grupo)",
    400,
  );
});
