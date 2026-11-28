# Diccionario de variables — MermaControl

| Variable | Tipo | Nivel de medida | Descripción |
|---|---|---|---|
| `lote` | Cadena | Nominal | Código del lote evaluado (LOT-PRE-nnn o LOT-POS-nnn). |
| `id_emparejamiento` | Numérica (entero) | Nominal | Identificador que une cada lote de referencia con su equivalente en el otro escenario (1 a N). |
| `etapa` | Numérica (entero) | Nominal | 1 = Pretest (gestión tradicional, FIFO manual); 2 = Postest (gestión inteligente, FEFO y alertas). |
| `producto` | Cadena | Nominal | Nombre del producto del lote. |
| `categoria` | Cadena | Nominal | Categoría del producto. |
| `fecha_ingreso` | Fecha (AAAA-MM-DD) | Escala | Fecha de ingreso del lote al almacén. |
| `fecha_vencimiento` | Fecha (AAAA-MM-DD) | Escala | Fecha de vencimiento del lote. |
| `cantidad_inicial` | Numérica (entero) | Escala | Unidades con las que ingresó el lote (idéntica en ambos escenarios). |
| `stock_fisico` | Numérica (entero) | Escala | Existencia física en la fotografía de exactitud: último cierre diario en que el lote tuvo unidades físicas. |
| `stock_registrado` | Numérica (entero) | Escala | Existencia que figuraba en el sistema de registro en esa misma fotografía. |
| `unidades_despachadas` | Numérica (entero) | Escala | Unidades despachadas del lote durante el periodo. |
| `unidades_vencidas` | Numérica (entero) | Escala | Unidades descartadas por vencimiento durante el periodo. |
| `costo_unitario` | Numérica (2 decimales) | Escala | Costo unitario del lote en soles (sin símbolo monetario). |
| `exactitud_pct` | Numérica (4 decimales) | Escala | [1 - |físico - registrado| / físico] x 100 (acotada en 0). Vacío (perdido del sistema) si stock_fisico = 0. |
| `merma_pct` | Numérica (4 decimales) | Escala | unidades_vencidas / cantidad_inicial x 100. |
| `perdida_soles` | Numérica (4 decimales) | Escala | unidades_vencidas x costo_unitario, en soles. |
| `fecha_corte` | Fecha (AAAA-MM-DD) | Escala | Complementaria. Día de la fotografía de exactitud del lote. |
| `stock_final_fisico` | Numérica (entero) | Escala | Complementaria. Existencia física al terminar el periodo: cantidad_inicial = stock_final_fisico + unidades_despachadas + unidades_vencidas. |

Valores perdidos: en `exactitud_pct` una celda vacía indica que la fórmula no está definida (existencia física = 0).
En el archivo ancho, cada variable aparece dos veces: sufijo `_pre` (pretest) y `_post` (postest).

Todos los datos son **sintéticos**, generados por simulación; no provienen de una distribuidora real.
