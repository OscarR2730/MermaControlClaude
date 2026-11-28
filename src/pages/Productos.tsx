import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, Input, Modal, Numero, PageHeader, Area, Select, Seccion, Vacio } from '../components/ui';
import { UNIDADES } from '../models/constants';
import type { Producto } from '../models/types';
import { validarProducto, type Errores } from '../algorithms/validation';
import { eliminarProducto, guardarProducto, type FormProducto } from '../services/operaciones';
import { numero, soles } from '../utils/format';

const VACIO: FormProducto = { sku: '', nombre: '', categoriaId: '', descripcion: '', unidad: 'unidad', proveedorNombre: '', costoUnitario: 0, stockMinimo: 0, almacenamiento: '', estado: 'activo' };

export default function Productos() {
  const { productos, categorias, proveedores, categoriaPorId, lotesVista, hoy } = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null);

  const provNombre = useMemo(() => new Map(proveedores.map((p) => [p.id, p.nombre])), [proveedores]);
  const stock = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lotesVista) if (l.estado !== 'vencido') m.set(l.productoId, (m.get(l.productoId) ?? 0) + l.cantidadDisponible);
    return m;
  }, [lotesVista]);

  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return productos.filter((p) => (!cat || p.categoriaId === cat) && (!t || [p.nombre, p.sku, categoriaPorId.get(p.categoriaId)?.nombre ?? '', provNombre.get(p.proveedorId) ?? ''].some((s) => s.toLowerCase().includes(t))));
  }, [productos, q, cat, categoriaPorId, provNombre]);

  const borrar = async (p: Producto) => {
    if (!(await confirmar({ titulo: 'Eliminar producto', peligro: true, confirmar: 'Eliminar', mensaje: <>¿Eliminar <strong>{p.nombre}</strong> ({p.sku})? Esta acción no se puede deshacer. Si tiene lotes, despachos o mermas, el sistema no lo permitirá.</> }))) return;
    const ok = await accion(async () => { await eliminarProducto(p.id, hoy); return true; });
    if (ok) exito('Producto eliminado.');
  };

  return (
    <>
      <PageHeader titulo="Productos" descripcion="Catálogo de productos perecibles. Un producto con historial no se elimina: márquelo como inactivo."
        acciones={<button className="btn-primary" onClick={() => setEditando('nuevo')}><Plus className="h-4 w-4" aria-hidden />Nuevo producto</button>} />
      <Seccion>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_16rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-[2.1rem] h-4 w-4 text-muted" aria-hidden />
            <Input etiqueta="Buscar por nombre, código, categoría o proveedor" className="[&_input]:pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej.: leche, LAC-001, Panificadora…" />
          </div>
          <Select etiqueta="Categoría" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Select>
        </div>
        <DataTable filas={filtrados} getId={(p) => p.id} caption="Lista de productos" ordenInicial={{ clave: 'sku', dir: 'asc' }}
          vacio={<Vacio titulo={productos.length ? 'Ningún producto coincide con la búsqueda' : 'Aún no hay productos'}>{productos.length ? 'Pruebe con otro término o quite el filtro de categoría.' : 'Registre su primer producto o cargue los datos de demostración desde Configuración.'}</Vacio>}
          columnas={[
            { clave: 'sku', titulo: 'Código' },
            { clave: 'nombre', titulo: 'Producto' },
            { clave: 'categoria', titulo: 'Categoría', valor: (p) => categoriaPorId.get(p.categoriaId)?.nombre },
            { clave: 'unidad', titulo: 'Unidad' },
            { clave: 'proveedor', titulo: 'Proveedor', valor: (p) => provNombre.get(p.proveedorId) },
            { clave: 'costoUnitario', titulo: 'Costo ref.', derecha: true, render: (p) => soles(p.costoUnitario) },
            { clave: 'stock', titulo: 'Stock vigente', derecha: true, valor: (p) => stock.get(p.id) ?? 0, render: (p) => { const s = stock.get(p.id) ?? 0; return <span>{numero(s)} {s < p.stockMinimo && <span className="badge-orange ml-1">Stock bajo</span>}</span>; } },
            { clave: 'stockMinimo', titulo: 'Mínimo', derecha: true, render: (p) => numero(p.stockMinimo) },
            { clave: 'estado', titulo: 'Estado', render: (p) => <span className={p.estado === 'activo' ? 'badge-green' : 'badge-gray'}>{p.estado === 'activo' ? 'Activo' : 'Inactivo'}</span> },
          ]}
          acciones={(p) => (
            <>
              <button className="btn-ghost btn-sm" onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`}><Pencil className="h-4 w-4" /></button>
              <button className="btn-ghost btn-sm text-red-600" onClick={() => borrar(p)} aria-label={`Eliminar ${p.nombre}`}><Trash2 className="h-4 w-4" /></button>
            </>
          )} />
      </Seccion>
      {editando && <FormularioProducto producto={editando === 'nuevo' ? null : editando} onCerrar={() => setEditando(null)} />}
    </>
  );
}

function FormularioProducto({ producto, onCerrar }: { producto: Producto | null; onCerrar: () => void }) {
  const { productos, categorias, proveedores, hoy } = useDatos();
  const { exito } = useFeedback();
  const accion = useAccion();
  const [f, setF] = useState<FormProducto>(() => producto
    ? { sku: producto.sku, nombre: producto.nombre, categoriaId: producto.categoriaId, descripcion: producto.descripcion, unidad: producto.unidad, proveedorNombre: proveedores.find((p) => p.id === producto.proveedorId)?.nombre ?? '', costoUnitario: producto.costoUnitario, stockMinimo: producto.stockMinimo, almacenamiento: producto.almacenamiento, estado: producto.estado }
    : { ...VACIO, categoriaId: categorias[0]?.id ?? '' });
  const [err, setErr] = useState<Errores>({});
  const set = <K extends keyof FormProducto>(k: K, v: FormProducto[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async () => {
    const e = validarProducto({ ...f, proveedorId: f.proveedorNombre.trim() ? 'ok' : '' }, productos, producto?.id);
    if (e.proveedorId) { e.proveedorNombre = 'Ingrese el proveedor.'; delete e.proveedorId; }
    setErr(e);
    if (Object.keys(e).length) return;
    const r = await accion(() => guardarProducto(f, hoy, producto?.id));
    if (r) { exito(producto ? 'Producto actualizado.' : 'Producto registrado.'); onCerrar(); }
  };

  return (
    <Modal abierto titulo={producto ? 'Editar producto' : 'Nuevo producto'} onCerrar={onCerrar}
      pie={<><button className="btn-secondary" onClick={onCerrar}>Cancelar</button><button className="btn-primary" onClick={guardar}>Guardar producto</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input etiqueta="Código o SKU" value={f.sku} onChange={(e) => set('sku', e.target.value)} error={err.sku} />
        <Input etiqueta="Nombre del producto" value={f.nombre} onChange={(e) => set('nombre', e.target.value)} error={err.nombre} />
        <Select etiqueta="Categoría" value={f.categoriaId} onChange={(e) => set('categoriaId', e.target.value)} error={err.categoriaId}>
          <option value="">Seleccione…</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </Select>
        <Select etiqueta="Unidad de medida" value={f.unidad} onChange={(e) => set('unidad', e.target.value)} error={err.unidad}>
          {UNIDADES.map((u) => <option key={u}>{u}</option>)}
        </Select>
        <div>
          <Input etiqueta="Proveedor" list="lista-proveedores" value={f.proveedorNombre} onChange={(e) => set('proveedorNombre', e.target.value)} error={err.proveedorNombre} ayuda="Elija uno existente o escriba un proveedor nuevo." />
          <datalist id="lista-proveedores">{proveedores.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
        </div>
        <Select etiqueta="Estado" value={f.estado} onChange={(e) => set('estado', e.target.value as 'activo' | 'inactivo')}>
          <option value="activo">Activo</option><option value="inactivo">Inactivo</option>
        </Select>
        <Numero etiqueta="Costo unitario referencial (S/)" min={0} step="0.01" valor={f.costoUnitario} onCambio={(n) => set('costoUnitario', n)} error={err.costoUnitario} />
        <Numero etiqueta="Stock mínimo" min={0} step="1" valor={f.stockMinimo} onCambio={(n) => set('stockMinimo', n)} error={err.stockMinimo} />
        <Input etiqueta="Condiciones de almacenamiento" className="sm:col-span-2" value={f.almacenamiento} onChange={(e) => set('almacenamiento', e.target.value)} placeholder="Ej.: Refrigerado 2-6 °C" />
        <Area etiqueta="Descripción" className="sm:col-span-2" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} />
      </div>
      {producto && <div className="mt-4"><Aviso>Para cambiar existencias use Lotes, Despachos, Mermas o Inventario: el producto no guarda cantidades propias.</Aviso></div>}
    </Modal>
  );
}
