import { describe, it, expect } from 'vitest';
import { CONFIG_SIM_DEFECTO, validarConfigSimulacion } from '../simulation/config';
import { ejecutarSensibilidad, ejecutarSimulacion, MotorSimulacion } from '../simulation/runner';
import { generarReferencia } from '../simulation/generator';
import { compararEscenarios } from '../simulation/metrics';
import { deltaError } from '../simulation/engine';

const cfg = CONFIG_SIM_DEFECTO;

describe('Simulador: configuración y diseño', () => {
  it('por defecto: 56 días (8 semanas), 30 lotes -> 60 registros emparejados', () => {
    expect(cfg.duracionDias).toBe(56);
    expect(cfg.numLotes).toBe(30);
    const r = ejecutarSimulacion(cfg);
    expect(r.registros).toHaveLength(60);
    expect(r.registros.filter((x) => x.etapa === 1)).toHaveLength(30);
    expect(r.registros.filter((x) => x.etapa === 2)).toHaveLength(30);
    expect(r.pretest.serie).toHaveLength(56);
  });
  it('cada lote tiene su pareja con idéntica condición inicial en ambos escenarios', () => {
    const r = ejecutarSimulacion(cfg);
    for (let id = 1; id <= 30; id++) {
      const a = r.registros.find((x) => x.etapa === 1 && x.idEmparejamiento === id)!;
      const b = r.registros.find((x) => x.etapa === 2 && x.idEmparejamiento === id)!;
      expect(b).toBeDefined();
      expect([a.producto, a.fechaIngreso, a.fechaVencimiento, a.cantidadInicial, a.costoUnitario])
        .toEqual([b.producto, b.fechaIngreso, b.fechaVencimiento, b.cantidadInicial, b.costoUnitario]);
    }
  });
  it('rechaza configuraciones inválidas con mensajes comprensibles', () => {
    expect(validarConfigSimulacion(cfg)).toHaveLength(0);
    expect(validarConfigSimulacion({ ...cfg, duracionDias: 0 }).length).toBeGreaterThan(0);
    expect(validarConfigSimulacion({ ...cfg, productosIds: [] }).length).toBeGreaterThan(0);
    expect(validarConfigSimulacion({ ...cfg, cantidadMin: 500 }).length).toBeGreaterThan(0);
    expect(validarConfigSimulacion({ ...cfg, probErrorRegistroPretest: 2 }).length).toBeGreaterThan(0);
    expect(() => new MotorSimulacion({ ...cfg, numLotes: 0 })).toThrow();
  });
});

describe('Simulador: reproducibilidad', () => {
  it('misma configuración y semilla -> exactamente los mismos resultados', () => {
    const a = ejecutarSimulacion(cfg), b = ejecutarSimulacion(cfg);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('otra semilla -> otro conjunto de lotes/demanda', () => {
    const a = ejecutarSimulacion(cfg), b = ejecutarSimulacion({ ...cfg, semilla: cfg.semilla + 1 });
    expect(JSON.stringify(a.registros)).not.toBe(JSON.stringify(b.registros));
  });
  it('la referencia y la demanda no dependen de la política de gestión', () => {
    const r1 = generarReferencia(cfg), r2 = generarReferencia({ ...cfg, frecuenciaConteoPostest: 3, probErrorRegistroPostest: 0.5 });
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
  });
  it('avanzar día por día equivale a ejecutar todo de una vez', () => {
    const m = new MotorSimulacion(cfg);
    let pasos = 0;
    while (!m.terminado) { m.avanzarDia(); pasos++; }
    expect(pasos).toBe(56);
    expect(JSON.stringify(m.resultado())).toBe(JSON.stringify(ejecutarSimulacion(cfg)));
  });
  it('las tiradas de error son comunes a ambos escenarios', () => {
    // Con el mismo evento, un error del postest (p menor) implica error también en el pretest.
    for (let d = 0; d < 30; d++) {
      const post = deltaError(cfg, 'postest', d, 3, 'out', 50);
      const pre = deltaError(cfg, 'pretest', d, 3, 'out', 50);
      if (post !== 0) expect(pre).toBe(post);
    }
  });
});

describe('Simulador: integridad', () => {
  const r = ejecutarSimulacion(cfg);
  it('conserva el balance físico: inicial = final + despachado + vencido, en cada lote', () => {
    for (const x of r.registros) expect(x.cantidadInicial).toBe(x.stockFinalFisico + x.unidadesDespachadas + x.unidadesVencidas);
  });
  it('nunca hay existencias negativas', () => {
    for (const x of r.registros) {
      expect(x.stockFisico).toBeGreaterThanOrEqual(0);
      expect(x.stockRegistrado).toBeGreaterThanOrEqual(0);
      expect(x.stockFinalFisico).toBeGreaterThanOrEqual(0);
    }
  });
  it('nunca se despacha un lote vencido: los despachos ocurren hasta la fecha de vencimiento', () => {
    for (const esc of [r.pretest, r.postest]) {
      const venc = new Map(esc.registros.map((x) => [x.lote, x.fechaVencimiento]));
      for (const e of esc.eventos.filter((v) => v.tipo === 'despacho')) expect(e.fecha <= (venc.get(e.loteCodigo) as string)).toBe(true);
    }
  });
  it('mismas demandas en ambos escenarios; el postest cumple 100 % FEFO por construcción y el pretest no tiene alertas', () => {
    expect(r.pretest.metricas.demandaTotal).toBe(r.postest.metricas.demandaTotal);
    expect(r.postest.metricas.cumplimientoFEFOPct).toBe(100);
    expect(r.pretest.metricas.alertasGeneradas).toBe(0);
    expect(r.postest.metricas.alertasGeneradas).toBeGreaterThan(0);
  });
  it('distingue el % promedio por lote de la tasa global y calcula pérdidas = vencidas x costo', () => {
    const m = r.pretest.metricas;
    expect(m.mermaPromedioPorLotePct).not.toBeNull();
    expect(m.tasaGlobalMermaPct).not.toBeNull();
    const perdida = r.pretest.registros.reduce((s, x) => s + x.unidadesVencidas * x.costoUnitario, 0);
    expect(m.perdidaTotal).toBeCloseTo(perdida, 8);
    expect(m.tasaGlobalMermaPct).toBeCloseTo((m.unidadesVencidas / m.cantidadInicial) * 100, 8);
  });
  it('sin promociones activas no hay efectos comerciales atribuidos a las alertas', () => {
    expect(r.postest.metricas.unidadesPromocion).toBe(0);
    expect(r.postest.metricas.costoPromocion).toBe(0);
  });
  it('si el escenario no tiene errores de registro ni difiere la política, ambos resultados coinciden (control)', () => {
    // Con un solo lote por producto no puede haber diferencia FIFO vs FEFO; con errores en 0 la exactitud es 100 % en ambos.
    const c = { ...cfg, numLotes: 10, probErrorRegistroPretest: 0, probErrorRegistroPostest: 0 };
    const x = ejecutarSimulacion(c);
    expect(x.pretest.metricas.unidadesVencidas).toBe(x.postest.metricas.unidadesVencidas);
    expect(x.pretest.metricas.exactitudMediaPct).toBe(100);
    expect(x.postest.metricas.exactitudMediaPct).toBe(100);
  });
});

describe('Simulador: comparación', () => {
  it('reducciones relativas: no aplicable cuando el pretest es cero y se muestran los valores desfavorables', () => {
    const base = ejecutarSimulacion(cfg).pretest.metricas;
    const cero = { ...base, unidadesVencidas: 0, perdidaTotal: 0 };
    const c = compararEscenarios(cero, { ...cero });
    expect(c.reduccionMermaFisicaPct).toBeNull();
    expect(c.reduccionPerdidaPct).toBeNull();
    const peor = compararEscenarios({ ...base, perdidaTotal: 100, unidadesVencidas: 10 }, { ...base, perdidaTotal: 150, unidadesVencidas: 15 });
    expect(peor.reduccionPerdidaPct).toBe(-50);
    expect(peor.diferenciaMonetaria).toBe(-50);
  });
  it('la sensibilidad por semillas devuelve una fila por semilla', () => {
    const f = ejecutarSensibilidad(cfg, [1, 2, 3]);
    expect(f.map((x) => x.semilla)).toEqual([1, 2, 3]);
  });
});
