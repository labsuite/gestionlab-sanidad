# Puerta pequeña para las otras apps (`puerta-apps`)

Propuesta 4 del plan PFFP (aceptada el 28/11/2026): **toda lectura entre apps pasa por una
función del servidor con su propio secreto**. Nunca con la clave pública, nunca abriendo tablas
a `anon` y nunca dando a otra app la clave de servidor de GestionLab. Es el camino contrario de
`enviar-a-trebello` (GestionLab → Trebello): aquí las otras apps preguntan a GestionLab.

Código: `supabase/functions/puerta-apps/index.ts` (`verify_jwt = false` en `supabase/config.toml`:
el secreto no es un JWT y lo comprueba la propia función antes de leer nada).

## Un secreto por app, y cada app solo pide lo suyo

| App | Secreto (Edge Functions → Secrets) | Acciones |
|---|---|---|
| BioDesk | `PUERTA_BIODESK_KEY` | `equipos_laboratorio` |
| Trebello | `PUERTA_TREBELLO_KEY` | `buscar_material`, `registrar_consumo`, `proveedores` |

- El secreto va en la cabecera `x-api-key`. El mismo valor se guarda en la otra app (Vercel).
- Mínimo 32 caracteres. Se genera en el SQL Editor de Supabase:
  `select encode(extensions.gen_random_bytes(32), 'base64');`
- **Sin el secreto de una app, esa app no entra** (401) y las demás siguen. Cambiarlo solo
  afecta a esa app: hay que poner el nuevo en los dos sitios.
- Una app que pide una acción que no es suya recibe 403. Al añadir una app o una acción,
  tocar `APPS` en la función y esta tabla.
- Lo que devuelve cada acción es **lo mínimo que usa esa app**: nada de responsables,
  observaciones de equipos ni datos del alumnado.
- Sin cabeceras CORS a propósito: la llaman los servidores de las otras apps, no un navegador.

## Cómo se llama

`POST https://<proyecto>.supabase.co/functions/v1/puerta-apps`, cabeceras
`x-api-key: <secreto>` y `Content-Type: application/json`, cuerpo `{ "accion": "...", ... }`.
Errores: `{ "error": "texto" }` con 400, 401, 403, 404 o 500.

### `equipos_laboratorio` (BioDesk)

Para la cola del alumnado («Llamar → Equipo»). Cuerpo: `{ "accion": "equipos_laboratorio",
"laboratorio": "205" }`. Respuesta: `{ "equipos": [{ "id", "tipo_equipo", "marca", "modelo" }] }`,
ordenados por nombre.

- El laboratorio de un equipo es el de su sitio (`ubicaciones.laboratorio_aula`) o, si su
  ubicación es texto («Lab 205»), lo que diga ese texto: el mismo criterio que
  `_detectarLabEquipo()` (`js/mantenimiento.js`). Si `laboratorio` lleva tres cifras se compara
  por ellas, así que la zona común del 205 cuenta como 205; si no, por el nombre entero.
- No salen los «Dado de baja».
- Sustituye a la hoja de Google que BioDesk leía hasta diciembre de 2026, congelada desde agosto
  y que solo reconocía los equipos guardados con el código del sitio (en el 205, 6 de 137).

### `buscar_material` (Trebello)

Módulo de preparación de material de Trebello (decisión 8 del plan, opción B). Cuerpo:
`{ "accion": "buscar_material", "q": "agar sangre" }` (mínimo 2 letras; sin tildes ni mayúsculas;
tienen que estar todas las palabras). Hasta 20 materiales:

```json
{ "materiales": [{
  "id_material", "nombre", "categoria", "unidad", "stock_total", "reutilizable",
  "precio_medio", "num_precios",
  "ubicaciones": [{ "lote_id", "id_ubicacion", "sitio", "laboratorio", "stock", "unidad",
                    "es_alicuota", "se_puede_gastar", "motivo_sin_gasto" }]
}] }
```

- `precio_medio` es **sin IVA** (como `getHistoricoMaterial()` de `js/contabilidad.js`, sin
  proveedor); GestionLab lo enseña con el 21 % sumado. `num_precios` = cuántos precios hay.
- `ubicaciones` son los botes (`material_ubicaciones`). Un material «legacy», sin botes, sale
  con una sola fila con `lote_id: null` y su stock propio.
- `se_puede_gastar` aplica las normas de gasto: reutilizable no; desde el almacén no, salvo el
  material común del departamento. Si es `false`, `motivo_sin_gasto` dice por qué.

### `registrar_consumo` (Trebello)

Apuntar el gasto de lo que se recoge. Cuerpo: `{ "accion": "registrar_consumo", "id_material",
"lote_id", "cantidad", "referencia", "docente", "observaciones" }`.

- **Pasa por las mismas normas que el 📦 de la app**: `apuntarConsumo()` de
  `supabase/functions/_shared/consumo.ts`, que comparte con `gestionar-material`. No escribe en las
  tablas por su cuenta. Si el material tiene botes, `lote_id` es obligatorio.
- `referencia` (obligatoria): el id de la petición en Trebello. Con ella el movimiento lleva un
  ID fijo, así que **repetir la llamada no descuenta dos veces** (responde `ya_registrado: true`).
  Por eso una petición apunta como mucho un consumo por material y bote: dos envases son
  `cantidad: 2`.
- `docente` (opcional): figura con nombre y primer apellido (`nombreCorto()`), como el
  profesorado en el resto de registros: «Trebello · Nombre Apellido». Sin él, «Trebello».
- Respuesta: `{ "ok": true, "id_movimiento", "stock_total", "lote": { "lote_id", "stock" } }`.
- El movimiento queda con motivo «Preparación de material (Trebello)» y «Petición <referencia>»
  en observaciones.

### `proveedores` (Trebello)

Catálogo de proveedores de Trebello. Respuesta: `{ "proveedores": [{ "id_proveedor",
"nombre_proveedor", "tipo_proveedor", "persona_contacto", "email_contacto", "telefono", "web",
"observaciones", "activo" }] }`: las mismas columnas que Trebello leía directamente hasta el
23/11/2026.

## Probarla

Con el secreto en una variable de la terminal (nunca escrito en un archivo del repositorio ni
pegado en el chat):

```
curl -s -X POST "$URL/functions/v1/puerta-apps" -H "x-api-key: $CLAVE" \
  -H "Content-Type: application/json" -d '{"accion":"equipos_laboratorio","laboratorio":"205"}'
```

Sin la cabecera tiene que dar 401; con la clave de BioDesk y una acción de Trebello, 403.

## Pendiente

- La pantalla «Partes de la instalación» (`gestionar-configuracion`, acción `estado`) aún no dice
  si cada puerta está configurada.
