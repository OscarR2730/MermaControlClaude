import { aCSV } from '../utils/csv';
import { redondear } from '../utils/format';
import type { RegistroEvaluacion } from '../simulation/engine';
import type { ConfigSimulacion } from '../simulation/config';

/** Exportación para IBM SPSS Statistics: CSV largo (60 filas), CSV ancho (30 filas), diccionario, guía y sintaxis SPS. */

export const COLUMNAS_LARGO = [
  'lote', 'id_emparejamiento', 'etapa', 'producto', 'categoria', 'fecha_ingreso', 'fecha_vencimiento',
  'cantidad_inicial', 'stock_fisico', 'stock_registrado', 'unidades_despachadas', 'unidades_vencidas',
  'costo_unitario', 'exactitud_pct', 'merma_pct', 'perdida_soles',
  // Columnas complementarias (al final, para no alterar el orden requerido):
  'fecha_corte', 'stock_final_fisico',
];

const r4 = (n: number | null) => (n === null || !Number.isFinite(n) ? null : redondear(n, 4));

/** Fila del archivo largo. Fechas ISO (AAAA-MM-DD); números con punto decimal, sin símbolos ni separadores de miles. */
export function filaLarga(r: RegistroEvaluacion): Record<string, unknown> {
  return {
    lote: r.lote, id_emparejamiento: r.idEmparejamiento, etapa: r.etapa, producto: r.producto, categoria: r.categoria,
    fecha_ingreso: r.fechaIngreso, fecha_vencimiento: r.fechaVencimiento, cantidad_inicial: r.cantidadInicial,
    stock_fisico: r.stockFisico, stock_registrado: r.stockRegistrado, unidades_despachadas: r.unidadesDespachadas,
    unidades_vencidas: r.unidadesVencidas, costo_unitario: redondear(r.costoUnitario, 2),
    exactitud_pct: r4(r.exactitudPct), merma_pct: r4(r.mermaPct), perdida_soles: r4(r.perdidaSoles),
    fecha_corte: r.fechaCorte, stock_final_fisico: r.stockFinalFisico,
  };
}

export function csvLargo(registros: RegistroEvaluacion[]): string {
  const ordenados = [...registros].sort((a, b) => a.etapa - b.etapa || a.idEmparejamiento - b.idEmparejamiento);
  return aCSV(ordenados.map(filaLarga), COLUMNAS_LARGO);
}

const VARS_PAREADAS = ['stock_fisico', 'stock_registrado', 'unidades_despachadas', 'unidades_vencidas', 'exactitud_pct', 'merma_pct', 'perdida_soles'] as const;
const CLAVE: Record<(typeof VARS_PAREADAS)[number], keyof RegistroEvaluacion> = {
  stock_fisico: 'stockFisico', stock_registrado: 'stockRegistrado', unidades_despachadas: 'unidadesDespachadas',
  unidades_vencidas: 'unidadesVencidas', exactitud_pct: 'exactitudPct', merma_pct: 'mermaPct', perdida_soles: 'perdidaSoles',
};

export const COLUMNAS_ANCHO = [
  'id_emparejamiento', 'lote_pre', 'lote_post', 'producto', 'categoria', 'fecha_ingreso', 'fecha_vencimiento', 'cantidad_inicial', 'costo_unitario',
  ...VARS_PAREADAS.flatMap((v) => [`${v}_pre`, `${v}_post`]),
];

/** Formato ancho: una fila por id_emparejamiento con las variables del pretest (_pre) y del postest (_post). */
export function filasAncho(registros: RegistroEvaluacion[]): Record<string, unknown>[] {
  const pre = registros.filter((r) => r.etapa === 1);
  return pre.sort((a, b) => a.idEmparejamiento - b.idEmparejamiento).map((a) => {
    const b = registros.find((r) => r.etapa === 2 && r.idEmparejamiento === a.idEmparejamiento);
    const f: Record<string, unknown> = {
      id_emparejamiento: a.idEmparejamiento, lote_pre: a.lote, lote_post: b?.lote ?? '', producto: a.producto, categoria: a.categoria,
      fecha_ingreso: a.fechaIngreso, fecha_vencimiento: a.fechaVencimiento, cantidad_inicial: a.cantidadInicial, costo_unitario: redondear(a.costoUnitario, 2),
    };
    for (const v of VARS_PAREADAS) {
      const k = CLAVE[v];
      const fmt = (x: unknown) => (typeof x === 'number' && !Number.isInteger(x) ? r4(x) : x);
      f[`${v}_pre`] = fmt(a[k]);
      f[`${v}_post`] = b ? fmt(b[k]) : null;
    }
    return f;
  });
}

export function csvAncho(registros: RegistroEvaluacion[]): string {
  return aCSV(filasAncho(registros), COLUMNAS_ANCHO);
}

export interface VariableDiccionario { nombre: string; tipo: string; medida: string; descripcion: string }

export const DICCIONARIO: VariableDiccionario[] = [
  { nombre: 'lote', tipo: 'Cadena', medida: 'Nominal', descripcion: 'Código del lote evaluado (LOT-PRE-nnn o LOT-POS-nnn).' },
  { nombre: 'id_emparejamiento', tipo: 'Numérica (entero)', medida: 'Nominal', descripcion: 'Identificador que une cada lote de referencia con su equivalente en el otro escenario (1 a N).' },
  { nombre: 'etapa', tipo: 'Numérica (entero)', medida: 'Nominal', descripcion: '1 = Pretest (gestión tradicional, FIFO manual); 2 = Postest (gestión inteligente, FEFO y alertas).' },
  { nombre: 'producto', tipo: 'Cadena', medida: 'Nominal', descripcion: 'Nombre del producto del lote.' },
  { nombre: 'categoria', tipo: 'Cadena', medida: 'Nominal', descripcion: 'Categoría del producto.' },
  { nombre: 'fecha_ingreso', tipo: 'Fecha (AAAA-MM-DD)', medida: 'Escala', descripcion: 'Fecha de ingreso del lote al almacén.' },
  { nombre: 'fecha_vencimiento', tipo: 'Fecha (AAAA-MM-DD)', medida: 'Escala', descripcion: 'Fecha de vencimiento del lote.' },
  { nombre: 'cantidad_inicial', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Unidades con las que ingresó el lote (idéntica en ambos escenarios).' },
  { nombre: 'stock_fisico', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Existencia física en la fotografía de exactitud: último cierre diario en que el lote tuvo unidades físicas.' },
  { nombre: 'stock_registrado', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Existencia que figuraba en el sistema de registro en esa misma fotografía.' },
  { nombre: 'unidades_despachadas', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Unidades despachadas del lote durante el periodo.' },
  { nombre: 'unidades_vencidas', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Unidades descartadas por vencimiento durante el periodo.' },
  { nombre: 'costo_unitario', tipo: 'Numérica (2 decimales)', medida: 'Escala', descripcion: 'Costo unitario del lote en soles (sin símbolo monetario).' },
  { nombre: 'exactitud_pct', tipo: 'Numérica (4 decimales)', medida: 'Escala', descripcion: '[1 - |físico - registrado| / físico] x 100 (acotada en 0). Vacío (perdido del sistema) si stock_fisico = 0.' },
  { nombre: 'merma_pct', tipo: 'Numérica (4 decimales)', medida: 'Escala', descripcion: 'unidades_vencidas / cantidad_inicial x 100.' },
  { nombre: 'perdida_soles', tipo: 'Numérica (4 decimales)', medida: 'Escala', descripcion: 'unidades_vencidas x costo_unitario, en soles.' },
  { nombre: 'fecha_corte', tipo: 'Fecha (AAAA-MM-DD)', medida: 'Escala', descripcion: 'Complementaria. Día de la fotografía de exactitud del lote.' },
  { nombre: 'stock_final_fisico', tipo: 'Numérica (entero)', medida: 'Escala', descripcion: 'Complementaria. Existencia física al terminar el periodo: cantidad_inicial = stock_final_fisico + unidades_despachadas + unidades_vencidas.' },
];

export function diccionarioMarkdown(): string {
  const filas = DICCIONARIO.map((v) => `| \`${v.nombre}\` | ${v.tipo} | ${v.medida} | ${v.descripcion} |`).join('\n');
  return `# Diccionario de variables — MermaControl

| Variable | Tipo | Nivel de medida | Descripción |
|---|---|---|---|
${filas}

Valores perdidos: en \`exactitud_pct\` una celda vacía indica que la fórmula no está definida (existencia física = 0).
En el archivo ancho, cada variable aparece dos veces: sufijo \`_pre\` (pretest) y \`_post\` (postest).

Todos los datos son **sintéticos**, generados por simulación; no provienen de una distribuidora real.
`;
}

export function guiaImportacionMarkdown(nombreLargo = 'mermacontrol_spss_largo.csv', nombreAncho = 'mermacontrol_spss_ancho.csv'): string {
  return `# Guía de importación a IBM SPSS Statistics

Archivos exportados por MermaControl:

- \`${nombreLargo}\`: formato largo, 2 filas por lote (una por etapa). Úselo para estadística descriptiva por grupo.
- \`${nombreAncho}\`: formato ancho, 1 fila por lote emparejado. Úselo para pruebas de muestras relacionadas.
- \`mermacontrol_spss_analisis.sps\`: sintaxis que importa ambos archivos y ejecuta los análisis.
- \`diccionario_variables.md\`: significado de cada variable.

## Opción A: con la sintaxis (recomendada)
1. Guarde todos los archivos en una misma carpeta (por ejemplo \`C:\\MermaControl\\\`).
2. En SPSS: Archivo > Nuevo > Sintaxis, y abra \`mermacontrol_spss_analisis.sps\`.
3. Cambie las rutas \`C:\\MermaControl\\\` si usa otra carpeta.
4. Seleccione todo el texto y pulse Ejecutar.

## Opción B: con el asistente
1. Archivo > Importar datos > Datos de texto, y elija el CSV.
2. Delimitador: coma. Los nombres de variables están en la primera fila. Separador decimal: punto.
3. Codificación del archivo: UTF-8 (el CSV no incluye BOM).
4. Defina \`etapa\` como nominal con las etiquetas 1 = Pretest y 2 = Postest.
5. Las fechas tienen formato AAAA-MM-DD (en SPSS: aaaa/mm/dd).

## Consideraciones estadísticas
- Los datos son simulados. Una única simulación no constituye evidencia de eficacia empresarial real.
- Los lotes comparten demanda y abastecimiento (dependen entre sí): los supuestos de independencia de las pruebas deben discutirse.
- El diseño es emparejado (mismo lote en ambas etapas): use pruebas para muestras relacionadas sobre las diferencias post - pre.
- Compruebe la normalidad de las diferencias (Shapiro-Wilk) antes de elegir entre t de Student y Wilcoxon.
- Las pruebas se realizan en SPSS; MermaControl **no** calcula valores p.
- La sintaxis fue generada automáticamente y no ha sido probada en una instalación de SPSS: revise el resultado de la importación.
`;
}

/** Sintaxis .sps: importación, descriptivos, normalidad (Shapiro-Wilk), t relacionada y Wilcoxon sobre las diferencias post - pre. */
export function sintaxisSPS(carpeta = 'C:\\MermaControl\\', nombreLargo = 'mermacontrol_spss_largo.csv', nombreAncho = 'mermacontrol_spss_ancho.csv'): string {
  const vars = ['merma_pct', 'perdida_soles', 'exactitud_pct', 'unidades_vencidas'];
  const pareadas = vars.map((v) => `
* ---- Variable: ${v} ----.
COMPUTE dif_${v} = ${v}_post - ${v}_pre.
EXECUTE.
* Normalidad de las diferencias emparejadas (la tabla "Pruebas de normalidad" incluye Shapiro-Wilk).
EXAMINE VARIABLES=dif_${v}
  /PLOT=NPPLOT HISTOGRAM
  /STATISTICS=DESCRIPTIVES
  /CINTERVAL 95
  /MISSING=LISTWISE
  /NOTOTAL.
* Prueba t de Student para muestras relacionadas.
T-TEST PAIRS=${v}_pre WITH ${v}_post (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.
* Alternativa no paramétrica si no se cumple la normalidad: rangos con signo de Wilcoxon.
NPAR TESTS
  /WILCOXON=${v}_pre WITH ${v}_post (PAIRED)
  /MISSING=ANALYSIS.
`).join('');
  return `* =====================================================================.
* MermaControl - Sintaxis de análisis para IBM SPSS Statistics.
* DATOS SINTÉTICOS generados por simulación (no provienen de una empresa real).
* Una sola simulación no constituye evidencia de eficacia empresarial real.
* Cambie la carpeta de los archivos si es necesario.
* =====================================================================.

* ---- PARTE A: base en formato largo (2 filas por lote) ----.
GET DATA
  /TYPE=TXT
  /FILE='${carpeta}${nombreLargo}'
  /ENCODING='UTF8'
  /DELIMITERS=","
  /QUALIFIER='"'
  /ARRANGEMENT=DELIMITED
  /FIRSTCASE=2
  /VARIABLES=
    lote A16
    id_emparejamiento F5.0
    etapa F1.0
    producto A40
    categoria A40
    fecha_ingreso SDATE10
    fecha_vencimiento SDATE10
    cantidad_inicial F10.0
    stock_fisico F10.0
    stock_registrado F10.0
    unidades_despachadas F10.0
    unidades_vencidas F10.0
    costo_unitario F10.2
    exactitud_pct F12.4
    merma_pct F12.4
    perdida_soles F14.4
    fecha_corte SDATE10
    stock_final_fisico F10.0.
CACHE.
EXECUTE.
DATASET NAME largo WINDOW=FRONT.
VALUE LABELS etapa 1 'Pretest' 2 'Postest'.
VARIABLE LEVEL etapa id_emparejamiento (NOMINAL).

* Estadística descriptiva por etapa.
MEANS TABLES=merma_pct perdida_soles exactitud_pct unidades_vencidas unidades_despachadas BY etapa
  /CELLS=COUNT MEAN MEDIAN STDDEV MIN MAX SUM.

* ---- PARTE B: base en formato ancho (1 fila por lote emparejado) ----.
GET DATA
  /TYPE=TXT
  /FILE='${carpeta}${nombreAncho}'
  /ENCODING='UTF8'
  /DELIMITERS=","
  /QUALIFIER='"'
  /ARRANGEMENT=DELIMITED
  /FIRSTCASE=2
  /VARIABLES=
    id_emparejamiento F5.0
    lote_pre A16
    lote_post A16
    producto A40
    categoria A40
    fecha_ingreso SDATE10
    fecha_vencimiento SDATE10
    cantidad_inicial F10.0
    costo_unitario F10.2
${VARS_PAREADAS.flatMap((v) => [`    ${v}_pre F14.4`, `    ${v}_post F14.4`]).join('\n')}.
CACHE.
EXECUTE.
DATASET NAME ancho WINDOW=FRONT.
${pareadas}`;
}
