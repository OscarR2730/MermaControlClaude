import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { inicializarSiVacio } from '../services/respaldo';
import type {
  AlertaEstado, Categoria, ConfigApp, ConteoFisico, Despacho, DetalleDespacho, EstadoLote, ISODate, Lote, Merma, Movimiento, Producto, Proveedor, Umbrales,
} from '../models/types';
import { CONFIG_DEFECTO, RIESGO_ESTADO } from '../models/constants';
import { clasificarLote, diasRestantes } from '../algorithms/status';
import { evaluarAlertas, type AlertaCalculada } from '../algorithms/alerts';
import { hoyISO } from '../utils/dates';

export interface LoteVista extends Lote {
  producto?: Producto; categoria?: Categoria; proveedorNombre: string;
  dias: number; estado: EstadoLote; valor: number; riesgo: number; umbrales: Umbrales;
}

export interface Datos {
  listo: boolean;
  hoy: ISODate;
  config: ConfigApp;
  categorias: Categoria[]; proveedores: Proveedor[]; productos: Producto[]; lotes: Lote[]; inventarios: ConteoFisico[];
  despachos: Despacho[]; detalles: DetalleDespacho[]; mermas: Merma[]; movimientos: Movimiento[]; atendidas: AlertaEstado[];
  lotesVista: LoteVista[];
  productoPorId: Map<string, Producto>;
  categoriaPorId: Map<string, Categoria>;
  alertas: AlertaCalculada[];
  /** Alertas de nivel moderado o superior que aún no se marcaron como atendidas. */
  alertasPendientes: AlertaCalculada[];
  umbralesDe: (productoId: string) => Umbrales;
}

const Ctx = createContext<Datos | null>(null);
export function useDatos(): Datos {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDatos debe usarse dentro de DatosProvider');
  return c;
}

/**
 * Carga todas las tablas operativas con consultas "vivas" (se actualizan solas al cambiar la base local)
 * y calcula estados de lotes y alertas una sola vez para todas las pantallas.
 */
export function DatosProvider({ children }: { children: ReactNode }) {
  useEffect(() => { inicializarSiVacio().catch(() => undefined); }, []);
  const categorias = useLiveQuery(() => db.categorias.toArray(), []);
  const proveedores = useLiveQuery(() => db.proveedores.toArray(), []);
  const productos = useLiveQuery(() => db.productos.toArray(), []);
  const lotes = useLiveQuery(() => db.lotes.toArray(), []);
  const inventarios = useLiveQuery(() => db.inventarios.toArray(), []);
  const despachos = useLiveQuery(() => db.despachos.toArray(), []);
  const detalles = useLiveQuery(() => db.detallesDespacho.toArray(), []);
  const mermas = useLiveQuery(() => db.mermas.toArray(), []);
  const movimientos = useLiveQuery(() => db.movimientos.toArray(), []);
  const atendidas = useLiveQuery(() => db.alertas.toArray(), []);
  const cfgRow = useLiveQuery(() => db.configuracion.get('app'), []);

  const listo = [categorias, proveedores, productos, lotes, inventarios, despachos, detalles, mermas, movimientos, atendidas].every((x) => x !== undefined);
  const config: ConfigApp = useMemo(() => ({ ...CONFIG_DEFECTO, ...(cfgRow?.valor ?? {}) }), [cfgRow]);
  const hoy = config.fechaReferencia || hoyISO();

  const valor = useMemo<Datos>(() => {
    const cats = categorias ?? [], prvs = proveedores ?? [], prods = productos ?? [], ls = lotes ?? [], inv = inventarios ?? [];
    const dsp = despachos ?? [], det = detalles ?? [], mer = mermas ?? [], mov = movimientos ?? [], ate = atendidas ?? [];
    const productoPorId = new Map(prods.map((p) => [p.id, p]));
    const categoriaPorId = new Map(cats.map((c) => [c.id, c]));
    const provPorId = new Map(prvs.map((p) => [p.id, p.nombre]));
    const umbralesDe = (productoId: string): Umbrales => {
      const p = productoPorId.get(productoId);
      return (p && categoriaPorId.get(p.categoriaId)?.umbrales) || config.umbrales;
    };
    const lotesVista: LoteVista[] = ls.map((l) => {
      const producto = productoPorId.get(l.productoId);
      const umbrales = umbralesDe(l.productoId);
      const estado = clasificarLote(l, hoy, umbrales);
      return {
        ...l, producto, categoria: producto ? categoriaPorId.get(producto.categoriaId) : undefined, proveedorNombre: provPorId.get(l.proveedorId) ?? '—',
        dias: diasRestantes(l.fechaVencimiento, hoy), estado, valor: l.cantidadDisponible * l.costoUnitario, riesgo: RIESGO_ESTADO[estado], umbrales,
      };
    });
    // Lotes con discrepancia: su último conteo físico encontró diferencias.
    const ultimo = new Map<string, ConteoFisico>();
    for (const c of inv) { const p = ultimo.get(c.loteId); if (!p || p.creadoEn < c.creadoEn) ultimo.set(c.loteId, c); }
    const conDiscrepancia = new Set([...ultimo.values()].filter((c) => c.diferencia !== 0).map((c) => c.loteId));
    const alertas = evaluarAlertas(
      ls, dsp.map((d) => ({ productoId: d.productoId, fecha: d.fecha, cantidad: d.cantidadDespachada })), hoy,
      { ventanaDias: config.ventanaVelocidadDias, minDespachos: config.minDespachosHistorial, umbralesDe, lotesConDiscrepancia: conDiscrepancia },
    );
    const atendidasIds = new Set(ate.map((a) => a.id));
    const alertasPendientes = alertas.filter((a) => a.nivelNum >= 1 && !atendidasIds.has(`${a.loteId}:${a.nivel}`));
    return {
      listo, hoy, config, categorias: cats, proveedores: prvs, productos: prods, lotes: ls, inventarios: inv, despachos: dsp, detalles: det, mermas: mer,
      movimientos: mov, atendidas: ate, lotesVista, productoPorId, categoriaPorId, alertas, alertasPendientes, umbralesDe,
    };
  }, [listo, categorias, proveedores, productos, lotes, inventarios, despachos, detalles, mermas, movimientos, atendidas, config, hoy]);

  if (!listo) return <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">Abriendo la base de datos local…</div>;
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
