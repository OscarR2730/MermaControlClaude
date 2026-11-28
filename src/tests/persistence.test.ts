import 'fake-indexeddb/auto'; // IndexedDB simulado para ejecutar Dexie en Node (debe importarse antes que la base)
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../database/db';
import { ErrorNegocio } from '../utils/errors';
import { verificarBalanceLote } from '../algorithms/inventory';
import { addDias } from '../utils/dates';
import { ejecutarSimulacion } from '../simulation/runner';
import { CONFIG_SIM_DEFECTO } from '../simulation/config';
import {
  crearLote, despachar, eliminarProducto, guardarProducto, registrarConteo, registrarMerma, type FormLote, type FormProducto,
} from '../services/operaciones';
import { exportarRespaldo, importarLotesCSV, importarProductosCSV, inicializarSiVacio, restablecerSistema, restaurarRespaldo } from '../services/respaldo';
import { cargarRegistros, guardarSimulacion } from '../services/simulaciones';

const HOY = '2026-03-10';
const prod = (sku: string): FormProducto => ({ sku, nombre: `Producto ${sku}`, categoriaId: 'cat_productos_lacteos', descripcion: '', unidad: 'unidad', proveedorNombre: 'Proveedor Uno', costoUnitario: 2, stockMinimo: 5, almacenamiento: '', estado: 'activo' });
const lote = (productoId: string, codigo: string, venc: string, ing: string, q: number): FormLote => ({ codigo, productoId, fechaIngreso: ing, fechaFabricacion: '', fechaVencimiento: venc, cantidadInicial: q, costoUnitario: 2.5, ubicacion: 'A-01', proveedorNombre: '' });

async function balancesOk() {
  const [ls, ms] = [await db.lotes.toArray(), await db.movimientos.toArray()];
  return ls.every((l) => verificarBalanceLote(l, ms).ok && l.cantidadDisponible >= 0);
}

describe('Persistencia y servicios (IndexedDB)', () => {
  beforeEach(async () => { await restablecerSistema(); });

  it('el sistema se inicializa con las 8 categorías y la configuración', async () => {
    expect(await db.categorias.count()).toBe(8);
    expect((await db.configuracion.get('app'))?.valor.umbrales.critico).toBe(7);
  });

  it('registra productos, impide SKU duplicados y conserva los datos', async () => {
    const p = await guardarProducto(prod('LAC-001'), HOY);
    expect((await db.productos.get(p.id))?.sku).toBe('LAC-001');
    await expect(guardarProducto(prod('lac-001'), HOY)).rejects.toThrow();
    expect(await db.productos.count()).toBe(1);
    expect(await db.proveedores.count()).toBe(1);
  });

  it('registra lotes con movimientos de registro y entrada; rechaza código duplicado y fechas inválidas', async () => {
    const p = await guardarProducto(prod('A-1'), HOY);
    const l = await crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 100), HOY);
    expect(l.cantidadDisponible).toBe(100);
    const movs = await db.movimientos.where('loteId').equals(l.id).toArray();
    expect(movs.map((m) => m.tipo).sort()).toEqual(['entrada', 'lote_creado']);
    await expect(crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 5), HOY)).rejects.toThrow();
    await expect(crearLote(lote(p.id, 'L2', '2026-02-01', '2026-03-01', 5), HOY)).rejects.toThrow(); // vence antes de ingresar
    expect(await balancesOk()).toBe(true);
  });

  it('despacho FEFO: usa el lote que vence antes, reparte entre lotes y conserva el balance', async () => {
    const p = await guardarProducto(prod('A-2'), HOY);
    const a = await crearLote(lote(p.id, 'LATE', '2026-05-01', '2026-03-01', 50), HOY);
    const b = await crearLote(lote(p.id, 'SOON', '2026-03-20', '2026-03-05', 30), HOY);
    const r = await despachar({ productoId: p.id, tipo: 'fefo', cantidad: 40, hoy: HOY });
    expect(r.asignaciones.map((x) => [x.codigo, x.cantidad])).toEqual([['SOON', 30], ['LATE', 10]]);
    expect((await db.lotes.get(b.id))?.cantidadDisponible).toBe(0);
    expect((await db.lotes.get(a.id))?.cantidadDisponible).toBe(40);
    expect(r.despacho.cumpleFEFO).toBe(true);
    expect(await db.detallesDespacho.where('despachoId').equals(r.despacho.id).count()).toBe(2);
    expect(await balancesOk()).toBe(true);
  });

  it('despacho con stock insuficiente se rechaza y no cambia nada', async () => {
    const p = await guardarProducto(prod('A-3'), HOY);
    const l = await crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 20), HOY);
    await expect(despachar({ productoId: p.id, tipo: 'fefo', cantidad: 21, hoy: HOY })).rejects.toThrow();
    expect((await db.lotes.get(l.id))?.cantidadDisponible).toBe(20);
    expect(await db.despachos.count()).toBe(0);
  });

  it('despacho manual: registra el incumplimiento FEFO y bloquea lotes vencidos', async () => {
    const p = await guardarProducto(prod('A-4'), HOY);
    const late = await crearLote(lote(p.id, 'LATE', '2026-05-01', '2026-03-01', 50), HOY);
    await crearLote(lote(p.id, 'SOON', '2026-03-20', '2026-03-05', 30), HOY);
    const vencido = await crearLote(lote(p.id, 'OLD', '2026-03-05', '2026-02-01', 30), HOY);
    const r = await despachar({ productoId: p.id, tipo: 'manual', seleccion: [{ loteId: late.id, cantidad: 5 }], hoy: HOY });
    expect(r.despacho.cumpleFEFO).toBe(false);
    expect(r.advertencias.length).toBeGreaterThan(0);
    await expect(despachar({ productoId: p.id, tipo: 'manual', seleccion: [{ loteId: vencido.id, cantidad: 1 }], hoy: HOY })).rejects.toThrow();
    expect((await db.lotes.get(vencido.id))?.cantidadDisponible).toBe(30);
    expect(await balancesOk()).toBe(true);
  });

  it('mermas: descuentan una sola vez, calculan la pérdida y no superan el stock', async () => {
    const p = await guardarProducto(prod('A-5'), HOY);
    const l = await crearLote(lote(p.id, 'L1', '2026-03-05', '2026-02-01', 40), HOY);
    const m = await registrarMerma({ loteId: l.id, cantidad: 40, motivo: 'vencimiento', observaciones: '', hoy: HOY });
    expect(m.perdida).toBeCloseTo(40 * 2.5, 8);
    const f = await db.lotes.get(l.id);
    expect([f?.cantidadDisponible, f?.descartadaVencimiento]).toEqual([0, 40]);
    await expect(registrarMerma({ loteId: l.id, cantidad: 1, motivo: 'vencimiento', observaciones: '', hoy: HOY })).rejects.toThrow();
    expect(await balancesOk()).toBe(true);
  });

  it('conteo físico: registra el ajuste como movimiento y actualiza el saldo', async () => {
    const p = await guardarProducto(prod('A-6'), HOY);
    const l = await crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 100), HOY);
    const c = await registrarConteo({ loteId: l.id, fisico: 93, hoy: HOY });
    expect(c.diferencia).toBe(-7);
    const f = await db.lotes.get(l.id);
    expect([f?.cantidadDisponible, f?.ajusteNeto]).toEqual([93, -7]);
    await expect(registrarConteo({ loteId: l.id, fisico: -1, hoy: HOY })).rejects.toThrow();
    expect(await balancesOk()).toBe(true);
  });

  it('no elimina un producto con historial (integridad), pero sí uno sin movimientos', async () => {
    const p = await guardarProducto(prod('A-7'), HOY);
    await crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 10), HOY);
    await expect(eliminarProducto(p.id, HOY)).rejects.toThrow();
    const q = await guardarProducto(prod('A-8'), HOY);
    await eliminarProducto(q.id, HOY);
    expect(await db.productos.get(q.id)).toBeUndefined();
  });

  it('copia de seguridad: exporta, borra y restaura exactamente los mismos datos', async () => {
    const p = await guardarProducto(prod('A-9'), HOY);
    const l = await crearLote(lote(p.id, 'L1', '2026-04-01', '2026-03-01', 100), HOY);
    await despachar({ productoId: p.id, tipo: 'fefo', cantidad: 10, hoy: HOY });
    const json = await exportarRespaldo();
    const antes = JSON.stringify(await db.lotes.toArray());
    await restablecerSistema();
    expect(await db.productos.count()).toBe(0);
    await restaurarRespaldo(json);
    expect(JSON.stringify(await db.lotes.toArray())).toBe(antes);
    expect((await db.lotes.get(l.id))?.cantidadDisponible).toBe(90);
    expect(await balancesOk()).toBe(true);
  });

  it('restaurar un archivo inválido falla sin borrar los datos actuales', async () => {
    await guardarProducto(prod('A-10'), HOY);
    await expect(restaurarRespaldo('esto no es json')).rejects.toThrow();
    await expect(restaurarRespaldo(JSON.stringify({ aplicacion: 'Otra' }))).rejects.toThrow();
    expect(await db.productos.count()).toBe(1);
  });

  it('importa productos y lotes desde CSV e informa las filas con error', async () => {
    const r = await importarProductosCSV('sku,nombre,categoria,unidad,proveedor,costo_unitario,stock_minimo\nI-1,Leche,Productos lácteos,unidad,Prov,3.5,10\nI-2,Malo,Categoría inexistente,unidad,Prov,3,1\nI-1,Duplicado,Productos lácteos,unidad,Prov,3,1\n', HOY);
    expect(r.importados).toBe(1);
    expect(r.errores.map((e) => e.fila)).toEqual([3, 4]);
    const f = addDias(HOY, 30);
    const l = await importarLotesCSV(`sku,codigo,fecha_ingreso,fecha_vencimiento,cantidad,costo_unitario,ubicacion\nI-1,B1,${HOY},${f},200,3.4,Z-1\nNOEXISTE,B2,${HOY},${f},5,1,Z-2\n`, HOY);
    expect(l.importados).toBe(1);
    expect(l.errores).toHaveLength(1);
    expect(await balancesOk()).toBe(true);
  });

  it('guarda una simulación separada del inventario, con 60 registros y eventos', async () => {
    const res = ejecutarSimulacion(CONFIG_SIM_DEFECTO);
    const id = await guardarSimulacion(res, 'Prueba', HOY);
    expect((await cargarRegistros(id)).length).toBe(60);
    expect(await db.eventosSimulacion.where('simulacionId').equals(id).count()).toBe(res.pretest.eventos.length + res.postest.eventos.length);
    expect(await db.lotes.count()).toBe(0); // el inventario operativo no se toca
  });

  it('los datos persisten al cerrar y volver a abrir la base', async () => {
    const p = await guardarProducto(prod('A-11'), HOY);
    db.close();
    await db.open();
    expect((await db.productos.get(p.id))?.sku).toBe('A-11');
    await inicializarSiVacio();
  });

  it('los errores de negocio son ErrorNegocio con mensaje comprensible', async () => {
    try { await despachar({ productoId: 'x', tipo: 'fefo', cantidad: 1, hoy: HOY }); } catch (e) { expect(e instanceof ErrorNegocio).toBe(true); return; }
    throw new Error('debió fallar');
  });
});
