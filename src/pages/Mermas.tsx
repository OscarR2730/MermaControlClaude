import { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, Input, Modal, Numero, PageHeader, Area, Select, Seccion, StatCard, Vacio } from '../components/ui';
import { ETIQUETA_MOTIVO } from '../models/constants';
import type { MotivoMerma } from '../models/types';
import { perdidaEconomica, porcentajeMerma, validarMerma } from '../algorithms/waste';
import { descartarRemanente, registrarMerma } from '../services/operaciones';
import { aCSV } from '../utils/csv';
import { descargarTexto } from '../utils/download';
import { formatearFecha } from '../utils/dates';
import { numero, porcentaje, soles } from '../utils/format';

export default function Mermas() {
  const { mermas, lotesVista, productoPorId, hoy, lotes } = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [producto, setProducto] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const filas = useMemo(() => mermas.filter((m) => (!motivo || m.motivo === motivo) && (!producto || m.productoId === producto) && (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta)), [mermas, motivo, producto, desde, hasta]);
  const venc = mermas.filter((m) => m.motivo === 'vencimiento');
  const otras = mermas.filter((m) => m.motivo !== 'vencimiento');
  const inicialTotal = lotes.reduce((s, l) => s + l.cantidadInicial, 0);
  const uVenc = venc.reduce((s, m) => s + m.cantidad, 0);
  const vencidosPendientes = lotesVista.filter((l) => l.estado === 'vencido');

  const exportar = () => descargarTexto('mermas.csv', aCSV(filas.map((m) => ({
    codigo: m.codigo, fecha: m.fecha, producto: productoPorId.get(m.productoId)?.nombre, lote: lotesVista.find((l) => l.id === m.loteId)?.codigo, cantidad: m.cantidad,
    costo_unitario: m.costoUnitario, perdida_soles: m.perdida, motivo: ETIQUETA_MOTIVO[m.motivo], observaciones: m.observaciones,
  })), ['codigo', 'fecha', 'producto', 'lote', 'cantidad', 'costo_unitario', 'perdida_soles', 'motivo', 'observaciones']));

  const retirarTodos = async () => {
    if (!(await confirmar({ titulo: 'Retirar lotes vencidos', peligro: true, confirmar: 'Retirar y registrar', mensaje: `Se descartará el remanente de ${vencidosPendientes.length} lote(s) vencido(s) como merma por vencimiento.` }))) return;
    const ok = await accion(async () => { for (const l of vencidosPendientes) await descartarRemanente(l.id, hoy); return true; });
    if (ok) exito('Lotes vencidos retirados y mermas registradas.');
  };

  return (
    <>
      <PageHeader titulo="Registro de mermas" descripcion="Las mermas por vencimiento se distinguen de otros descartes porque la investigación se centra en la caducidad. Registrar una merma descuenta el stock del lote una sola vez."
        acciones={<>
          {vencidosPendientes.length > 0 && <button className="btn-secondary" onClick={retirarTodos}><Trash2 className="h-4 w-4" aria-hidden />Retirar vencidos ({vencidosPendientes.length})</button>}
          <button className="btn-secondary" onClick={exportar} disabled={!filas.length}><Download className="h-4 w-4" aria-hidden />Exportar CSV</button>
          <button className="btn-primary" onClick={() => setAbierto(true)} disabled={!lotesVista.some((l) => l.cantidadDisponible > 0)}><Plus className="h-4 w-4" aria-hidden />Registrar merma</button>
        </>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard etiqueta="Unidades vencidas descartadas" valor={numero(uVenc)} tono="rojo" />
        <StatCard etiqueta="Pérdida por vencimiento" valor={soles(venc.reduce((s, m) => s + m.perdida, 0))} tono="rojo" />
        <StatCard etiqueta="% de merma por vencimiento" valor={porcentaje(porcentajeMerma(uVenc, inicialTotal), 2)} tono="naranja" nota="Descartadas por vencimiento / cantidad inicial de todos los lotes" />
        <StatCard etiqueta="Otras mermas (no vencimiento)" valor={soles(otras.reduce((s, m) => s + m.perdida, 0))} nota={`${numero(otras.reduce((s, m) => s + m.cantidad, 0))} unidades`} />
      </div>
      <Seccion titulo="Historial de mermas">
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}><option value="">Todos</option>{Object.entries(ETIQUETA_MOTIVO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Select etiqueta="Producto" value={producto} onChange={(e) => setProducto(e.target.value)}><option value="">Todos</option>{[...productoPorId.values()].map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</Select>
          <Input etiqueta="Desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          <Input etiqueta="Hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <DataTable filas={filas} getId={(m) => m.id} caption="Mermas registradas" ordenInicial={{ clave: 'creadoEn', dir: 'desc' }} tamPagina={10}
          vacio={<Vacio titulo="Aún no hay mermas registradas" />}
          columnas={[
            { clave: 'codigo', titulo: 'Código' },
            { clave: 'creadoEn', titulo: 'Fecha', render: (m) => formatearFecha(m.fecha) },
            { clave: 'producto', titulo: 'Producto', valor: (m) => productoPorId.get(m.productoId)?.nombre },
            { clave: 'lote', titulo: 'Lote', valor: (m) => lotesVista.find((l) => l.id === m.loteId)?.codigo },
            { clave: 'cantidad', titulo: 'Cantidad', derecha: true, render: (m) => numero(m.cantidad) },
            { clave: 'costoUnitario', titulo: 'Costo unit.', derecha: true, render: (m) => soles(m.costoUnitario) },
            { clave: 'perdida', titulo: 'Pérdida', derecha: true, render: (m) => soles(m.perdida) },
            { clave: 'motivo', titulo: 'Motivo', render: (m) => <span className={m.motivo === 'vencimiento' ? 'badge-red' : 'badge-gray'}>{ETIQUETA_MOTIVO[m.motivo]}</span> },
            { clave: 'observaciones', titulo: 'Observaciones' },
          ]} />
      </Seccion>
      <div className="mt-5">
        <Seccion titulo="Merma por lote" descripcion="% de merma = unidades descartadas por vencimiento / cantidad inicial del lote × 100. Pérdida = unidades × costo unitario.">
          <DataTable filas={lotesVista.filter((l) => l.descartadaVencimiento > 0)} getId={(l) => l.id} caption="Merma por lote" ordenInicial={{ clave: 'merma', dir: 'desc' }}
            vacio={<Vacio titulo="Ningún lote tiene unidades descartadas por vencimiento" />}
            columnas={[
              { clave: 'codigo', titulo: 'Lote' }, { clave: 'producto', titulo: 'Producto', valor: (l) => l.producto?.nombre },
              { clave: 'cantidadInicial', titulo: 'Cantidad inicial', derecha: true, render: (l) => numero(l.cantidadInicial) },
              { clave: 'descartadaVencimiento', titulo: 'Descartadas por vencimiento', derecha: true, render: (l) => numero(l.descartadaVencimiento) },
              { clave: 'merma', titulo: '% de merma', derecha: true, valor: (l) => porcentajeMerma(l.descartadaVencimiento, l.cantidadInicial), render: (l) => porcentaje(porcentajeMerma(l.descartadaVencimiento, l.cantidadInicial), 2) },
              { clave: 'perdida', titulo: 'Pérdida', derecha: true, valor: (l) => perdidaEconomica(l.descartadaVencimiento, l.costoUnitario), render: (l) => soles(perdidaEconomica(l.descartadaVencimiento, l.costoUnitario)) },
            ]} />
        </Seccion>
      </div>
      {abierto && <FormularioMerma onCerrar={() => setAbierto(false)} />}
    </>
  );
}

function FormularioMerma({ onCerrar }: { onCerrar: () => void }) {
  const { lotesVista, hoy } = useDatos();
  const { exito } = useFeedback();
  const accion = useAccion();
  const [loteId, setLoteId] = useState('');
  const [cantidad, setCantidad] = useState(NaN);
  const [motivo, setMotivo] = useState<MotivoMerma>('vencimiento');
  const [obs, setObs] = useState('');
  const [intento, setIntento] = useState(false);
  const lote = lotesVista.find((l) => l.id === loteId);
  const error = lote ? validarMerma(lote, cantidad, motivo, hoy) : loteId === '' ? 'Seleccione un lote.' : null;

  const guardar = async () => {
    setIntento(true);
    if (error || !lote) return;
    const m = await accion(() => registrarMerma({ loteId, cantidad, motivo, observaciones: obs, hoy }));
    if (m) { exito(`Merma ${m.codigo} registrada: ${soles(m.perdida)}.`); onCerrar(); }
  };
  return (
    <Modal abierto titulo="Registrar merma" onCerrar={onCerrar} pie={<><button className="btn-secondary" onClick={onCerrar}>Cancelar</button><button className="btn-primary" onClick={guardar}>Registrar merma</button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select etiqueta="Lote" className="sm:col-span-2" value={loteId} onChange={(e) => setLoteId(e.target.value)}>
          <option value="">Seleccione…</option>
          {lotesVista.filter((l) => l.cantidadDisponible > 0).map((l) => <option key={l.id} value={l.id}>{l.codigo} · {l.producto?.nombre} · {l.cantidadDisponible} u · {l.estado === 'vencido' ? 'VENCIDO' : `${l.dias} d`}</option>)}
        </Select>
        <Select etiqueta="Motivo del descarte" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoMerma)}>{Object.entries(ETIQUETA_MOTIVO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Numero etiqueta="Cantidad descartada" min={1} step="1" valor={cantidad} onCambio={setCantidad} error={intento && error ? error : undefined} />
        <Area etiqueta="Observaciones" className="sm:col-span-2" value={obs} onChange={(e) => setObs(e.target.value)} />
      </div>
      {lote && Number.isInteger(cantidad) && cantidad > 0 && (
        <div className="mt-4"><Aviso>Pérdida económica: <strong>{soles(perdidaEconomica(cantidad, lote.costoUnitario))}</strong> ({numero(cantidad)} × {soles(lote.costoUnitario)}). {motivo === 'vencimiento' ? <>Equivale al {porcentaje(porcentajeMerma(cantidad, lote.cantidadInicial), 2)} de la cantidad inicial del lote.</> : 'No cuenta como merma por vencimiento.'}</Aviso></div>
      )}
    </Modal>
  );
}
