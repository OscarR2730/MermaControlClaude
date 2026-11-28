import type { ISODate, Umbrales } from '../models/types';
import { UMBRALES_DEFECTO } from '../models/constants';
import { esFechaValida } from '../utils/dates';
import { CATALOGO_SIM } from './catalog';

/**
 * Configuración del simulador. Todos los parámetros son explícitos y se guardan junto a los resultados.
 * Los valores por defecto son SUPUESTOS DE MODELADO (no datos de una empresa real).
 */
export interface ConfigSimulacion {
  semilla: number;
  fechaInicio: ISODate;
  duracionDias: number;                 // 56 = 8 semanas
  numLotes: number;                     // 30 lotes de referencia
  cantidadMin: number;
  cantidadMax: number;
  productosIds: string[];               // tipos de producto (ids del catálogo)
  ventanaIngresoDias: number;           // los lotes ingresan durante los primeros N días
  frecuenciaAbastecimientoDias: number; // cada cuántos días llega una entrega de lotes
  factorVidaUtil: number;               // multiplica el rango de vida útil restante del catálogo
  factorCosto: number;                  // multiplica el rango de costos del catálogo
  factorDemanda: number;                // demanda media = factor x oferta / ventana de consumo
  variabilidadDemanda: number;          // coeficiente de variación del ruido diario
  frecuenciaDespachoDias: number;       // 1 = despachos diarios
  frecuenciaConteoPretest: number;      // días entre conteos físicos (0 = nunca)
  frecuenciaConteoPostest: number;
  probErrorRegistroPretest: number;     // prob. de error por transacción en registro manual
  probErrorRegistroPostest: number;     // prob. de error por transacción en registro digital
  magnitudErrorMaxPct: number;          // error máx. como fracción de la cantidad de la transacción
  umbrales: Umbrales;
  ventanaVelocidadDias: number;
  minDespachosHistorial: number;
  promocionesActivas: boolean;          // supuesto adicional: acciones comerciales derivadas de alertas (solo postest)
  upliftPromocion: number;              // aumento de demanda por promoción (fracción)
  descuentoPromocion: number;           // descuento sobre el costo de las unidades vendidas por promoción (fracción)
}

export const CONFIG_SIM_DEFECTO: ConfigSimulacion = {
  semilla: 2026,
  fechaInicio: '2026-03-02',
  duracionDias: 56,
  numLotes: 30,
  cantidadMin: 100,
  cantidadMax: 400,
  productosIds: CATALOGO_SIM.map((p) => p.id),
  ventanaIngresoDias: 28,
  frecuenciaAbastecimientoDias: 7,
  factorVidaUtil: 1,
  factorCosto: 1,
  factorDemanda: 1,
  variabilidadDemanda: 0.25,
  frecuenciaDespachoDias: 1,
  frecuenciaConteoPretest: 28,
  frecuenciaConteoPostest: 7,
  probErrorRegistroPretest: 0.1,
  probErrorRegistroPostest: 0.02,
  magnitudErrorMaxPct: 0.1,
  umbrales: { ...UMBRALES_DEFECTO },
  ventanaVelocidadDias: 7,
  minDespachosHistorial: 3,
  promocionesActivas: false,
  upliftPromocion: 0.25,
  descuentoPromocion: 0.2,
};

/** Devuelve la lista de errores de configuración (vacía si es válida). */
export function validarConfigSimulacion(c: ConfigSimulacion): string[] {
  const e: string[] = [];
  const ent = (v: number, min: number, max: number, nombre: string) => {
    if (!Number.isInteger(v) || v < min || v > max) e.push(`${nombre} debe ser un entero entre ${min} y ${max}.`);
  };
  const frac = (v: number, nombre: string) => { if (!Number.isFinite(v) || v < 0 || v > 1) e.push(`${nombre} debe estar entre 0 y 1.`); };
  if (!Number.isInteger(c.semilla)) e.push('La semilla debe ser un número entero.');
  if (!esFechaValida(c.fechaInicio)) e.push('La fecha inicial no es válida.');
  ent(c.duracionDias, 7, 365, 'La duración (días)');
  ent(c.numLotes, 1, 500, 'La cantidad de lotes');
  ent(c.cantidadMin, 1, 1_000_000, 'La cantidad mínima por lote');
  ent(c.cantidadMax, 1, 1_000_000, 'La cantidad máxima por lote');
  if (c.cantidadMin > c.cantidadMax) e.push('La cantidad mínima no puede superar la máxima.');
  const validos = c.productosIds.filter((id) => CATALOGO_SIM.some((p) => p.id === id));
  if (validos.length === 0) e.push('Seleccione al menos un tipo de producto.');
  ent(c.ventanaIngresoDias, 1, c.duracionDias, 'La ventana de ingreso');
  ent(c.frecuenciaAbastecimientoDias, 1, 365, 'La frecuencia de abastecimiento');
  ent(c.frecuenciaDespachoDias, 1, 30, 'La frecuencia de despachos');
  ent(c.frecuenciaConteoPretest, 0, 365, 'La frecuencia de conteos (pretest)');
  ent(c.frecuenciaConteoPostest, 0, 365, 'La frecuencia de conteos (postest)');
  ent(c.ventanaVelocidadDias, 1, 60, 'La ventana de velocidad');
  ent(c.minDespachosHistorial, 1, 60, 'El mínimo de despachos de historial');
  frac(c.probErrorRegistroPretest, 'La probabilidad de error (pretest)');
  frac(c.probErrorRegistroPostest, 'La probabilidad de error (postest)');
  frac(c.magnitudErrorMaxPct, 'La magnitud máxima del error');
  frac(c.upliftPromocion, 'El aumento de demanda por promoción');
  frac(c.descuentoPromocion, 'El descuento de promoción');
  if (!(c.factorDemanda > 0) || !(c.factorVidaUtil > 0) || !(c.factorCosto > 0)) e.push('Los factores de demanda, vida útil y costo deben ser mayores que cero.');
  if (!(c.variabilidadDemanda >= 0)) e.push('La variabilidad de la demanda no puede ser negativa.');
  const u = c.umbrales;
  if (!(u.critico >= 1 && u.critico < u.advertencia && u.advertencia < u.preventivo)) e.push('Los umbrales deben cumplir: crítico < advertencia < preventivo.');
  return e;
}
