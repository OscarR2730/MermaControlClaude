import { useMemo, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, EstadoBadge, Numero, PageHeader, Pestanas, Select, Seccion, StatCard, Vacio } from '../components/ui';
import { exactitudConteo, resumirExactitud, verificarBalanceLote } from '../algorithms/inventory';
import { registrarConteo } from '../services/operaciones';
import { formatearFecha } from '../utils/dates';
import { numero, porcentaje, soles } from '../utils/format';

type Tab = 'producto' | 'lote' | 'conteo' | 'movimientos';

export default function Inventario() {
  const [tab, setTab] = useState<Tab>('producto');
  return (
    <>
      <PageHeader titulo="Control de inventarios" descripcion="Existencias registradas en el sistema frente a existencias físicas verificadas. Todo ajuste queda como un movimiento identificado." />
      <Pestanas valor={tab} onCambio={setTab} opciones={[
        { id: 'producto', texto: 'Stock por producto' }, { id: 'lote', texto: 'Stock por lote' },
        { id: 'conteo', texto: 'Conteo físico y discrepancias' }, { id: 'movimientos', texto: 'Entradas y salidas' },
      ]} />
      {tab === 'producto' && <PorProducto />}
      {tab === 'lote' && <PorLote />}
      {tab === 'conteo' && <Conteo />}
      {tab === 'movimientos' && <Movimientos />}
    </>
  );
}

function PorProducto() {
  const { productos, lotesVista, categoriaPorId } = useDatos();
  const [soloBajo, setSoloBajo] = useState(false);
  const filas = useMemo(() => productos.map((p) => {
    const ls = lotesVista.filter((l) => l.productoId === p.id);
    const vigente = ls.filter((l) => l.estado !== 'vencido').reduce((s, l) => s + l.cantidadDisponible, 0);
    const vencido = ls.filter((l) => l.estado === 'vencido').reduce((s, l) => s + l.cantidadDisponible, 0);
    return { p, vigente, vencido, valor: ls.reduce((s, l) => s + l.valor, 0), bajo: vigente < p.stockMinimo };
  }).filter((f) => !soloBajo || f.bajo), [productos, lotesVista, soloBajo]);
  const total = filas.reduce((s, f) => s + f.valor, 0);
  return (
    <Seccion titulo="Stock actual por producto" descripcion="El stock vigente excluye los lotes vencidos, que se muestran aparte hasta retirarlos.">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={soloBajo} onChange={(e) => setSoloBajo(e.target.checked)} />Mostrar solo productos con stock bajo</label>
        <p className="text-sm text-muted">Valor monetario de las existencias: <strong className="text-fg">{soles(total)}</strong></p>
      </div>
      <DataTable filas={filas} getId={(f) => f.p.id} caption="Stock por producto" ordenInicial={{ clave: 'producto', dir: 'asc' }}
        vacio={<Vacio titulo={soloBajo ? 'Ningún producto está por debajo de su stock mínimo' : 'Aún no hay productos'} />}
        columnas={[
          { clave: 'producto', titulo: 'Producto', valor: (f) => f.p.nombre },
          { clave: 'categoria', titulo: 'Categoría', valor: (f) => categoriaPorId.get(f.p.categoriaId)?.nombre },
          { clave: 'vigente', titulo: 'Stock vigente', derecha: true, render: (f) => `${numero(f.vigente)} ${f.p.unidad}` },
          { clave: 'minimo', titulo: 'Mínimo', derecha: true, valor: (f) => f.p.stockMinimo, render: (f) => numero(f.p.stockMinimo) },
          { clave: 'vencido', titulo: 'Vencido por retirar', derecha: true, render: (f) => numero(f.vencido) },
          { clave: 'valor', titulo: 'Valor', derecha: true, render: (f) => soles(f.valor) },
          { clave: 'bajo', titulo: 'Situación', valor: (f) => (f.bajo ? 1 : 0), render: (f) => (f.bajo ? <span className="badge-orange">Stock bajo</span> : <span className="badge-green">Suficiente</span>) },
        ]} />
    </Seccion>
  );
}

function PorLote() {
  const { lotesVista, lotes, movimientos } = useDatos();
  const balance = useMemo(() => new Map(lotes.map((l) => [l.id, verificarBalanceLote(l, movimientos)])), [lotes, movimientos]);
  return (
    <Seccion titulo="Stock disponible por lote" descripcion="La columna Balance verifica que entradas − salidas − descartes ± ajustes coincida con el saldo.">
      <DataTable filas={lotesVista} getId={(l) => l.id} caption="Stock por lote" tamPagina={12} ordenInicial={{ clave: 'producto', dir: 'asc' }}
        columnas={[
          { clave: 'codigo', titulo: 'Lote' },
          { clave: 'producto', titulo: 'Producto', valor: (l) => l.producto?.nombre },
          { clave: 'cantidadDisponible', titulo: 'Registrado', derecha: true, render: (l) => numero(l.cantidadDisponible) },
          { clave: 'valor', titulo: 'Valor', derecha: true, render: (l) => soles(l.valor) },
          { clave: 'ajusteNeto', titulo: 'Ajustes netos', derecha: true, render: (l) => (l.ajusteNeto > 0 ? `+${l.ajusteNeto}` : l.ajusteNeto) },
          { clave: 'estado', titulo: 'Estado', valor: (l) => l.riesgo, render: (l) => <EstadoBadge estado={l.estado} /> },
          { clave: 'balance', titulo: 'Balance', valor: (l) => (balance.get(l.id)?.ok ? 1 : 0), render: (l) => (balance.get(l.id)?.ok ? <span className="badge-green">Correcto</span> : <span className="badge-solid-red">Inconsistente</span>) },
        ]} />
    </Seccion>
  );
}

function Conteo() {
  const { lotesVista, inventarios, hoy } = useDatos();
  const { exito } = useFeedback();
  const accion = useAccion();
  const [loteId, setLoteId] = useState('');
  const [fisico, setFisico] = useState(NaN);
  const [soloDif, setSoloDif] = useState(false);
  const lote = lotesVista.find((l) => l.id === loteId);
  const prev = lote && Number.isInteger(fisico) && fisico >= 0 ? exactitudConteo(fisico, lote.cantidadDisponible) : null;
  const resumen = useMemo(() => resumirExactitud(inventarios.map((c) => ({ fisico: c.fisico, registrado: c.registrado }))), [inventarios]);
  const hist = useMemo(() => inventarios.map((c) => ({ ...c, lote: lotesVista.find((l) => l.id === c.loteId), ex: exactitudConteo(c.fisico, c.registrado) })).filter((c) => !soloDif || c.diferencia !== 0), [inventarios, lotesVista, soloDif]);

  const registrar = async () => {
    if (!lote) return;
    const ok = await accion(async () => { await registrarConteo({ loteId: lote.id, fisico, hoy }); return true; });
    if (ok) { exito(prev && prev.diferencia !== 0 ? `Conteo registrado: se aplicó un ajuste de ${prev.diferencia > 0 ? '+' : ''}${prev.diferencia} unidades.` : 'Conteo registrado sin diferencias.'); setFisico(NaN); }
  };

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard etiqueta="Conteos registrados" valor={numero(resumen.n)} />
        <StatCard etiqueta="Exactitud media por lote" valor={resumen.mediaPct === null ? 'Sin datos' : porcentaje(resumen.mediaPct)} tono="azul" nota="Promedio de conteos con físico > 0" />
        <StatCard etiqueta="Exactitud global ponderada" valor={resumen.globalPct === null ? 'Sin datos' : porcentaje(resumen.globalPct)} tono="azul" nota="1 − Σ|dif| / Σ físico" />
        <StatCard etiqueta="Casos con físico = 0" valor={`${resumen.fisicoCeroConcordantes + resumen.fisicoCeroDiscrepantes}`} tono="naranja" nota={`${resumen.fisicoCeroConcordantes} concordantes · ${resumen.fisicoCeroDiscrepantes} con discrepancia`} />
      </div>
      <Aviso titulo="Fórmula y tratamiento del físico = 0">
        Exactitud (%) = [1 − |físico − registrado| / físico] × 100, calculando primero la diferencia con signo. Si el físico es 0 la fórmula no está definida: el caso se muestra por separado (concordante si lo registrado también es 0; con discrepancia si no) y no entra en los promedios. Si el error supera al físico, la exactitud se acota en 0 %.
      </Aviso>
      <Seccion titulo="Registrar conteo físico">
        <div className="grid items-end gap-4 sm:grid-cols-[2fr_1fr_auto]">
          <Select etiqueta="Lote a contar" value={loteId} onChange={(e) => setLoteId(e.target.value)}>
            <option value="">Seleccione…</option>
            {lotesVista.map((l) => <option key={l.id} value={l.id}>{l.codigo} · {l.producto?.nombre} (registrado: {l.cantidadDisponible})</option>)}
          </Select>
          <Numero etiqueta="Existencia física contada" min={0} step="1" valor={fisico} onCambio={setFisico} />
          <button className="btn-primary" onClick={registrar} disabled={!lote || !prev}><ClipboardCheck className="h-4 w-4" aria-hidden />Registrar y ajustar</button>
        </div>
        {lote && prev && (
          <p className="mt-3 rounded-lg bg-bg p-3 text-sm" role="status">
            Registrado: <strong>{numero(lote.cantidadDisponible)}</strong> · Físico: <strong>{numero(fisico)}</strong> · Diferencia: <strong>{prev.diferencia > 0 ? '+' : ''}{prev.diferencia}</strong> · Exactitud: <strong>{prev.pct === null ? (prev.estado === 'fisico_cero_concordante' ? 'No definida (físico 0, concordante)' : 'No definida (físico 0, con discrepancia)') : porcentaje(prev.pct, 2)}</strong>
          </p>
        )}
      </Seccion>
      <Seccion titulo="Historial de conteos y ajustes" acciones={<label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={soloDif} onChange={(e) => setSoloDif(e.target.checked)} />Solo discrepancias</label>}>
        <DataTable filas={hist} getId={(c) => c.id} caption="Conteos físicos" ordenInicial={{ clave: 'creadoEn', dir: 'desc' }}
          vacio={<Vacio titulo="Aún no hay conteos físicos">Registre un conteo para comparar existencias físicas y registradas.</Vacio>}
          columnas={[
            { clave: 'creadoEn', titulo: 'Fecha', render: (c) => formatearFecha(c.fecha) },
            { clave: 'lote', titulo: 'Lote', valor: (c) => c.lote?.codigo },
            { clave: 'producto', titulo: 'Producto', valor: (c) => c.lote?.producto?.nombre },
            { clave: 'registrado', titulo: 'Registrado', derecha: true },
            { clave: 'fisico', titulo: 'Físico', derecha: true },
            { clave: 'diferencia', titulo: 'Diferencia', derecha: true, render: (c) => (c.diferencia > 0 ? `+${c.diferencia}` : c.diferencia) },
            { clave: 'pct', titulo: 'Exactitud', derecha: true, valor: (c) => c.ex.pct, render: (c) => (c.ex.pct === null ? <span className="badge-orange">Físico = 0</span> : porcentaje(c.ex.pct, 2)) },
          ]} />
      </Seccion>
    </div>
  );
}

function Movimientos() {
  const { movimientos } = useDatos();
  const [tipo, setTipo] = useState('');
  const base = movimientos.filter((m) => m.cantidad !== 0);
  const filas = base.filter((m) => !tipo || (tipo === 'despacho' ? m.tipo.startsWith('despacho') : m.tipo === tipo));
  const ent = base.filter((m) => m.tipo === 'entrada').reduce((s, m) => s + m.cantidad, 0);
  const sal = base.filter((m) => m.tipo.startsWith('despacho')).reduce((s, m) => s + m.cantidad, 0);
  const mer = base.filter((m) => m.tipo === 'merma').reduce((s, m) => s + m.cantidad, 0);
  const aju = base.filter((m) => m.tipo === 'ajuste').reduce((s, m) => s + m.cantidad, 0);
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard etiqueta="Entradas" valor={`+${numero(ent)}`} tono="verde" />
        <StatCard etiqueta="Despachos" valor={numero(sal)} tono="azul" />
        <StatCard etiqueta="Mermas" valor={numero(mer)} tono="rojo" />
        <StatCard etiqueta="Ajustes" valor={`${aju > 0 ? '+' : ''}${numero(aju)}`} tono="naranja" />
      </div>
      <Seccion titulo="Entradas y salidas de productos" acciones={
        <div className="w-48"><Select etiqueta="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option><option value="entrada">Entradas</option><option value="despacho">Despachos</option><option value="merma">Mermas</option><option value="ajuste">Ajustes</option></Select></div>}>
        <DataTable filas={filas} getId={(m) => m.id} caption="Entradas y salidas" ordenInicial={{ clave: 'creadoEn', dir: 'desc' }} tamPagina={12}
          columnas={[
            { clave: 'creadoEn', titulo: 'Fecha', render: (m) => formatearFecha(m.fecha) },
            { clave: 'tipo', titulo: 'Operación' },
            { clave: 'productoNombre', titulo: 'Producto' },
            { clave: 'loteCodigo', titulo: 'Lote' },
            { clave: 'cantidad', titulo: 'Cantidad', derecha: true, render: (m) => (m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad) },
            { clave: 'descripcion', titulo: 'Descripción' },
          ]} />
      </Seccion>
    </div>
  );
}
