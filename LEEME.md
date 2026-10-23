# Note-Namer: paquete de optimización

## Correr el banco de pruebas

Requiere Node 18+ y Playwright con Chromium:

```
npm install playwright
npx playwright install chromium
node bench/bench.js                         # las 60 partituras de app/lib
node bench/bench.js app/lib/Bella_Ciao.txt  # una sola
node bench/bench.js --out bench/despues.json --shots bench/fotos
```

El banco sirve `app/` en un puerto local, reemplaza los CDN por `vendor/` y, por cada partitura:

- la carga, midiendo el tiempo, cuántos `render()` y `load()` hubo y cuánto fue dibujo del SVG;
- mueve los compases 2, 6 y 10 hacia arriba y hacia abajo, y mide lo mismo por movimiento;
- calcula un hash del SVG después de cada paso, para detectar cambios visuales;
- deja un resumen (p50, p95 y máximo al mover) y un JSON con todo.

Para comparar antes y después: correr con `--out` en dos archivos y comparar `summary` y los
`hash`. Un hash distinto significa que el dibujo cambió; ahí se miran las fotos de `--shots`.
