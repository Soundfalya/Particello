# Fase 1: informe

Medido en Chromium sin pantalla, en la máquina de la nube, con las 60 partituras de `app/lib` y un límite de 60 s por partitura.
La línea base es el código original medido en esta misma máquina (`bench/linea-base-cloud-n.json`).

## Resultado

Las primeras cinco filas son las 53 partituras que ya terminaban con el código original.

| Medida | Original | Fase 1 |
|---|---|---|
| Mover un compás, p50 | 1,81 s | 1,04 s |
| Mover un compás, p95 | 6,96 s | 2,41 s |
| Mover un compás, máximo | 8,25 s | 6,17 s |
| Carga, p50 | 3,70 s | 2,53 s |
| Renders por movimiento | 1 a 7 | siempre 1 |
| Partituras que no terminan en 60 s | 7 | 2 (Sinfonía n.º 5 y Ballade n.º 1) |

Con las 58 que terminan ahora, mover queda en p50 1,20 s y p95 4,87 s, y la carga en p50 3,00 s.

La meta del proyecto (mover con p95 < 100 ms) no se alcanza con la Fase 1, y no se puede alcanzar mientras cada movimiento redibuje la partitura entera con OSMD. Para eso está la Fase 3.

## Cambios, uno por commit

1. **moveSel() ya no rehace addNames()** (68 ms de mediana y 330 ms en el p95 por movimiento). El XML que se descarga y el del PDF se arman recién cuando se piden (`fresh()`). El banco verifica que el XML exportado lleve los saltos movidos (`exportOk`).
2. **Un solo render por movimiento.** `dryFirsts()` hace que OSMD arme solo los sistemas (anchos de compás y saltos de línea) y se detenga antes de `formatMeasures`. Eso cuesta cerca del 5 % de un render y basta para que `rebalance()` decida tight y zoom. Después viene un único render completo. En la carga, la misma prueba reemplaza la recursión de `render()`.
3. **fitZoom()** usa la prueba barata y dibuja la hoja entera solo cuando necesita contar las hojas. Además ya no redibuja si la hoja está dibujada con ese tamaño. Los saltos propios del XML (modo original) se leen una vez por cada XML distinto.
4. **Fondo animado:** se queda quieto mientras se dibuja. Cada cuadro cuesta 4,3 ms a 1280×900 y 7,6 ms a 1920×1080.

## Verificación

- **Decisiones iguales al original:** zoom, tight, saltos de línea y número de hojas son idénticos en 56 partituras y 279 movimientos (`bench/dec-base.json` y `bench/dec-new.json`).
- **Golden:** `addNames` y `parseScore` dan lo mismo en las 60 partituras y los 9 casos.
- **El SVG cambia**, y es esperado: OSMD 1.8.9 no dibuja igual el mismo estado dos veces, así que el dibujo de hoy depende de cuántas veces se redibujó antes.
  - **Plicas:** cada render alargaba las plicas con barra, porque VexFlow suma el alargue nuevo al anterior. Lo arreglé y lo aprobaste: ahora cada render sale igual al primero. Foto en `fotos/plicas-bella-ciao.png`.
  - **Otros efectos más chicos:** la curva de algunas ligaduras y el espacio entre líneas dependen del zoom con que se dibujó antes. Con un solo render por movimiento ese efecto queda mucho menor, pero no desaparece del todo: la prueba barata también deja algo de estado en OSMD (5 partituras cambian la carga por eso).

## Lo que aprendimos para la Fase 3

- El 85 % de un render se va en `calculateSkyBottomLines`: OSMD dibuja cada compás en un canvas y lee los píxeles para calcular el contorno. Los anchos de compás (`calculateXLayout`) y los saltos de línea (`buildMusicSystems`) cuestan menos del 5 %.
- Un diagramador propio necesita calcular el contorno de cada compás una sola vez (no depende de en qué línea quede) y volver a armar solo las líneas que cambian.
- OSMD guarda estado entre renders. Un núcleo hecho con funciones puras, como pide el plan, evita toda esta clase de errores.

## Archivos

- `app/note-namer.html`: la página con los cambios. No está publicada en GitHub Pages.
- `bench/fase1.json`, `bench/fase1.txt`: el banco completo de la Fase 1.
- `bench/golden.js`, `bench/golden.json`: las pruebas golden.
