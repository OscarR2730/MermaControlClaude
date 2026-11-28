import { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Aviso, Input, Seccion } from './ui';
import { useFeedback } from './Feedback';
import type { RegistroEvaluacion } from '../simulation/engine';
import { csvAncho, csvLargo, diccionarioMarkdown, guiaImportacionMarkdown, sintaxisSPS } from '../services/spss';
import { descargarTexto } from '../utils/download';

/** Descargas para IBM SPSS Statistics: CSV largo y ancho, XLSX, sintaxis .sps, diccionario y guía. */
export function ExportSpss({ registros }: { registros: RegistroEvaluacion[] }) {
  const { exito, error } = useFeedback();
  const [carpeta, setCarpeta] = useState('C:\\MermaControl\\');
  const base = 'mermacontrol_spss';
  const bajar = (n: string, c: string, mime?: string) => { descargarTexto(n, c, mime); exito(`Archivo ${n} descargado.`); };
  const xlsx = async () => {
    try { const m = await import('../services/xlsx'); await m.exportarXLSX(registros, `${base}.xlsx`); exito('Archivo XLSX descargado.'); }
    catch (e) { error(e instanceof Error ? `No se pudo generar el XLSX: ${e.message}` : 'No se pudo generar el XLSX.'); }
  };
  return (
    <Seccion titulo="Exportación para IBM SPSS Statistics" descripcion={`Base de ${registros.length} registros experimentales (etapa 1 = pretest, 2 = postest). Números sin símbolos ni separadores de miles; fechas AAAA-MM-DD.`}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <button className="btn-primary justify-start" onClick={() => bajar(`${base}_largo.csv`, csvLargo(registros))}><Download className="h-4 w-4" aria-hidden />CSV formato largo ({registros.length} filas)</button>
        <button className="btn-primary justify-start" onClick={() => bajar(`${base}_ancho.csv`, csvAncho(registros))}><Download className="h-4 w-4" aria-hidden />CSV formato ancho (pareado)</button>
        <button className="btn-secondary justify-start" onClick={xlsx}><FileSpreadsheet className="h-4 w-4" aria-hidden />Libro XLSX (largo, ancho, diccionario)</button>
        <button className="btn-secondary justify-start" onClick={() => bajar(`${base}_analisis.sps`, sintaxisSPS(carpeta, `${base}_largo.csv`, `${base}_ancho.csv`), 'text/plain;charset=utf-8')}><FileText className="h-4 w-4" aria-hidden />Sintaxis SPSS (.sps)</button>
        <button className="btn-secondary justify-start" onClick={() => bajar('diccionario_variables.md', diccionarioMarkdown(), 'text/markdown;charset=utf-8')}><FileText className="h-4 w-4" aria-hidden />Diccionario de variables</button>
        <button className="btn-secondary justify-start" onClick={() => bajar('guia_importacion_spss.md', guiaImportacionMarkdown(`${base}_largo.csv`, `${base}_ancho.csv`), 'text/markdown;charset=utf-8')}><FileText className="h-4 w-4" aria-hidden />Guía de importación</button>
      </div>
      <div className="mt-3 max-w-xl"><Input etiqueta="Carpeta de los archivos (para la sintaxis .sps)" value={carpeta} onChange={(e) => setCarpeta(e.target.value)} ayuda="Debe terminar en barra invertida, p. ej. C:\MermaControl\" /></div>
      <div className="mt-4"><Aviso tipo="info" titulo="Cómo interpretar">MermaControl no calcula valores p ni pruebas inferenciales: eso se hace en SPSS con estos archivos (Shapiro-Wilk sobre las diferencias, t para muestras relacionadas y Wilcoxon). Una sola simulación no es evidencia de eficacia empresarial real, y los lotes comparten demanda y abastecimiento, por lo que los supuestos de independencia deben discutirse. La sintaxis no fue probada en una instalación de SPSS.</Aviso></div>
    </Seccion>
  );
}
