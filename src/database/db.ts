import Dexie, { type Table } from 'dexie';
import type {
  AlertaEstado, Categoria, ConfigRow, ConteoFisico, Despacho, DetalleDespacho, Lote, Merma, Movimiento, Producto, Proveedor,
} from '../models/types';
import type { ConfigSimulacion } from '../simulation/config';
import type { EventoSim, PuntoSerie, RegistroEvaluacion } from '../simulation/engine';
import type { Comparacion, MetricasEscenario } from '../simulation/metrics';

/** Resumen de una simulación guardada (los datos de simulación están separados del inventario operativo). */
export interface SimulacionGuardada {
  id: string; nombre: string; creadoEn: string; config: ConfigSimulacion;
  pre: MetricasEscenario; post: MetricasEscenario; comparacion: Comparacion; seriePre: PuntoSerie[]; seriePost: PuntoSerie[];
}
export interface EventoSimDB extends EventoSim { n?: number; simulacionId: string }
export interface RegistroDB extends RegistroEvaluacion { id: string; simulacionId: string }

/** Nombres de tablas del inventario operativo (se reemplazan al cargar la demo). */
export const TABLAS_OPERATIVAS = ['categorias', 'proveedores', 'productos', 'lotes', 'inventarios', 'despachos', 'detallesDespacho', 'alertas', 'mermas', 'movimientos'] as const;
export const TABLAS_SIMULACION = ['simulaciones', 'eventosSimulacion', 'resultadosExperimentales'] as const;
export const TODAS_LAS_TABLAS = [...TABLAS_OPERATIVAS, 'configuracion', ...TABLAS_SIMULACION] as const;

/**
 * Base de datos local (IndexedDB) del navegador. Estructura (ver docs/documentacion-tecnica.md):
 * categorias, proveedores, productos, lotes, inventarios (conteos físicos), despachos, detallesDespacho, alertas (atención),
 * mermas, movimientos, configuracion, simulaciones, eventosSimulacion, resultadosExperimentales.
 */
export class MermaDB extends Dexie {
  categorias!: Table<Categoria, string>;
  proveedores!: Table<Proveedor, string>;
  productos!: Table<Producto, string>;
  lotes!: Table<Lote, string>;
  inventarios!: Table<ConteoFisico, string>;
  despachos!: Table<Despacho, string>;
  detallesDespacho!: Table<DetalleDespacho, string>;
  alertas!: Table<AlertaEstado, string>;
  mermas!: Table<Merma, string>;
  movimientos!: Table<Movimiento, string>;
  configuracion!: Table<ConfigRow, string>;
  simulaciones!: Table<SimulacionGuardada, string>;
  eventosSimulacion!: Table<EventoSimDB, number>;
  resultadosExperimentales!: Table<RegistroDB, string>;

  constructor(nombre = 'MermaControlDB') {
    super(nombre);
    this.version(1).stores({
      categorias: 'id, &nombre',
      proveedores: 'id, &nombre',
      productos: 'id, &sku, categoriaId, proveedorId, estado',
      lotes: 'id, productoId, fechaVencimiento, ubicacion, &[productoId+codigo]',
      inventarios: 'id, loteId, fecha',
      despachos: 'id, productoId, fecha, tipo',
      detallesDespacho: 'id, despachoId, loteId',
      alertas: 'id, loteId',
      mermas: 'id, productoId, loteId, fecha, motivo',
      movimientos: 'id, fecha, tipo, productoId, loteId, creadoEn',
      configuracion: 'clave',
      simulaciones: 'id, creadoEn',
      eventosSimulacion: '++n, simulacionId, escenario',
      resultadosExperimentales: 'id, simulacionId, etapa',
    });
  }
}

export const db = new MermaDB();
