import { useMemo, useState, type ReactNode } from 'react';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { useDatos, type LoteVista } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, BarraDias, DataTable, EstadoBadge, Input, Modal, Numero, PageHeader, Select, Seccion, Vacio } from '../components/ui';
import { ETIQUETA_ESTADO } from '../models/constants';
import type { EstadoLote } from '../models/types';
import { validarLote, type Errores } from '../algorithms/validation';
import { verificarBalanceLote } from '../algorithms/inventory';
import { crearLote, editarLote, eliminarLote } from '../services/operaciones';
import { formatearFecha, formatearFechaHora } from '../utils/dates';
import { numero, soles } from '../utils/format';

const ESTADOS = Object.keys(ETIQUETA_ESTADO) as EstadoLote[];

export default function Lotes() {
  const { lotesVista, productos, categorias, proveedores, hoy } = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const [f, setF] = useState({ producto: '', estado: '', categoria: '', proveedor: '', ubicacion: '', desde: '', hasta: '' });
  const [orden, setOrden] = useState<'vencimiento' | 'cantidad' | 'riesgo'>('vencimiento');
  const [form, setForm] = useState<LoteVista | 'nuevo' | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const ubicaciones = useMemo(() => [...new Set(lotesVista.map((l) => l.ubicacion).filter(Boolean))].sort(), [lotesVista]);
  const filtrados = useMemo(() => lotesVista.filter((l) =>
    (!f.producto || l.productoId === f.producto) && (!f.estado || l.estado === f.estado) && (!f.categoria || l.producto?.categoriaId === f.categoria) &&
    (!f.proveedor || l.proveedorId === f.proveedor) && (!f.ubicacion || l.ubicacion === f.ubicacion) &&
    (!f.desde || l.fechaVencimiento >= f.desde) && (!f.hasta || l.fechaVencimiento <= f.hasta)), [lotesVista, f]);

  const borrar = async (l: LoteVista) => {
    if (!(await confirmar({ titulo: 'Eliminar lote', peligro: true, confirmar: 'Eliminar', mensaje: <>¿Eliminar el lote <strong>{l.codigo}</strong>? Solo es posible si no tiene despachos, mermas ni ajustes.</> }))) return;
    const ok = await accion(async () => { await eliminarLote(l.id, hoy); return true; });
    if (ok) exito('Lote eliminado.');
  };

  const ini = orden === 'vencimiento' ? { clave: 'fechaVencimiento', dir: 'asc' as const } : orden === 'cantidad' ? { clave: 'cantidadDisponible', dir: 'desc' as const } : { clave: 'riesgo', dir: 'desc' as const };

  return (
    <>
      <PageHeader titulo="Gestión de lotes" descripcion="Cada lote se clasifica automáticamente según sus días restantes y su cantidad disponible. Registrar un lote genera la entrada al almacén."
        acciones={<button className="btn-primary" onClick={() => setForm('nuevo')} disabled={!productos.length}><Plus className="h-4 w-4" aria-hidden />Registrar lote</button>} />
      <Seccion>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select etiqueta="Producto" value={f.producto} onChange={(e) => set('producto', e.target.value)}><option value="">Todos</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</Select>
          <Select etiqueta="Estado" value={f.estado} onChange={(e) => set('estado', e.target.value)}><option value="">Todos</option>{ESTADOS.map((s) => <option key={s} value={s}>{ETIQUETA_ESTADO[s]}</option>)}</Select>
          <Select etiqueta="Categoría" value={f.categoria} onChange={(e) => set('categoria', e.target.value)}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Select>
          <Select etiqueta="Proveedor" value={f.proveedor} onChange={(e) => set('proveedor', e.target.value)}><option value="">Todos</option>{proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</Select>
          <Select etiqueta="Ubicación" value={f.ubicacion} onChange={(e) => set('ubicacion', e.target.value)}><option value="">Todas</option>{ubicaciones.map((u) => <option key={u}>{u}</option>)}</Select>
          <Input etiqueta="Vence desde" type="date" value={f.desde} onChange={(e) => set('desde', e.target.value)} />
          <Input etiqueta="Vence hasta" type="date" value={f.hasta} onChange={(e) => set('hasta', e.target.value)} />
          <Select etiqueta="Ordenar por" value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}>
            <option value="vencimiento">Fecha de vencimiento (más próxima)</option><option value="cantidad">Cantidad disponible (mayor)</option><option value="riesgo">Nivel de riesgo (mayor)</option>
          </Select>
        </div>
        <DataTable key={orden} filas={filtrados} getId={(l) => l.id} caption="Lotes registrados" ordenInicial={ini} tamPagina={12}
          vacio={<Vacio titulo={lotesVista.length ? 'Ningún lote coincide con los filtros' : 'Aún no hay lotes'}>{lotesVista.length ? 'Ajuste o limpie los filtros.' : 'Registre un lote o cargue los datos de demostración desde Configuración.'}</Vacio>}
          columnas={[
            { clave: 'codigo', titulo: 'Lote' },
            { clave: 'producto', titulo: 'Producto', valor: (l) => l.producto?.nombre },
            { clave: 'proveedorNombre', titulo: 'Proveedor' },
            { clave: 'fechaIngreso', titulo: 'Ingreso', render: (l) => formatearFecha(l.fechaIngreso) },
            { clave: 'fechaVencimiento', titulo: 'Vence', render: (l) => formatearFecha(l.fechaVencimiento) },
            { clave: 'dias', titulo: 'Días restantes', render: (l) => <BarraDias dias={l.dias} estado={l.estado} /> },
            { clave: 'cantidadInicial', titulo: 'Inicial', derecha: true, render: (l) => numero(l.cantidadInicial) },
            { clave: 'cantidadDisponible', titulo: 'Disponible', derecha: true, render: (l) => numero(l.cantidadDisponible) },
            { clave: 'cantidadDespachada', titulo: 'Despachada', derecha: true, render: (l) => numero(l.cantidadDespachada) },
            { clave: 'cantidadDescartada', titulo: 'Descartada', derecha: true, render: (l) => numero(l.cantidadDescartada) },
            { clave: 'valor', titulo: 'Valor', derecha: true, render: (l) => soles(l.valor) },
            { clave: 'ubicacion', titulo: 'Ubicación' },
            { clave: 'riesgo', titulo: 'Estado', render: (l) => <span className="inline-flex items-center gap-1"><EstadoBadge estado={l.estado} />{l.bloqueado && <span className="badge-gray">Bloqueado</span>}</span> },
          ]}
          acciones={(l) => (
            <>
              <button className="btn-ghost btn-sm" onClick={() => setFicha(l.id)} aria-label={`Ver ficha del lote ${l.codigo}`}><Eye className="h-4 w-4" /></button>
              <button className="btn-ghost btn-sm" onClick={() => setForm(l)} aria-label={`Editar lote ${l.codigo}`}><Pencil className="h-4 w-4" /></button>
              <button className="btn-ghost btn-sm text-red-600" onClick={() => borrar(l)} aria-label={`Eliminar lote ${l.codigo}`}><Trash2 className="h-4 w-4" /></button>
            </>
          )} />
      </Seccion>
      {form && <FormularioLote lote={form === 'nuevo' ? null : form} onCerrar={() => setForm(null)} />}
      {ficha && <Ficha id={ficha} onCerrar={() => setFicha(null)} />}
    </>
  );
}

function FormularioLote({ lote, onCerrar }: { lote: LoteVista | null; onCerrar: () => void }) {
  const { productos, proveedores, lotes, hoy } = useDatos();
  const { exito } = useFeedback();
  const accion = useAccion();
  const activos = productos.filter((p) => p.estado === 'activo' || p.id === lote?.productoId);
  const [f, setF] = useState(() => ({
    productoId: lote?.productoId ?? '', codigo: lote?.codigo ?? '', proveedorNombre: lote ? proveedores.find((p) => p.id === lote.proveedorId)?.nombre ?? '' : '',
    fechaIngreso: lote?.fechaIngreso ?? hoy, fechaFabricacion: lote?.fechaFabricacion ?? '', fechaVencimiento: lote?.fechaVencimiento ?? '',
    cantidadInicial: lote?.cantidadInicial ?? NaN, costoUnitario: lote?.costoUnitario ?? NaN, ubicacion: lote?.ubicacion ?? '', bloqueado: !!lote?.bloqueado,
  }));
  const [err, setErr] = useState<Errores>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const elegirProducto = (id: string) => {
    const p = productos.find((x) => x.id === id);
    setF((x) => ({ ...x, productoId: id, proveedorNombre: x.proveedorNombre || proveedores.find((v) => v.id === p?.proveedorId)?.nombre || '', costoUnitario: Number.isNaN(x.costoUnitario) ? p?.costoUnitario ?? NaN : x.costoUnitario }));
  };

  const guardar = async () => {
    const e = validarLote(f, lotes, lote?.id);
    setErr(e);
    if (Object.keys(e).length) return;
    const r = await accion(async () => {
      if (lote) await editarLote(lote.id, { codigo: f.codigo, fechaVencimiento: f.fechaVencimiento, fechaFabricacion: f.fechaFabricacion, fechaIngreso: f.fechaIngreso, costoUnitario: f.costoUnitario, ubicacion: f.ubicacion, bloqueado: f.bloqueado }, hoy);
      else await crearLote(f, hoy);
      return true;
    });
    if (r) { exito(lote ? 'Lote actualizado.' : 'Lote registrado y entrada generada.'); onCerrar(); }
  };
  const yaVencido = f.fechaVencimiento && f.fechaVencimiento < hoy;

  return (
    <Modal abierto titulo={lote ? `Editar lote ${lote.codigo}` : 'Registrar lote'} onCerrar={onCerrar}
      pie={<><button className="btn-secondary" onClick={onCerrar}>Cancelar</button><button className="btn-primary" onClick={guardar}>{lote ? 'Guardar cambios' : 'Registrar lote'}</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select etiqueta="Producto" value={f.productoId} disabled={!!lote} onChange={(e) => elegirProducto(e.target.value)} error={err.productoId}>
          <option value="">Seleccione…</option>{activos.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.nombre}</option>)}
        </Select>
        <Input etiqueta="Código de lote" value={f.codigo} onChange={(e) => set('codigo', e.target.value)} error={err.codigo} />
        <div>
          <Input etiqueta="Proveedor" list="prov-lote" value={f.proveedorNombre} disabled={!!lote} onChange={(e) => set('proveedorNombre', e.target.value)} ayuda="Si lo deja vacío se usa el proveedor del producto." />
          <datalist id="prov-lote">{proveedores.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
        </div>
        <Input etiqueta="Ubicación en el almacén" value={f.ubicacion} onChange={(e) => set('ubicacion', e.target.value)} placeholder="Ej.: A-01" />
        <Input etiqueta="Fecha de ingreso" type="date" value={f.fechaIngreso} onChange={(e) => set('fechaIngreso', e.target.value)} error={err.fechaIngreso} />
        <Input etiqueta="Fecha de fabricación (opcional)" type="date" value={f.fechaFabricacion} onChange={(e) => set('fechaFabricacion', e.target.value)} error={err.fechaFabricacion} />
        <Input etiqueta="Fecha de vencimiento" type="date" value={f.fechaVencimiento} onChange={(e) => set('fechaVencimiento', e.target.value)} error={err.fechaVencimiento} />
        <Numero etiqueta="Cantidad inicial" min={1} step="1" valor={f.cantidadInicial} disabled={!!lote} onCambio={(n) => set('cantidadInicial', n)} error={err.cantidadInicial} ayuda={lote ? 'No editable: las existencias cambian solo con movimientos.' : undefined} />
        <Numero etiqueta="Costo unitario (S/)" min={0} step="0.01" valor={f.costoUnitario} onCambio={(n) => set('costoUnitario', n)} error={err.costoUnitario} />
        {lote && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={f.bloqueado} onChange={(e) => set('bloqueado', e.target.checked)} />
            Bloquear lote (excluido de los despachos)
          </label>
        )}
      </div>
      {yaVencido && <div className="mt-4"><Aviso tipo="aviso">La fecha de vencimiento ya pasó: el lote quedará como vencido y no podrá despacharse.</Aviso></div>}
    </Modal>
  );
}

function Ficha({ id, onCerrar }: { id: string; onCerrar: () => void }) {
  const { lotesVista, movimientos, lotes } = useDatos();
  const l = lotesVista.find((x) => x.id === id);
  if (!l) return null;
  const movs = movimientos.filter((m) => m.loteId === id).sort((a, b) => (a.creadoEn < b.creadoEn ? 1 : -1));
  const base = lotes.find((x) => x.id === id)!;
  const b = verificarBalanceLote(base, movimientos);
  const dato = (t: string, v: ReactNode) => <div><dt className="text-xs text-muted">{t}</dt><dd className="text-sm font-medium">{v}</dd></div>;
  return (
    <Modal abierto titulo={`Lote ${l.codigo}`} onCerrar={onCerrar} ancho="max-w-3xl">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {dato('Producto', l.producto?.nombre ?? '—')}
        {dato('Proveedor', l.proveedorNombre)}
        {dato('Ubicación', l.ubicacion || '—')}
        {dato('Ingreso', formatearFecha(l.fechaIngreso))}
        {dato('Fabricación', formatearFecha(l.fechaFabricacion))}
        {dato('Vencimiento', formatearFecha(l.fechaVencimiento))}
        {dato('Días restantes', l.estado === 'agotado' ? '—' : l.dias)}
        {dato('Estado', <EstadoBadge estado={l.estado} />)}
        {dato('Costo unitario', soles(l.costoUnitario))}
        {dato('Cantidad inicial', numero(l.cantidadInicial))}
        {dato('Disponible', numero(l.cantidadDisponible))}
        {dato('Valor disponible', soles(l.valor))}
        {dato('Despachada', numero(l.cantidadDespachada))}
        {dato('Descartada (total)', numero(l.cantidadDescartada))}
        {dato('Descartada por vencimiento', numero(l.descartadaVencimiento))}
        {dato('Ajustes netos', numero(l.ajusteNeto))}
      </dl>
      <div className="mt-4">
        {b.ok ? <Aviso tipo="exito">Balance correcto: entradas − salidas − descartes ± ajustes = {numero(l.cantidadDisponible)} unidades disponibles.</Aviso>
          : <Aviso tipo="error" titulo="El balance del lote no coincide">Los movimientos suman {numero(b.real)} y el saldo es {numero(l.cantidadDisponible)} (esperado por contadores: {numero(b.esperado)}).</Aviso>}
      </div>
      <h4 className="mb-2 mt-5 text-sm font-semibold">Historial de movimientos</h4>
      <DataTable filas={movs} getId={(m) => m.id} tamPagina={8} caption="Movimientos del lote" ordenInicial={undefined}
        columnas={[
          { clave: 'creadoEn', titulo: 'Fecha y hora', render: (m) => formatearFechaHora(m.creadoEn) },
          { clave: 'tipo', titulo: 'Operación' },
          { clave: 'cantidad', titulo: 'Cantidad', derecha: true, render: (m) => (m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad) },
          { clave: 'descripcion', titulo: 'Descripción' },
        ]} />
    </Modal>
  );
}
