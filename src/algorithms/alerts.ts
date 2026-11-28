import type { EstadoLote, ISODate, LoteBase, NivelRiesgo, Umbrales } from '../models/types';
import { NIVELES } from '../models/constants';
import { addDias } from '../utils/dates';
import { clasificarLote, diasRestantes } from './status';
import { compararFEFO, esElegible } from './fefo';

/**
 * MOTOR DE ALERTAS (reglas transparentes, sin aprendizaje automático).
 *
 * Para cada producto se arma la cola FEFO de lotes elegibles y se estima, con un modelo de flujo determinista,
 * cuántas unidades de cada lote se venderían antes de vencer:
 *
 *   velocidad v      = unidades despachadas en los últimos N días completos / N          (N configurable)
 *   días de venta d' = días restantes + 1                                                (se vende hasta el día de vencimiento)
 *   vendidas_i       = min( disponible_i , max(0, v x d'_i - Σ_{j<i} vendidas_j) )       (demanda asignada EN ORDEN FEFO)
 *   en riesgo_i      = disponible_i - vendidas_i
 *   riesgo económico = en riesgo_i x costo unitario
 *
 * La demanda se reparte secuencialmente por prioridad: lo que vende un lote anterior ya no se vuelve a contar
 * para los siguientes, por lo que no hay estimaciones duplicadas.
 * Con historial insuficiente (menos de `minDespachos` despachos en la ventana) NO se predice: solo reglas de proximidad.
 *
 * Nivel de riesgo = máximo entre (a) proximidad al vencimiento y (b) riesgo predicho, con esta excepción:
 * si hay historial suficiente y se estima que se venderá casi todo el lote (menos del 15 % en riesgo), la alerta por
 * proximidad se atenúa a "bajo" (a "moderado" si vence hoy). Los lotes vencidos con stock siempre son críticos.
 */

export interface SalidaHistorica { productoId: string; fecha: ISODate; cantidad: number }
export type LoteAlertable = LoteBase & { costoUnitario: number };

export interface OpcionesAlertas {
  ventanaDias: number;
  minDespachos: number;
  umbralesDe: (productoId: string) => Umbrales;
  /** Lotes con discrepancia de inventario pendiente (para recomendar verificación física). */
  lotesConDiscrepancia?: Set<string>;
}

export interface Velocidad { unidadesVentana: number; despachosVentana: number; velocidadDiaria: number | null; suficiente: boolean }

/** Velocidad promedio diaria sobre los `ventana` días completos anteriores a `hoy` (hoy no se incluye). */
export function calcularVelocidad(salidas: SalidaHistorica[], productoId: string, hoy: ISODate, ventana: number, minDespachos: number): Velocidad {
  const desde = addDias(hoy, -ventana);
  const enVentana = salidas.filter((s) => s.productoId === productoId && s.fecha >= desde && s.fecha < hoy && s.cantidad > 0);
  const unidades = enVentana.reduce((t, s) => t + s.cantidad, 0);
  const suficiente = ventana > 0 && enVentana.length >= minDespachos;
  return { unidadesVentana: unidades, despachosVentana: enVentana.length, velocidadDiaria: suficiente ? unidades / ventana : null, suficiente };
}

export interface AlertaCalculada {
  loteId: string;
  codigo: string;
  productoId: string;
  nivel: NivelRiesgo;
  nivelNum: number;
  estado: EstadoLote;
  diasRestantes: number;
  disponible: number;
  costoUnitario: number;
  posicionCola: number | null;
  velocidadDiaria: number | null;
  historialSuficiente: boolean;
  unidadesVendidasEstimadas: number | null;
  unidadesEnRiesgo: number | null;
  riesgoEconomico: number | null;
  recomendaciones: string[];
  explicacion: string;
}

export const REC = {
  retirar: 'Retirar los productos vencidos de la disponibilidad comercial.',
  priorizar: 'Priorizar el despacho del lote (primero en la cola FEFO).',
  rotacion: 'Revisar la velocidad de rotación del producto.',
  promocion: 'Aplicar promociones comerciales para acelerar la salida.',
  abastecimiento: 'Reducir temporalmente el abastecimiento del producto.',
  verificar: 'Verificar físicamente las existencias del lote.',
} as const;

export function evaluarAlertas(lotes: LoteAlertable[], salidas: SalidaHistorica[], hoy: ISODate, op: OpcionesAlertas): AlertaCalculada[] {
  const porProducto = new Map<string, LoteAlertable[]>();
  for (const l of lotes) {
    if (l.cantidadDisponible <= 0) continue;
    const arr = porProducto.get(l.productoId) ?? [];
    arr.push(l);
    porProducto.set(l.productoId, arr);
  }
  const resultado: AlertaCalculada[] = [];

  for (const [productoId, ls] of porProducto) {
    const u = op.umbralesDe(productoId);
    const vel = calcularVelocidad(salidas, productoId, hoy, op.ventanaDias, op.minDespachos);
    const cola = ls.filter((l) => esElegible(l, hoy)).sort(compararFEFO);
    const stockProducto = cola.reduce((s, l) => s + l.cantidadDisponible, 0);

    // Estimación secuencial en orden FEFO (ver comentario de cabecera).
    const est = new Map<string, { vendidas: number | null; pos: number }>();
    let vendidoAcum = 0;
    cola.forEach((l, i) => {
      if (!vel.suficiente || vel.velocidadDiaria === null) { est.set(l.id, { vendidas: null, pos: i + 1 }); return; }
      const d = diasRestantes(l.fechaVencimiento, hoy);
      const capacidad = vel.velocidadDiaria * (d + 1) - vendidoAcum;
      const vendidas = Math.min(l.cantidadDisponible, Math.max(0, capacidad));
      vendidoAcum += vendidas;
      est.set(l.id, { vendidas, pos: i + 1 });
    });
    const riesgoProducto = vel.suficiente ? cola.reduce((s, l) => s + (l.cantidadDisponible - (est.get(l.id)?.vendidas ?? 0)), 0) : 0;

    for (const l of ls) {
      const d = diasRestantes(l.fechaVencimiento, hoy);
      const estado = clasificarLote(l, hoy, u);
      const e = est.get(l.id);
      const vencido = d < 0;
      const enCola = e !== undefined;
      let enRiesgo: number | null = null;
      let vendidas: number | null = null;
      if (vencido) { enRiesgo = l.cantidadDisponible; vendidas = 0; }
      else if (enCola && e.vendidas !== null) { vendidas = e.vendidas; enRiesgo = l.cantidadDisponible - e.vendidas; }
      const ratio = enRiesgo !== null && l.cantidadDisponible > 0 ? enRiesgo / l.cantidadDisponible : null;

      // Regla 1: proximidad al vencimiento.
      const base = estado === 'vencido' || estado === 'vence_hoy' ? 3 : estado === 'critico' ? 2 : estado === 'advertencia' ? 1 : 0;
      // Regla 2: predicción (solo con historial suficiente y para lotes dentro del umbral preventivo).
      let pred = 0;
      if (!vencido && ratio !== null) {
        if (ratio >= 0.75) pred = d <= u.critico ? 3 : d <= u.preventivo ? 2 : 1;
        else if (ratio >= 0.4) pred = d <= u.advertencia ? 2 : d <= u.preventivo ? 1 : 0;
        else if (ratio >= 0.15) pred = d <= u.preventivo ? 1 : 0;
      }
      let nivelNum = Math.max(base, pred);
      const atenuada = !vencido && ratio !== null && ratio < 0.15 && nivelNum > (d === 0 ? 1 : 0);
      if (atenuada) nivelNum = d === 0 ? 1 : 0;

      const recs: string[] = [];
      if (vencido) recs.push(REC.retirar);
      if (!vencido && e?.pos === 1 && nivelNum >= 1) recs.push(REC.priorizar);
      if (!vencido && ratio !== null && ratio >= 0.15) recs.push(REC.rotacion);
      if (!vencido && ratio !== null && ratio >= 0.4 && d <= u.advertencia) recs.push(REC.promocion);
      if (!vencido && vel.suficiente && stockProducto > 0 && riesgoProducto / stockProducto >= 0.3 && nivelNum >= 1) recs.push(REC.abastecimiento);
      if (op.lotesConDiscrepancia?.has(l.id) || (!vel.suficiente && !vencido && d <= u.critico)) recs.push(REC.verificar);

      const partes: string[] = [];
      if (vencido) partes.push(`El lote venció hace ${Math.abs(d)} día(s) y conserva ${l.cantidadDisponible} unidades.`);
      else partes.push(d === 0 ? `El lote vence hoy y tiene ${l.cantidadDisponible} unidades.` : `Faltan ${d} día(s) para el vencimiento y hay ${l.cantidadDisponible} unidades.`);
      if (!vencido) {
        if (vel.suficiente && vel.velocidadDiaria !== null && vendidas !== null && enRiesgo !== null) {
          partes.push(`La salida promedio del producto es ${vel.velocidadDiaria.toFixed(1)} u/día (últimos ${op.ventanaDias} días). Según la cola FEFO, ${e ? `este lote ocupa la posición ${e.pos} y ` : ''}se estima vender ${Math.round(vendidas)} unidades antes de vencer; ${Math.round(enRiesgo)} (${((ratio ?? 0) * 100).toFixed(0)} %) quedarían en riesgo.${atenuada ? ' Como la salida estimada cubre el lote, la alerta por proximidad se atenúa.' : ''}`);
        } else {
          partes.push(`Historial de salidas insuficiente (${vel.despachosVentana} despacho(s) en ${op.ventanaDias} días; se requieren ${op.minDespachos}): la predicción no es confiable y se usan solo las reglas de proximidad.`);
        }
      }
      resultado.push({
        loteId: l.id, codigo: l.codigo, productoId, nivel: NIVELES[nivelNum], nivelNum, estado, diasRestantes: d,
        disponible: l.cantidadDisponible, costoUnitario: l.costoUnitario, posicionCola: e?.pos ?? null,
        velocidadDiaria: vel.velocidadDiaria, historialSuficiente: vel.suficiente,
        unidadesVendidasEstimadas: vendidas, unidadesEnRiesgo: enRiesgo,
        riesgoEconomico: enRiesgo === null ? null : enRiesgo * l.costoUnitario,
        recomendaciones: recs, explicacion: partes.join(' '),
      });
    }
  }
  return resultado.sort((a, b) => b.nivelNum - a.nivelNum || (b.riesgoEconomico ?? 0) - (a.riesgoEconomico ?? 0) || a.diasRestantes - b.diasRestantes);
}
