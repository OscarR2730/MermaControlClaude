# Guía de importación a IBM SPSS Statistics

Archivos exportados por MermaControl:

- `mermacontrol_spss_largo.csv`: formato largo, 2 filas por lote (una por etapa). Úselo para estadística descriptiva por grupo.
- `mermacontrol_spss_ancho.csv`: formato ancho, 1 fila por lote emparejado. Úselo para pruebas de muestras relacionadas.
- `mermacontrol_spss_analisis.sps`: sintaxis que importa ambos archivos y ejecuta los análisis.
- `diccionario_variables.md`: significado de cada variable.

## Opción A: con la sintaxis (recomendada)
1. Guarde todos los archivos en una misma carpeta (por ejemplo `C:\MermaControl\`).
2. En SPSS: Archivo > Nuevo > Sintaxis, y abra `mermacontrol_spss_analisis.sps`.
3. Cambie las rutas `C:\MermaControl\` si usa otra carpeta.
4. Seleccione todo el texto y pulse Ejecutar.

## Opción B: con el asistente
1. Archivo > Importar datos > Datos de texto, y elija el CSV.
2. Delimitador: coma. Los nombres de variables están en la primera fila. Separador decimal: punto.
3. Codificación del archivo: UTF-8 (el CSV no incluye BOM).
4. Defina `etapa` como nominal con las etiquetas 1 = Pretest y 2 = Postest.
5. Las fechas tienen formato AAAA-MM-DD (en SPSS: aaaa/mm/dd).

## Consideraciones estadísticas
- Los datos son simulados. Una única simulación no constituye evidencia de eficacia empresarial real.
- Los lotes comparten demanda y abastecimiento (dependen entre sí): los supuestos de independencia de las pruebas deben discutirse.
- El diseño es emparejado (mismo lote en ambas etapas): use pruebas para muestras relacionadas sobre las diferencias post - pre.
- Compruebe la normalidad de las diferencias (Shapiro-Wilk) antes de elegir entre t de Student y Wilcoxon.
- Las pruebas se realizan en SPSS; MermaControl **no** calcula valores p.
- La sintaxis fue generada automáticamente y no ha sido probada en una instalación de SPSS: revise el resultado de la importación.
