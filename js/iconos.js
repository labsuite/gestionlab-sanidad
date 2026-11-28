// ============================================================
// ICONOS DE LA APP — catálogo por familia profesional + icono propio
// ============================================================
// Cada instalación elige su icono en su archivo de configuración con `icono:`:
//   · una PALABRA del catálogo (`icono: 'higiene-bucodental'`). Da igual mayúsculas,
//     tildes o espacios: «Higiene Bucodental» vale igual;
//   · o un ICONO PROPIO: el nombre de un .svg guardado en la carpeta config/, junto al
//     archivo de configuración (`icono: 'mi-taller.svg'`). config/ es solo de cada
//     centro y las actualizaciones no la tocan.
// Una palabra que no esté da el de «laboratorio».
//
// El catálogo público (iconos.html) se genera con esta misma lista: lo que se ve allí
// es exactamente lo que acepta la app.
//
// Cada dibujo es un SVG de 512 × 512 sin fondo (línea blanca y un detalle #8FD3AB,
// dentro de un círculo central de 300 px) en assets/iconos-familias/. El fondo verde
// lo pone la app. Las imágenes para instalar en el móvil están ya hechas para el
// catálogo (assets/iconos-familias/png/, con `node tools/iconos/generar_pngs.js`); para
// un icono propio las fabrica el navegador al vuelo con componerIcono().
var CATALOGO_ICONOS = [
  { familia: 'Actividades Físicas y Deportivas', iconos: ['actividades-fisicas'] },
  { familia: 'Administración y Gestión', iconos: ['administracion'] },
  { familia: 'Agraria', iconos: ['agraria'] },
  { familia: 'Artes Gráficas', iconos: ['artes-graficas'] },
  { familia: 'Artes y Artesanías', iconos: ['artes-artesanias'] },
  { familia: 'Comercio y Marketing', iconos: ['comercio'] },
  { familia: 'Edificación y Obra Civil', iconos: ['edificacion'] },
  { familia: 'Electricidad y Electrónica', iconos: ['electricidad'] },
  { familia: 'Energía y Agua', iconos: ['energia-agua'] },
  { familia: 'Fabricación Mecánica', iconos: ['fabricacion-mecanica'] },
  { familia: 'Hostelería y Turismo', iconos: [['hosteleria', 'Hostelería'], ['turismo', 'Turismo']] },
  { familia: 'Imagen Personal', iconos: ['imagen-personal'] },
  { familia: 'Imagen y Sonido', iconos: ['imagen-sonido'] },
  { familia: 'Industrias Alimentarias', iconos: ['industrias-alimentarias'] },
  { familia: 'Industrias Extractivas', iconos: ['industrias-extractivas'] },
  { familia: 'Informática y Comunicaciones', iconos: ['informatica'] },
  { familia: 'Instalación y Mantenimiento', iconos: ['instalacion-mantenimiento'] },
  { familia: 'Madera, Mueble y Corcho', iconos: ['madera'] },
  { familia: 'Marítimo-Pesquera', iconos: ['maritimo-pesquera'] },
  { familia: 'Química', iconos: ['quimica'] },
  { familia: 'Sanidad', iconos: ['sanidad', ['laboratorio', 'Laboratorio'], ['higiene-bucodental', 'Higiene Bucodental'],
    ['protesis-dentales', 'Prótesis Dentales'], ['audiologia-protesica', 'Audiología Protésica']] },
  { familia: 'Seguridad y Medio Ambiente', iconos: ['seguridad-medioambiente'] },
  { familia: 'Servicios Socioculturales y a la Comunidad', iconos: ['servicios-socioculturales'] },
  { familia: 'Textil, Confección y Piel', iconos: ['textil'] },
  { familia: 'Transporte y Mantenimiento de Vehículos', iconos: ['vehiculos'] },
  { familia: 'Vidrio y Cerámica', iconos: ['vidrio-ceramica'] },
];
var ICONO_POR_DEFECTO = 'laboratorio';
var COLOR_FONDO_ICONO = '#2D5A3D';

/** Todas las palabras del catálogo: [{ palabra, nombre, familia }]. */
function palabrasDelCatalogo() {
  var lista = [];
  CATALOGO_ICONOS.forEach(function (f) {
    f.iconos.forEach(function (i) {
      var palabra = Array.isArray(i) ? i[0] : i;
      lista.push({ palabra: palabra, nombre: Array.isArray(i) ? i[1] : f.familia, familia: f.familia });
    });
  });
  return lista;
}

/** «Higiene Bucodental» → «higiene-bucodental». */
function normalizarPalabraIcono(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    .replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '');
}

/** Lo que pone `icono:` en la configuración → de dónde sale cada imagen.
 *  { palabra, propio, svg, png192, png512, cuadrado512 }  (rutas relativas a la app;
 *  en un icono propio los png son null: hay que fabricarlos con componerIcono). */
function iconoDeInstalacion(valor) {
  var texto = String(valor || '').trim();
  if (/^[A-Za-z0-9][A-Za-z0-9._-]*\.svg$/.test(texto)) {
    return { palabra: texto, propio: true, svg: 'config/' + texto, png192: null, png512: null, cuadrado512: null };
  }
  var p = normalizarPalabraIcono(texto);
  var existe = palabrasDelCatalogo().some(function (i) { return i.palabra === p; });
  if (!existe) p = ICONO_POR_DEFECTO;
  var png = 'assets/iconos-familias/png/' + p;
  return { palabra: p, propio: false, svg: 'assets/iconos-familias/' + p + '.svg',
    png192: png + '-192.png', png512: png + '-512.png', cuadrado512: png + '-cuadrado-512.png' };
}

/** Dibujo + fondo verde → PNG (data URL) de `tam` px. `redondeado`: esquinas redondeadas
 *  y transparentes (icono normal); si no, cuadrado entero (iPhone y Android «maskable»,
 *  que recortan ellos). El mismo radio que el icono original: 112 de 512. */
function componerIcono(urlSvg, tam, redondeado) {
  return new Promise(function (resolver, fallar) {
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = c.height = tam;
      var ctx = c.getContext('2d');
      ctx.fillStyle = COLOR_FONDO_ICONO;
      ctx.beginPath();
      if (redondeado) {
        var r = tam * 112 / 512;
        ctx.moveTo(r, 0); ctx.arcTo(tam, 0, tam, tam, r); ctx.arcTo(tam, tam, 0, tam, r);
        ctx.arcTo(0, tam, 0, 0, r); ctx.arcTo(0, 0, tam, 0, r); ctx.closePath();
      } else {
        ctx.rect(0, 0, tam, tam);
      }
      ctx.fill();
      ctx.drawImage(img, 0, 0, tam, tam);
      resolver(c.toDataURL('image/png'));
    };
    img.onerror = function () { fallar(new Error('No se pudo leer el icono ' + urlSvg)); };
    img.src = urlSvg;
  });
}
