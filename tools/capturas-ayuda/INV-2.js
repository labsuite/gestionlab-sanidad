// Capturas de INV-2 «Contar el stock de un sitio» (alumnado). `node tools/capturas-ayuda/capturar.js INV-2`.
// Datos de _demo-alumno.js, con el permiso de contar dado al grupo. No llama al servidor.
// Recorrido por sitio: Ubicaciones → «🔢 Contar» → lista del sitio → «Enviar recuento».
async (page, { app: APP, salida: SALIDA }) => {
  const fs = require('fs'), path = require('path');
  const foto = (nombre, opts = {}) => page.screenshot({ path: SALIDA + nombre, ...opts });
  const pausa = ms => page.waitForTimeout(ms);
  const limpiar = () => page.evaluate(() => {
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
    document.querySelectorAll('.toast').forEach(t => t.remove());
  });
  await eval(fs.readFileSync(path.join(__dirname, '_demo-alumno.js'), 'utf8'))(page, APP);
  await page.evaluate(() => {
    DATA.usuarios[0].Puede_Revisar_Inventario = 'TRUE';
    showPage('ubicaciones');
    _ubiAbiertos.add('205 - Zona común');
    renderUbicaciones();
    window.scrollTo(0, 0);
  });

  // 1 · El «🔢 Contar» bajo el código del sitio
  await page.evaluate(() => {
    const b = document.querySelector('#ubi-row-205-ZC-1\\.1 .ubi-contar');
    b.classList.add('ayuda-senal'); b.closest('.ubi-row').scrollIntoView({ block: 'center' });
  });
  await pausa(300);
  await foto('01-boton-contar.png');

  // 2 · La ventana: lo que dice la app y lo que hay de verdad en cada línea
  await limpiar();
  await page.evaluate(() => {
    openModalContarArmario('205-ZC-1.1');
    const iPuntas = _cArm.filas.findIndex(f => f.idMat === 'MATEJ1');
    const iGuantes = _cArm.filas.findIndex(f => f.idMat === 'MATEJ2');
    _cArmCoincide(iPuntas);
    _cArm.filas[iGuantes].obs = '1 caja con el precinto roto';
    _cArm.filas[iGuantes].real = '2';
    _cArmPintar();
    document.getElementById('carm-lista').classList.add('ayuda-senal');
  });
  await pausa(400);
  await foto('02-ventana-de-recuento.png');

  // 3 · Enviado: aviso y el sitio marcado como contado
  await page.evaluate(async () => {
    let n = 0;
    window.callEdgeFunction = async () => ({ revision: { id_revision: 'REVEJ' + (++n) } });
    document.querySelectorAll('.ayuda-senal').forEach(e => e.classList.remove('ayuda-senal'));
    await guardarConteoArmario();
    document.querySelector('#ubi-row-205-ZC-1\\.1').scrollIntoView({ block: 'center' });
  });
  await pausa(400);
  await foto('03-enviado.png');
  return 'ok';
}
