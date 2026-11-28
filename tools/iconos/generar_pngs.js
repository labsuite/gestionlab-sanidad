// Fabrica las imágenes PNG de los iconos del catálogo (js/iconos.js) a partir de sus SVG
// de assets/iconos-familias/, con el mismo componerIcono() que usa la app para un icono
// propio: así el catálogo y los iconos propios salen idénticos.
//
// Por cada palabra, en assets/iconos-familias/png/:
//   <palabra>-192.png, <palabra>-512.png   esquinas redondeadas y transparentes
//   <palabra>-cuadrado-512.png             cuadrado entero (iPhone y Android «maskable»)
//
// Uso (desde la raíz del repo), cada vez que se añada o cambie un dibujo del catálogo:
//   node tools/iconos/generar_pngs.js
// Necesita Chrome y playwright-core (el de @playwright/mcp instalado de forma global).
const fs = require('fs'), http = require('http'), path = require('path');
const { execSync } = require('child_process');
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), '@playwright', 'mcp', 'node_modules', 'playwright-core'));

const RAIZ = path.resolve(__dirname, '..', '..');
const SALIDA = path.join(RAIZ, 'assets', 'iconos-familias', 'png');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (ruta === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><script src="js/iconos.js"></script>'); }
  if (!/^\/(js\/iconos\.js|assets\/iconos-familias\/[a-z0-9-]+\.svg)$/.test(ruta)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] });
  fs.createReadStream(path.join(RAIZ, ruta)).pipe(res);
});

(async () => {
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const nav = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await nav.newPage();
  await page.goto(`http://127.0.0.1:${servidor.address().port}/`);
  const imagenes = await page.evaluate(async () => {
    const out = {};
    for (const { palabra } of palabrasDelCatalogo()) {
      const svg = 'assets/iconos-familias/' + palabra + '.svg';
      out[palabra + '-192.png'] = await componerIcono(svg, 192, true);
      out[palabra + '-512.png'] = await componerIcono(svg, 512, true);
      out[palabra + '-cuadrado-512.png'] = await componerIcono(svg, 512, false);
    }
    return out;
  });
  fs.mkdirSync(SALIDA, { recursive: true });
  for (const [nombre, dataUrl] of Object.entries(imagenes)) {
    fs.writeFileSync(path.join(SALIDA, nombre), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  console.log(`${Object.keys(imagenes).length} imágenes en ${path.relative(RAIZ, SALIDA)}`);
  await nav.close(); servidor.close();
})().catch(e => { console.error('FALLO:', e.message); process.exit(1); });
