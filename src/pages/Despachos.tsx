import { useMemo, useState } from 'react';
import { CheckCircle2, ListOrdered, Truck, XCircle } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, Numero, PageHeader, Pestanas, Select, Seccion, StatCard, Vacio, Area } from '../components/ui';
import { compararFEFO, evaluarSeleccionManual, planificarFEFO, porcentajeCumplimiento, validarCantidadEntera } from '../algorithms/fefo';
import { despachar } from '../services/operaciones';
import { formatearFecha } from '../utils/dates';
import { numero, porcentaje } from '../utils/format';

type Modo = 'fefo' | 'manual';

export default function Despachos() {
  const { productos, lotes, lotesVista, despachos, productoPorId, hoy } = useDatos();
  const { exito, aviso, confirmar } = useFeedback();
  const accion = useAccion();
  const [modo, setModo] = useState<Modo>('fefo');
  const [productoId, setProductoId] = useState('');
  const [cantidad, setCantidad] = useState(NaN);
  const [manual, setManual] = useState<Record<string, number>>({});
  const [obs, setObs] = useState('');

  const delProducto = useMemo(() => lotes.filter((l) => l.productoId === productoId), [lotes, productoId]);
  const vistaProd = lotesVista.filter((l) => l.productoId === productoId);
  const errCantidad = Number.isNaN(cantidad) ? null : validarCantidadEntera(cantidad);
  const plan = productoId && !Number.isNaN(cantidad) && !errCantidad ? planificarFEFO(delProducto, productoId, cantidad, hoy) : null;
  const sel = Object.entries(manual).map(([loteId, c]) => ({ loteId, cantidad: Number.isFinite(c) ? c : 0 })).filter((s) => s.cantidad > 0);
  const evalManual = productoId && sel.length ? evaluarSeleccionManual(sel, delProducto, productoId, hoy) : null;
  const cola = useMemo(() => [...vistaProd].filter((l) => l.estado !== 'agotado').sort(compararFEFO), [vistaProd]);
  const cumplimiento = porcentajeCumplimiento(despachos);

  const cambiarProducto = (id: string) => { setProductoId(id); setManual({}); setCantidad(NaN); };

  const confirmarFefo = async () => {
    if (!plan) return;
    const r = await accion(() => despachar({ productoId, tipo: 'fefo', cantidad, hoy, observacion: obs }));
    if (r) { exito(`Despacho ${r.despacho.codigo} confirmado: ${numero(r.despacho.cantidadDespachada)} unidades en ${r.asignaciones.length} lote(s).`); setCantidad(NaN); setObs(''); }
  };
  const confirmarManual = async () => {
    if (!evalManual || evalManual.errores.length) return;
    if (!evalManual.cumpleFEFO && !(await confirmar({ titulo: 'La selección no respeta FEFO', confirmar: 'Despachar de todos modos', mensaje: <>{evalManual.advertencias[0]} El incumplimiento quedará registrado en el historial. ¿Desea continuar?</> }))) return;
    const r = await accion(() => despachar({ productoId, tipo: 'manual', seleccion: sel, hoy, observacion: obs }));
    if (r) {
      exito(`Despacho manual ${r.despacho.codigo} registrado.`);
      if (!r.despacho.cumpleFEFO) aviso('Se registró un incumplimiento del criterio FEFO.');
      setManual({}); setObs('');
    }
  };

  const nombreLote = (id: string) => lotes.find((l) => l.id === id)?.codigo ?? id;
  const idealPor = new Map((evalManual?.ideal?.asignaciones ?? []).map((a) => [a.loteId, a.cantidad]));

  return (
    <>
      <PageHeader titulo="Despachos FEFO" descripcion="FEFO (First Expired, First Out): sale primero el lote que vence antes. El despacho manual representa la gestión tradicional y registra si incumple la prioridad." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard etiqueta="Despachos registrados" valor={numero(despachos.length)} Icono={Truck} />
        <StatCard etiqueta="Cumplimiento FEFO" valor={cumplimiento === null ? 'Sin despachos' : porcentaje(cumplimiento)} tono="verde" nota="Operaciones que respetaron el orden" />
        <StatCard etiqueta="Despachos FEFO" valor={numero(despachos.filter((d) => d.tipo === 'fefo').length)} tono="azul" />
        <StatCard etiqueta="Manuales que incumplen" valor={numero(despachos.filter((d) => d.tipo === 'manual' && !d.cumpleFEFO).length)} tono="naranja" />
      </div>

      <Seccion titulo="Nuevo despacho">
        <Pestanas valor={modo} onCambio={(m) => { setModo(m); setManual({}); }} opciones={[{ id: 'fefo', texto: 'Automático (FEFO)' }, { id: 'manual', texto: 'Manual (gestión tradicional)' }]} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select etiqueta="Producto" value={productoId} onChange={(e) => cambiarProducto(e.target.value)}>
            <option value="">Seleccione…</option>{productos.filter((p) => p.estado === 'activo').map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.nombre}</option>)}
          </Select>
          {modo === 'fefo' && <Numero etiqueta="Cantidad a despachar" min={1} step="1" valor={cantidad} onCambio={setCantidad} error={errCantidad ?? undefined} />}
        </div>

        {productoId && modo === 'fefo' && plan && (
          <div className="mt-4">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><ListOrdered className="h-4 w-4" aria-hidden />Lotes recomendados por FEFO</h4>
            {plan.suficiente ? (
              <DataTable filas={plan.asignaciones} getId={(a) => a.loteId} caption="Plan FEFO" tamPagina={20}
                columnas={[{ clave: 'codigo', titulo: 'Lote' }, { clave: 'fechaVencimiento', titulo: 'Vence', render: (a) => formatearFecha(a.fechaVencimiento) }, { clave: 'fechaIngreso', titulo: 'Ingreso', render: (a) => formatearFecha(a.fechaIngreso) }, { clave: 'cantidad', titulo: 'Cantidad asignada', derecha: true }]} />
            ) : <Aviso tipo="error" titulo="Stock insuficiente">Se solicitaron {numero(plan.solicitada)} unidades y solo hay {numero(plan.disponibleTotal)} elegibles. No se confirmará un despacho parcial.</Aviso>}
            {plan.excluidos.length > 0 && <p className="mt-2 text-xs text-muted">Excluidos: {plan.excluidos.map((e) => `${e.codigo} (${e.motivo.toLowerCase()})`).join(', ')}.</p>}
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Area etiqueta="Observación (opcional)" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
              <button className="btn-primary" disabled={!plan.suficiente} onClick={confirmarFefo}><CheckCircle2 className="h-4 w-4" aria-hidden />Confirmar despacho</button>
            </div>
          </div>
        )}

        {productoId && modo === 'manual' && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-muted">Indique cuántas unidades saca de cada lote. Los lotes se listan en orden FEFO; los vencidos o bloqueados no pueden usarse.</p>
            <DataTable filas={cola} getId={(l) => l.id} caption="Lotes del producto" tamPagina={20}
              vacio={<Vacio titulo="El producto no tiene lotes" />}
              columnas={[
                { clave: 'orden', titulo: 'Prioridad FEFO', ordenable: false, valor: (l) => cola.indexOf(l) + 1, render: (l) => `#${cola.indexOf(l) + 1}` },
                { clave: 'codigo', titulo: 'Lote' },
                { clave: 'fechaVencimiento', titulo: 'Vence', render: (l) => formatearFecha(l.fechaVencimiento) },
                { clave: 'cantidadDisponible', titulo: 'Disponible', derecha: true },
                { clave: 'estado', titulo: 'Situación', ordenable: false, render: (l) => (l.dias < 0 ? <span className="badge-solid-red">Vencido: bloqueado</span> : l.bloqueado ? <span className="badge-gray">Bloqueado</span> : <span className="badge-green">Elegible</span>) },
                { clave: 'tomar', titulo: 'Cantidad a despachar', ordenable: false, render: (l) => (
                  <input type="number" min={0} step={1} className="input w-28" aria-label={`Cantidad a despachar del lote ${l.codigo}`} disabled={l.dias < 0 || !!l.bloqueado || l.cantidadDisponible <= 0}
                    value={manual[l.id] ?? ''} onChange={(e) => setManual((m) => ({ ...m, [l.id]: e.target.value === '' ? 0 : Number(e.target.value) }))} />
                ) },
              ]} />
            {evalManual && (
              <div className="mt-4 grid gap-3">
                {evalManual.errores.map((e) => <Aviso key={e} tipo="error">{e}</Aviso>)}
                {!evalManual.errores.length && (evalManual.cumpleFEFO ? <Aviso tipo="exito">La selección respeta el orden FEFO.</Aviso> : <Aviso tipo="aviso" titulo="Incumple FEFO">{evalManual.advertencias[0]}</Aviso>)}
                {evalManual.ideal && (
                  <div>
                    <h4 className="mb-2 text-sm font-semibold">Comparación: selección manual frente a la recomendada por FEFO</h4>
                    <div className="overflow-x-auto rounded-lg border border-line">
                      <table className="tabla">
                        <thead><tr><th>Lote</th><th className="text-right">Manual</th><th className="text-right">FEFO recomendado</th><th>Diferencia</th></tr></thead>
                        <tbody>
                          {[...new Set([...sel.map((s) => s.loteId), ...idealPor.keys()])].map((id) => {
                            const m = sel.find((s) => s.loteId === id)?.cantidad ?? 0, f = idealPor.get(id) ?? 0;
                            return <tr key={id}><td>{nombreLote(id)}</td><td className="num">{m}</td><td className="num">{f}</td><td>{m === f ? <span className="badge-green"><CheckCircle2 className="h-3 w-3" aria-hidden />Coincide</span> : <span className="badge-orange"><XCircle className="h-3 w-3" aria-hidden />Distinto ({m - f > 0 ? '+' : ''}{m - f})</span>}</td></tr>;
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Area etiqueta="Observación (opcional)" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
              <button className="btn-primary" disabled={!evalManual || evalManual.errores.length > 0} onClick={confirmarManual}><Truck className="h-4 w-4" aria-hidden />Registrar despacho manual</button>
            </div>
          </div>
        )}
      </Seccion>

      <div className="mt-5">
        <Seccion titulo="Historial de despachos">
          <DataTable filas={despachos} getId={(d) => d.id} caption="Despachos" ordenInicial={{ clave: 'creadoEn', dir: 'desc' }} tamPagina={10}
            vacio={<Vacio titulo="Aún no hay despachos" />}
            columnas={[
              { clave: 'codigo', titulo: 'Código' },
              { clave: 'creadoEn', titulo: 'Fecha', render: (d) => formatearFecha(d.fecha) },
              { clave: 'producto', titulo: 'Producto', valor: (d) => productoPorId.get(d.productoId)?.nombre },
              { clave: 'tipo', titulo: 'Tipo', render: (d) => (d.tipo === 'fefo' ? <span className="badge-blue">FEFO automático</span> : <span className="badge-gray">Manual</span>) },
              { clave: 'cantidadDespachada', titulo: 'Unidades', derecha: true, render: (d) => numero(d.cantidadDespachada) },
              { clave: 'cumpleFEFO', titulo: 'Cumple FEFO', valor: (d) => (d.cumpleFEFO ? 1 : 0), render: (d) => (d.cumpleFEFO ? <span className="badge-green"><CheckCircle2 className="h-3 w-3" aria-hidden />Sí</span> : <span className="badge-orange"><XCircle className="h-3 w-3" aria-hidden />No</span>) },
              { clave: 'observacion', titulo: 'Observación' },
            ]} />
        </Seccion>
      </div>
    </>
  );
}
