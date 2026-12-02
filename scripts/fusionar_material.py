"""
Fusiona un material duplicado en el que se queda: sus botes, su historial, sus
líneas de pedido, sus solicitudes, su histórico de precios, sus recuentos y sus
reactivos congelados pasan al que se queda, y el duplicado se borra.

Pensado para las fichas que se crearon de más al recibir un pedido, cuando la
app no reconocía el material escrito de otra forma (2026-12-02: PUM-10
«Puntas de micropipeta, 200 uL», duplicado de PUM-07 «Puntas micropipeta, 200uL»).

Un bote del duplicado en un sitio donde el que se queda ya tiene bote SE SUMA a
ese bote (es material recibido de verdad, no el mismo bote contado dos veces;
para ese otro caso, ver corregir_inventario_2026_09.py).

Uso:  python scripts/fusionar_material.py DUPLICADO SE_QUEDA            (simulación)
      python scripts/fusionar_material.py DUPLICADO SE_QUEDA --aplicar  (guarda)
"""
import sys
sys.path.insert(0, 'scripts')
from base import conectar

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) != 2:
    print(__doc__); sys.exit(1)
DUP, QUEDA = args
DRY_RUN = '--aplicar' not in sys.argv   # simulación por defecto

c = conectar(); cur = c.cursor()
cur.execute('select nombre, unidad from material where id_material=%s', (DUP,)); a = cur.fetchone()
cur.execute('select nombre, unidad from material where id_material=%s', (QUEDA,)); b = cur.fetchone()
if not a or not b:
    print(f'Falta {DUP if not a else QUEDA} en el catálogo: no se hace nada.'); sys.exit(1)
print(f'{DUP} «{a[0]}» ({a[1]})  →  {QUEDA} «{b[0]}» ({b[1]})')
if (a[1] or '').strip().lower() != (b[1] or '').strip().lower():
    print(f'  ⚠ Las unidades no coinciden ({a[1]!r} / {b[1]!r}): revisa antes de aplicar.')

# Botes
cur.execute('select id, id_ubicacion, stock_local, unidad_lote from material_ubicaciones where id_material=%s', (DUP,))
for idl, ubi, st, ul in cur.fetchall():
    cur.execute('select id, stock_local from material_ubicaciones where id_material=%s and id_ubicacion=%s and id_lote_padre is null limit 1', (QUEDA, ubi))
    ya = cur.fetchone()
    if ya:
        cur.execute('update material_ubicaciones set stock_local=%s where id=%s', ((ya[1] or 0) + (st or 0), ya[0]))
        cur.execute('delete from material_ubicaciones where id=%s', (idl,))
        print(f'  bote en {ubi}: {st} se suma al de {QUEDA} ({ya[1]} → {(ya[1] or 0) + (st or 0)})')
    else:
        cur.execute('update material_ubicaciones set id_material=%s where id=%s', (QUEDA, idl))
        print(f'  bote en {ubi} ({st} {ul or ""}) pasa a {QUEDA}')

# Referencias por id_material
for tabla, col in [('movimientos', 'id_material'), ('historico_precio', 'id_material'),
                   ('lineas_pedido', 'id_material'), ('solicitudes', 'id_material'),
                   ('revisiones_inventario', 'id_material'), ('muestras_congeladas', 'id_material'),
                   ('propuestas_material', 'id_material_creado'), ('propuestas_material', 'id_material_sugerido')]:
    cur.execute(f'update {tabla} set {col}=%s where {col}=%s', (QUEDA, DUP))
    if cur.rowcount: print(f'  {cur.rowcount} fila(s) de {tabla}.{col} → {QUEDA}')
# El nombre que se ve en el historial, como el del material que se queda
cur.execute('update movimientos set material=%s where id_material=%s', (b[0], QUEDA))

cur.execute('delete from material where id_material=%s', (DUP,))
cur.execute('select count(*), coalesce(sum(stock_local),0) from material_ubicaciones where id_material=%s', (QUEDA,))
n, total = cur.fetchone()
cur.execute('update material set stock_actual=%s where id_material=%s', (total, QUEDA))
print(f'  {DUP} borrado. {QUEDA}: {n} bote(s), stock total {total}')

if DRY_RUN:
    c.rollback(); print('\nSIMULACIÓN — no se ha guardado nada. Repite con --aplicar.')
else:
    c.commit(); print('\nAPLICADO.')
