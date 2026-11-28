const fmtSoles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1234.5 -> "S/ 1,234.50" */
export function soles(n: number): string {
  return fmtSoles.format(Number.isFinite(n) ? n : 0).replace(/\u00a0/g, ' ');
}

export function numero(n: number | null | undefined, dec = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('es-PE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
}

export function porcentaje(n: number | null | undefined, dec = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'No aplicable';
  return `${numero(n, dec)} %`;
}

export function redondear(n: number, dec = 2): number {
  const f = 10 ** dec;
  return Math.round((n + Number.EPSILON) * f) / f;
}
