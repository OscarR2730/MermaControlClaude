* =====================================================================.
* MermaControl - Sintaxis de análisis para IBM SPSS Statistics.
* DATOS SINTÉTICOS generados por simulación (no provienen de una empresa real).
* Una sola simulación no constituye evidencia de eficacia empresarial real.
* Cambie la carpeta de los archivos si es necesario.
* =====================================================================.

* ---- PARTE A: base en formato largo (2 filas por lote) ----.
GET DATA
  /TYPE=TXT
  /FILE='C:\MermaControl\mermacontrol_spss_largo.csv'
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
  /FILE='C:\MermaControl\mermacontrol_spss_ancho.csv'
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
    stock_fisico_pre F14.4
    stock_fisico_post F14.4
    stock_registrado_pre F14.4
    stock_registrado_post F14.4
    unidades_despachadas_pre F14.4
    unidades_despachadas_post F14.4
    unidades_vencidas_pre F14.4
    unidades_vencidas_post F14.4
    exactitud_pct_pre F14.4
    exactitud_pct_post F14.4
    merma_pct_pre F14.4
    merma_pct_post F14.4
    perdida_soles_pre F14.4
    perdida_soles_post F14.4.
CACHE.
EXECUTE.
DATASET NAME ancho WINDOW=FRONT.

* ---- Variable: merma_pct ----.
COMPUTE dif_merma_pct = merma_pct_post - merma_pct_pre.
EXECUTE.
* Normalidad de las diferencias emparejadas (la tabla "Pruebas de normalidad" incluye Shapiro-Wilk).
EXAMINE VARIABLES=dif_merma_pct
  /PLOT=NPPLOT HISTOGRAM
  /STATISTICS=DESCRIPTIVES
  /CINTERVAL 95
  /MISSING=LISTWISE
  /NOTOTAL.
* Prueba t de Student para muestras relacionadas.
T-TEST PAIRS=merma_pct_pre WITH merma_pct_post (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.
* Alternativa no paramétrica si no se cumple la normalidad: rangos con signo de Wilcoxon.
NPAR TESTS
  /WILCOXON=merma_pct_pre WITH merma_pct_post (PAIRED)
  /MISSING=ANALYSIS.

* ---- Variable: perdida_soles ----.
COMPUTE dif_perdida_soles = perdida_soles_post - perdida_soles_pre.
EXECUTE.
* Normalidad de las diferencias emparejadas (la tabla "Pruebas de normalidad" incluye Shapiro-Wilk).
EXAMINE VARIABLES=dif_perdida_soles
  /PLOT=NPPLOT HISTOGRAM
  /STATISTICS=DESCRIPTIVES
  /CINTERVAL 95
  /MISSING=LISTWISE
  /NOTOTAL.
* Prueba t de Student para muestras relacionadas.
T-TEST PAIRS=perdida_soles_pre WITH perdida_soles_post (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.
* Alternativa no paramétrica si no se cumple la normalidad: rangos con signo de Wilcoxon.
NPAR TESTS
  /WILCOXON=perdida_soles_pre WITH perdida_soles_post (PAIRED)
  /MISSING=ANALYSIS.

* ---- Variable: exactitud_pct ----.
COMPUTE dif_exactitud_pct = exactitud_pct_post - exactitud_pct_pre.
EXECUTE.
* Normalidad de las diferencias emparejadas (la tabla "Pruebas de normalidad" incluye Shapiro-Wilk).
EXAMINE VARIABLES=dif_exactitud_pct
  /PLOT=NPPLOT HISTOGRAM
  /STATISTICS=DESCRIPTIVES
  /CINTERVAL 95
  /MISSING=LISTWISE
  /NOTOTAL.
* Prueba t de Student para muestras relacionadas.
T-TEST PAIRS=exactitud_pct_pre WITH exactitud_pct_post (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.
* Alternativa no paramétrica si no se cumple la normalidad: rangos con signo de Wilcoxon.
NPAR TESTS
  /WILCOXON=exactitud_pct_pre WITH exactitud_pct_post (PAIRED)
  /MISSING=ANALYSIS.

* ---- Variable: unidades_vencidas ----.
COMPUTE dif_unidades_vencidas = unidades_vencidas_post - unidades_vencidas_pre.
EXECUTE.
* Normalidad de las diferencias emparejadas (la tabla "Pruebas de normalidad" incluye Shapiro-Wilk).
EXAMINE VARIABLES=dif_unidades_vencidas
  /PLOT=NPPLOT HISTOGRAM
  /STATISTICS=DESCRIPTIVES
  /CINTERVAL 95
  /MISSING=LISTWISE
  /NOTOTAL.
* Prueba t de Student para muestras relacionadas.
T-TEST PAIRS=unidades_vencidas_pre WITH unidades_vencidas_post (PAIRED)
  /CRITERIA=CI(.9500)
  /MISSING=ANALYSIS.
* Alternativa no paramétrica si no se cumple la normalidad: rangos con signo de Wilcoxon.
NPAR TESTS
  /WILCOXON=unidades_vencidas_pre WITH unidades_vencidas_post (PAIRED)
  /MISSING=ANALYSIS.
