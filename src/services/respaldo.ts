import { db, TABLAS_OPERATIVAS, TODAS_LAS_TABLAS } from '../database/db';
import { categoriasIniciales, generarDatosDemo } from '../database/demo';
import { CONFIG_DEFECTO } from '../models/constants';
import type { ISODate } from '../models/types';
import { nuevoMovimiento } from '../algorithms/operations';
import { ErrorNegocio } from '../utils/errors';
import { csvAObjetos } from '../utils/csv';
import { guardarProducto, crearLote } from './operaciones';

/** Respaldo, restauración, reinicio, datos de demostración e importación desde CSV. */

export async function inicializarSiVacio(): Promise<void> {
  if ((await db.categorias.count()) === 0) await db.categorias.bulkAdd(categoriasIniciales());
  if (!(await db.configuracion.get('app'))) await db.configuracion.put({ clave: 'app', valor: CONFIG_DEFECTO });
}

export async function exportarRespaldo(): Promise<string> {
  const tablas: Record<string, unknown[]> = {};
  for (const t of TODAS_LAS_TABLAS) tablas[t] = await db.table(t).toArray();
  return JSON.stringify({ aplicacion: 'MermaControl', version: 1, exportadoEn: new Date().toISOString(), tablas });
}

/** Reemplaza todo el contenido por el del respaldo. Valida la estructura antes de borrar nada. */
export async function restaurarRespaldo(texto: string): Promise<void> {
  let obj: { aplicacion?: string; version?: number; tablas?: Record<string, unknown[]> };
  try { obj = JSON.parse(texto); } catch { throw new ErrorNegocio('El archivo no es un respaldo válido (JSON ilegible).'); }
  if (obj.aplicacion !== 'MermaControl' || !obj.tablas || typeof obj.tablas !== 'object') throw new ErrorNegocio('El archivo no corresponde a un respaldo de MermaControl.');
  for (const t of TODAS_LAS_TABLAS) if (obj.tablas[t] !== undefined && !Array.isArray(obj.tablas[t])) throw new ErrorNegocio(`El respaldo está dañado: la tabla "${t}" no es válida.`);
  await db.transaction('rw', db.tables, async () => {
    for (const t of TODAS_LAS_TABLAS) {
      await db.table(t).clear();
      const filas = obj.tablas![t];
      if (filas && filas.length) await db.table(t).bulkAdd(filas);
    }
  });
  await inicializarSiVacio();
}

export async function restablecerSistema(): Promise<void> {
  await db.transaction('rw', db.tables, async () => { for (const t of TODAS_LAS_TABLAS) await db.table(t).clear(); });
  await inicializarSiVacio();
}

/** Reemplaza el inventario operativo por datos sintéticos de demostración (conserva configuración y simulaciones). */
export async function cargarDatosDemo(hoy: ISODate): Promise<void> {
  const d = generarDatosDemo(hoy);
  await db.transaction('rw', db.tables, async () => {
    for (const t of TABLAS_OPERATIVAS) await db.table(t).clear();
    await db.categorias.bulkAdd(d.categorias);
    await db.proveedores.bulkAdd(d.proveedores);
    await db.productos.bulkAdd(d.productos);
    await db.lotes.bulkAdd(d.lotes);
    await db.inventarios.bulkAdd(d.conteos);
    await db.despachos.bulkAdd(d.despachos);
    await db.detallesDespacho.bulkAdd(d.detalles);
    await db.mermas.bulkAdd(d.mermas);
    await db.movimientos.bulkAdd(d.movimientos);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'sistema', fecha: hoy, cantidad: 0, descripcion: 'Se cargaron datos de demostración sintéticos' }));
  });
  await inicializarSiVacio();
}

export interface ResultadoImportacion { importados: number; errores: { fila: number; mensaje: string }[] }

export const PLANTILLA_PRODUCTOS = 'sku,nombre,categoria,descripcion,unidad,proveedor,costo_unitario,stock_minimo,almacenamiento,estado\nLAC-010,Leche light 1 L,Productos lácteos,,unidad,Lácteos del Valle,3.80,100,Lugar fresco,activo\n';
export const PLANTILLA_LOTES = 'sku,codigo,fecha_ingreso,fecha_fabricacion,fecha_vencimiento,cantidad,costo_unitario,ubicacion\nLAC-010,L-9001,2026-03-01,2026-02-27,2026-04-15,500,3.70,A-01\n';

/** Importa productos desde CSV (columnas de PLANTILLA_PRODUCTOS). Informa cada fila con error sin detener las demás. */
export async function importarProductosCSV(texto: string, hoy: ISODate): Promise<ResultadoImportacion> {
  const filas = csvAObjetos(texto);
  if (!filas.length) throw new ErrorNegocio('El archivo no contiene filas de datos. Use la plantilla con los encabezados indicados.');
  const cats = await db.categorias.toArray();
  const res: ResultadoImportacion = { importados: 0, errores: [] };
  for (let i = 0; i < filas.length; i++) {
    const f = filas[i];
    try {
      const cat = cats.find((c) => c.nombre.toLowerCase() === (f.categoria ?? '').toLowerCase());
      if (!cat) throw new ErrorNegocio(`La categoría "${f.categoria ?? ''}" no existe.`);
      await guardarProducto({
        sku: f.sku ?? '', nombre: f.nombre ?? '', categoriaId: cat.id, descripcion: f.descripcion ?? '', unidad: f.unidad || 'unidad', proveedorNombre: f.proveedor ?? '',
        costoUnitario: Number(f.costo_unitario), stockMinimo: Number(f.stock_minimo || 0), almacenamiento: f.almacenamiento ?? '', estado: f.estado === 'inactivo' ? 'inactivo' : 'activo',
      }, hoy);
      res.importados++;
    } catch (e) { res.errores.push({ fila: i + 2, mensaje: e instanceof Error ? e.message : 'Error desconocido' }); }
  }
  return res;
}

export async function importarLotesCSV(texto: string, hoy: ISODate): Promise<ResultadoImportacion> {
  const filas = csvAObjetos(texto);
  if (!filas.length) throw new ErrorNegocio('El archivo no contiene filas de datos. Use la plantilla con los encabezados indicados.');
  const prods = await db.productos.toArray();
  const res: ResultadoImportacion = { importados: 0, errores: [] };
  for (let i = 0; i < filas.length; i++) {
    const f = filas[i];
    try {
      const p = prods.find((x) => x.sku.toLowerCase() === (f.sku ?? '').toLowerCase());
      if (!p) throw new ErrorNegocio(`No existe un producto con código "${f.sku ?? ''}".`);
      await crearLote({
        codigo: f.codigo ?? '', productoId: p.id, fechaIngreso: f.fecha_ingreso ?? '', fechaFabricacion: f.fecha_fabricacion ?? '', fechaVencimiento: f.fecha_vencimiento ?? '',
        cantidadInicial: Number(f.cantidad), costoUnitario: f.costo_unitario ? Number(f.costo_unitario) : p.costoUnitario, ubicacion: f.ubicacion ?? '', proveedorNombre: '',
      }, hoy);
      res.importados++;
    } catch (e) { res.errores.push({ fila: i + 2, mensaje: e instanceof Error ? e.message : 'Error desconocido' }); }
  }
  return res;
}
