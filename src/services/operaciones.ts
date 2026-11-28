import { db } from '../database/db';
import type {
  ConfigApp, ConteoFisico, Despacho, DetalleDespacho, ISODate, Lote, Merma, MotivoMerma, NivelRiesgo, Producto, TipoMovimiento,
} from '../models/types';
import { CONFIG_DEFECTO, ETIQUETA_MOTIVO } from '../models/constants';
import { ajustarLote, descartarDeLote, descontarDeLote, nuevoMovimiento } from '../algorithms/operations';
import { evaluarSeleccionManual, planificarDespacho, type Asignacion } from '../algorithms/fefo';
import { exigirMermaValida } from '../algorithms/waste';
import { validarUmbrales } from '../algorithms/status';
import { validarLote, validarProducto, type EntradaLote, type EntradaProducto } from '../algorithms/validation';
import { ErrorNegocio } from '../utils/errors';
import { nuevoId } from '../utils/ids';

/**
 * Servicios que modifican la base local. Cada operación valida con las funciones puras de /algorithms,
 * actualiza las tablas dentro de una transacción y registra el movimiento correspondiente.
 */

const primerError = (e: Record<string, string>) => Object.values(e)[0];

async function registrarMov(tipo: TipoMovimiento, fecha: ISODate, descripcion: string) {
  await db.movimientos.add(nuevoMovimiento({ tipo, fecha, cantidad: 0, descripcion }));
}

// ---------- Proveedores y categorías ----------
export async function asegurarProveedor(nombre: string): Promise<string> {
  const n = nombre.trim();
  if (!n) throw new ErrorNegocio('Ingrese el nombre del proveedor.');
  const ex = (await db.proveedores.toArray()).find((p) => p.nombre.toLowerCase() === n.toLowerCase());
  if (ex) return ex.id;
  const nuevo = { id: nuevoId('prv'), nombre: n };
  await db.proveedores.add(nuevo);
  return nuevo.id;
}

export async function crearCategoria(nombre: string, hoy: ISODate): Promise<void> {
  const n = nombre.trim();
  if (!n) throw new ErrorNegocio('Ingrese el nombre de la categoría.');
  if ((await db.categorias.toArray()).some((c) => c.nombre.toLowerCase() === n.toLowerCase())) throw new ErrorNegocio('Ya existe una categoría con ese nombre.');
  await db.categorias.add({ id: nuevoId('cat'), nombre: n });
  await registrarMov('configuracion', hoy, `Categoría creada: ${n}`);
}

export async function guardarUmbralesCategoria(id: string, umbrales: ConfigApp['umbrales'] | undefined, hoy: ISODate): Promise<void> {
  if (umbrales) { const e = validarUmbrales(umbrales); if (e) throw new ErrorNegocio(e); }
  const c = await db.categorias.get(id);
  if (!c) throw new ErrorNegocio('La categoría no existe.');
  await db.categorias.put({ ...c, umbrales });
  await registrarMov('configuracion', hoy, `Umbrales de alerta ${umbrales ? 'personalizados' : 'restablecidos'} para la categoría ${c.nombre}`);
}

export async function eliminarCategoria(id: string, hoy: ISODate): Promise<void> {
  if ((await db.productos.where('categoriaId').equals(id).count()) > 0) throw new ErrorNegocio('No se puede eliminar: hay productos en esta categoría.');
  const c = await db.categorias.get(id);
  await db.categorias.delete(id);
  await registrarMov('configuracion', hoy, `Categoría eliminada: ${c?.nombre ?? id}`);
}

// ---------- Productos ----------
export interface FormProducto extends Omit<EntradaProducto, 'proveedorId'> { descripcion: string; almacenamiento: string; estado: 'activo' | 'inactivo'; proveedorNombre: string }

export async function guardarProducto(f: FormProducto, hoy: ISODate, editandoId?: string): Promise<Producto> {
  const proveedorId = await asegurarProveedor(f.proveedorNombre);
  const existentes = await db.productos.toArray();
  const err = validarProducto({ ...f, proveedorId }, existentes, editandoId);
  if (Object.keys(err).length) throw new ErrorNegocio(primerError(err));
  const base = { sku: f.sku.trim(), nombre: f.nombre.trim(), categoriaId: f.categoriaId, descripcion: f.descripcion.trim(), unidad: f.unidad, proveedorId, costoUnitario: f.costoUnitario, stockMinimo: f.stockMinimo, almacenamiento: f.almacenamiento.trim(), estado: f.estado };
  if (editandoId) {
    const previo = await db.productos.get(editandoId);
    if (!previo) throw new ErrorNegocio('El producto ya no existe.');
    const p: Producto = { ...previo, ...base };
    await db.transaction('rw', [db.productos, db.movimientos], async () => {
      await db.productos.put(p);
      await db.movimientos.add(nuevoMovimiento({ tipo: 'producto_editado', fecha: hoy, cantidad: 0, descripcion: `Producto editado: ${p.sku} - ${p.nombre}`, producto: p }));
    });
    return p;
  }
  const p: Producto = { id: nuevoId('prd'), ...base, creadoEn: new Date().toISOString() };
  await db.transaction('rw', [db.productos, db.movimientos], async () => {
    await db.productos.add(p);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'producto_creado', fecha: hoy, cantidad: 0, descripcion: `Producto registrado: ${p.sku} - ${p.nombre}`, producto: p }));
  });
  return p;
}

/** Solo se elimina un producto sin historial; en otro caso se debe marcar como inactivo (integridad de registros históricos). */
export async function eliminarProducto(id: string, hoy: ISODate): Promise<void> {
  const [lotes, despachos, mermas] = await Promise.all([
    db.lotes.where('productoId').equals(id).count(), db.despachos.where('productoId').equals(id).count(), db.mermas.where('productoId').equals(id).count(),
  ]);
  if (lotes + despachos + mermas > 0) throw new ErrorNegocio('No se puede eliminar: el producto tiene lotes, despachos o mermas registrados. Márquelo como inactivo para conservar el historial.');
  const p = await db.productos.get(id);
  if (!p) return;
  await db.transaction('rw', [db.productos, db.movimientos], async () => {
    await db.productos.delete(id);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'producto_eliminado', fecha: hoy, cantidad: 0, descripcion: `Producto eliminado: ${p.sku} - ${p.nombre}`, producto: p }));
  });
}

// ---------- Lotes ----------
export interface FormLote extends EntradaLote { proveedorNombre: string }

export async function crearLote(f: FormLote, hoy: ISODate): Promise<Lote> {
  const prod = await db.productos.get(f.productoId);
  if (!prod) throw new ErrorNegocio('Seleccione un producto válido.');
  const existentes = await db.lotes.where('productoId').equals(f.productoId).toArray();
  const err = validarLote(f, existentes);
  if (Object.keys(err).length) throw new ErrorNegocio(primerError(err));
  const proveedorId = f.proveedorNombre.trim() ? await asegurarProveedor(f.proveedorNombre) : prod.proveedorId;
  const lote: Lote = {
    id: nuevoId('lot'), codigo: f.codigo.trim(), productoId: f.productoId, proveedorId, fechaIngreso: f.fechaIngreso,
    fechaFabricacion: f.fechaFabricacion || undefined, fechaVencimiento: f.fechaVencimiento, cantidadInicial: f.cantidadInicial,
    cantidadDisponible: f.cantidadInicial, cantidadDespachada: 0, cantidadDescartada: 0, descartadaVencimiento: 0, ajusteNeto: 0,
    costoUnitario: f.costoUnitario, ubicacion: f.ubicacion.trim(), creadoEn: new Date().toISOString(),
  };
  await db.transaction('rw', [db.lotes, db.movimientos], async () => {
    await db.lotes.add(lote);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'lote_creado', fecha: hoy, cantidad: 0, descripcion: `Registro del lote ${lote.codigo}`, producto: prod, lote }));
    await db.movimientos.add(nuevoMovimiento({ tipo: 'entrada', fecha: f.fechaIngreso, cantidad: lote.cantidadInicial, descripcion: `Ingreso de ${lote.cantidadInicial} ${prod.unidad} al almacén`, producto: prod, lote }));
  });
  return lote;
}

export interface CambiosLote { codigo: string; fechaVencimiento: string; fechaFabricacion: string; fechaIngreso: string; costoUnitario: number; ubicacion: string; bloqueado: boolean }

/** La cantidad inicial no se edita: las existencias solo cambian mediante movimientos (despacho, merma o ajuste). */
export async function editarLote(id: string, c: CambiosLote, hoy: ISODate): Promise<void> {
  const l = await db.lotes.get(id);
  if (!l) throw new ErrorNegocio('El lote ya no existe.');
  const prod = await db.productos.get(l.productoId);
  const existentes = await db.lotes.where('productoId').equals(l.productoId).toArray();
  const err = validarLote({ codigo: c.codigo, productoId: l.productoId, fechaIngreso: c.fechaIngreso, fechaFabricacion: c.fechaFabricacion, fechaVencimiento: c.fechaVencimiento, cantidadInicial: l.cantidadInicial, costoUnitario: c.costoUnitario, ubicacion: c.ubicacion }, existentes, id);
  if (Object.keys(err).length) throw new ErrorNegocio(primerError(err));
  const n: Lote = { ...l, codigo: c.codigo.trim(), fechaVencimiento: c.fechaVencimiento, fechaFabricacion: c.fechaFabricacion || undefined, fechaIngreso: c.fechaIngreso, costoUnitario: c.costoUnitario, ubicacion: c.ubicacion.trim(), bloqueado: c.bloqueado };
  await db.transaction('rw', [db.lotes, db.movimientos], async () => {
    await db.lotes.put(n);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'lote_editado', fecha: hoy, cantidad: 0, descripcion: `Lote editado: ${n.codigo}${c.bloqueado !== !!l.bloqueado ? (c.bloqueado ? ' (bloqueado)' : ' (desbloqueado)') : ''}`, producto: prod, lote: n }));
  });
}

/** Solo se puede eliminar un lote sin movimientos posteriores a su ingreso. */
export async function eliminarLote(id: string, hoy: ISODate): Promise<void> {
  const l = await db.lotes.get(id);
  if (!l) return;
  if (l.cantidadDespachada + l.cantidadDescartada !== 0 || l.ajusteNeto !== 0 || l.cantidadDisponible !== l.cantidadInicial) {
    throw new ErrorNegocio('No se puede eliminar: el lote ya tiene despachos, mermas o ajustes. Conserve el historial.');
  }
  const prod = await db.productos.get(l.productoId);
  await db.transaction('rw', [db.lotes, db.movimientos], async () => {
    await db.lotes.delete(id);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'sistema', fecha: hoy, cantidad: 0, descripcion: `Lote eliminado sin movimientos: ${l.codigo}`, producto: prod }));
  });
}

// ---------- Despachos ----------
export interface ResultadoDespacho { despacho: Despacho; asignaciones: Asignacion[]; advertencias: string[] }

export async function despachar(p: {
  productoId: string; tipo: 'fefo' | 'manual'; cantidad?: number; seleccion?: { loteId: string; cantidad: number }[]; hoy: ISODate; observacion?: string;
}): Promise<ResultadoDespacho> {
  const prod = await db.productos.get(p.productoId);
  if (!prod) throw new ErrorNegocio('Seleccione un producto válido.');
  if (prod.estado === 'inactivo') throw new ErrorNegocio('El producto está inactivo y no puede despacharse.');
  return db.transaction('rw', [db.lotes, db.despachos, db.detallesDespacho, db.movimientos], async () => {
    const lotes = await db.lotes.where('productoId').equals(p.productoId).toArray();
    let asignaciones: Asignacion[] = [];
    let cumple = true;
    let advertencias: string[] = [];
    let solicitada = 0;
    if (p.tipo === 'fefo') {
      solicitada = p.cantidad ?? 0;
      const plan = planificarDespacho(lotes, p.productoId, solicitada, p.hoy, 'fefo');
      if (!plan.suficiente) throw new ErrorNegocio(`Stock insuficiente: se solicitaron ${solicitada} y solo hay ${plan.disponibleTotal} unidades elegibles (sin contar lotes vencidos, bloqueados o agotados).`);
      asignaciones = plan.asignaciones;
    } else {
      const sel = (p.seleccion ?? []).filter((s) => s.cantidad > 0);
      const r = evaluarSeleccionManual(sel, lotes, p.productoId, p.hoy);
      if (r.errores.length) throw new ErrorNegocio(r.errores[0]);
      cumple = r.cumpleFEFO;
      advertencias = r.advertencias;
      solicitada = r.total;
      asignaciones = sel.map((s) => { const l = lotes.find((x) => x.id === s.loteId)!; return { loteId: l.id, codigo: l.codigo, cantidad: s.cantidad, fechaVencimiento: l.fechaVencimiento, fechaIngreso: l.fechaIngreso }; });
    }
    const n = (await db.despachos.count()) + 1;
    const despacho: Despacho = {
      id: nuevoId('dsp'), codigo: `DSP-${String(n).padStart(5, '0')}`, fecha: p.hoy, productoId: p.productoId, tipo: p.tipo, cantidadSolicitada: solicitada,
      cantidadDespachada: asignaciones.reduce((s, a) => s + a.cantidad, 0), cumpleFEFO: cumple, observacion: p.observacion ?? '', creadoEn: new Date().toISOString(),
    };
    const detalles: DetalleDespacho[] = [];
    for (const a of asignaciones) {
      const l = lotes.find((x) => x.id === a.loteId)!;
      const nuevo = descontarDeLote(l, a.cantidad);
      await db.lotes.put(nuevo);
      detalles.push({ id: nuevoId('det'), despachoId: despacho.id, loteId: l.id, cantidad: a.cantidad, fechaVencimientoLote: l.fechaVencimiento });
      await db.movimientos.add(nuevoMovimiento({
        tipo: p.tipo === 'fefo' ? 'despacho_fefo' : 'despacho_manual', fecha: p.hoy, cantidad: -a.cantidad,
        descripcion: `Despacho ${despacho.codigo} (${p.tipo === 'fefo' ? 'FEFO' : 'manual'})${p.tipo === 'manual' && !cumple ? ' - incumple FEFO' : ''}`, producto: prod, lote: l,
      }));
    }
    await db.despachos.add(despacho);
    await db.detallesDespacho.bulkAdd(detalles);
    return { despacho, asignaciones, advertencias };
  });
}

// ---------- Mermas ----------
export async function registrarMerma(p: { loteId: string; cantidad: number; motivo: MotivoMerma; observaciones: string; hoy: ISODate }): Promise<Merma> {
  return db.transaction('rw', [db.lotes, db.mermas, db.movimientos, db.productos], async () => {
    const l = await db.lotes.get(p.loteId);
    if (!l) throw new ErrorNegocio('Seleccione un lote válido.');
    exigirMermaValida(l, p.cantidad, p.motivo, p.hoy);
    const prod = await db.productos.get(l.productoId);
    const nuevo = descartarDeLote(l, p.cantidad, p.motivo === 'vencimiento');
    const n = (await db.mermas.count()) + 1;
    const merma: Merma = {
      id: nuevoId('mer'), codigo: `MER-${String(n).padStart(5, '0')}`, productoId: l.productoId, loteId: l.id, fecha: p.hoy, cantidad: p.cantidad,
      costoUnitario: l.costoUnitario, perdida: p.cantidad * l.costoUnitario, motivo: p.motivo, observaciones: p.observaciones.trim(), creadoEn: new Date().toISOString(),
    };
    await db.lotes.put(nuevo);
    await db.mermas.add(merma);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'merma', fecha: p.hoy, cantidad: -p.cantidad, descripcion: `Merma ${merma.codigo} por ${ETIQUETA_MOTIVO[p.motivo].toLowerCase()}`, producto: prod, lote: l }));
    return merma;
  });
}

/** Retira de la disponibilidad comercial todo el remanente de un lote vencido. */
export async function descartarRemanente(loteId: string, hoy: ISODate): Promise<Merma> {
  const l = await db.lotes.get(loteId);
  if (!l) throw new ErrorNegocio('El lote ya no existe.');
  return registrarMerma({ loteId, cantidad: l.cantidadDisponible, motivo: 'vencimiento', observaciones: 'Retiro del remanente vencido', hoy });
}

// ---------- Conteos físicos y ajustes ----------
export async function registrarConteo(p: { loteId: string; fisico: number; hoy: ISODate }): Promise<ConteoFisico> {
  return db.transaction('rw', [db.lotes, db.inventarios, db.movimientos, db.productos], async () => {
    const l = await db.lotes.get(p.loteId);
    if (!l) throw new ErrorNegocio('Seleccione un lote válido.');
    const prod = await db.productos.get(l.productoId);
    const registrado = l.cantidadDisponible;
    const { lote, diferencia } = ajustarLote(l, p.fisico);
    const conteo: ConteoFisico = { id: nuevoId('inv'), loteId: l.id, fecha: p.hoy, fisico: p.fisico, registrado, diferencia, creadoEn: new Date().toISOString() };
    await db.inventarios.add(conteo);
    if (diferencia !== 0) await db.lotes.put(lote);
    await db.movimientos.add(nuevoMovimiento({
      tipo: 'ajuste', fecha: p.hoy, cantidad: diferencia,
      descripcion: diferencia === 0 ? 'Conteo físico sin diferencias' : `Ajuste por conteo físico: registrado ${registrado}, físico ${p.fisico} (${diferencia > 0 ? '+' : ''}${diferencia})`, producto: prod, lote: l,
    }));
    return conteo;
  });
}

// ---------- Alertas y configuración ----------
export async function atenderAlerta(loteId: string, nivel: NivelRiesgo, nota: string): Promise<void> {
  await db.alertas.put({ id: `${loteId}:${nivel}`, loteId, nivel, atendidaEn: new Date().toISOString(), nota });
}
export async function reabrirAlerta(loteId: string, nivel: NivelRiesgo): Promise<void> {
  await db.alertas.delete(`${loteId}:${nivel}`);
}

export async function guardarConfiguracion(cfg: ConfigApp, hoy: ISODate): Promise<void> {
  const e = validarUmbrales(cfg.umbrales);
  if (e) throw new ErrorNegocio(e);
  if (!Number.isInteger(cfg.ventanaVelocidadDias) || cfg.ventanaVelocidadDias < 1 || cfg.ventanaVelocidadDias > 60) throw new ErrorNegocio('La ventana de velocidad debe ser un entero entre 1 y 60 días.');
  if (!Number.isInteger(cfg.minDespachosHistorial) || cfg.minDespachosHistorial < 1) throw new ErrorNegocio('El mínimo de despachos de historial debe ser un entero mayor o igual a 1.');
  await db.configuracion.put({ clave: 'app', valor: cfg });
  await registrarMov('configuracion', hoy, 'Cambio de configuración general (umbrales, velocidad o fecha de referencia)');
}

export async function leerConfiguracion(): Promise<ConfigApp> {
  const r = await db.configuracion.get('app');
  return r ? { ...CONFIG_DEFECTO, ...r.valor } : CONFIG_DEFECTO;
}

export type { Producto };
