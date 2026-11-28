import type { ISODate, Lote, Producto } from '../models/types';
import { esFechaValida } from '../utils/dates';
import { diffDias } from '../utils/dates';

export type Errores = Record<string, string>;

export interface EntradaProducto {
  sku: string; nombre: string; categoriaId: string; unidad: string; proveedorId: string;
  costoUnitario: number; stockMinimo: number;
}

/** Validación de producto: campos obligatorios, números no negativos y SKU único (sin distinguir mayúsculas). */
export function validarProducto(p: EntradaProducto, existentes: Pick<Producto, 'id' | 'sku'>[], editandoId?: string): Errores {
  const e: Errores = {};
  if (!p.sku.trim()) e.sku = 'El código es obligatorio.';
  else if (existentes.some((x) => x.id !== editandoId && x.sku.trim().toLowerCase() === p.sku.trim().toLowerCase())) e.sku = 'Ya existe un producto con ese código.';
  if (!p.nombre.trim()) e.nombre = 'El nombre es obligatorio.';
  if (!p.categoriaId) e.categoriaId = 'Seleccione una categoría.';
  if (!p.unidad) e.unidad = 'Seleccione la unidad de medida.';
  if (!p.proveedorId) e.proveedorId = 'Seleccione un proveedor.';
  if (!Number.isFinite(p.costoUnitario) || p.costoUnitario < 0) e.costoUnitario = 'Ingrese un costo mayor o igual a cero.';
  if (!Number.isFinite(p.stockMinimo) || p.stockMinimo < 0) e.stockMinimo = 'Ingrese un stock mínimo mayor o igual a cero.';
  return e;
}

export interface EntradaLote {
  codigo: string; productoId: string; fechaIngreso: string; fechaFabricacion: string; fechaVencimiento: string;
  cantidadInicial: number; costoUnitario: number; ubicacion: string;
}

/** Validación de lote: fechas reales y coherentes, cantidad entera positiva, código único por producto. */
export function validarLote(l: EntradaLote, existentes: Pick<Lote, 'id' | 'codigo' | 'productoId'>[], editandoId?: string): Errores {
  const e: Errores = {};
  if (!l.productoId) e.productoId = 'Seleccione un producto.';
  if (!l.codigo.trim()) e.codigo = 'El código de lote es obligatorio.';
  else if (existentes.some((x) => x.id !== editandoId && x.productoId === l.productoId && x.codigo.trim().toLowerCase() === l.codigo.trim().toLowerCase())) e.codigo = 'Ya existe ese código de lote para el producto.';
  if (!esFechaValida(l.fechaIngreso)) e.fechaIngreso = 'Ingrese una fecha de ingreso válida.';
  if (!esFechaValida(l.fechaVencimiento)) e.fechaVencimiento = 'Ingrese una fecha de vencimiento válida.';
  if (l.fechaFabricacion && !esFechaValida(l.fechaFabricacion)) e.fechaFabricacion = 'La fecha de fabricación no es válida.';
  if (!e.fechaIngreso && !e.fechaVencimiento && diffDias(l.fechaVencimiento as ISODate, l.fechaIngreso as ISODate) < 0) {
    e.fechaVencimiento = 'El vencimiento no puede ser anterior al ingreso.';
  }
  if (l.fechaFabricacion && !e.fechaFabricacion && !e.fechaIngreso && diffDias(l.fechaFabricacion as ISODate, l.fechaIngreso as ISODate) > 0) {
    e.fechaFabricacion = 'La fabricación no puede ser posterior al ingreso.';
  }
  if (!Number.isInteger(l.cantidadInicial) || l.cantidadInicial <= 0) e.cantidadInicial = 'La cantidad debe ser un entero mayor que cero.';
  if (!Number.isFinite(l.costoUnitario) || l.costoUnitario < 0) e.costoUnitario = 'Ingrese un costo mayor o igual a cero.';
  return e;
}
