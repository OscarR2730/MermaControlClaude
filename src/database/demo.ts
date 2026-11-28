import type { Categoria, ConteoFisico, Despacho, DetalleDespacho, ISODate, Lote, Merma, MotivoMerma, Movimiento, Producto, Proveedor } from '../models/types';
import { CATEGORIAS_INICIALES } from '../models/constants';
import { addDias, diffDias } from '../utils/dates';
import { nuevoId } from '../utils/ids';
import { rand01 } from '../utils/rng';
import { ajustarLote, descartarDeLote, descontarDeLote, nuevoMovimiento } from '../algorithms/operations';
import { evaluarCumplimientoFEFO, planificarDespacho } from '../algorithms/fefo';

/** Categorías iniciales con identificadores estables (cat_<nombre simplificado>). */
export function categoriasIniciales(): Categoria[] {
  return CATEGORIAS_INICIALES.map((nombre) => ({ id: idCategoria(nombre), nombre }));
}
export function idCategoria(nombre: string): string {
  return 'cat_' + nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export interface DatosDemo {
  categorias: Categoria[]; proveedores: Proveedor[]; productos: Producto[]; lotes: Lote[];
  despachos: Despacho[]; detalles: DetalleDespacho[]; mermas: Merma[]; conteos: ConteoFisico[]; movimientos: Movimiento[];
}

const PROVEEDORES = ['Lácteos del Valle S.A.C.', 'Frigorífico Pacífico S.A.C.', 'Agroexport Huaral S.A.C.', 'Panificadora Lima Norte', 'Bebidas Frescas del Perú', 'Distribuidora Andina S.A.C.'];

// [sku, nombre, categoría, unidad, proveedor(índice), costo, stock mínimo, almacenamiento, salida diaria típica]
const PRODUCTOS: [string, string, string, string, number, number, number, string, number][] = [
  ['LAC-001', 'Leche entera UHT 1 L', 'Productos lácteos', 'unidad', 0, 3.6, 300, 'Lugar fresco y seco', 60],
  ['LAC-002', 'Yogur bebible de fresa 1 L', 'Productos lácteos', 'unidad', 0, 5.4, 150, 'Refrigerado 2-6 °C', 20],
  ['LAC-003', 'Queso fresco', 'Productos lácteos', 'kg', 0, 19.5, 60, 'Refrigerado 2-6 °C', 9],
  ['EMB-001', 'Jamón inglés', 'Carnes y embutidos', 'kg', 1, 20, 40, 'Refrigerado 0-4 °C', 6],
  ['CON-001', 'Pollo congelado entero', 'Productos congelados', 'kg', 1, 9.8, 200, 'Congelado -18 °C', 25],
  ['FRU-001', 'Manzana Delicia', 'Frutas y verduras', 'kg', 2, 4.2, 120, 'Refrigerado 4-8 °C', 20],
  ['FRU-002', 'Fresa fresca', 'Frutas y verduras', 'kg', 2, 7.5, 50, 'Refrigerado 2-4 °C', 15],
  ['VER-001', 'Verduras mixtas', 'Frutas y verduras', 'kg', 2, 3.2, 80, 'Refrigerado 4-8 °C', 14],
  ['PAN-001', 'Pan de molde blanco', 'Panadería', 'unidad', 3, 4.8, 80, 'Ambiente seco', 28],
  ['BEB-001', 'Jugo de naranja 1 L', 'Bebidas', 'unidad', 4, 5.4, 120, 'Lugar fresco', 22],
  ['PRO-001', 'Mermelada de fresa 300 g', 'Alimentos procesados', 'unidad', 5, 6.9, 40, 'Ambiente seco', 3],
  ['OTR-001', 'Huevos pardos (bandeja de 30)', 'Otros productos perecibles', 'unidad', 5, 14.5, 60, 'Ambiente fresco', 10],
];

// [sku, código, ingreso hace (días), vence en (días respecto a hoy), cantidad, ubicación, descartar al vencer]
const LOTES: [string, string, number, number, number, string, boolean?][] = [
  ['LAC-001', 'L-2601', 25, 4, 900, 'A-01'], ['LAC-001', 'L-2602', 10, 18, 900, 'A-02'], ['LAC-001', 'L-2603', 3, 45, 1000, 'A-03'], ['LAC-001', 'L-2590', 45, -9, 2500, 'A-00', true],
  ['LAC-002', 'Y-101', 20, -2, 620, 'R-01'], ['LAC-002', 'Y-102', 8, 9, 350, 'R-02'], ['LAC-002', 'Y-103', 2, 24, 300, 'R-03'], ['LAC-002', 'Y-100', 40, -12, 720, 'R-00', true],
  ['LAC-003', 'Q-77', 15, 3, 160, 'R-04'], ['LAC-003', 'Q-78', 5, 20, 180, 'R-05'],
  ['EMB-001', 'J-31', 30, 0, 120, 'R-06'], ['EMB-001', 'J-32', 7, 12, 110, 'R-07'],
  ['CON-001', 'P-501', 40, 60, 900, 'C-01'], ['CON-001', 'P-502', 12, 120, 1300, 'C-02'],
  ['FRU-001', 'M-88', 18, 6, 420, 'F-01'], ['FRU-001', 'M-89', 4, 21, 520, 'F-02'],
  ['FRU-002', 'F-10', 25, -8, 420, 'F-00', true], ['FRU-002', 'F-11', 14, 5, 60, 'F-03'], ['FRU-002', 'F-12', 6, 4, 220, 'F-04'],
  ['VER-001', 'V-41', 12, 2, 170, 'F-05'], ['VER-001', 'V-42', 3, 9, 220, 'F-06'],
  ['PAN-001', 'B-299', 20, -9, 480, 'P-00', true], ['PAN-001', 'B-300', 6, 1, 220, 'P-01'], ['PAN-001', 'B-301', 2, 6, 300, 'P-02'],
  ['BEB-001', 'J-701', 30, 25, 520, 'B-01'], ['BEB-001', 'J-702', 5, 80, 700, 'B-02'],
  ['PRO-001', 'S-9', 60, 200, 300, 'S-01'],
  ['OTR-001', 'H-5', 11, 14, 240, 'O-01'], ['OTR-001', 'H-6', 2, 30, 300, 'O-02'],
];

const MERMAS_OTRAS: [string, number, number, MotivoMerma][] = [['F-12', 2, 6, 'rotura'], ['L-2602', 4, 12, 'dano_fisico'], ['J-701', 6, 8, 'manipulacion']];
const CONTEOS: [string, number, number][] = [['L-2601', 3, -12], ['Q-77', 2, 3], ['M-88', 3, 0], ['J-32', 1, -2], ['P-501', 5, -9], ['S-9', 4, 0]];

/**
 * Genera datos de demostración SINTÉTICOS relativos a la fecha `hoy`.
 * Todo el historial se construye con las mismas operaciones puras que usa la aplicación (descontar, descartar, ajustar),
 * por lo que el balance de cada lote se conserva. No son resultados experimentales.
 */
export function generarDatosDemo(hoy: ISODate, semilla = 7): DatosDemo {
  const categorias = categoriasIniciales();
  const proveedores: Proveedor[] = PROVEEDORES.map((nombre) => ({ id: nuevoId('prv'), nombre }));
  const productos: Producto[] = PRODUCTOS.map(([sku, nombre, cat, unidad, prv, costo, min, alm]) => ({
    id: nuevoId('prd'), sku, nombre, categoriaId: idCategoria(cat), descripcion: `${nombre} (dato sintético de demostración)`, unidad,
    proveedorId: proveedores[prv].id, costoUnitario: costo, stockMinimo: min, almacenamiento: alm, estado: 'activo', creadoEn: new Date().toISOString(),
  }));
  const prodPorSku = new Map(productos.map((p) => [p.sku, p]));
  const tasa = new Map(PRODUCTOS.map((p) => [p[0], p[8]]));

  const movimientos: Movimiento[] = [];
  const despachos: Despacho[] = [];
  const detalles: DetalleDespacho[] = [];
  const mermas: Merma[] = [];
  const conteos: ConteoFisico[] = [];
  let minuto = 0;
  const reloj = (fecha: ISODate) => { const [y, m, d] = fecha.split('-').map(Number); minuto = (minuto + 1) % 600; return new Date(y, m - 1, d, 8 + Math.floor(minuto / 60), minuto % 60); };

  let lotes: Lote[] = LOTES.map(([sku, codigo, hace, vence, cant, ubi]) => {
    const p = prodPorSku.get(sku)!;
    const fechaIngreso = addDias(hoy, -hace);
    return {
      id: nuevoId('lot'), codigo, productoId: p.id, proveedorId: p.proveedorId, fechaIngreso, fechaVencimiento: addDias(hoy, vence),
      fechaFabricacion: addDias(fechaIngreso, -2), cantidadInicial: cant, cantidadDisponible: cant, cantidadDespachada: 0, cantidadDescartada: 0,
      descartadaVencimiento: 0, ajusteNeto: 0, costoUnitario: Math.round(p.costoUnitario * (0.95 + 0.1 * rand01(semilla, 'costo', codigo)) * 100) / 100,
      ubicacion: ubi, creadoEn: new Date().toISOString(),
    };
  });
  const flagDescartar = new Set(LOTES.filter((l) => l[6]).map((l) => l[1]));
  const porCodigo = (c: string) => lotes.find((l) => l.codigo === c)!;
  const reemplazar = (n: Lote) => { lotes = lotes.map((l) => (l.id === n.id ? n : l)); };

  // Entradas
  for (const l of [...lotes].sort((a, b) => (a.fechaIngreso < b.fechaIngreso ? -1 : 1))) {
    const p = productos.find((x) => x.id === l.productoId)!;
    movimientos.push(nuevoMovimiento({ tipo: 'lote_creado', fecha: l.fechaIngreso, cantidad: 0, descripcion: `Registro del lote ${l.codigo}`, producto: p, lote: l, ahora: reloj(l.fechaIngreso) }));
    movimientos.push(nuevoMovimiento({ tipo: 'entrada', fecha: l.fechaIngreso, cantidad: l.cantidadInicial, descripcion: `Ingreso de ${l.cantidadInicial} ${p.unidad} al almacén`, producto: p, lote: l, ahora: reloj(l.fechaIngreso) }));
  }

  const registrarMerma = (l: Lote, cant: number, motivo: MotivoMerma, fecha: ISODate, obs: string) => {
    const p = productos.find((x) => x.id === l.productoId)!;
    const n = descartarDeLote(l, cant, motivo === 'vencimiento');
    reemplazar(n);
    mermas.push({ id: nuevoId('mer'), codigo: `MER-${String(mermas.length + 1).padStart(5, '0')}`, productoId: p.id, loteId: l.id, fecha, cantidad: cant, costoUnitario: l.costoUnitario, perdida: cant * l.costoUnitario, motivo, observaciones: obs, creadoEn: reloj(fecha).toISOString() });
    movimientos.push(nuevoMovimiento({ tipo: 'merma', fecha, cantidad: -cant, descripcion: `Merma por ${motivo}: ${cant} unidades`, producto: p, lote: l, ahora: reloj(fecha) }));
  };

  for (let k = -45; k <= -1; k++) {
    const fecha = addDias(hoy, k);
    // Descarte de lotes vencidos marcados
    for (const cod of flagDescartar) {
      const l = porCodigo(cod);
      if (addDias(l.fechaVencimiento, 1) === fecha && l.cantidadDisponible > 0) registrarMerma(l, l.cantidadDisponible, 'vencimiento', fecha, 'Descarte de remanente vencido');
    }
    for (const [cod, kk, q, motivo] of MERMAS_OTRAS) {
      const l = porCodigo(cod);
      if (kk === -k && l.cantidadDisponible >= q && diffDias(fecha, l.fechaIngreso) >= 0) registrarMerma(l, q, motivo, fecha, 'Registro de demostración');
    }
    // Despachos del día (FEFO; ~1 de cada 6 días se despacha "a mano" en orden de llegada para mostrar incumplimientos)
    for (const p of productos) {
      const demanda = Math.round((tasa.get(p.sku) ?? 0) * (0.7 + 0.6 * rand01(semilla, 'dem', p.sku, k)));
      if (demanda <= 0) continue;
      const vista = lotes.filter((l) => l.productoId === p.id).map((l) => ({ ...l, cantidadDisponible: l.fechaIngreso <= fecha ? l.cantidadDisponible : 0 }));
      const manual = rand01(semilla, 'man', p.sku, k) < 0.17;
      const plan = planificarDespacho(vista, p.id, demanda, fecha, manual ? 'fifo' : 'fefo');
      if (plan.asignada <= 0) continue;
      const cumple = evaluarCumplimientoFEFO(plan.asignaciones, vista, p.id, fecha).cumple;
      const d: Despacho = {
        id: nuevoId('dsp'), codigo: `DSP-${String(despachos.length + 1).padStart(5, '0')}`, fecha, productoId: p.id, tipo: manual ? 'manual' : 'fefo',
        cantidadSolicitada: demanda, cantidadDespachada: plan.asignada, cumpleFEFO: cumple, observacion: 'Dato de demostración', creadoEn: reloj(fecha).toISOString(),
      };
      despachos.push(d);
      for (const a of plan.asignaciones) {
        const l = lotes.find((x) => x.id === a.loteId)!;
        reemplazar(descontarDeLote(l, a.cantidad));
        detalles.push({ id: nuevoId('det'), despachoId: d.id, loteId: l.id, cantidad: a.cantidad, fechaVencimientoLote: l.fechaVencimiento });
        movimientos.push(nuevoMovimiento({ tipo: manual ? 'despacho_manual' : 'despacho_fefo', fecha, cantidad: -a.cantidad, descripcion: `Despacho ${d.codigo} (${manual ? 'manual' : 'FEFO'})`, producto: p, lote: l, ahora: reloj(fecha) }));
      }
    }
    // Conteos físicos
    for (const [cod, kk, delta] of CONTEOS) {
      if (kk !== -k) continue;
      const l = porCodigo(cod);
      if (l.cantidadDisponible <= 0) continue;
      const fisico = Math.max(0, l.cantidadDisponible + delta);
      const { lote, diferencia } = ajustarLote(l, fisico);
      const p = productos.find((x) => x.id === l.productoId)!;
      conteos.push({ id: nuevoId('inv'), loteId: l.id, fecha, fisico, registrado: l.cantidadDisponible, diferencia, creadoEn: reloj(fecha).toISOString() });
      reemplazar(lote);
      movimientos.push(nuevoMovimiento({ tipo: 'ajuste', fecha, cantidad: diferencia, descripcion: diferencia === 0 ? 'Conteo físico sin diferencias' : `Ajuste por conteo físico (${diferencia > 0 ? '+' : ''}${diferencia})`, producto: p, lote: l, ahora: reloj(fecha) }));
    }
  }
  movimientos.sort((a, b) => (a.creadoEn < b.creadoEn ? -1 : 1));
  return { categorias, proveedores, productos, lotes, despachos, detalles, mermas, conteos, movimientos };
}
