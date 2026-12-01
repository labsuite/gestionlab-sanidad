// Capturas de REP-1 «Reponer material sin comprar: Reparto de stock» (profesorado y gestión).
// `node tools/capturas-ayuda/capturar.js REP-1` — ver README.md. Parte de _demo-alumno.js y
// cambia la cuenta a un docente del 205 (y luego a Gestión) con datos de ejemplo propios:
// portaobjetos de sobra en la zona común y vacíos en el 205, y un gotero de tinción bajo
// mínimo con su botella madre en la zona común. No llama al servidor.
async (page, { app: APP, salida: SALIDA }) => {
  const fs = require('fs'), path = require('path');
  const foto = (nombre, opts = {}) => page.screenshot({ path: SALIDA + nombre, ...opts });
  const pausa = ms => page.waitForTimeout(ms);
  await eval(fs.readFileSync(path.join(__dirname, '_demo-alumno.js'), 'utf8'))(page, APP);

  const ponerRol = async rol => page.evaluate(rol => {
    const EMAIL = 'docente@ejemplo.cma';
    currentUser = { email: EMAIL, name: rol === 'Profesor' ? 'Docente de ejemplo' : 'Gestión de ejemplo' };
    DATA.usuarios = [{ ID_Usuario: 'USR-DOC', Nombre: currentUser.name, Email: EMAIL, Rol: rol, Activo: 'TRUE', Ubicaciones_Asignadas: '205' }];
    showApp(); renderAll();
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  }, rol);

  await page.evaluate(() => {
    DATA.ubicaciones.push(
      _ubicacionSbToObj({ id_ubicacion: '205-ZC-3.1', laboratorio_aula: '205 - Zona común', zona: 'Armario 3 · Balda 1', subzona: 'Vidrio', descripcion_completa: '', activa: true }),
      _ubicacionSbToObj({ id_ubicacion: '205-4.2', laboratorio_aula: '205', zona: 'Poyata 4 · Balda 2', subzona: 'Tinciones', descripcion_completa: '', activa: true }),
    );
    DATA.material.push(
      _materialSbToObj({ id_material: 'MATEJ4', nombre: 'Portaobjetos', categoria: 'Material de vidrio — portas, cubreobjetos, matraces, pipetas...', unidad: 'caja/s', stock_actual: 30 }),
      _materialSbToObj({ id_material: 'MATEJ5', nombre: 'Azul de metileno', categoria: 'Colorante y tinción — HE, Giemsa, Papanicolaou, Diff-Quick...', unidad: 'botella/s', stock_actual: 3 }),
    );
    DATA.materialUbicaciones.push(
      _materialUbicacionSbToObj({ id: 'LUEJ6', id_material: 'MATEJ4', id_ubicacion: '205-ZC-3.1', stock_local: 30, stock_minimo_local: 5, stock_optimo_local: 20 }),
      _materialUbicacionSbToObj({ id: 'LUEJ7', id_material: 'MATEJ4', id_ubicacion: '205-2.3', stock_local: 0, stock_minimo_local: 2, stock_optimo_local: 4 }),
      _materialUbicacionSbToObj({ id: 'LUEJ8', id_material: 'MATEJ5', id_ubicacion: '205-ZC-2.1', stock_local: 2, stock_minimo_local: 0, stock_optimo_local: 0 }),
      _materialUbicacionSbToObj({ id: 'LUEJ9', id_material: 'MATEJ5', id_ubicacion: '205-4.2', stock_local: 1, stock_minimo_local: 2, stock_optimo_local: 4, unidad_lote: 'gotero/s', id_lote_padre: 'LUEJ8' }),
    );
  });

  // ── Profesorado ──
  await ponerRol('Profesor');

  // 1 · Aviso del panel principal
  await page.evaluate(() => {
    showPage('dashboard');
    const aviso = [...document.querySelectorAll('#alertas-stock-container .alert-banner')].find(a => a.textContent.includes('traslado'));
    aviso?.classList.add('ayuda-senal');
    aviso?.scrollIntoView({ block: 'center' });
  });
  await pausa(300);
  await foto('01-aviso-panel.png');

  // 2 · La página, pestaña «Traslados sugeridos»
  await page.evaluate(() => {
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    verRepartoStock('traslados');
    window.scrollTo(0, 0);
    document.querySelector('#reparto-contenido button')?.classList.add('ayuda-senal');
  });
  await pausa(300);
  await foto('02-traslados-sugeridos.png');

  // 3 · El traslado ya relleno
  await page.evaluate(() => {
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    prepararTraslado('LUEJ6', encodeURIComponent('205-2.3'), 4);
    document.getElementById('traslado-cantidad')?.closest('.form-group')?.classList.add('ayuda-senal');
    document.getElementById('traslado-destino')?.closest('.form-group')?.classList.add('ayuda-senal');
  });
  await pausa(400);
  await foto('03-traslado-relleno.png');

  // 4 · Pestaña «Alícuotas por preparar» (profesorado: sin ✂️)
  await page.evaluate(() => {
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    closeModal('modal-traslado');
    verRepartoStock('alicuotas');
    window.scrollTo(0, 0);
  });
  await pausa(300);
  await foto('04-alicuotas-profesorado.png');

  // ── Gestión ──
  await ponerRol('Gestor');

  // 5 · Alícuotas con ✂️ Preparar
  await page.evaluate(() => {
    verRepartoStock('alicuotas');
    window.scrollTo(0, 0);
    document.querySelector('#reparto-contenido button')?.classList.add('ayuda-senal');
  });
  await pausa(300);
  await foto('05-alicuotas-gestion.png');

  // 6 · La subdivisión ya rellena
  await page.evaluate(() => {
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    prepararAlicuota('MATEJ5', encodeURIComponent('gotero/s'), 3);
    document.getElementById('subdiv-filas')?.classList.add('ayuda-senal');
    document.getElementById('subdiv-descontar')?.classList.add('ayuda-senal');   // viene con toda la madre: hay que cambiarlo
  });
  await pausa(400);
  await foto('06-subdivision-rellena.png');
  return 'ok';
}
