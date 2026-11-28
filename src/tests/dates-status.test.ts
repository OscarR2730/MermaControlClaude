import { describe, it, expect } from 'vitest';
import { addDias, diffDias, esFechaValida, formatearFecha } from '../utils/dates';
import { clasificarLote, diasRestantes, validarUmbrales } from '../algorithms/status';
import { soles } from '../utils/format';

describe('Fechas', () => {
  it('valida fechas reales y rechaza inexistentes o mal formadas', () => {
    expect(esFechaValida('2026-02-28')).toBe(true);
    expect(esFechaValida('2026-02-30')).toBe(false);
    expect(esFechaValida('2026-13-01')).toBe(false);
    expect(esFechaValida('28/02/2026')).toBe(false);
    expect(esFechaValida('')).toBe(false);
  });
  it('calcula días restantes (negativo si venció, 0 si vence hoy)', () => {
    expect(diasRestantes('2026-03-10', '2026-03-01')).toBe(9);
    expect(diasRestantes('2026-03-01', '2026-03-01')).toBe(0);
    expect(diasRestantes('2026-02-28', '2026-03-01')).toBe(-1);
  });
  it('suma días cruzando meses y años bisiestos', () => {
    expect(addDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDias('2027-01-01', '2026-01-01')).toBe(365);
  });
  it('formatea DD/MM/AAAA y soles', () => {
    expect(formatearFecha('2026-03-05')).toBe('05/03/2026');
    expect(soles(1234.5)).toContain('1,234.50');
    expect(soles(1234.5)).toContain('S/');
  });
});

describe('Clasificación de lotes', () => {
  const hoy = '2026-03-01';
  const mk = (dias: number, q = 10) => ({ cantidadDisponible: q, fechaVencimiento: addDias(hoy, dias) });
  it('respeta los límites 30/31, 16/15, 8/7, 1/0 y vencido', () => {
    expect(clasificarLote(mk(31), hoy)).toBe('disponible');
    expect(clasificarLote(mk(30), hoy)).toBe('preventivo');
    expect(clasificarLote(mk(16), hoy)).toBe('preventivo');
    expect(clasificarLote(mk(15), hoy)).toBe('advertencia');
    expect(clasificarLote(mk(8), hoy)).toBe('advertencia');
    expect(clasificarLote(mk(7), hoy)).toBe('critico');
    expect(clasificarLote(mk(1), hoy)).toBe('critico');
    expect(clasificarLote(mk(0), hoy)).toBe('vence_hoy');
    expect(clasificarLote(mk(-1), hoy)).toBe('vencido');
  });
  it('un lote sin unidades está agotado aunque esté vencido', () => {
    expect(clasificarLote(mk(-5, 0), hoy)).toBe('agotado');
    expect(clasificarLote(mk(20, 0), hoy)).toBe('agotado');
  });
  it('acepta umbrales personalizados y los valida', () => {
    expect(clasificarLote(mk(20), hoy, { preventivo: 60, advertencia: 25, critico: 10 })).toBe('advertencia');
    expect(validarUmbrales({ preventivo: 30, advertencia: 15, critico: 7 })).toBeNull();
    expect(validarUmbrales({ preventivo: 10, advertencia: 15, critico: 7 })).not.toBeNull();
    expect(validarUmbrales({ preventivo: 30, advertencia: 15, critico: 0 })).not.toBeNull();
  });
});
