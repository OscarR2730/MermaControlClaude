import type { ISODate, LoteBase } from '../models/types';
import { addDias, diffDias } from '../utils/dates';
import { rand01 } from '../utils/rng';
import { evaluarAlertas, type SalidaHistorica } from '../algorithms/alerts';
import { evaluarCumplimientoFEFO, planificarDespacho } from '../algorithms/fefo';
import { exactitudConteo } from '../algorithms/inventory';
import type { ConfigSimulacion } from './config';
import type { LoteReferencia, ReferenciaSim } from './generator';

export type Escenario = 'pretest' | 'postest';
export type TipoEventoSim = 'entrada' | 'despacho' | 'vencimiento' | 'alerta' | 'conteo' | 'ajuste' | 'demanda_no_atendida' | 'promocion';

export interface EventoSim {
  escenario: Escenario; dia: number; fecha: ISODate; tipo: TipoEventoSim;
  productoId: string; loteCodigo: string; cantidad: number; valor: number; descripcion: string;
}

export interface EstadoLoteSim {
  ref: LoteReferencia; id: string; codigo: string; ingresado: boolean;
  fisico: number; registrado: number; despachadas: number; vencidas: number; ajustes: number;
  /** Última fotografía de cierre diario con existencia física > 0 (base del cálculo de exactitud). */
  corte: { dia: number; fecha: ISODate; fisico: number; registrado: number } | null;
}

export interface OperacionSim { dia: number; productoId: string; solicitada: number; atendida: number; cumpleFEFO: boolean }
export interface PuntoSerie { dia: number; fecha: ISODate; vencidasAcum: number; perdidaAcum: number; despachadasAcum: number }

/** Orden fijo de procesamiento de cada día simulado (idéntico en ambos escenarios). */
export const ORDEN_EVENTOS_DIARIOS = [
  '1. Recepciones: ingresan los lotes programados para el día.',
  '2. Vencimientos: se descartan las existencias físicas de lotes con fecha de vencimiento anterior a hoy.',
  '3. Alertas: solo en el escenario postest, se evalúan con el stock registrado y el historial de salidas.',
  '4. Despachos: se atiende la demanda acumulada (FIFO en pretest, FEFO en postest); lo no atendido se pierde.',
  '5. Conteos físicos: si corresponde por frecuencia, el registro se corrige al valor físico (ajuste).',
  '6. Cierre del día: se guardan los acumulados para las series temporales.',
];

/**
 * Modelo de errores de registro. La tirada depende solo de (semilla, día, lote, tipo de transacción), de modo que
 * ambos escenarios usan los mismos números aleatorios; solo cambia la probabilidad de error de cada mecanismo
 * de registro (manual vs. digital), que es un parámetro explícito de la configuración.
 */
export function deltaError(cfg: ConfigSimulacion, esc: Escenario, dia: number, idLote: number, tipo: string, cantidad: number): number {
  const p = esc === 'pretest' ? cfg.probErrorRegistroPretest : cfg.probErrorRegistroPostest;
  if (rand01(cfg.semilla, 'err', dia, idLote, tipo) >= p) return 0;
  const mag = rand01(cfg.semilla, 'mag', dia, idLote, tipo);
  const signo = rand01(cfg.semilla, 'sig', dia, idLote, tipo) < 0.5 ? -1 : 1;
  return signo * Math.max(1, Math.round(mag * cfg.magnitudErrorMaxPct * cantidad));
}

export class EscenarioSim {
  readonly lotes: EstadoLoteSim[];
  readonly eventos: EventoSim[] = [];
  readonly operaciones: OperacionSim[] = [];
  readonly salidas: SalidaHistorica[] = [];
  readonly serie: PuntoSerie[] = [];
  dia = 0;
  demandaTotal = 0;
  demandaAtendida = 0;
  alertasGeneradas = 0;
  unidadesPromocion = 0;
  costoPromocion = 0;
  private nivelPrevio = new Map<string, number>();
  private ultimoDespachoDia = -1;
  private promoHoy = new Set<string>();
  private vencidasAcum = 0;
  private perdidaAcum = 0;
  private despachadasAcum = 0;

  constructor(readonly escenario: Escenario, readonly cfg: ConfigSimulacion, readonly ref: ReferenciaSim) {
    const sufijo = escenario === 'pretest' ? 'PRE' : 'POS';
    this.lotes = ref.lotes.map((r) => ({
      ref: r, id: `${escenario}-${r.idEmparejamiento}`, codigo: `LOT-${sufijo}-${String(r.idEmparejamiento).padStart(3, '0')}`,
      ingresado: false, fisico: 0, registrado: 0, despachadas: 0, vencidas: 0, ajustes: 0, corte: null,
    }));
  }

  get terminado(): boolean { return this.dia >= this.cfg.duracionDias; }
  get fechaActual(): ISODate { return addDias(this.cfg.fechaInicio, Math.min(this.dia, this.cfg.duracionDias - 1)); }

  private ev(dia: number, fecha: ISODate, tipo: TipoEventoSim, productoId: string, loteCodigo: string, cantidad: number, valor: number, descripcion: string) {
    this.eventos.push({ escenario: this.escenario, dia, fecha, tipo, productoId, loteCodigo, cantidad, valor, descripcion });
  }

  /** Vista de lotes con la existencia FÍSICA (el picking siempre depende de lo que realmente hay en el almacén). */
  private vistaFisica(): LoteBase[] {
    return this.lotes.filter((l) => l.ingresado).map((l) => ({
      id: l.id, codigo: l.codigo, productoId: l.ref.productoId, fechaIngreso: l.ref.fechaIngreso,
      fechaVencimiento: l.ref.fechaVencimiento, cantidadDisponible: l.fisico,
    }));
  }

  /** Avanza un día completo respetando ORDEN_EVENTOS_DIARIOS. */
  stepDia(): void {
    if (this.terminado) return;
    const dia = this.dia;
    const fecha = addDias(this.cfg.fechaInicio, dia);
    this.promoHoy.clear();

    // 1. Recepciones
    for (const l of this.lotes) {
      if (l.ingresado || l.ref.diaIngreso !== dia) continue;
      l.ingresado = true;
      l.fisico = l.ref.cantidadInicial;
      l.registrado = Math.max(0, l.fisico + deltaError(this.cfg, this.escenario, dia, l.ref.idEmparejamiento, 'in', l.fisico));
      this.ev(dia, fecha, 'entrada', l.ref.productoId, l.codigo, l.fisico, l.fisico * l.ref.costoUnitario, 'Ingreso del lote al almacén');
    }
    // 2. Vencimientos
    for (const l of this.lotes) {
      if (!l.ingresado || l.fisico <= 0 || diffDias(l.ref.fechaVencimiento, fecha) >= 0) continue;
      const q = l.fisico;
      l.vencidas += q;
      l.fisico = 0;
      l.registrado = Math.max(0, l.registrado - q + deltaError(this.cfg, this.escenario, dia, l.ref.idEmparejamiento, 'exp', q));
      this.vencidasAcum += q;
      this.perdidaAcum += q * l.ref.costoUnitario;
      this.ev(dia, fecha, 'vencimiento', l.ref.productoId, l.codigo, q, q * l.ref.costoUnitario, 'Descarte por vencimiento');
    }
    // 3. Alertas (solo postest)
    if (this.escenario === 'postest') this.generarAlertas(dia, fecha);
    // 4. Despachos
    this.despachar(dia, fecha);
    // 5. Conteos físicos
    this.contar(dia, fecha);
    // 6. Cierre
    for (const l of this.lotes) if (l.ingresado && l.fisico > 0) l.corte = { dia, fecha, fisico: l.fisico, registrado: l.registrado };
    this.serie.push({ dia, fecha, vencidasAcum: this.vencidasAcum, perdidaAcum: this.perdidaAcum, despachadasAcum: this.despachadasAcum });
    this.dia++;
  }

  private generarAlertas(dia: number, fecha: ISODate): void {
    const vista = this.lotes.filter((l) => l.ingresado && l.registrado > 0).map((l) => ({
      id: l.id, codigo: l.codigo, productoId: l.ref.productoId, fechaIngreso: l.ref.fechaIngreso,
      fechaVencimiento: l.ref.fechaVencimiento, cantidadDisponible: l.registrado, costoUnitario: l.ref.costoUnitario,
    }));
    const alertas = evaluarAlertas(vista, this.salidas, fecha, {
      ventanaDias: this.cfg.ventanaVelocidadDias, minDespachos: this.cfg.minDespachosHistorial, umbralesDe: () => this.cfg.umbrales,
    });
    for (const a of alertas) {
      const previo = this.nivelPrevio.get(a.loteId) ?? 0;
      if (a.nivelNum >= 1 && a.nivelNum > previo) {
        this.alertasGeneradas++;
        this.nivelPrevio.set(a.loteId, a.nivelNum);
        this.ev(dia, fecha, 'alerta', a.productoId, a.codigo, a.disponible, a.riesgoEconomico ?? 0, `Alerta de riesgo ${a.nivel}: ${a.explicacion}`);
      }
      if (this.cfg.promocionesActivas && a.nivelNum >= 2 && !(a.estado === 'vencido')) this.promoHoy.add(a.productoId);
    }
  }

  private despachar(dia: number, fecha: ISODate): void {
    const frec = Math.max(1, this.cfg.frecuenciaDespachoDias);
    if (!(dia - this.ultimoDespachoDia >= frec || dia === this.cfg.duracionDias - 1)) return;
    const desde = this.ultimoDespachoDia + 1;
    const criterio = this.escenario === 'pretest' ? 'fifo' : 'fefo';
    for (const p of this.ref.productos) {
      const serie = this.ref.demanda[p.id] ?? [];
      let base = 0;
      for (let d = desde; d <= dia; d++) base += serie[d] ?? 0;
      const extra = this.promoHoy.has(p.id) ? Math.round(base * this.cfg.upliftPromocion) : 0;
      const solicitada = base + extra;
      if (solicitada <= 0) continue;
      this.demandaTotal += base;
      const vista = this.vistaFisica();
      const plan = planificarDespacho(vista, p.id, solicitada, fecha, criterio);
      const cumple = evaluarCumplimientoFEFO(plan.asignaciones, vista, p.id, fecha).cumple;
      for (const a of plan.asignaciones) {
        const l = this.lotes.find((x) => x.id === a.loteId)!;
        l.fisico -= a.cantidad;
        l.despachadas += a.cantidad;
        l.registrado = Math.max(0, l.registrado - a.cantidad + deltaError(this.cfg, this.escenario, dia, l.ref.idEmparejamiento, 'out', a.cantidad));
        this.despachadasAcum += a.cantidad;
        this.ev(dia, fecha, 'despacho', p.id, l.codigo, a.cantidad, a.cantidad * l.ref.costoUnitario, `Despacho ${criterio.toUpperCase()}`);
      }
      const atendidaBase = Math.min(base, plan.asignada);
      this.demandaAtendida += atendidaBase;
      if (extra > 0) {
        const extraAtendida = plan.asignada - atendidaBase;
        const costoMedio = plan.asignaciones.length ? this.lotes.find((x) => x.id === plan.asignaciones[0].loteId)!.ref.costoUnitario : 0;
        this.unidadesPromocion += extraAtendida;
        this.costoPromocion += extraAtendida * costoMedio * this.cfg.descuentoPromocion;
        this.ev(dia, fecha, 'promocion', p.id, '', extraAtendida, extraAtendida * costoMedio * this.cfg.descuentoPromocion, 'Promoción derivada de alerta (supuesto adicional)');
      }
      if (plan.asignada > 0) {
        this.operaciones.push({ dia, productoId: p.id, solicitada, atendida: plan.asignada, cumpleFEFO: cumple });
        this.salidas.push({ productoId: p.id, fecha, cantidad: plan.asignada });
      }
      if (plan.faltante > 0) this.ev(dia, fecha, 'demanda_no_atendida', p.id, '', plan.faltante, 0, 'Demanda no atendida por falta de stock elegible');
    }
    this.ultimoDespachoDia = dia;
  }

  private contar(dia: number, fecha: ISODate): void {
    const f = this.escenario === 'pretest' ? this.cfg.frecuenciaConteoPretest : this.cfg.frecuenciaConteoPostest;
    if (f <= 0 || dia === 0 || dia % f !== 0) return;
    for (const l of this.lotes) {
      if (!l.ingresado || (l.fisico === 0 && l.registrado === 0)) continue;
      const dif = l.fisico - l.registrado;
      this.ev(dia, fecha, 'conteo', l.ref.productoId, l.codigo, l.fisico, 0, `Conteo físico: registrado ${l.registrado}, físico ${l.fisico}`);
      if (dif !== 0) {
        l.registrado = l.fisico;
        l.ajustes += dif;
        this.ev(dia, fecha, 'ajuste', l.ref.productoId, l.codigo, dif, 0, 'Ajuste de inventario por conteo físico');
      }
    }
  }
}

/** Fila de evaluación de un lote en un escenario (equivale a un registro del archivo para SPSS). */
export interface RegistroEvaluacion {
  lote: string; idEmparejamiento: number; etapa: 1 | 2; producto: string; categoria: string;
  fechaIngreso: ISODate; fechaVencimiento: ISODate; cantidadInicial: number;
  /** Existencias en la fotografía de exactitud (último cierre diario con stock físico > 0). */
  stockFisico: number; stockRegistrado: number; fechaCorte: ISODate | '';
  unidadesDespachadas: number; unidadesVencidas: number; costoUnitario: number;
  exactitudPct: number | null; mermaPct: number; perdidaSoles: number;
  /** Existencia física real al final del periodo (para verificar el balance: inicial = final + despachadas + vencidas). */
  stockFinalFisico: number;
  casoFisicoCero: 'no' | 'concordante' | 'discrepante';
}

export function registrosDe(e: EscenarioSim): RegistroEvaluacion[] {
  return e.lotes.map((l) => {
    const prod = e.ref.productos.find((p) => p.id === l.ref.productoId)!;
    const sf = l.corte ? l.corte.fisico : 0;
    const sr = l.corte ? l.corte.registrado : l.registrado;
    const ex = exactitudConteo(sf, sr);
    return {
      lote: l.codigo, idEmparejamiento: l.ref.idEmparejamiento, etapa: e.escenario === 'pretest' ? 1 : 2,
      producto: prod.nombre, categoria: prod.categoria, fechaIngreso: l.ref.fechaIngreso, fechaVencimiento: l.ref.fechaVencimiento,
      cantidadInicial: l.ref.cantidadInicial, stockFisico: sf, stockRegistrado: sr, fechaCorte: l.corte ? l.corte.fecha : '', stockFinalFisico: l.fisico,
      unidadesDespachadas: l.despachadas, unidadesVencidas: l.vencidas, costoUnitario: l.ref.costoUnitario,
      exactitudPct: ex.pct, mermaPct: l.ref.cantidadInicial > 0 ? (l.vencidas / l.ref.cantidadInicial) * 100 : 0,
      perdidaSoles: l.vencidas * l.ref.costoUnitario,
      casoFisicoCero: ex.estado === 'valida' ? 'no' : ex.estado === 'fisico_cero_concordante' ? 'concordante' : 'discrepante',
    };
  });
}

