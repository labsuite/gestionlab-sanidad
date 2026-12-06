# Pendiente de hacer – DATOS

*(Pendientes que requieren acceso físico al instituto)*

## Campos en equipos – pendiente
- `Evaluaciones_Uso` — **PENDIENTE (profesorado)**: marcar en qué evaluaciones se usan los equipos estacionales (criostatos, microtomos, procesadores, estaciones de parafina, coagulómetros, citómetro, densitómetro, lámpara hemaglutinación); sin marcar = todo el curso. Y fijar cada curso las fechas de las tres evaluaciones (Mantenimiento → 📅 Fijar fechas).
- `Ubicacion` — **PENDIENTE (instituto)**: actualizar al ID correcto de la tabla Ubicaciones para coherencia interna. Los exports de calidad ya extraen el nº de lab por regex y funcionan con ambos formatos (`Lab 205` y `205-ZC-2.1`).

## Residuos
- Revisar que todos los tipos tengan `Contenedor_Tipo` relleno.
- Contenedores físicos: **PENDIENTE (instituto)** introducir en Contenedores_Residuo con nivel inicial.

## Reservas
- Revisar tolerancias de incubadoras (CO2 ±0.5%, temperatura ±0.5°C) y estufas/baños (temperatura ±1°C) con la gestora.
- Añadir más equipos reservables si procede.
