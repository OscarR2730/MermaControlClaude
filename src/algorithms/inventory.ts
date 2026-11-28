import type { Lote, Movimiento } from '../models/types';

export type EstadoExactitud = 'valida' | 'fisico_cero_concordante' | 'fisico_cero_discrepante';

/**
 * Exactitud (%) = [1 - |físico - registrado| / físico] x 100.
 * La diferencia se calcula primero con signo (físico - registrado) y luego se aplica el valor absoluto.
 * Tratamiento documentado para físico = 0 (división inválida):
 *   - registrado = 0  -> "fisico_cero_concordante" (no hay discrepancia, pero el porcentaje no está definido).
 *   - registrado > 0  -> "fisico_cero_discrepante" (hay discrepancia no cuantificable con esta fórmula).
 * En ambos casos pct = null y los casos se reportan por separado. Si |dif| > físico el resultado se
 * acota en 0 % (la exactitud no puede ser negativa).
 */
export function exactitudConteo(fisico: number, registrado: number): { estado: EstadoExactitud; pct: number | null; diferencia: number } {
  const diferencia = fisico - registrado;
  if (fisico === 0) {
    return { estado: registrado === 0 ? 'fisico_cero_concordante' : 'fisico_cero_discrepante', pct: null, diferencia };
  }
  const pct = Math.max(0, (1 - Math.abs(diferencia) / fisico) * 100);
  return { estado: 'valida', pct, diferencia };
}

export interface ResumenExactitud {
  n: number;
  nValidos: number;
  mediaPct: number | null;      // promedio simple de la exactitud por lote
  globalPct: number | null;     // 1 - suma|dif| / suma físico (ponderada por existencias)
  fisicoCeroConcordantes: number;
  fisicoCeroDiscrepantes: number;
}

export function resumirExactitud(pares: { fisico: number; registrado: number }[]): ResumenExactitud {
  let validos = 0, suma = 0, sumDif = 0, sumFis = 0, c0 = 0, d0 = 0;
  for (const p of pares) {
    const r = exactitudConteo(p.fisico, p.registrado);
    if (r.estado === 'valida' && r.pct !== null) {
      validos++; suma += r.pct; sumDif += Math.abs(r.diferencia); sumFis += p.fisico;
    } else if (r.estado === 'fisico_cero_concordante') c0++;
    else d0++;
  }
  return {
    n: pares.length,
    nValidos: validos,
    mediaPct: validos ? suma / validos : null,
    globalPct: sumFis > 0 ? Math.max(0, (1 - sumDif / sumFis) * 100) : null,
    fisicoCeroConcordantes: c0,
    fisicoCeroDiscrepantes: d0,
  };
}

/** Balance físico de un lote: Σ movimientos (entradas +, salidas −, ajustes ±) debe igualar la cantidad disponible. */
export function verificarBalanceLote(l: Lote, movs: Movimiento[]): { ok: boolean; esperado: number; real: number; diferencia: number } {
  const real = movs.filter((m) => m.loteId === l.id).reduce((s, m) => s + m.cantidad, 0);
  const esperado = l.cantidadInicial + l.ajusteNeto - l.cantidadDespachada - l.cantidadDescartada;
  return { ok: real === l.cantidadDisponible && esperado === l.cantidadDisponible, esperado, real, diferencia: real - l.cantidadDisponible };
}
