import { describe, it, expect } from 'vitest';
import { CONFIG_SIM_DEFECTO } from '../simulation/config';
import { ejecutarSimulacion } from '../simulation/runner';
import { COLUMNAS_ANCHO, COLUMNAS_LARGO, csvAncho, csvLargo, diccionarioMarkdown, sintaxisSPS } from '../services/spss';
import { leerCSV } from '../utils/csv';

const r = ejecutarSimulacion(CONFIG_SIM_DEFECTO);
const REQUERIDAS = ['lote', 'id_emparejamiento', 'etapa', 'producto', 'categoria', 'fecha_ingreso', 'fecha_vencimiento', 'cantidad_inicial', 'stock_fisico', 'stock_registrado', 'unidades_despachadas', 'unidades_vencidas', 'costo_unitario', 'exactitud_pct', 'merma_pct', 'perdida_soles'];

describe('Exportación para SPSS', () => {
  const filas = leerCSV(csvLargo(r.registros));
  it('formato largo: 60 filas + encabezado, con las 16 columnas requeridas en orden', () => {
    expect(filas).toHaveLength(61);
    expect(filas[0].slice(0, 16)).toEqual(REQUERIDAS);
    expect(COLUMNAS_LARGO.slice(0, 16)).toEqual(REQUERIDAS);
    for (const f of filas) expect(f).toHaveLength(COLUMNAS_LARGO.length);
  });
  it('etapa codificada 1 = pretest, 2 = postest (30 y 30)', () => {
    const i = filas[0].indexOf('etapa');
    const e = filas.slice(1).map((f) => f[i]);
    expect(e.filter((x) => x === '1')).toHaveLength(30);
    expect(e.filter((x) => x === '2')).toHaveLength(30);
  });
  it('los números no llevan símbolos monetarios, %, ni separadores de miles', () => {
    const idx = ['cantidad_inicial', 'costo_unitario', 'exactitud_pct', 'merma_pct', 'perdida_soles', 'stock_fisico'].map((c) => filas[0].indexOf(c));
    for (const f of filas.slice(1)) for (const i of idx) {
      if (f[i] === '') continue;
      expect(/^-?\d+(\.\d+)?$/.test(f[i])).toBe(true);
    }
  });
  it('las fechas usan un único formato AAAA-MM-DD', () => {
    const i = filas[0].indexOf('fecha_vencimiento');
    for (const f of filas.slice(1)) expect(/^\d{4}-\d{2}-\d{2}$/.test(f[i])).toBe(true);
  });
  it('formato ancho: 30 filas emparejadas con sufijos _pre y _post', () => {
    const a = leerCSV(csvAncho(r.registros));
    expect(a).toHaveLength(31);
    expect(a[0]).toEqual(COLUMNAS_ANCHO);
    expect(a[0]).toContain('merma_pct_pre');
    expect(a[0]).toContain('merma_pct_post');
    const ip = a[0].indexOf('perdida_soles_pre'), iq = a[0].indexOf('perdida_soles_post');
    const suma = (k: number) => a.slice(1).reduce((s, f) => s + Number(f[k]), 0);
    expect(suma(ip)).toBeCloseTo(r.pretest.metricas.perdidaTotal, 2);
    expect(suma(iq)).toBeCloseTo(r.postest.metricas.perdidaTotal, 2);
  });
  it('la sintaxis SPS incluye descriptivos, Shapiro-Wilk (EXAMINE/NPPLOT), t relacionada y Wilcoxon', () => {
    const s = sintaxisSPS();
    expect(s).toContain('GET DATA');
    expect(s).toContain('MEANS TABLES');
    expect(s).toContain('NPPLOT');
    expect(s).toContain('T-TEST PAIRS');
    expect(s).toContain('WILCOXON');
    expect(s).toContain('VALUE LABELS etapa 1');
  });
  it('el diccionario describe todas las variables y declara datos sintéticos', () => {
    const d = diccionarioMarkdown();
    for (const c of REQUERIDAS) expect(d).toContain(`\`${c}\``);
    expect(d.toLowerCase()).toContain('sintético');
  });
  it('no se generan valores p ni pruebas inferenciales en el exportable de datos', () => {
    expect(csvLargo(r.registros).toLowerCase()).not.toContain('p_valor');
  });
});
