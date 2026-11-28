import type { RegistroEvaluacion } from '../simulation/engine';
import { COLUMNAS_ANCHO, COLUMNAS_LARGO, DICCIONARIO, filaLarga, filasAncho } from './spss';
import { descargarBlob } from '../utils/download';

/** Genera un libro XLSX (hojas: Largo, Ancho, Diccionario). La biblioteca se carga bajo demanda para no pesar en el inicio. */
export async function exportarXLSX(registros: RegistroEvaluacion[], nombre = 'mermacontrol_spss.xlsx'): Promise<void> {
  const XLSX = await import('xlsx');
  const ordenados = [...registros].sort((a, b) => a.etapa - b.etapa || a.idEmparejamiento - b.idEmparejamiento);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ordenados.map(filaLarga), { header: COLUMNAS_LARGO }), 'Largo');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filasAncho(registros), { header: COLUMNAS_ANCHO }), 'Ancho');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(DICCIONARIO), 'Diccionario');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  descargarBlob(nombre, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
