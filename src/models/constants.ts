import type { ConfigApp, EstadoLote, MotivoMerma, NivelRiesgo, Umbrales } from './types';

export const UMBRALES_DEFECTO: Umbrales = { preventivo: 30, advertencia: 15, critico: 7 };

export const CONFIG_DEFECTO: ConfigApp = {
  umbrales: UMBRALES_DEFECTO,
  ventanaVelocidadDias: 7,
  minDespachosHistorial: 3,
  fechaReferencia: '',
  integrantes: '',
  asesor: '',
};

export const CATEGORIAS_INICIALES = [
  'Productos lácteos', 'Carnes y embutidos', 'Frutas y verduras', 'Panadería',
  'Bebidas', 'Productos congelados', 'Alimentos procesados', 'Otros productos perecibles',
];

export const UNIDADES = ['unidad', 'kg', 'litro', 'caja', 'bolsa', 'paquete'];

export const ETIQUETA_ESTADO: Record<EstadoLote, string> = {
  disponible: 'Disponible', preventivo: 'Preventivo', advertencia: 'Advertencia', critico: 'Crítico',
  vence_hoy: 'Vence hoy', vencido: 'Vencido', agotado: 'Agotado',
};

/** Orden numérico de riesgo (mayor = más urgente). Se usa para ordenar y para los colores. */
export const RIESGO_ESTADO: Record<EstadoLote, number> = {
  agotado: 0, disponible: 1, preventivo: 2, advertencia: 3, critico: 4, vence_hoy: 5, vencido: 6,
};

export const NIVELES: NivelRiesgo[] = ['bajo', 'moderado', 'alto', 'critico'];
export const ETIQUETA_NIVEL: Record<NivelRiesgo, string> = { bajo: 'Bajo', moderado: 'Moderado', alto: 'Alto', critico: 'Crítico' };

export const ETIQUETA_MOTIVO: Record<MotivoMerma, string> = {
  vencimiento: 'Vencimiento', dano_fisico: 'Daño físico', rotura: 'Rotura', manipulacion: 'Manipulación inadecuada', otros: 'Otros',
};
