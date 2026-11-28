# MermaControl

**Sistema inteligente de gestión de lotes y reducción de mermas por vencimiento en una distribuidora mayorista de alimentos, Lima, 2026.**

Prototipo académico de la Escuela Profesional de Ingeniería de Sistemas, Universidad César Vallejo. Alineado con el **ODS 12, meta 12.3** (reducción de pérdidas y desperdicios de alimentos).

MermaControl es una aplicación web que se ejecuta **por completo en el navegador** (sin servidor, sin APIs de pago, sin claves privadas) y se publica en **GitHub Pages**. Registra productos y lotes, despacha con el criterio **FEFO**, genera alertas preventivas con reglas transparentes, calcula mermas y pérdidas en soles, y permite **comparar la gestión tradicional (pretest) con la gestión inteligente (postest)** mediante un simulador reproducible cuyos resultados se exportan para **IBM SPSS Statistics**.

> **Aviso.** Todos los resultados experimentales son **datos sintéticos** generados por simulación. No representan a una distribuidora real. Una sola simulación no constituye evidencia estadística de eficacia empresarial.

## Objetivos

1. Gestionar productos perecibles y sus lotes con control de fechas de vencimiento.
2. Automatizar el despacho FEFO y registrar los incumplimientos del despacho manual.
3. Anticipar el riesgo de vencimiento combinando proximidad, cantidad, velocidad de salida y cola FEFO.
4. Cuantificar mermas físicas y económicas y la exactitud del inventario.
5. Comparar dos políticas de gestión sobre condiciones idénticas y exportar los datos para el análisis inferencial en SPSS.

## Características principales

| Módulo | Qué hace |
|---|---|
| Panel principal | 10 indicadores calculados con los datos registrados, 6 gráficos y tabla de productos con atención inmediata |
| Productos | Alta, edición, baja (solo sin historial), búsqueda por nombre/código/categoría/proveedor, SKU único |
| Gestión de lotes | Estados automáticos (disponible, preventivo, advertencia, crítico, vence hoy, vencido, agotado), filtros, orden, ficha con historial y verificación de balance |
| Inventario | Stock por producto y lote, conteos físicos, ajustes trazables, exactitud (con tratamiento del físico = 0), stock bajo, entradas y salidas |
| Despachos FEFO | Plan FEFO automático, despacho manual con comparación contra FEFO, advertencia y registro del incumplimiento; nunca despacha lotes vencidos |
| Alertas inteligentes | Niveles bajo/moderado/alto/crítico, explicación de cada alerta, recomendaciones, marcar como atendida |
| Mermas | Registro por motivo (vencimiento diferenciado), % de merma, pérdida, exportación CSV |
| Simulación experimental | Pretest vs. postest, 8 semanas, 30 lotes → 60 registros emparejados, ejecución día por día, semillas, sensibilidad |
| Reportes | Estadística descriptiva, barras, líneas, dona, histogramas, diagramas de caja, **gráficos en PNG de alta resolución (3×)** |
| Historial | Todas las operaciones con fecha, hora, tipo, producto, lote, cantidad y descripción |
| Configuración | Umbrales globales y por categoría, copia de seguridad JSON, restauración, importación CSV, demo, reinicio |

Interfaz en español (es-PE), moneda en soles (S/), fechas DD/MM/AAAA, modo claro y oscuro, adaptable a móvil y tablet, navegable con teclado, con estados que no dependen solo del color (icono + texto).

## Tecnologías

React 18 · TypeScript · Vite · Tailwind CSS 3 · IndexedDB con Dexie.js · Recharts · Lucide React · React Router (`HashRouter`) · Vitest · GitHub Actions · fuente Inter incluida en el paquete (no se descarga de internet). XLSX con SheetJS (carga bajo demanda).

## Arquitectura

```
src/
  models/       tipos y constantes del dominio (Producto, Lote, Movimiento, ...)
  utils/        fechas, formato es-PE, CSV, RNG reproducible, descargas, exportación PNG
  algorithms/   lógica de negocio PURA: estados de lote, FEFO, alertas, inventario, mermas, validación
  statistics/   estadística descriptiva (media, mediana, desviación muestral, cuartiles, histograma)
  simulation/   catálogo, configuración, generador de referencia, motor de eventos, métricas, ejecutor
  database/     esquema Dexie (IndexedDB) y generador de datos de demostración
  services/     operaciones sobre la base (transacciones + movimientos), respaldo, SPSS, XLSX
  hooks/        datos en vivo (useLiveQuery), tema
  components/   UI reutilizable (tabla, modal, campos, gráficos, formularios de simulación)
  layouts/      barra lateral y superior
  pages/        una pantalla por módulo
  tests/        pruebas unitarias y de persistencia
docs/           documentación técnica, guía y diccionario SPSS, sintaxis de ejemplo
.github/workflows/  deploy.yml (GitHub Pages) y ci.yml (tipos + pruebas)
```

Principio de diseño: **toda la lógica de negocio está en funciones puras** (`algorithms/`, `simulation/`, `statistics/`) que no dependen de React ni de la base de datos; los servicios solo orquestan lectura, validación, escritura transaccional y registro de movimientos. Así la lógica se prueba de forma aislada.

## Requisitos

Node.js 18 o superior (recomendado 20) y npm.

## Ejecutar localmente

```bash
npm install          # instala dependencias (genera package-lock.json: súbalo al repositorio)
npm run dev          # servidor de desarrollo en http://localhost:5173
npm test             # pruebas unitarias (Vitest)
npm run typecheck    # comprobación de tipos con TypeScript
npm run build        # versión de producción en dist/
npm run preview      # sirve dist/ localmente
```

## Publicar en GitHub Pages

1. Cree un repositorio en GitHub y suba el proyecto a la rama `main`.
2. En **Settings → Pages → Build and deployment → Source**, elija **GitHub Actions**.
3. Cada `push` a `main` ejecuta `.github/workflows/deploy.yml`: instala, compila con `VITE_BASE=/<repositorio>/` y publica `dist/`.
4. La aplicación queda en `https://<usuario>.github.io/<repositorio>/`.

La ruta base se configura con la variable `VITE_BASE` (por defecto `./`, que funciona en `localhost`). Como se usa `HashRouter`, las rutas internas (`#/lotes`) no requieren configuración de servidor. El workflow usa `npm ci` si existe `package-lock.json` y `npm install` en caso contrario.

## Funcionamiento del algoritmo FEFO

FEFO (*First Expired, First Out*) despacha primero el lote que vence antes.

1. Tomar los lotes del producto.
2. Excluir **vencidos** (fecha < hoy), **bloqueados** y **agotados**. Un lote que vence hoy aún es despachable.
3. Ordenar por fecha de vencimiento ascendente; **en empate**, por fecha de ingreso más antigua (y por código para un orden estable).
4. Recorrer la cola asignando `min(disponible, pendiente)` hasta cubrir la cantidad (el despacho se reparte entre varios lotes).
5. Si no alcanza el stock, el despacho FEFO se rechaza (no hay despachos parciales) y no cambia ningún dato.
6. Al confirmar: se actualizan los lotes, se guarda el despacho con su detalle y se registra un movimiento por lote.

**Cumplimiento FEFO de una operación**: se evalúa contra los lotes elegibles disponibles *antes* del despacho. Hay incumplimiento si se usó un lote U mientras otro lote elegible con vencimiento **estrictamente anterior** aún tenía unidades sin despachar (los empates de fecha no cuentan). El indicador global es `operaciones que cumplen / operaciones totales`.

El despacho **manual** representa la gestión tradicional: muestra una comparación lote por lote contra la recomendación FEFO, advierte, pide confirmación y registra el incumplimiento; nunca permite lotes vencidos ni cantidades mayores al disponible.

## Funcionamiento del motor de alertas

Reglas transparentes y reproducibles (**no es aprendizaje automático**). Por producto se arma la cola FEFO y se estima, con un modelo de flujo determinista, cuánto se vendería de cada lote antes de vencer:

```
velocidad v    = unidades despachadas en los últimos N días completos / N      (N configurable, por defecto 7)
días de venta  = días restantes + 1                                           (se vende hasta el día de vencimiento)
vendidas_i     = min( disponible_i , max(0, v × días de venta_i − Σ_{j<i} vendidas_j) )
en riesgo_i    = disponible_i − vendidas_i
riesgo econ.   = en riesgo_i × costo unitario
```

La demanda se reparte **secuencialmente por prioridad FEFO**, de modo que lo que vende un lote anterior no se vuelve a contar para los siguientes (sin estimaciones duplicadas).

- **Nivel**: máximo entre proximidad (advertencia → moderado, crítico → alto, vence hoy/vencido → crítico) y riesgo predicho (≥ 15 %, ≥ 40 %, ≥ 75 % en riesgo, según los días restantes). Si hay historial suficiente y se estima vender casi todo el lote (< 15 % en riesgo), la alerta por proximidad se atenúa.
- **Historial insuficiente** (menos de `minDespachos` despachos en la ventana): se indica «información insuficiente», no se predice y solo rigen las reglas de proximidad.
- **Recomendaciones**: priorizar el lote, revisar rotación, promociones, reducir abastecimiento, verificar físicamente, retirar vencidos. Cada alerta muestra *por qué* se generó. Las recomendaciones son sugerencias: el sistema no ejecuta acciones comerciales.

## Metodología de simulación

**Diseño.** Un conjunto de **30 lotes de referencia** (semilla reproducible) se copia idéntico a dos escenarios → 60 registros (30 pretest + 30 postest) enlazados por `id_emparejamiento`. Los lotes, fechas, costos, ingresos y la **demanda diaria se generan antes** y se reproducen sin cambios en ambos escenarios. Las tiradas de error son *números aleatorios comunes*: dependen solo de (semilla, día, lote, tipo de transacción), no del escenario.

**Escenario A (pretest, tradicional).** Despacho **FIFO** por fecha de ingreso, sin alertas, registro manual con mayor probabilidad de error y conteos físicos poco frecuentes.
**Escenario B (postest, inteligente).** Despacho **FEFO**, alertas preventivas, registro digital con menor probabilidad de error y conteos más frecuentes.
Las pérdidas **emergen del funcionamiento de cada política**; no hay porcentajes de mejora preestablecidos.

**Orden de los eventos de cada día** (idéntico en ambos escenarios): 1) recepciones; 2) vencimientos (se descarta el físico de lotes con fecha anterior a hoy); 3) alertas (solo postest); 4) despachos (demanda acumulada desde el último despacho; lo no atendido se pierde y se registra como demanda no atendida); 5) conteos físicos y ajustes; 6) cierre del día.

**Parámetros por defecto** (todos configurables): 56 días, 30 lotes de 100–400 unidades, 10 tipos de producto, ingresos escalonados en los primeros 28 días cada 7, factor de demanda 1.0, variabilidad 0.25, despachos diarios, error de registro por transacción 10 % (manual) y 2 % (digital) con magnitud de hasta 10 % de la transacción, conteos cada 28 días (pretest) y cada 7 (postest).

**Supuestos importantes** (declarados, no ocultos):
- La *diferencia de exactitud* entre escenarios proviene del modelo de errores y de la frecuencia de conteos **que usted configura**; no se asigna directamente. Cambie esos parámetros y el resultado cambia. Use la pestaña **Sensibilidad** y discuta estos supuestos en el informe.
- La demanda existe mientras el producto tiene lotes de referencia en el periodo (de su primer ingreso a su último vencimiento) para evaluar mermas de esos lotes y no la falta de abastecimiento.
- El *picking* depende siempre de la existencia **física**; las alertas usan la existencia **registrada**.
- Lotes que no vencen dentro del periodo (censura) no generan merma; se informan como existencia final.
- **Promociones**: desactivadas por defecto. Si se activan, el aumento de demanda y el descuento son *supuestos adicionales*, se marcan en los resultados y su costo no se suma a las pérdidas por vencimiento.
- Los parámetros por defecto se eligieron para tener un escenario base plausible (merma del orden de 7 %, satisfacción de la demanda ≈ 94 %), no para favorecer al postest. Los resultados se muestran siempre tal como los produce el simulador, favorables o no.

**Exactitud del inventario en la simulación.** Los lotes terminan casi todos con físico = 0 al final del periodo (se agotan o vencen), por lo que la fórmula no se puede aplicar ahí. Se mide en la **«fotografía de exactitud»**: el último cierre diario en que el lote tuvo existencia física > 0 (`stock_fisico`, `stock_registrado`, `fecha_corte`). Si algún lote nunca tuvo físico > 0 se reporta aparte (casos con físico = 0) y queda vacío en `exactitud_pct`. La existencia física final se conserva en `stock_final_fisico` para verificar el balance.

## Fórmulas

| Indicador | Fórmula |
|---|---|
| Días restantes | fecha de vencimiento − fecha actual (o simulada) |
| % de merma de un lote | unidades descartadas por vencimiento / cantidad inicial × 100 |
| Tasa global de merma | Σ unidades vencidas / Σ cantidades iniciales × 100 (**distinta** del promedio por lote) |
| Pérdida económica | unidades descartadas por vencimiento × costo unitario |
| Exactitud (%) | [1 − \|físico − registrado\| / físico] × 100 (diferencia con signo primero; acotada en 0; físico = 0 → no definida, se reporta aparte) |
| Reducción relativa (%) | (pretest − postest) / pretest × 100; **no aplicable** si pretest = 0 |
| Cambio de exactitud | exactitud postest − exactitud pretest, en puntos porcentuales |
| Diferencia monetaria | pérdida pretest − pérdida postest |
| Cumplimiento FEFO | operaciones sin violación / operaciones totales × 100 |
| Satisfacción de la demanda | demanda atendida / demanda total × 100 |
| Desviación estándar | **muestral** (divisor n − 1) |
| Balance de un lote | cantidad inicial + ajustes − despachado − descartado = disponible |

## Estructura de la base de datos (IndexedDB, Dexie)

Base `MermaControlDB`, versión 1. Los datos viven solo en el navegador (no se sincronizan entre dispositivos ni usuarios).

| Tabla | Clave / índices | Contenido |
|---|---|---|
| `categorias` | `id`, `&nombre` | nombre y umbrales propios opcionales |
| `proveedores` | `id`, `&nombre` | |
| `productos` | `id`, `&sku`, `categoriaId`, `proveedorId`, `estado` | catálogo |
| `lotes` | `id`, `productoId`, `fechaVencimiento`, `&[productoId+codigo]` | cantidades inicial/disponible/despachada/descartada, ajustes |
| `inventarios` | `id`, `loteId`, `fecha` | conteos físicos (registrado, físico, diferencia) |
| `despachos` | `id`, `productoId`, `fecha`, `tipo` | FEFO o manual, cumplimiento |
| `detallesDespacho` | `id`, `despachoId`, `loteId` | cantidad por lote |
| `alertas` | `id` (= `loteId:nivel`) | atención de alertas (las alertas se calculan, no se almacenan) |
| `mermas` | `id`, `productoId`, `loteId`, `fecha`, `motivo` | |
| `movimientos` | `id`, `fecha`, `tipo`, `productoId`, `loteId` | bitácora con cantidad con signo |
| `configuracion` | `clave` | umbrales, ventana de velocidad, fecha de referencia |
| `simulaciones` | `id`, `creadoEn` | configuración, métricas y series (**separadas del inventario**) |
| `eventosSimulacion` | `++n`, `simulacionId`, `escenario` | historial de eventos por escenario |
| `resultadosExperimentales` | `id`, `simulacionId`, `etapa` | los 60 registros de evaluación |

## Exportación a IBM SPSS Statistics

Desde **Simulación → Resultados** o **Reportes → Resultados experimentales**:

- `mermacontrol_spss_largo.csv`: 60 filas con `lote, id_emparejamiento, etapa, producto, categoria, fecha_ingreso, fecha_vencimiento, cantidad_inicial, stock_fisico, stock_registrado, unidades_despachadas, unidades_vencidas, costo_unitario, exactitud_pct, merma_pct, perdida_soles` (+ `fecha_corte`, `stock_final_fisico`). `etapa`: 1 = pretest, 2 = postest. Números sin símbolos ni separadores de miles, punto decimal, fechas AAAA-MM-DD, UTF-8 sin BOM, vacío = valor perdido.
- `mermacontrol_spss_ancho.csv`: 30 filas, variables con sufijo `_pre` / `_post` por `id_emparejamiento`.
- `mermacontrol_spss.xlsx`: hojas Largo, Ancho y Diccionario.
- `mermacontrol_spss_analisis.sps`: importa ambos archivos, estadística descriptiva (`MEANS`), normalidad **Shapiro-Wilk** de las diferencias (`EXAMINE … /PLOT=NPPLOT`), **t de Student para muestras relacionadas** y **Wilcoxon**.
- Diccionario y guía: ver `docs/diccionario-variables.md` y `docs/guia-importacion-spss.md`.

MermaControl **no calcula valores p**. Interprete considerando el diseño de simulación, la dependencia entre lotes (comparten demanda y abastecimiento) y los supuestos; una simulación no demuestra eficacia empresarial real.

## Limitaciones

- Prototipo académico: sin usuarios, permisos ni sincronización; los datos están en un solo navegador.
- Resultados sintéticos y dependientes de supuestos declarados (demanda, errores de registro, conteos).
- Cantidades enteras; sin lector de códigos de barras ni integración externa.
- Alertas con velocidad promedio constante (modelo de flujo simple); la predicción pierde fiabilidad con poco historial.
- La exportación PNG usa los colores del tema activo; para el informe use el modo claro.
- La sintaxis `.sps` se generó automáticamente y **no se ha probado en una instalación de SPSS**.

## Estado de verificación

Ver `docs/documentacion-tecnica.md` (sección «Verificación realizada y pendiente»).
