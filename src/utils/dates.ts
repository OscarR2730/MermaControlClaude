import type { ISODate } from '../models/types';

const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valida el formato AAAA-MM-DD y que el día exista (rechaza 2026-02-30). */
export function esFechaValida(s: unknown): s is ISODate {
  if (typeof s !== 'string') return false;
  const m = RE_ISO.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Fecha ISO a milisegundos UTC (evita errores por zona horaria y horario de verano). */
export function aMs(s: ISODate): number {
  const m = RE_ISO.exec(s);
  if (!m) throw new Error(`Fecha inválida: ${s}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function deMs(ms: number): ISODate {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Diferencia en días enteros: a - b. */
export function diffDias(a: ISODate, b: ISODate): number {
  return Math.round((aMs(a) - aMs(b)) / 86_400_000);
}

export function addDias(fecha: ISODate, n: number): ISODate {
  return deMs(aMs(fecha) + n * 86_400_000);
}

/** Fecha local del equipo en formato ISO. */
export function hoyISO(d: Date = new Date()): ISODate {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function horaLocal(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

/** AAAA-MM-DD -> DD/MM/AAAA */
export function formatearFecha(s: ISODate | undefined | null): string {
  if (!s || !RE_ISO.test(s)) return '—';
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
}

export function formatearFechaHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${formatearFecha(hoyISO(d))} ${horaLocal(d).slice(0, 5)}`;
}

/** AAAA-MM de una fecha ISO (para agrupar por mes). */
export function mesDe(f: ISODate): string { return f.slice(0, 7); }

/** Lunes de la semana de una fecha (para agrupar por semana). */
export function lunesDe(f: ISODate): ISODate {
  const dow = (new Date(aMs(f)).getUTCDay() + 6) % 7; // lunes = 0
  return addDias(f, -dow);
}
