import { describe, it, expect } from 'vitest';
import type { LoteBase } from '../models/types';
import { evaluarCumplimientoFEFO, evaluarSeleccionManual, planificarFEFO, planificarFIFO, porcentajeCumplimiento } from '../algorithms/fefo';

const hoy = '2026-03-10';
const L = (id: string, venc: string, ing: string, q: number, extra: Partial<LoteBase> = {}): LoteBase =>
  ({ id, codigo: id, productoId: 'p1', fechaIngreso: ing, fechaVencimiento: venc, cantidadDisponible: q, ...extra });

describe('Algoritmo FEFO', () => {
  const lotes = [
    L('A', '2026-04-20', '2026-03-01', 50),
    L('B', '2026-03-20', '2026-03-05', 30),
    L('C', '2026-03-15', '2026-03-08', 20),
  ];
  it('ordena por vencimiento más próximo y asigna en ese orden', () => {
    const p = planificarFEFO(lotes, 'p1', 40, hoy);
    expect(p.asignaciones.map((a) => [a.loteId, a.cantidad])).toEqual([['C', 20], ['B', 20]]);
    expect(p.suficiente).toBe(true);
    expect(p.faltante).toBe(0);
  });
  it('distribuye el despacho entre varios lotes', () => {
    const p = planificarFEFO(lotes, 'p1', 95, hoy);
    expect(p.asignaciones).toHaveLength(3);
    expect(p.asignada).toBe(95);
  });
  it('en empate de vencimiento prioriza el ingreso más antiguo', () => {
    const t = [L('X', '2026-03-20', '2026-03-06', 10), L('Y', '2026-03-20', '2026-03-02', 10)];
    expect(planificarFEFO(t, 'p1', 5, hoy).asignaciones[0].loteId).toBe('Y');
  });
  it('stock insuficiente: indica faltante y no inventa unidades', () => {
    const p = planificarFEFO(lotes, 'p1', 150, hoy);
    expect(p.suficiente).toBe(false);
    expect(p.asignada).toBe(100);
    expect(p.faltante).toBe(50);
  });
  it('excluye vencidos, bloqueados y agotados (vence hoy sí es elegible)', () => {
    const t = [
      L('V', '2026-03-09', '2026-02-01', 99), L('K', '2026-03-12', '2026-02-01', 99, { bloqueado: true }),
      L('Z', '2026-03-12', '2026-02-01', 0), L('H', '2026-03-10', '2026-02-01', 5), L('OK', '2026-03-30', '2026-03-01', 7),
    ];
    const p = planificarFEFO(t, 'p1', 12, hoy);
    expect(p.asignaciones.map((a) => a.loteId)).toEqual(['H', 'OK']);
    expect(p.excluidos.map((e) => e.loteId).sort()).toEqual(['K', 'V', 'Z']);
    expect(planificarFEFO([L('V', '2026-03-09', '2026-02-01', 99)], 'p1', 1, hoy).asignada).toBe(0);
  });
  it('rechaza cantidades inválidas (0, negativas, decimales)', () => {
    expect(() => planificarFEFO(lotes, 'p1', 0, hoy)).toThrow();
    expect(() => planificarFEFO(lotes, 'p1', -3, hoy)).toThrow();
    expect(() => planificarFEFO(lotes, 'p1', 2.5, hoy)).toThrow();
  });
  it('no modifica los lotes de entrada', () => {
    const copia = JSON.stringify(lotes);
    planificarFEFO(lotes, 'p1', 60, hoy);
    expect(JSON.stringify(lotes)).toBe(copia);
  });
  it('FIFO usa el ingreso más antiguo (distinto de FEFO)', () => {
    expect(planificarFIFO(lotes, 'p1', 10, hoy).asignaciones[0].loteId).toBe('A');
  });
});

describe('Cumplimiento FEFO y despacho manual', () => {
  const lotes = [L('A', '2026-04-20', '2026-03-01', 50), L('B', '2026-03-20', '2026-03-05', 30)];
  it('detecta incumplimiento cuando se usa un lote que vence después teniendo otro más próximo con stock', () => {
    const r = evaluarCumplimientoFEFO([{ loteId: 'A', cantidad: 10 }], lotes, 'p1', hoy);
    expect(r.cumple).toBe(false);
    expect(r.violaciones[0].omitidoId).toBe('B');
  });
  it('cumple si el lote más próximo se agota antes de pasar al siguiente', () => {
    expect(evaluarCumplimientoFEFO([{ loteId: 'B', cantidad: 30 }, { loteId: 'A', cantidad: 5 }], lotes, 'p1', hoy).cumple).toBe(true);
  });
  it('los empates de fecha no son incumplimiento', () => {
    const t = [L('X', '2026-03-20', '2026-03-02', 10), L('Y', '2026-03-20', '2026-03-06', 10)];
    expect(evaluarCumplimientoFEFO([{ loteId: 'Y', cantidad: 5 }], t, 'p1', hoy).cumple).toBe(true);
  });
  it('el despacho manual fuera de FEFO devuelve advertencia y marca incumplimiento', () => {
    const r = evaluarSeleccionManual([{ loteId: 'A', cantidad: 10 }], lotes, 'p1', hoy);
    expect(r.errores).toHaveLength(0);
    expect(r.advertencias.length).toBeGreaterThan(0);
    expect(r.cumpleFEFO).toBe(false);
    expect(r.ideal?.asignaciones[0].loteId).toBe('B');
  });
  it('bloquea siempre el despacho manual de un lote vencido', () => {
    const t = [...lotes, L('V', '2026-03-01', '2026-02-01', 40)];
    const r = evaluarSeleccionManual([{ loteId: 'V', cantidad: 5 }], t, 'p1', hoy);
    expect(r.errores.length).toBeGreaterThan(0);
  });
  it('bloquea cantidades superiores al disponible y selecciones vacías', () => {
    expect(evaluarSeleccionManual([{ loteId: 'B', cantidad: 31 }], lotes, 'p1', hoy).errores.length).toBeGreaterThan(0);
    expect(evaluarSeleccionManual([], lotes, 'p1', hoy).errores.length).toBeGreaterThan(0);
  });
  it('porcentaje de cumplimiento: null sin operaciones', () => {
    expect(porcentajeCumplimiento([])).toBeNull();
    expect(porcentajeCumplimiento([{ cumpleFEFO: true }, { cumpleFEFO: false }, { cumpleFEFO: true }, { cumpleFEFO: true }])).toBe(75);
  });
});
