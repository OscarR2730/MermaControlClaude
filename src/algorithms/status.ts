import type { EstadoLote, ISODate, Umbrales } from '../models/types';
import { UMBRALES_DEFECTO } from '../models/constants';
import { diffDias } from '../utils/dates';

/** Días restantes = fecha de vencimiento - fecha actual (o simulada). Negativo si ya venció. */
export function diasRestantes(fechaVencimiento: ISODate, hoy: ISODate): number {
  return diffDias(fechaVencimiento, hoy);
}

/**
 * Clasifica un lote (orden de evaluación):
 *   sin stock -> agotado; d<0 -> vencido; d=0 -> vence hoy;
 *   1..critico -> crítico; ..advertencia -> advertencia; ..preventivo -> preventivo; resto -> disponible.
 * Con los umbrales por defecto: crítico 1-7, advertencia 8-15, preventivo 16-30, disponible >30 días.
 */
export function clasificarLote(
  l: { cantidadDisponible: number; fechaVencimiento: ISODate },
  hoy: ISODate,
  u: Umbrales = UMBRALES_DEFECTO,
): EstadoLote {
  if (l.cantidadDisponible <= 0) return 'agotado';
  const d = diasRestantes(l.fechaVencimiento, hoy);
  if (d < 0) return 'vencido';
  if (d === 0) return 'vence_hoy';
  if (d <= u.critico) return 'critico';
  if (d <= u.advertencia) return 'advertencia';
  if (d <= u.preventivo) return 'preventivo';
  return 'disponible';
}

/** Los umbrales deben ser enteros positivos y crecientes: crítico < advertencia < preventivo. */
export function validarUmbrales(u: Umbrales): string | null {
  const vals = [u.critico, u.advertencia, u.preventivo];
  if (vals.some((v) => !Number.isInteger(v) || v < 1)) return 'Los umbrales deben ser números enteros mayores o iguales a 1.';
  if (!(u.critico < u.advertencia && u.advertencia < u.preventivo)) return 'Los umbrales deben cumplir: crítico < advertencia < preventivo.';
  return null;
}
