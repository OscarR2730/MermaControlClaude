import type { ISODate } from '../models/types';
import { desviacionMuestral, media } from '../statistics/descriptive';
import { CONFIG_SIM_DEFECTO, validarConfigSimulacion, type ConfigSimulacion } from './config';
import { EscenarioSim, registrosDe, type EventoSim, type PuntoSerie, type RegistroEvaluacion } from './engine';
import { generarReferencia, type ReferenciaSim } from './generator';
import { calcularMetricas, compararEscenarios, type Comparacion, type MetricasEscenario } from './metrics';
import { ErrorNegocio } from '../utils/errors';

export interface ResultadoEscenario {
  escenario: 'pretest' | 'postest';
  registros: RegistroEvaluacion[];
  metricas: MetricasEscenario;
  serie: PuntoSerie[];
  eventos: EventoSim[];
}

export interface ResultadoSimulacion {
  config: ConfigSimulacion;
  pretest: ResultadoEscenario;
  postest: ResultadoEscenario;
  comparacion: Comparacion;
  /** 60 registros: 30 pretest + 30 postest. */
  registros: RegistroEvaluacion[];
}

/**
 * Motor que avanza ambos escenarios en paralelo, día por día, sobre las mismas condiciones iniciales.
 * La interfaz lo usa para pausar, avanzar paso a paso o ejecutar todo el periodo.
 */
export class MotorSimulacion {
  readonly ref: ReferenciaSim;
  readonly pre: EscenarioSim;
  readonly post: EscenarioSim;

  constructor(readonly config: ConfigSimulacion) {
    const errores = validarConfigSimulacion(config);
    if (errores.length) throw new ErrorNegocio(errores[0]);
    this.ref = generarReferencia(config);
    this.pre = new EscenarioSim('pretest', config, this.ref);
    this.post = new EscenarioSim('postest', config, this.ref);
  }

  get dia(): number { return this.pre.dia; }
  get duracion(): number { return this.config.duracionDias; }
  get terminado(): boolean { return this.pre.terminado && this.post.terminado; }
  get fechaActual(): ISODate { return this.pre.fechaActual; }

  avanzarDia(): void { this.pre.stepDia(); this.post.stepDia(); }

  avanzarHasta(dias: number): void {
    for (let i = 0; i < dias && !this.terminado; i++) this.avanzarDia();
  }

  ejecutarCompleto(): ResultadoSimulacion {
    while (!this.terminado) this.avanzarDia();
    return this.resultado();
  }

  /** Resultado con el estado actual (solo debe usarse como resultado final si la simulación terminó). */
  resultado(): ResultadoSimulacion {
    const armar = (e: EscenarioSim): ResultadoEscenario => {
      const registros = registrosDe(e);
      return { escenario: e.escenario, registros, metricas: calcularMetricas(registros, e), serie: e.serie.slice(), eventos: e.eventos.slice() };
    };
    const pretest = armar(this.pre);
    const postest = armar(this.post);
    return {
      config: this.config, pretest, postest,
      comparacion: compararEscenarios(pretest.metricas, postest.metricas),
      registros: [...pretest.registros, ...postest.registros],
    };
  }
}

export function ejecutarSimulacion(config: ConfigSimulacion = CONFIG_SIM_DEFECTO): ResultadoSimulacion {
  return new MotorSimulacion(config).ejecutarCompleto();
}

export interface FilaSensibilidad {
  semilla: number;
  tasaGlobalPre: number | null; tasaGlobalPost: number | null;
  vencidasPre: number; vencidasPost: number;
  perdidaPre: number; perdidaPost: number;
  reduccionMermaFisicaPct: number | null; reduccionPerdidaPct: number | null;
  exactitudPre: number | null; exactitudPost: number | null;
  satisfaccionPre: number | null; satisfaccionPost: number | null;
}

/** Ejecuta la misma configuración con varias semillas (cada una genera lotes y demanda distintos). */
export function ejecutarSensibilidad(base: ConfigSimulacion, semillas: number[]): FilaSensibilidad[] {
  return semillas.map((semilla) => {
    const r = ejecutarSimulacion({ ...base, semilla });
    const a = r.pretest.metricas, b = r.postest.metricas;
    return {
      semilla, tasaGlobalPre: a.tasaGlobalMermaPct, tasaGlobalPost: b.tasaGlobalMermaPct,
      vencidasPre: a.unidadesVencidas, vencidasPost: b.unidadesVencidas, perdidaPre: a.perdidaTotal, perdidaPost: b.perdidaTotal,
      reduccionMermaFisicaPct: r.comparacion.reduccionMermaFisicaPct, reduccionPerdidaPct: r.comparacion.reduccionPerdidaPct,
      exactitudPre: a.exactitudMediaPct, exactitudPost: b.exactitudMediaPct,
      satisfaccionPre: a.satisfaccionDemandaPct, satisfaccionPost: b.satisfaccionDemandaPct,
    };
  });
}

/** Resumen descriptivo (media y desviación) de una columna numérica de la tabla de sensibilidad, ignorando valores no aplicables. */
export function resumenColumna(filas: FilaSensibilidad[], k: keyof FilaSensibilidad): { n: number; media: number | null; desviacion: number | null } {
  const v = filas.map((f) => f[k]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return { n: v.length, media: media(v), desviacion: desviacionMuestral(v) };
}
