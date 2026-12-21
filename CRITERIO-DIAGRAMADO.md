# Criterio estético de diagramado

Regla acordada con José (21-dic-2026). Vale para todo PDF que salga de Note-Namer y es la meta del
diagramador propio (fase 3).

## La regla

1. **Página llena.** Las líneas ocupan la hoja de arriba abajo, dentro de los márgenes de 12 mm. No
   queda media hoja en blanco ni una última hoja con una sola línea.
2. **Compases parejos.** Ningún compás se ve muy apretado ni muy suelto al lado de los otros. Se reparten
   por densidad, no por un número fijo: los compases con muchas notas van de a 3 por línea, los
   livianos de a 4, o lo que dé un espaciado parejo.
3. **Mismo tamaño en toda la obra.** Un solo tamaño de nota para todas las páginas, el más grande que
   cumpla 1 y 2.
4. **Todas las líneas a lo ancho**, también la última.
5. **Saltos de Finale.** Si el MusicXML trae saltos de línea hechos a mano, se respetan tal cual y solo
   se ajusta el tamaño para llenar la hoja.

## Cómo se aplica hoy (a mano)

1. Probar algunas reparticiones de compases por línea (por ejemplo 4-4-4-4, 3-3-3-4-4).
2. Para cada una, buscar el zoom más grande que no parta ninguna línea ni agregue una página.
3. Quedarse con la que llena la hoja con el espaciado más parejo.
4. Exportar con `stretchLastSystemLine` activo.

Ejemplo: *Jesus bleibet meine Freude*, 17 compases. 4-4-5-4 cabía solo al 50 % y dejaba media hoja
vacía. 3-3-3-4-4 (intro densa de a 3, coral liviano de a 4) llena una página al 56 %.

## Cómo debe quedar en el código (fase 3)

Es un problema de cortes: con el ancho mínimo de cada compás, elegir cortes de línea y un zoom único
que minimicen la diferencia de estiramiento entre líneas, con la condición de llenar las páginas
enteras. Se resuelve con programación dinámica (tipo Knuth-Plass) en milisegundos. Reemplaza la regla
fija de "4 compases por línea".
