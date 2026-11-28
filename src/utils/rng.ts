/**
 * Números pseudoaleatorios reproducibles.
 * - createRng: flujo secuencial (para generar los datos de referencia).
 * - rand01: valor "sin estado" definido por (semilla, claves). Permite que dos escenarios usen
 *   exactamente la misma tirada para el mismo evento sin depender del orden de ejecución.
 */
export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16; h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;

export function createRng(semilla: number, espacio: string): Rng {
  return mulberry32(hashString(`${semilla}|${espacio}`));
}

export function rand01(semilla: number, ...claves: (string | number)[]): number {
  return mulberry32(hashString(`${semilla}|${claves.join('|')}`))();
}

/** Entero uniforme en [min, max] (ambos incluidos). */
export function randInt(rng: Rng, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function randUniform(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min);
}

/** Normal estándar (Box-Muller). */
export function randNormal(rng: Rng): number {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
