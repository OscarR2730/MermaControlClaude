import type { ISODate, LoteBase } from '../models/types';
import { diasRestantes } from './status';
import { ErrorNegocio } from '../utils/errors';

export type Criterio = 'fefo' | 'fifo';

export interface Asignacion {
  loteId: string;
  codigo: string;
  cantidad: number;
  fechaVencimiento: ISODate;
  fechaIngreso: ISODate;
}

export interface PlanDespacho {
  criterio: Criterio;
  productoId: string;
  solicitada: number;
  asignada: number;
  faltante: number;
  suficiente: boolean;
  disponibleTotal: number;
  asignaciones: Asignacion[];
  excluidos: { loteId: string; codigo: string; motivo: string }[];
}

/** Un lote es elegible si tiene stock, no está bloqueado y no ha vencido (vence hoy aún se puede despachar). */
export function esElegible(l: LoteBase, hoy: ISODate): boolean {
  return motivoExclusion(l, hoy) === null;
}

export function motivoExclusion(l: LoteBase, hoy: ISODate): string | null {
  if (l.cantidadDisponible <= 0) return 'Lote agotado';
  if (l.bloqueado) return 'Lote bloqueado';
  if (diasRestantes(l.fechaVencimiento, hoy) < 0) return 'Lote vencido';
  return null;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** FEFO: vencimiento más próximo primero; en empate, ingreso más antiguo; luego código (orden estable). */
export function compararFEFO(a: LoteBase, b: LoteBase): number {
  return cmp(a.fechaVencimiento, b.fechaVencimiento) || cmp(a.fechaIngreso, b.fechaIngreso) || cmp(a.codigo, b.codigo);
}

/** FIFO (gestión tradicional): ingreso más antiguo primero; en empate, vencimiento y código. */
export function compararFIFO(a: LoteBase, b: LoteBase): number {
  return cmp(a.fechaIngreso, b.fechaIngreso) || cmp(a.fechaVencimiento, b.fechaVencimiento) || cmp(a.codigo, b.codigo);
}

export function validarCantidadEntera(c: unknown): string | null {
  if (typeof c !== 'number' || !Number.isFinite(c)) return 'Ingrese una cantidad válida.';
  if (!Number.isInteger(c)) return 'La cantidad debe ser un número entero de unidades.';
  if (c <= 0) return 'La cantidad debe ser mayor que cero.';
  return null;
}

/**
 * Planifica un despacho sobre los lotes de un producto.
 * Pasos: 1) filtrar lotes del producto, 2) excluir vencidos/bloqueados/agotados, 3) ordenar según el criterio,
 * 4) recorrer la cola asignando min(disponible, pendiente) hasta cubrir la cantidad.
 * No modifica los lotes. Si no alcanza el stock, devuelve suficiente=false con la asignación parcial.
 */
export function planificarDespacho(
  lotes: LoteBase[], productoId: string, cantidad: number, hoy: ISODate, criterio: Criterio = 'fefo',
): PlanDespacho {
  const err = validarCantidadEntera(cantidad);
  if (err) throw new ErrorNegocio(err);
  const delProducto = lotes.filter((l) => l.productoId === productoId);
  const excluidos: PlanDespacho['excluidos'] = [];
  const elegibles: LoteBase[] = [];
  for (const l of delProducto) {
    const m = motivoExclusion(l, hoy);
    if (m) excluidos.push({ loteId: l.id, codigo: l.codigo, motivo: m });
    else elegibles.push(l);
  }
  elegibles.sort(criterio === 'fefo' ? compararFEFO : compararFIFO);
  let pendiente = cantidad;
  const asignaciones: Asignacion[] = [];
  for (const l of elegibles) {
    if (pendiente <= 0) break;
    const q = Math.min(l.cantidadDisponible, pendiente);
    asignaciones.push({ loteId: l.id, codigo: l.codigo, cantidad: q, fechaVencimiento: l.fechaVencimiento, fechaIngreso: l.fechaIngreso });
    pendiente -= q;
  }
  const disponibleTotal = elegibles.reduce((s, l) => s + l.cantidadDisponible, 0);
  const asignada = cantidad - pendiente;
  return { criterio, productoId, solicitada: cantidad, asignada, faltante: pendiente, suficiente: pendiente === 0, disponibleTotal, asignaciones, excluidos };
}

export const planificarFEFO = (l: LoteBase[], p: string, c: number, h: ISODate) => planificarDespacho(l, p, c, h, 'fefo');
export const planificarFIFO = (l: LoteBase[], p: string, c: number, h: ISODate) => planificarDespacho(l, p, c, h, 'fifo');

export interface Violacion { usadoId: string; usadoCodigo: string; omitidoId: string; omitidoCodigo: string }

/**
 * Cumplimiento FEFO de UNA operación: se evalúa contra los lotes elegibles disponibles ANTES del despacho.
 * Hay incumplimiento si se usó un lote U mientras otro lote elegible M, con vencimiento estrictamente anterior,
 * aún tenía unidades sin despachar. Los empates de fecha no cuentan como incumplimiento.
 */
export function evaluarCumplimientoFEFO(
  asignaciones: { loteId: string; cantidad: number }[], lotes: LoteBase[], productoId: string, hoy: ISODate,
): { cumple: boolean; violaciones: Violacion[] } {
  const elegibles = lotes.filter((l) => l.productoId === productoId && esElegible(l, hoy));
  const usado = new Map<string, number>();
  for (const a of asignaciones) if (a.cantidad > 0) usado.set(a.loteId, (usado.get(a.loteId) ?? 0) + a.cantidad);
  const violaciones: Violacion[] = [];
  for (const u of elegibles) {
    if (!usado.has(u.id)) continue;
    for (const m of elegibles) {
      if (m.fechaVencimiento < u.fechaVencimiento && m.cantidadDisponible - (usado.get(m.id) ?? 0) > 0) {
        violaciones.push({ usadoId: u.id, usadoCodigo: u.codigo, omitidoId: m.id, omitidoCodigo: m.codigo });
      }
    }
  }
  return { cumple: violaciones.length === 0, violaciones };
}

export interface ResultadoManual {
  errores: string[];
  advertencias: string[];
  total: number;
  cumpleFEFO: boolean;
  violaciones: Violacion[];
  ideal: PlanDespacho | null;
}

/**
 * Valida un despacho manual (gestión tradicional). Errores bloquean la operación (p. ej. lote vencido);
 * si no respeta FEFO se devuelve una advertencia y cumpleFEFO=false (el servicio registra el incumplimiento).
 */
export function evaluarSeleccionManual(
  seleccion: { loteId: string; cantidad: number }[], lotes: LoteBase[], productoId: string, hoy: ISODate,
): ResultadoManual {
  const errores: string[] = [];
  const usadas = seleccion.filter((s) => s.cantidad > 0);
  const total = usadas.reduce((s, x) => s + x.cantidad, 0);
  if (usadas.length === 0) errores.push('Seleccione al menos un lote e indique la cantidad a despachar.');
  const vistos = new Set<string>();
  for (const s of usadas) {
    const l = lotes.find((x) => x.id === s.loteId);
    if (!l || l.productoId !== productoId) { errores.push('Se seleccionó un lote que no pertenece al producto.'); continue; }
    if (vistos.has(l.id)) { errores.push(`El lote ${l.codigo} aparece más de una vez.`); continue; }
    vistos.add(l.id);
    const e = validarCantidadEntera(s.cantidad);
    if (e) { errores.push(`Lote ${l.codigo}: ${e}`); continue; }
    const m = motivoExclusion(l, hoy);
    if (m) { errores.push(`Lote ${l.codigo}: ${m.toLowerCase()}; no puede despacharse.`); continue; }
    if (s.cantidad > l.cantidadDisponible) errores.push(`Lote ${l.codigo}: solo hay ${l.cantidadDisponible} unidades disponibles.`);
  }
  if (errores.length) return { errores, advertencias: [], total, cumpleFEFO: false, violaciones: [], ideal: null };
  const { cumple, violaciones } = evaluarCumplimientoFEFO(usadas, lotes, productoId, hoy);
  const ideal = planificarDespacho(lotes, productoId, total, hoy, 'fefo');
  const advertencias: string[] = [];
  if (!cumple) {
    advertencias.push('La selección manual no respeta la prioridad FEFO: hay lotes con vencimiento más próximo que aún tienen unidades.');
  }
  return { errores, advertencias, total, cumpleFEFO: cumple, violaciones, ideal };
}

/** Porcentaje de operaciones que cumplieron FEFO; null si no hay operaciones. */
export function porcentajeCumplimiento(ops: { cumpleFEFO: boolean }[]): number | null {
  if (ops.length === 0) return null;
  return (ops.filter((o) => o.cumpleFEFO).length / ops.length) * 100;
}
