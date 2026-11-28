# Documentación técnica — MermaControl

## 1. Capas y responsabilidades

| Capa | Carpeta | Depende de | Notas |
|---|---|---|---|
| Dominio | `models/` | — | Tipos TypeScript y constantes (etiquetas, umbrales por defecto) |
| Lógica pura | `algorithms/`, `statistics/`, `simulation/`, `utils/` | `models/` | Sin React ni base de datos; es lo que se prueba de forma aislada |
| Persistencia | `database/`, `services/` | lógica pura | Dexie/IndexedDB. Cada servicio valida, abre una transacción, actualiza tablas y registra el movimiento |
| Presentación | `hooks/`, `components/`, `layouts/`, `pages/` | todo lo anterior | `DatosProvider` carga las tablas con consultas vivas y calcula estados y alertas una vez |

## 2. Invariantes del modelo de datos

1. **Balance por lote**: `cantidadInicial + ajusteNeto − cantidadDespachada − cantidadDescartada = cantidadDisponible`, y además `Σ movimientos del lote = cantidadDisponible`. La pantalla de lotes (ficha) e inventario (columna Balance) lo verifican.
2. **Nunca hay existencias negativas**: `descontarDeLote`, `descartarDeLote` y `ajustarLote` lanzan `ErrorNegocio` antes de producir un valor negativo.
3. **La cantidad inicial de un lote no se edita**: las existencias solo cambian con movimientos (entrada, despacho, merma, ajuste).
4. **Integridad histórica**: un producto con lotes, despachos o mermas no se elimina (se marca inactivo); un lote solo se elimina si no tiene movimientos posteriores a su ingreso.
5. **Unicidad**: SKU de producto (sin distinguir mayúsculas), código de lote por producto, nombre de categoría y de proveedor.
6. **Los datos de simulación están separados** del inventario operativo (tablas propias); ejecutar o borrar una simulación no toca lotes, despachos ni mermas.
7. Cada operación genera un `Movimiento` con fecha, hora, tipo, producto, lote, cantidad con signo y descripción.

## 3. Decisiones de diseño que conviene declarar en el informe

- **Fechas**: texto ISO `AAAA-MM-DD`, aritmética en UTC (sin errores por zona horaria o cambio de hora). La interfaz muestra `DD/MM/AAAA`.
- **Un lote «vence hoy» aún es despachable**; es vencido desde el día siguiente. El descarte por vencimiento en el sistema operativo se permite desde el día del vencimiento.
- **Exactitud**: diferencia con signo → valor absoluto → acotada en 0. Con físico = 0 la fórmula no existe: se reporta aparte (concordante / con discrepancia) y se excluye de los promedios.
- **Exactitud en la simulación**: se evalúa en la última fotografía de cierre diario con existencia física > 0 (ver README), porque al final del periodo los lotes ya no tienen físico.
- **Alertas**: modelo de flujo determinista con demanda asignada secuencialmente en orden FEFO; no es aprendizaje automático. Con historial insuficiente solo rigen reglas de proximidad.
- **Números aleatorios comunes**: las tiradas de error de registro dependen de (semilla, día, lote, tipo), no del escenario. Si el postest tiene menor probabilidad de error, sus errores son un subconjunto de los del pretest para el mismo evento.
- **Promociones simuladas**: apagadas por defecto; activadas son un supuesto adicional, etiquetado en los resultados y no sumado a las pérdidas.
- **Sin servidor**: todo el estado está en IndexedDB; el respaldo JSON permite trasladarlo.

## 4. Pruebas automatizadas (`src/tests`)

| Archivo | Cubre |
|---|---|
| `dates-status.test.ts` | validación de fechas, días restantes, límites 31/30/16/15/8/7/1/0/−1, agotado, umbrales personalizados |
| `fefo.test.ts` | orden FEFO, empate de fechas, reparto entre lotes, stock insuficiente, exclusión de vencidos/bloqueados/agotados, cantidades inválidas, cumplimiento, despacho manual |
| `inventory-waste.test.ts` | fórmula de exactitud, físico = 0, acotación, % de merma, pérdida, mermas sin doble conteo, no negativos, balance |
| `alerts-stats.test.ts` | alertas sin historial, velocidad, demanda no duplicada, riesgo económico, vencidos, atenuación; media, mediana, desv. muestral, cuartiles, histograma, reducción relativa |
| `validation.test.ts` | validación de producto y lote, CSV (ida y vuelta, comillas, `;`, BOM) |
| `simulation.test.ts` | 56 días/30 lotes/60 registros, emparejamiento, reproducibilidad, avance diario = ejecución total, balance físico, sin negativos, sin despachos de vencidos, comparación, sensibilidad |
| `export.test.ts` | columnas y orden, etapa 1/2, números sin símbolos, fechas, formato ancho, sintaxis SPS, diccionario |
| `demo.test.ts` | datos de demostración consistentes (balance, estados, mermas, despachos) |
| `persistence.test.ts` | servicios sobre IndexedDB (`fake-indexeddb`): alta, duplicados, FEFO, manual, mermas, conteos, integridad, respaldo/restauración, importación CSV, simulaciones, reapertura de la base |

## 5. Verificación realizada y pendiente

El entorno donde se desarrolló **no tenía acceso a internet**, por lo que no se pudieron instalar Vite, Vitest, Dexie, Recharts, Tailwind ni React Router. Lo que se verificó, y con qué alcance:

**Verificado (ejecutado):**
- Toda la lógica pura (algoritmos, estadística, simulador, exportación SPSS, datos demo) con TypeScript en modo estricto y **83 pruebas** escritas con la API de Vitest, ejecutadas con un ejecutor mínimo equivalente (`describe/it/expect`).
- Los servicios de base de datos (15 pruebas de `persistence.test.ts`) ejecutados contra un **sustituto en memoria de Dexie** escrito para la verificación (con restricciones de unicidad y transacciones con reversión). Total: **98 pruebas, todas pasan**.
- Todo el código (incluida la interfaz) empaqueta sin errores con esbuild (sintaxis TSX e imports internos) y pasa `tsc --strict` **contra tipos mínimos escritos a mano** para React, Dexie, Recharts, Lucide y React Router (verifican los modelos y servicios propios, no las bibliotecas reales).
- Las 12 páginas, el menú, los resultados de simulación y el formulario de configuración se **renderizaron en servidor con React real** sobre datos de demostración y una simulación guardada, sin errores, sin `NaN`/`undefined` y con los textos y cifras esperados.

**No verificado (hágalo antes de presentar):**
- `npm install`, `npm run build` y `npm test` con las dependencias reales. Las versiones del `package.json` se fijaron de memoria; si alguna no existe, ajústela. **No hay `package-lock.json`**: se generará con `npm install`; súbalo al repositorio.
- El `persistence.test.ts` contra **Dexie y `fake-indexeddb` reales** (solo se ejecutó con el sustituto).
- La interfaz **en un navegador real**: diseño responsivo, modo oscuro y contraste, navegación con teclado y foco, animaciones, los gráficos de Recharts (en las pruebas de render se sustituyeron por componentes vacíos), la **exportación PNG**, la descarga de CSV/XLSX/JSON y la carga de archivos.
- La compilación de **Tailwind** (clases `@apply` y variantes arbitrarias) y la ruta base en **GitHub Pages**.
- La **sintaxis `.sps` en IBM SPSS Statistics** (formato `SDATE10`, `EXAMINE … NPPLOT`, `NPAR TESTS`).
- Accesibilidad: no se midió el contraste ni se probó con lector de pantalla.

## 6. Resultados de referencia de la simulación por defecto

Con la configuración predeterminada (semilla 2026) el simulador produjo, en esta verificación, unidades vencidas 570 (pretest) vs. 513 (postest), pérdidas de S/ 7 375 vs. S/ 6 873 y una exactitud media de 79,5 % vs. 98,9 %. **No son resultados de investigación**: dependen de supuestos declarados (en especial las probabilidades de error de registro y la frecuencia de conteos, que producen casi toda la diferencia de exactitud) y deben contrastarse con la pestaña de sensibilidad.
