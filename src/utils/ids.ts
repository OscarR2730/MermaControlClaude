/** Identificador único con prefijo legible, p. ej. "lot_3f9a...". */
export function nuevoId(prefijo: string): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  const u = c && 'randomUUID' in c ? c.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefijo}_${u}`;
}
