/** Convierte filas a CSV. Números sin separador de miles ni símbolos; vacío para null/undefined/NaN. */
export function aCSV(filas: Record<string, unknown>[], columnas: string[], sep = ','): string {
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
    const s = String(v);
    return s.includes(sep) || s.includes('"') || s.includes('\n') || s.includes('\r') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lineas = [columnas.join(sep), ...filas.map((f) => columnas.map((c) => esc(f[c])).join(sep))];
  return lineas.join('\r\n') + '\r\n';
}

/** Lee CSV con comillas, saltos de línea dentro de campos, BOM y delimitador coma o punto y coma. */
export function leerCSV(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const primera = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (comillas) {
      if (ch === '"') {
        if (t[i + 1] === '"') { campo += '"'; i++; } else comillas = false;
      } else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((c) => c.trim() !== '')) filas.push(fila);
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((c) => c.trim() !== '')) filas.push(fila);
  return filas;
}

/** Primera fila = encabezados; devuelve objetos con las claves en minúscula y sin espacios. */
export function csvAObjetos(texto: string): Record<string, string>[] {
  const filas = leerCSV(texto);
  if (filas.length < 2) return [];
  const enc = filas[0].map((h) => h.trim().toLowerCase());
  return filas.slice(1).map((f) => Object.fromEntries(enc.map((h, i) => [h, (f[i] ?? '').trim()])));
}
