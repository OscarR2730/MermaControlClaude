import type { Lote, ISODate, MotivoMerma } from '../models/types';
import { ErrorNegocio } from '../utils/errors';
import { diasRestantes } from './status';
import { validarCantidadEntera } from './fefo';

/** % de merma = unidades descartadas por vencimiento / cantidad inicial del lote x 100 (null si la cantidad inicial es 0). */
export function porcentajeMerma(descartadasPorVencimiento: number, cantidadInicial: number): number | null {
  if (!(cantidadInicial > 0)) return null;
  return (descartadasPorVencimiento / cantidadInicial) * 100;
}

/** Pérdida económica = unidades descartadas por vencimiento x costo unitario. */
export function perdidaEconomica(unidades: number, costoUnitario: number): number {
  return unidades * costoUnitario;
}

/** Valida que una merma pueda registrarse sobre un lote. Un descarte por vencimiento exige que el lote haya vencido (o venza hoy). */
export function validarMerma(l: Lote, cantidad: number, motivo: MotivoMerma, hoy: ISODate): string | null {
  const e = validarCantidadEntera(cantidad);
  if (e) return e;
  if (cantidad > l.cantidadDisponible) return `Solo hay ${l.cantidadDisponible} unidades disponibles en el lote; no se pueden descartar ${cantidad}.`;
  if (motivo === 'vencimiento' && diasRestantes(l.fechaVencimiento, hoy) > 0) {
    return 'Este lote aún no vence. Use otro motivo (daño, rotura, etc.) o espere a la fecha de vencimiento.';
  }
  return null;
}
export function exigirMermaValida(l: Lote, cantidad: number, motivo: MotivoMerma, hoy: ISODate): void {
  const e = validarMerma(l, cantidad, motivo, hoy);
  if (e) throw new ErrorNegocio(e);
}
