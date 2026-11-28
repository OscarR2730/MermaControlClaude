import { describe, it, expect } from 'vitest';
import { validarLote, validarProducto } from '../algorithms/validation';
import { aCSV, csvAObjetos, leerCSV } from '../utils/csv';

const prod = { sku: 'LEC-001', nombre: 'Leche', categoriaId: 'c', unidad: 'unidad', proveedorId: 'p', costoUnitario: 3, stockMinimo: 10 };
const lote = { codigo: 'L1', productoId: 'p1', fechaIngreso: '2026-03-01', fechaFabricacion: '', fechaVencimiento: '2026-04-01', cantidadInicial: 10, costoUnitario: 2, ubicacion: 'A' };

describe('Validaciones', () => {
  it('producto: obligatorios y SKU duplicado (sin distinguir mayúsculas)', () => {
    expect(Object.keys(validarProducto(prod, []))).toHaveLength(0);
    expect(validarProducto({ ...prod, sku: ' ' }, []).sku).toBeDefined();
    expect(validarProducto({ ...prod, sku: 'lec-001' }, [{ id: 'x', sku: 'LEC-001' }]).sku).toContain('Ya existe');
    expect(validarProducto({ ...prod, sku: 'lec-001' }, [{ id: 'x', sku: 'LEC-001' }], 'x').sku).toBeUndefined(); // editando el mismo
    expect(validarProducto({ ...prod, costoUnitario: -1 }, []).costoUnitario).toBeDefined();
  });
  it('lote: fechas reales, coherencia y cantidad entera positiva', () => {
    expect(Object.keys(validarLote(lote, []))).toHaveLength(0);
    expect(validarLote({ ...lote, fechaVencimiento: '2026-02-30' }, []).fechaVencimiento).toBeDefined();
    expect(validarLote({ ...lote, fechaVencimiento: '2026-02-01' }, []).fechaVencimiento).toContain('anterior');
    expect(validarLote({ ...lote, fechaFabricacion: '2026-03-05' }, []).fechaFabricacion).toBeDefined();
    expect(validarLote({ ...lote, cantidadInicial: 0 }, []).cantidadInicial).toBeDefined();
    expect(validarLote({ ...lote, cantidadInicial: 1.5 }, []).cantidadInicial).toBeDefined();
  });
  it('lote: código único por producto, pero repetible en otro producto', () => {
    expect(validarLote(lote, [{ id: 'a', codigo: 'L1', productoId: 'p1' }]).codigo).toBeDefined();
    expect(validarLote(lote, [{ id: 'a', codigo: 'L1', productoId: 'otro' }]).codigo).toBeUndefined();
  });
});

describe('CSV', () => {
  it('escapa comillas, comas y saltos de línea y se puede releer', () => {
    const csv = aCSV([{ a: 'x,y', b: 'di "hola"', c: 1.5 }, { a: 'l1\nl2', b: null, c: NaN }], ['a', 'b', 'c']);
    const filas = leerCSV(csv);
    expect(filas[1]).toEqual(['x,y', 'di "hola"', '1.5']);
    expect(filas[2]).toEqual(['l1\nl2', '', '']);
  });
  it('lee punto y coma, BOM y devuelve objetos con claves en minúscula', () => {
    const o = csvAObjetos('\uFEFFSKU;Nombre\r\nA-1;Leche\r\n');
    expect(o).toEqual([{ sku: 'A-1', nombre: 'Leche' }]);
  });
});
