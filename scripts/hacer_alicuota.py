"""
Convierte un bote que ya existe en alícuota (bote hijo) de otro bote del mismo
material: le pone `id_lote_padre`. No mueve stock ni toca cantidades: solo dice
de qué bote madre salió. La app no tiene botón para esto (solo crea alícuotas
nuevas con ✂️ Subdividir).

Caso que lo motivó (2026-12-02): las puntas de 200 µL (PUM-07) se compran en
bolsas y se colocan en cajas; el bote de 27 «caja/s» de 205-1.3 se había dado de
alta como un bote suelto, sin madre.

Uso:  python scripts/hacer_alicuota.py BOTE_HIJO BOTE_MADRE            (simulación)
      python scripts/hacer_alicuota.py BOTE_HIJO BOTE_MADRE --aplicar  (guarda)
Los ID de bote (LU…) salen de la tabla material_ubicaciones.
"""
import sys
sys.path.insert(0, 'scripts')
from base import conectar

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) != 2:
    print(__doc__); sys.exit(1)
HIJO, MADRE = args
DRY_RUN = '--aplicar' not in sys.argv   # simulación por defecto

c = conectar(); cur = c.cursor()
q = ('select l.id, l.id_material, m.nombre, m.unidad, l.id_ubicacion, l.stock_local, l.unidad_lote, l.id_lote_padre '
     'from material_ubicaciones l join material m on m.id_material = l.id_material where l.id = %s')
cur.execute(q, (HIJO,)); h = cur.fetchone()
cur.execute(q, (MADRE,)); m = cur.fetchone()
if not h or not m:
    print(f'No existe el bote {HIJO if not h else MADRE}: no se hace nada.'); sys.exit(1)
if h[1] != m[1]:
    print(f'Son de materiales distintos ({h[1]} / {m[1]}): no se hace nada.'); sys.exit(1)
if HIJO == MADRE:
    print('Un bote no puede ser su propia madre.'); sys.exit(1)
ud = lambda b: (b[6] or b[3] or '').strip()
print(f'{h[2]} ({h[1]})')
print(f'  hijo : {HIJO} en {h[4]} — {h[5]} {ud(h)}' + (f' (ya era hijo de {h[7]})' if h[7] else ''))
print(f'  madre: {MADRE} en {m[4]} — {m[5]} {ud(m)}')
if ud(h) == ud(m):
    print(f'  ⚠ Los dos están en «{ud(h)}»: una alícuota suele tener otra unidad (goteros de una botella, cajas de una bolsa…).')
cur.execute('update material_ubicaciones set id_lote_padre=%s where id=%s', (MADRE, HIJO))
print(f'  {HIJO} pasa a ser alícuota de {MADRE}.')

if DRY_RUN:
    c.rollback(); print('\nSIMULACIÓN — no se ha guardado nada. Repite con --aplicar.')
else:
    c.commit(); print('\nAPLICADO.')
