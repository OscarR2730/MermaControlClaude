import { describe, it, expect } from 'vitest';
import { generarDatosDemo } from '../database/demo';
import { verificarBalanceLote } from '../algorithms/inventory';
import { clasificarLote } from '../algorithms/status';

const hoy = '2026-06-15';
const d = generarDatosDemo(hoy);

describe('Datos de demostración (sintéticos)', () => {
  it('crea productos con códigos únicos y todas las categorías iniciales', () => {
    expect(new Set(d.productos.map((p) => p.sku)).size).toBe(d.productos.length);
    expect(d.categorias).toHaveLength(8);
  });
  it('conserva el balance de cada lote con sus movimientos y nunca hay stock negativo', () => {
    for (const l of d.lotes) {
      expect(l.cantidadDisponible).toBeGreaterThanOrEqual(0);
      expect(verificarBalanceLote(l, d.movimientos).ok).toBe(true);
    }
  });
  it('incluye lotes en todos los estados relevantes', () => {
    const e = new Set(d.lotes.map((l) => clasificarLote(l, hoy)));
    for (const s of ['disponible', 'preventivo', 'advertencia', 'critico', 'vencido', 'agotado']) expect(e.has(s as never)).toBe(true);
  });
  it('registra mermas por vencimiento y por otros motivos, y despachos FEFO y manuales', () => {
    expect(d.mermas.some((m) => m.motivo === 'vencimiento')).toBe(true);
    expect(d.mermas.some((m) => m.motivo !== 'vencimiento')).toBe(true);
    expect(d.despachos.some((x) => x.tipo === 'manual')).toBe(true);
    expect(d.despachos.some((x) => x.tipo === 'fefo')).toBe(true);
    expect(d.conteos.length).toBeGreaterThan(0);
  });
  it('los detalles de despacho suman lo despachado y las pérdidas = cantidad x costo', () => {
    for (const x of d.despachos) expect(d.detalles.filter((t) => t.despachoId === x.id).reduce((s, t) => s + t.cantidad, 0)).toBe(x.cantidadDespachada);
    for (const m of d.mermas) expect(m.perdida).toBeCloseTo(m.cantidad * m.costoUnitario, 8);
  });
});
