/** Catálogo de tipos de producto para el simulador (datos sintéticos). Vida útil = días restantes al ingresar el lote. */
export interface TipoProductoSim {
  id: string; nombre: string; categoria: string; unidad: string;
  costoMin: number; costoMax: number; vidaMin: number; vidaMax: number;
}

export const CATALOGO_SIM: TipoProductoSim[] = [
  { id: 'leche', nombre: 'Leche UHT 1 L', categoria: 'Productos lácteos', unidad: 'unidad', costoMin: 3.2, costoMax: 4.2, vidaMin: 12, vidaMax: 30 },
  { id: 'yogur', nombre: 'Yogur bebible 1 L', categoria: 'Productos lácteos', unidad: 'unidad', costoMin: 4.5, costoMax: 6.5, vidaMin: 10, vidaMax: 28 },
  { id: 'queso', nombre: 'Queso fresco', categoria: 'Productos lácteos', unidad: 'kg', costoMin: 16, costoMax: 22, vidaMin: 12, vidaMax: 35 },
  { id: 'jamon', nombre: 'Jamón inglés', categoria: 'Carnes y embutidos', unidad: 'kg', costoMin: 17, costoMax: 24, vidaMin: 14, vidaMax: 35 },
  { id: 'pollo', nombre: 'Pollo congelado entero', categoria: 'Productos congelados', unidad: 'kg', costoMin: 8.5, costoMax: 11.5, vidaMin: 20, vidaMax: 60 },
  { id: 'manzana', nombre: 'Manzana Delicia', categoria: 'Frutas y verduras', unidad: 'kg', costoMin: 3.5, costoMax: 5.2, vidaMin: 10, vidaMax: 30 },
  { id: 'fresa', nombre: 'Fresa fresca', categoria: 'Frutas y verduras', unidad: 'kg', costoMin: 6, costoMax: 9, vidaMin: 5, vidaMax: 12 },
  { id: 'pan', nombre: 'Pan de molde blanco', categoria: 'Panadería', unidad: 'unidad', costoMin: 4.2, costoMax: 5.5, vidaMin: 5, vidaMax: 12 },
  { id: 'jugo', nombre: 'Jugo de naranja 1 L', categoria: 'Bebidas', unidad: 'unidad', costoMin: 4.8, costoMax: 6.2, vidaMin: 15, vidaMax: 40 },
  { id: 'verdura', nombre: 'Verduras mixtas', categoria: 'Frutas y verduras', unidad: 'kg', costoMin: 2.5, costoMax: 4, vidaMin: 6, vidaMax: 15 },
];
