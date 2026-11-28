/** Estadística descriptiva básica. Las funciones devuelven null cuando el cálculo no está definido. */
export function suma(x: number[]): number { return x.reduce((s, v) => s + v, 0); }

export function media(x: number[]): number | null { return x.length ? suma(x) / x.length : null; }

export function cuantil(ordenado: number[], q: number): number | null {
  if (!ordenado.length) return null;
  const pos = (ordenado.length - 1) * q; // método de interpolación lineal (tipo 7)
  const base = Math.floor(pos);
  const resto = pos - base;
  return ordenado[base + 1] !== undefined ? ordenado[base] + resto * (ordenado[base + 1] - ordenado[base]) : ordenado[base];
}

export function mediana(x: number[]): number | null { return cuantil([...x].sort((a, b) => a - b), 0.5); }

/** Desviación estándar MUESTRAL (divisor n - 1). Con menos de 2 datos no está definida. */
export function desviacionMuestral(x: number[]): number | null {
  if (x.length < 2) return null;
  const m = suma(x) / x.length;
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1));
}

export interface Resumen { n: number; media: number | null; mediana: number | null; desviacion: number | null; minimo: number | null; maximo: number | null; suma: number }

export function resumir(x: number[]): Resumen {
  const v = x.filter((n) => Number.isFinite(n));
  return {
    n: v.length, media: media(v), mediana: mediana(v), desviacion: desviacionMuestral(v),
    minimo: v.length ? Math.min(...v) : null, maximo: v.length ? Math.max(...v) : null, suma: suma(v),
  };
}

export interface CincoNumeros { minimo: number; q1: number; mediana: number; q3: number; maximo: number; bigoteInf: number; bigoteSup: number; atipicos: number[] }

/** Datos del diagrama de caja: cuartiles, bigotes en 1.5 x RIC y valores atípicos. */
export function cincoNumeros(x: number[]): CincoNumeros | null {
  const v = x.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  const q1 = cuantil(v, 0.25)!, med = cuantil(v, 0.5)!, q3 = cuantil(v, 0.75)!;
  const ric = q3 - q1;
  const li = q1 - 1.5 * ric, ls = q3 + 1.5 * ric;
  const dentro = v.filter((n) => n >= li && n <= ls);
  return { minimo: v[0], q1, mediana: med, q3, maximo: v[v.length - 1], bigoteInf: dentro[0], bigoteSup: dentro[dentro.length - 1], atipicos: v.filter((n) => n < li || n > ls) };
}

export interface ClaseHistograma { desde: number; hasta: number; conteo: number }

/** Histograma con regla de Sturges por defecto (k = ceil(log2 n) + 1). */
export function histograma(x: number[], clases?: number): ClaseHistograma[] {
  const v = x.filter((n) => Number.isFinite(n));
  if (!v.length) return [];
  const k = Math.max(1, clases ?? Math.ceil(Math.log2(v.length)) + 1);
  const min = Math.min(...v), max = Math.max(...v);
  if (min === max) return [{ desde: min, hasta: max, conteo: v.length }];
  const ancho = (max - min) / k;
  const res: ClaseHistograma[] = Array.from({ length: k }, (_, i) => ({ desde: min + i * ancho, hasta: min + (i + 1) * ancho, conteo: 0 }));
  for (const n of v) res[Math.min(k - 1, Math.floor((n - min) / ancho))].conteo++;
  return res;
}

/** Variación porcentual respecto a un valor anterior: (actual - anterior) / anterior x 100. null si anterior = 0. */
export function variacionPorcentual(anterior: number, actual: number): number | null {
  return anterior === 0 ? null : ((actual - anterior) / Math.abs(anterior)) * 100;
}

/** Reducción (%) = (pretest - postest) / pretest x 100. No aplicable (null) si pretest = 0. */
export function reduccionRelativa(pre: number, post: number): number | null {
  return pre === 0 ? null : ((pre - post) / pre) * 100;
}
