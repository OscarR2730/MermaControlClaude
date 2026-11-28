import { describe, it, expect } from 'vitest';
import type { Lote, Movimiento } from '../models/types';
import { exactitudConteo, resumirExactitud, verificarBalanceLote } from '../algorithms/inventory';
import { perdidaEconomica, porcentajeMerma, validarMerma } from '../algorithms/waste';
import { ajustarLote, descartarDeLote, descontarDeLote } from '../algorithms/operations';

const lote = (o: Partial<Lote> = {}): Lote => ({
  id: 'l1', codigo: 'L-1', productoId: 'p1', proveedorId: 'pr', fechaIngreso: '2026-03-01', fechaVencimiento: '2026-03-20',
  cantidadInicial: 100, cantidadDisponible: 100, cantidadDespachada: 0, cantidadDescartada: 0, descartadaVencimiento: 0, ajusteNeto: 0,
  costoUnitario: 2.5, ubicacion: 'A-01', creadoEn: '', ...o,
});

describe('Exactitud del inventario', () => {
  it('aplica la fórmula con la diferencia calculada antes del valor absoluto', () => {
    expect(exactitudConteo(100, 90).pct).toBeCloseTo(90, 10);
    expect(exactitudConteo(100, 110).pct).toBeCloseTo(90, 10);
    expect(exactitudConteo(100, 90).diferencia).toBe(10);
    expect(exactitudConteo(100, 110).diferencia).toBe(-10);
    expect(exactitudConteo(50, 50).pct).toBe(100);
  });
  it('físico = 0: no divide por cero y se reporta aparte', () => {
    expect(exactitudConteo(0, 0)).toEqual({ estado: 'fisico_cero_concordante', pct: null, diferencia: 0 });
    expect(exactitudConteo(0, 5).estado).toBe('fisico_cero_discrepante');
    expect(exactitudConteo(0, 5).pct).toBeNull();
  });
  it('acota la exactitud en 0 cuando el error supera la existencia física', () => {
    expect(exactitudConteo(10, 40).pct).toBe(0);
  });
  it('el resumen separa los casos con físico cero', () => {
    const r = resumirExactitud([{ fisico: 100, registrado: 90 }, { fisico: 100, registrado: 100 }, { fisico: 0, registrado: 0 }, { fisico: 0, registrado: 3 }]);
    expect(r.nValidos).toBe(2);
    expect(r.mediaPct).toBeCloseTo(95, 10);
    expect(r.fisicoCeroConcordantes).toBe(1);
    expect(r.fisicoCeroDiscrepantes).toBe(1);
    expect(r.globalPct).toBeCloseTo(95, 10);
  });
  it('sin datos válidos devuelve null (no NaN)', () => {
    expect(resumirExactitud([]).mediaPct).toBeNull();
  });
});

describe('Mermas y pérdidas', () => {
  it('calcula % de merma y pérdida económica', () => {
    expect(porcentajeMerma(20, 100)).toBe(20);
    expect(porcentajeMerma(5, 0)).toBeNull();
    expect(perdidaEconomica(20, 2.5)).toBe(50);
    expect(perdidaEconomica(0, 2.5)).toBe(0);
  });
  it('valida el descarte por vencimiento y los límites de cantidad', () => {
    expect(validarMerma(lote(), 10, 'vencimiento', '2026-03-10')).not.toBeNull(); // aún no vence
    expect(validarMerma(lote(), 10, 'vencimiento', '2026-03-21')).toBeNull();
    expect(validarMerma(lote(), 101, 'rotura', '2026-03-10')).not.toBeNull();
    expect(validarMerma(lote(), 0, 'rotura', '2026-03-10')).not.toBeNull();
    expect(validarMerma(lote(), 5, 'rotura', '2026-03-10')).toBeNull();
  });
  it('no cuenta dos veces las mismas unidades: tras descartar todo no queda nada por descartar', () => {
    const l1 = descartarDeLote(lote(), 100, true);
    expect(l1.cantidadDisponible).toBe(0);
    expect(l1.descartadaVencimiento).toBe(100);
    expect(() => descartarDeLote(l1, 1, true)).toThrow();
  });
  it('descartes por otros motivos no suman a la merma por vencimiento', () => {
    const l1 = descartarDeLote(lote(), 10, false);
    expect(l1.cantidadDescartada).toBe(10);
    expect(l1.descartadaVencimiento).toBe(0);
  });
});

describe('Operaciones y balance', () => {
  it('impide inventarios negativos', () => {
    expect(() => descontarDeLote(lote({ cantidadDisponible: 5 }), 6)).toThrow();
    expect(() => ajustarLote(lote(), -1)).toThrow();
  });
  it('conserva el balance: entradas - salidas - descartes + ajustes = saldo', () => {
    let l = lote();
    const movs: Movimiento[] = [{ id: '1', fecha: '', hora: '', creadoEn: '', tipo: 'entrada', loteId: 'l1', cantidad: 100, descripcion: '' }];
    l = descontarDeLote(l, 30);
    movs.push({ ...movs[0], id: '2', tipo: 'despacho_fefo', cantidad: -30 });
    l = descartarDeLote(l, 10, false);
    movs.push({ ...movs[0], id: '3', tipo: 'merma', cantidad: -10 });
    const aj = ajustarLote(l, 55);
    l = aj.lote;
    movs.push({ ...movs[0], id: '4', tipo: 'ajuste', cantidad: aj.diferencia });
    expect(l.cantidadDisponible).toBe(55);
    expect(aj.diferencia).toBe(-5);
    const b = verificarBalanceLote(l, movs);
    expect(b.ok).toBe(true);
    expect(b.diferencia).toBe(0);
  });
  it('detecta un balance roto', () => {
    const l = lote({ cantidadDisponible: 90 });
    expect(verificarBalanceLote(l, []).ok).toBe(false);
  });
});
