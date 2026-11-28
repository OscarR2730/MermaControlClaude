import { porcentajeCumplimiento } from '../algorithms/fefo';
import { resumirExactitud } from '../algorithms/inventory';
import { media, reduccionRelativa, suma } from '../statistics/descriptive';
import type { EscenarioSim, RegistroEvaluacion } from './engine';

export interface MetricasEscenario {
  lotesEvaluados: number;
  cantidadInicial: number;
  unidadesDespachadas: number;
  unidadesVencidas: number;
  /** Promedio de los % de merma de cada lote (cada lote pesa igual). */
  mermaPromedioPorLotePct: number | null;
  /** Σ vencidas / Σ cantidad inicial (los lotes grandes pesan más). Es un cálculo distinto del anterior. */
  tasaGlobalMermaPct: number | null;
  perdidaTotal: number;
  perdidaPromedioPorLote: number | null;
  exactitudMediaPct: number | null;
  exactitudGlobalPct: number | null;
  fisicoCeroConcordantes: number;
  fisicoCeroDiscrepantes: number;
  cumplimientoFEFOPct: number | null;
  operacionesDespacho: number;
  alertasGeneradas: number;
  satisfaccionDemandaPct: number | null;
  demandaTotal: number;
  demandaAtendida: number;
  unidadesPromocion: number;
  costoPromocion: number;
}

export function calcularMetricas(regs: RegistroEvaluacion[], e: EscenarioSim): MetricasEscenario {
  const ini = suma(regs.map((r) => r.cantidadInicial));
  const venc = suma(regs.map((r) => r.unidadesVencidas));
  const perdida = suma(regs.map((r) => r.perdidaSoles));
  const ex = resumirExactitud(regs.map((r) => ({ fisico: r.stockFisico, registrado: r.stockRegistrado })));
  return {
    lotesEvaluados: regs.length,
    cantidadInicial: ini,
    unidadesDespachadas: suma(regs.map((r) => r.unidadesDespachadas)),
    unidadesVencidas: venc,
    mermaPromedioPorLotePct: media(regs.map((r) => r.mermaPct)),
    tasaGlobalMermaPct: ini > 0 ? (venc / ini) * 100 : null,
    perdidaTotal: perdida,
    perdidaPromedioPorLote: regs.length ? perdida / regs.length : null,
    exactitudMediaPct: ex.mediaPct,
    exactitudGlobalPct: ex.globalPct,
    fisicoCeroConcordantes: ex.fisicoCeroConcordantes,
    fisicoCeroDiscrepantes: ex.fisicoCeroDiscrepantes,
    cumplimientoFEFOPct: porcentajeCumplimiento(e.operaciones),
    operacionesDespacho: e.operaciones.length,
    alertasGeneradas: e.alertasGeneradas,
    satisfaccionDemandaPct: e.demandaTotal > 0 ? (e.demandaAtendida / e.demandaTotal) * 100 : null,
    demandaTotal: e.demandaTotal,
    demandaAtendida: e.demandaAtendida,
    unidadesPromocion: e.unidadesPromocion,
    costoPromocion: e.costoPromocion,
  };
}

export interface Comparacion {
  /** postest - pretest, en puntos porcentuales (null si alguno no está definido). */
  exactitudDifPP: number | null;
  /** Reducción relativa de unidades vencidas (mermas físicas); null = no aplicable (pretest = 0). */
  reduccionMermaFisicaPct: number | null;
  reduccionPerdidaPct: number | null;
  reduccionTasaGlobalPct: number | null;
  /** pretest - postest en soles (positivo = el postest perdió menos). */
  diferenciaMonetaria: number;
}

/** Compara pretest y postest con los valores reales de la simulación (sin ajustes a favor de ningún escenario). */
export function compararEscenarios(pre: MetricasEscenario, post: MetricasEscenario): Comparacion {
  return {
    exactitudDifPP: pre.exactitudMediaPct !== null && post.exactitudMediaPct !== null ? post.exactitudMediaPct - pre.exactitudMediaPct : null,
    reduccionMermaFisicaPct: reduccionRelativa(pre.unidadesVencidas, post.unidadesVencidas),
    reduccionPerdidaPct: reduccionRelativa(pre.perdidaTotal, post.perdidaTotal),
    reduccionTasaGlobalPct: pre.tasaGlobalMermaPct !== null && post.tasaGlobalMermaPct !== null ? reduccionRelativa(pre.tasaGlobalMermaPct, post.tasaGlobalMermaPct) : null,
    diferenciaMonetaria: pre.perdidaTotal - post.perdidaTotal,
  };
}
