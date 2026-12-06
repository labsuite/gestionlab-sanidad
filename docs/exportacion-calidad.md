# Exportación de documentos de calidad

Dos botones en el módulo de mantenimiento (`js/mantenimiento.js`) generan los Excel del modelo de calidad usando JSZip sobre las plantillas de `assets/templates/`. No requieren servidor; se ejecutan en el navegador.

## 📄 Exportar plan de mantenimiento (`exportarModeloCalidad`)
Plantilla: `assets/templates/MD84MAN01_Plan_mantemento_Sanidade.xlsx`
Salida: `MD84MAN01_Plan_mantemento_YYYY-YYYY.xlsx`
**Una fila por plan** (no por equipo × tipo). Columnas:

| Col | Contenido |
|-----|-----------|
| A | Denominación `Tipo_Equipo Marca Modelo (ID_Activo) · ID_Plan` |
| B | Nº de laboratorio extraído de Ubicacion (ej. `205`) |
| C | Responsable del equipo; si vacío → Gestores y Admins activos |
| D | Interno / Externo |
| E | Periodicidad del plan (normalizada; Pre/Posttemporada → `Anual`) |
| F | Operación del plan |
| G | Fechas previstas (`01/MM/YYYY` de cada periodo del curso completo) |
| H | Fechas de realización registradas en Registro_Mantenimientos |
| I | Gestores y Admins activos (supervisores) |
| J | Si hay incidencia abierta: `Descripcion_Problema (ID_Incidencia)` |

**Notas de implementación:**
- Los periodos se calculan con `getPeriodosCursoCompleto` (incluye futuros; los diez meses del curso, septiembre incluido, igual que el script Python).
- Al generar el XLSX se normalizan todas las fuentes del `xl/styles.xml`: Arial→Xunta Sans, `color theme="1"` (negro)→`#002B4A`, fuentes sin color→`#002B4A`, 8pt→10pt. El template tiene zonas de estilos que degeneran a negro a partir de la fila ~33-66 según hoja.
- Para eliminar los Externos del documento ya generado: usar `scripts/quitar_externos_excel.py`.
- La plantilla tiene una hoja por laboratorio: `LAB 201`…`LAB 207` y, desde el 26/10/2026, **`LAB 209`** (`xl/worksheets/sheet6.xml`, copia a nivel XML de la hoja del 207 con su `drawing6.xml`); hasta entonces los planes del 209 no salían en el documento. Si se cambia la plantilla, mantener la correspondencia hoja ↔ `sheetN.xml` de `SHEET_FILES` en `exportarModeloCalidad` y `LAB_MAPPING` en `scripts/generar_modelo_calidad.py`.

## 📋 Exportar inventario (`exportarInventario`)
Plantilla: `assets/templates/CIFP Manuel Antonio_Inventarios_Curso 2025-26.xlsx` (hoja `Sanidade`)
Salida: `Inventario_Sanidade_YYYY-YYYY.xlsx`
Una fila por equipo, ordenados por ubicación y tipo. Columnas:

| Col | Contenido |
|-----|-----------|
| A | Tipo_Equipo (ID_Activo) |
| B | Nº de laboratorio extraído de Ubicacion |
| C | Marca Modelo |
| D | Numero_Serie |
| E | 1 (unidades) |
| F | Si incidencia abierta: `Incidencia abierta. Impacto (ID_Incidencia)`; si no: Estado_Operativo |

**Extracción de nº de lab:** regex `\b(\d{3})\b` sobre el campo Ubicacion — funciona tanto con `Lab 205` como con `205-ZC-2.1`.
