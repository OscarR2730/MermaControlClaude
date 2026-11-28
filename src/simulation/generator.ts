import type { ISODate } from '../models/types';
import { addDias, aMs, diffDias } from '../utils/dates';
import { redondear } from '../utils/format';
import { createRng, randInt, randNormal, randUniform } from '../utils/rng';
import { CATALOGO_SIM } from './catalog';
import type { ConfigSimulacion } from './config';

export interface ProductoSim { id: string; nombre: string; categoria: string; unidad: string }

/** Lote del conjunto de referencia. Cada escenario recibe una copia idéntica de estas condiciones iniciales. */
export interface LoteReferencia {
  idEmparejamiento: number;
  productoId: string;
  diaIngreso: number;
  fechaIngreso: ISODate;
  fechaVencimiento: ISODate;
  cantidadInicial: number;
  costoUnitario: number;
}

export interface ReferenciaSim {
  productos: ProductoSim[];
  lotes: LoteReferencia[];
  /** Demanda diaria pre-generada por producto (compartida por ambos escenarios). */
  demanda: Record<string, number[]>;
}

/** Factor por día de la semana (lunes..domingo). Promedio = 1. */
const FACTOR_SEMANAL = [1, 1, 1, 1, 1.1, 1.2, 0.7];
const diaSemana = (f: ISODate) => (new Date(aMs(f)).getUTCDay() + 6) % 7;

/**
 * Genera, de forma reproducible a partir de la semilla, el conjunto de lotes de referencia y la demanda diaria.
 * Ninguna de estas variables depende de la política de gestión: se reproducen idénticas en pretest y postest.
 */
export function generarReferencia(cfg: ConfigSimulacion): ReferenciaSim {
  const tipos = cfg.productosIds.map((id) => CATALOGO_SIM.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => !!t);
  const productos: ProductoSim[] = tipos.map((t) => ({ id: t.id, nombre: t.nombre, categoria: t.categoria, unidad: t.unidad }));
  const P = tipos.length;
  const rng = createRng(cfg.semilla, 'referencia');
  // Cada producto recibe sus lotes de forma escalonada dentro de la ventana de ingreso (siempre hay un primer lote el día 0).
  const nPorProducto = tipos.map((_, p) => Math.ceil((cfg.numLotes - p) / P));

  const lotes: LoteReferencia[] = [];
  for (let i = 0; i < cfg.numLotes; i++) {
    const p = i % P;
    const ronda = Math.floor(i / P);
    const escalon = Math.floor((ronda * cfg.ventanaIngresoDias) / Math.max(1, nPorProducto[p]));
    const dia = Math.floor(escalon / cfg.frecuenciaAbastecimientoDias) * cfg.frecuenciaAbastecimientoDias;
    const t = tipos[p];
    const vida = Math.max(1, randInt(rng, Math.round(t.vidaMin * cfg.factorVidaUtil), Math.max(Math.round(t.vidaMin * cfg.factorVidaUtil), Math.round(t.vidaMax * cfg.factorVidaUtil))));
    const fechaIngreso = addDias(cfg.fechaInicio, dia);
    lotes.push({
      idEmparejamiento: i + 1,
      productoId: t.id,
      diaIngreso: dia,
      fechaIngreso,
      fechaVencimiento: addDias(fechaIngreso, vida),
      cantidadInicial: randInt(rng, cfg.cantidadMin, cfg.cantidadMax),
      costoUnitario: redondear(randUniform(rng, t.costoMin, t.costoMax) * cfg.factorCosto, 2),
    });
  }

  const demanda: Record<string, number[]> = {};
  for (const t of tipos) {
    const propios = lotes.filter((l) => l.productoId === t.id);
    const oferta = propios.reduce((s, l) => s + l.cantidadInicial, 0);
    // La demanda existe mientras el producto tiene lotes de referencia en el periodo:
    // desde su primer ingreso hasta su último vencimiento (acotado al fin de la simulación).
    const inicio = propios.length ? Math.min(...propios.map((l) => l.diaIngreso)) : 0;
    const fin = propios.length ? Math.min(cfg.duracionDias - 1, Math.max(...propios.map((l) => diffDias(l.fechaVencimiento, cfg.fechaInicio)))) : -1;
    const diasActivos = Math.max(1, fin - inicio + 1);
    const base = (cfg.factorDemanda * oferta) / diasActivos;
    const r = createRng(cfg.semilla, `demanda:${t.id}`);
    demanda[t.id] = Array.from({ length: cfg.duracionDias }, (_, d) => {
      const ruido = Math.max(0, 1 + cfg.variabilidadDemanda * randNormal(r)); // se consume siempre para mantener el flujo
      if (d < inicio || d > fin) return 0;
      return Math.round(base * FACTOR_SEMANAL[diaSemana(addDias(cfg.fechaInicio, d))] * ruido);
    });
  }
  return { productos, lotes, demanda };
}
