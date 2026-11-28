/** Modelos de datos de MermaControl. Fechas como texto ISO "AAAA-MM-DD"; la interfaz las muestra como DD/MM/AAAA. */
export type ISODate = string;

export type EstadoLote = 'disponible' | 'preventivo' | 'advertencia' | 'critico' | 'vence_hoy' | 'vencido' | 'agotado';
export type NivelRiesgo = 'bajo' | 'moderado' | 'alto' | 'critico';
export type MotivoMerma = 'vencimiento' | 'dano_fisico' | 'rotura' | 'manipulacion' | 'otros';
export type TipoMovimiento =
  | 'producto_creado' | 'producto_editado' | 'producto_eliminado'
  | 'lote_creado' | 'lote_editado' | 'entrada'
  | 'despacho_fefo' | 'despacho_manual' | 'ajuste' | 'merma'
  | 'configuracion' | 'simulacion' | 'sistema';

/** Días restantes que activan cada nivel de aviso de un lote. */
export interface Umbrales { preventivo: number; advertencia: number; critico: number }

export interface Categoria { id: string; nombre: string; umbrales?: Umbrales }
export interface Proveedor { id: string; nombre: string }

export interface Producto {
  id: string;
  sku: string;
  nombre: string;
  categoriaId: string;
  descripcion: string;
  unidad: string;
  proveedorId: string;
  costoUnitario: number;
  stockMinimo: number;
  almacenamiento: string;
  estado: 'activo' | 'inactivo';
  creadoEn: string;
}

/** Datos mínimos de un lote para ordenar y planificar despachos (los usa también el simulador). */
export interface LoteBase {
  id: string;
  codigo: string;
  productoId: string;
  fechaIngreso: ISODate;
  fechaVencimiento: ISODate;
  cantidadDisponible: number;
  bloqueado?: boolean;
}

/**
 * Lote completo. Invariante de balance (se verifica en pruebas y en la pantalla de inventario):
 *   cantidadInicial + ajusteNeto - cantidadDespachada - cantidadDescartada = cantidadDisponible
 */
export interface Lote extends LoteBase {
  proveedorId: string;
  fechaFabricacion?: ISODate;
  cantidadInicial: number;
  cantidadDespachada: number;
  cantidadDescartada: number;
  descartadaVencimiento: number;
  ajusteNeto: number;
  costoUnitario: number;
  ubicacion: string;
  creadoEn: string;
}

export interface Despacho {
  id: string;
  codigo: string;
  fecha: ISODate;
  productoId: string;
  tipo: 'fefo' | 'manual';
  cantidadSolicitada: number;
  cantidadDespachada: number;
  cumpleFEFO: boolean;
  observacion: string;
  creadoEn: string;
}

export interface DetalleDespacho {
  id: string;
  despachoId: string;
  loteId: string;
  cantidad: number;
  fechaVencimientoLote: ISODate;
}

/** Conteo físico ("inventarios"): compara existencia verificada vs. registrada. */
export interface ConteoFisico {
  id: string;
  loteId: string;
  fecha: ISODate;
  fisico: number;
  registrado: number;
  diferencia: number; // fisico - registrado (con signo, antes del valor absoluto)
  creadoEn: string;
}

export interface Merma {
  id: string;
  codigo: string;
  productoId: string;
  loteId: string;
  fecha: ISODate;
  cantidad: number;
  costoUnitario: number;
  perdida: number;
  motivo: MotivoMerma;
  observaciones: string;
  creadoEn: string;
}

export interface Movimiento {
  id: string;
  fecha: ISODate;
  hora: string;
  creadoEn: string;
  tipo: TipoMovimiento;
  productoId?: string;
  productoNombre?: string;
  loteId?: string;
  loteCodigo?: string;
  /** Variación de existencias con signo (entradas +, salidas y descartes −). 0 si no afecta stock. */
  cantidad: number;
  descripcion: string;
}

/** Estado de atención de una alerta (las alertas se calculan; aquí solo se guarda si fueron atendidas). */
export interface AlertaEstado { id: string; loteId: string; nivel: NivelRiesgo; atendidaEn: string; nota: string }

export interface ConfigApp {
  umbrales: Umbrales;
  ventanaVelocidadDias: number;
  minDespachosHistorial: number;
  fechaReferencia: ISODate | '';
  integrantes: string;
  asesor: string;
}

export interface ConfigRow { clave: string; valor: ConfigApp }
