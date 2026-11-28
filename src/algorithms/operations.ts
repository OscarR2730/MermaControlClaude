import type { Lote, Movimiento, TipoMovimiento, ISODate, Producto } from '../models/types';
import { ErrorNegocio } from '../utils/errors';
import { nuevoId } from '../utils/ids';
import { horaLocal } from '../utils/dates';
import { validarCantidadEntera } from './fefo';

/** Transiciones puras de estado de un lote. Nunca permiten cantidades negativas. */

export function descontarDeLote(l: Lote, cantidad: number): Lote {
  const e = validarCantidadEntera(cantidad);
  if (e) throw new ErrorNegocio(e);
  if (cantidad > l.cantidadDisponible) throw new ErrorNegocio(`El lote ${l.codigo} solo tiene ${l.cantidadDisponible} unidades disponibles.`);
  return { ...l, cantidadDisponible: l.cantidadDisponible - cantidad, cantidadDespachada: l.cantidadDespachada + cantidad };
}

export function descartarDeLote(l: Lote, cantidad: number, porVencimiento: boolean): Lote {
  const e = validarCantidadEntera(cantidad);
  if (e) throw new ErrorNegocio(e);
  if (cantidad > l.cantidadDisponible) throw new ErrorNegocio(`El lote ${l.codigo} solo tiene ${l.cantidadDisponible} unidades disponibles.`);
  return {
    ...l,
    cantidadDisponible: l.cantidadDisponible - cantidad,
    cantidadDescartada: l.cantidadDescartada + cantidad,
    descartadaVencimiento: l.descartadaVencimiento + (porVencimiento ? cantidad : 0),
  };
}

/** Ajuste por conteo físico: la existencia registrada pasa a ser la física; la diferencia queda en ajusteNeto. */
export function ajustarLote(l: Lote, fisico: number): { lote: Lote; diferencia: number } {
  if (!Number.isInteger(fisico) || fisico < 0) throw new ErrorNegocio('La existencia física debe ser un entero mayor o igual a cero.');
  const diferencia = fisico - l.cantidadDisponible;
  return { lote: { ...l, cantidadDisponible: fisico, ajusteNeto: l.ajusteNeto + diferencia }, diferencia };
}

export function nuevoMovimiento(p: {
  tipo: TipoMovimiento; fecha: ISODate; cantidad: number; descripcion: string; producto?: Pick<Producto, 'id' | 'nombre'>; lote?: Pick<Lote, 'id' | 'codigo'>; ahora?: Date;
}): Movimiento {
  const ahora = p.ahora ?? new Date();
  return {
    id: nuevoId('mov'), fecha: p.fecha, hora: horaLocal(ahora), creadoEn: ahora.toISOString(), tipo: p.tipo,
    productoId: p.producto?.id, productoNombre: p.producto?.nombre, loteId: p.lote?.id, loteCodigo: p.lote?.codigo,
    cantidad: p.cantidad, descripcion: p.descripcion,
  };
}
