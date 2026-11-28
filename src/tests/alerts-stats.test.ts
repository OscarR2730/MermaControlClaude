import { describe, it, expect } from 'vitest';
import { calcularVelocidad, evaluarAlertas, REC, type LoteAlertable, type SalidaHistorica } from '../algorithms/alerts';
import { cincoNumeros, desviacionMuestral, histograma, mediana, media, reduccionRelativa, resumir, variacionPorcentual } from '../statistics/descriptive';

const hoy = '2026-03-10';
const U = { preventivo: 30, advertencia: 15, critico: 7 };
const op = { ventanaDias: 7, minDespachos: 3, umbralesDe: () => U };
const L = (id: string, venc: string, q: number, ing = '2026-03-01'): LoteAlertable => ({ id, codigo: id, productoId: 'p', fechaIngreso: ing, fechaVencimiento: venc, cantidadDisponible: q, costoUnitario: 2 });
const salidas = (porDia: number, dias = 7): SalidaHistorica[] =>
  Array.from({ length: dias }, (_, i) => ({ productoId: 'p', fecha: `2026-03-0${3 + i}`, cantidad: porDia }));

describe('Motor de alertas', () => {
  it('sin historial: lo indica y usa solo proximidad (sin predicción)', () => {
    const a = evaluarAlertas([L('A', '2026-03-14', 100)], [], hoy, op)[0];
    expect(a.historialSuficiente).toBe(false);
    expect(a.unidadesEnRiesgo).toBeNull();
    expect(a.riesgoEconomico).toBeNull();
    expect(a.nivel).toBe('alto'); // crítico por días (4 días) => nivel alto
    expect(a.explicacion).toContain('insuficiente');
    expect(a.recomendaciones).toContain(REC.verificar);
  });
  it('velocidad = unidades de los últimos N días completos / N (hoy no cuenta)', () => {
    const v = calcularVelocidad([...salidas(10), { productoId: 'p', fecha: hoy, cantidad: 999 }], 'p', hoy, 7, 3);
    expect(v.velocidadDiaria).toBe(10);
    expect(v.suficiente).toBe(true);
  });
  it('no duplica la demanda entre lotes: se reparte en orden FEFO', () => {
    // v = 10 u/día. A vence en 4 días (5 días de venta = 50 u), B en 9 días (10 días = 100 u).
    const lotes = [L('A', '2026-03-14', 100), L('B', '2026-03-19', 100)];
    const r = evaluarAlertas(lotes, salidas(10), hoy, op);
    const a = r.find((x) => x.loteId === 'A')!, b = r.find((x) => x.loteId === 'B')!;
    expect(a.unidadesVendidasEstimadas).toBeCloseTo(50, 10);
    expect(a.unidadesEnRiesgo).toBeCloseTo(50, 10);
    expect(b.unidadesVendidasEstimadas).toBeCloseTo(50, 10); // 100 - 50 ya asignadas a A
    expect(b.unidadesVendidasEstimadas! + a.unidadesVendidasEstimadas!).toBeLessThanOrEqual(100.0001); // total = demanda de 10 días
    expect(a.posicionCola).toBe(1);
    expect(b.posicionCola).toBe(2);
  });
  it('riesgo económico = unidades en riesgo x costo unitario', () => {
    const a = evaluarAlertas([L('A', '2026-03-14', 100)], salidas(10), hoy, op)[0];
    expect(a.riesgoEconomico).toBeCloseTo((a.unidadesEnRiesgo as number) * 2, 10);
  });
  it('lote vencido con stock: crítico y recomienda retirarlo', () => {
    const a = evaluarAlertas([L('V', '2026-03-05', 20)], [], hoy, op)[0];
    expect(a.nivel).toBe('critico');
    expect(a.unidadesEnRiesgo).toBe(20);
    expect(a.recomendaciones).toContain(REC.retirar);
  });
  it('lote con demanda suficiente queda en riesgo bajo', () => {
    const a = evaluarAlertas([L('A', '2026-03-25', 50)], salidas(20), hoy, op)[0];
    expect(a.nivel).toBe('bajo');
    expect(a.unidadesEnRiesgo).toBe(0);
  });
  it('con historial suficiente y venta estimada total, la proximidad se atenúa; sin historial no', () => {
    const cerca = L('A', '2026-03-14', 30); // vence en 4 días; v=20 u/día cubre las 30 unidades
    const con = evaluarAlertas([cerca], salidas(20), hoy, op)[0];
    expect(con.nivel).toBe('bajo');
    expect(con.explicacion).toContain('atenúa');
    expect(evaluarAlertas([cerca], [], hoy, op)[0].nivel).toBe('alto');
  });
  it('ignora lotes agotados y no falla con listas vacías', () => {
    expect(evaluarAlertas([L('Z', '2026-03-20', 0)], [], hoy, op)).toHaveLength(0);
    expect(evaluarAlertas([], [], hoy, op)).toHaveLength(0);
  });
  it('es reproducible (mismos datos, mismo resultado)', () => {
    const lotes = [L('A', '2026-03-14', 100), L('B', '2026-03-19', 100)];
    expect(JSON.stringify(evaluarAlertas(lotes, salidas(10), hoy, op))).toBe(JSON.stringify(evaluarAlertas(lotes, salidas(10), hoy, op)));
  });
});

describe('Estadística descriptiva', () => {
  const x = [2, 4, 4, 4, 5, 5, 7, 9];
  it('media, mediana y desviación estándar MUESTRAL', () => {
    expect(media(x)).toBe(5);
    expect(mediana(x)).toBe(4.5);
    expect(desviacionMuestral(x)).toBeCloseTo(2.13809, 4); // divisor n-1
  });
  it('casos límite: vacío y un solo dato', () => {
    expect(media([])).toBeNull();
    expect(mediana([])).toBeNull();
    expect(desviacionMuestral([5])).toBeNull();
    expect(resumir([]).n).toBe(0);
  });
  it('resumen, cuartiles y atípicos', () => {
    const r = resumir(x);
    expect(r.minimo).toBe(2); expect(r.maximo).toBe(9); expect(r.suma).toBe(40); expect(r.n).toBe(8);
    const c = cincoNumeros([1, 2, 3, 4, 5, 100])!;
    expect(c.atipicos).toEqual([100]);
    expect(c.mediana).toBe(3.5);
  });
  it('histograma conserva el total de observaciones', () => {
    const h = histograma(x);
    expect(h.reduce((s, c) => s + c.conteo, 0)).toBe(8);
    expect(histograma([3, 3, 3])).toHaveLength(1);
  });
  it('reducción relativa y variación: no aplicable cuando la base es cero', () => {
    expect(reduccionRelativa(200, 150)).toBe(25);
    expect(reduccionRelativa(100, 120)).toBe(-20); // resultado desfavorable se muestra tal cual
    expect(reduccionRelativa(0, 0)).toBeNull();
    expect(variacionPorcentual(50, 75)).toBe(50);
    expect(variacionPorcentual(0, 5)).toBeNull();
  });
});
