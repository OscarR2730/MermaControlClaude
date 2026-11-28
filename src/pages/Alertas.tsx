import { useMemo, useState } from 'react';
import { Check, Lightbulb, RotateCcw, Trash2 } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, EstadoBadge, NivelBadge, PageHeader, Select, StatCard, Vacio } from '../components/ui';
import { NIVELES } from '../models/constants';
import { atenderAlerta, descartarRemanente, reabrirAlerta } from '../services/operaciones';
import { numero, soles } from '../utils/format';

export default function Alertas() {
  const { alertas, atendidas, productoPorId, hoy, config } = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const [nivel, setNivel] = useState('');
  const [verBajo, setVerBajo] = useState(false);
  const [verAtendidas, setVerAtendidas] = useState(false);

  const ack = useMemo(() => new Set(atendidas.map((a) => a.id)), [atendidas]);
  const lista = alertas.filter((a) => (verBajo || a.nivelNum >= 1) && (!nivel || a.nivel === nivel) && (verAtendidas || !ack.has(`${a.loteId}:${a.nivel}`)));
  const cuenta = (n: string) => alertas.filter((a) => a.nivel === n && !ack.has(`${a.loteId}:${a.nivel}`)).length;
  const riesgoTotal = alertas.filter((a) => a.nivelNum >= 1 && !ack.has(`${a.loteId}:${a.nivel}`)).reduce((s, a) => s + (a.riesgoEconomico ?? 0), 0);

  const atender = async (loteId: string, n: (typeof NIVELES)[number]) => {
    const ok = await accion(async () => { await atenderAlerta(loteId, n, ''); return true; });
    if (ok) exito('Alerta marcada como atendida.');
  };
  const retirar = async (loteId: string, codigo: string) => {
    if (!(await confirmar({ titulo: 'Retirar lote vencido', peligro: true, confirmar: 'Retirar y registrar merma', mensaje: <>Se descartará todo el remanente del lote <strong>{codigo}</strong> como merma por vencimiento. Esta operación no se puede deshacer.</> }))) return;
    const m = await accion(() => descartarRemanente(loteId, hoy));
    if (m) exito(`Merma ${m.codigo} registrada: ${numero(m.cantidad)} unidades.`);
  };

  return (
    <>
      <PageHeader titulo="Alertas inteligentes" descripcion="Alertas preventivas basadas en reglas transparentes: proximidad al vencimiento, cantidad disponible, historial de salidas y cola FEFO. No usan aprendizaje automático." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {NIVELES.slice(1).reverse().map((n) => <StatCard key={n} etiqueta={`Riesgo ${n}`} valor={cuenta(n)} tono={n === 'critico' ? 'rojo' : n === 'alto' ? 'naranja' : 'amarillo'} nota="Pendientes" />)}
        <StatCard etiqueta="Valor en riesgo estimado" valor={soles(riesgoTotal)} tono="naranja" nota="Solo lotes con predicción" />
        <StatCard etiqueta="Parámetros" valor={`${config.ventanaVelocidadDias} d`} nota={`Mín. ${config.minDespachosHistorial} despachos de historial`} />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-[14rem_1fr] sm:items-end">
        <Select etiqueta="Nivel de riesgo" value={nivel} onChange={(e) => setNivel(e.target.value)}><option value="">Todos</option>{NIVELES.map((n) => <option key={n} value={n}>{n[0].toUpperCase() + n.slice(1)}</option>)}</Select>
        <div className="flex flex-wrap gap-4 pb-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={verBajo} onChange={(e) => setVerBajo(e.target.checked)} />Incluir riesgo bajo</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={verAtendidas} onChange={(e) => setVerAtendidas(e.target.checked)} />Incluir atendidas</label>
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="card"><Vacio titulo="No hay alertas con estos filtros">Cuando un lote se acerque a su vencimiento o la rotación del producto sea baja, aparecerá aquí con su explicación.</Vacio></div>
      ) : (
        <ul className="grid gap-3">
          {lista.map((a) => {
            const atendida = ack.has(`${a.loteId}:${a.nivel}`);
            return (
              <li key={a.loteId} className={`card p-4 ${atendida ? 'opacity-70' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{productoPorId.get(a.productoId)?.nombre ?? '—'} <span className="font-normal text-muted">· lote {a.codigo}</span></p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2"><NivelBadge nivel={a.nivel} /><EstadoBadge estado={a.estado} />{atendida && <span className="badge-gray">Atendida</span>}{a.posicionCola && <span className="badge-blue">Cola FEFO: #{a.posicionCola}</span>}</div>
                  </div>
                  <div className="flex gap-2">
                    {a.diasRestantes < 0 && <button className="btn-danger btn-sm" onClick={() => retirar(a.loteId, a.codigo)}><Trash2 className="h-3.5 w-3.5" aria-hidden />Retirar</button>}
                    {atendida ? <button className="btn-secondary btn-sm" onClick={() => accion(async () => { await reabrirAlerta(a.loteId, a.nivel); return true; })}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Reabrir</button>
                      : a.nivelNum >= 1 && <button className="btn-secondary btn-sm" onClick={() => atender(a.loteId, a.nivel)}><Check className="h-3.5 w-3.5" aria-hidden />Marcar atendida</button>}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                  <div><dt className="text-xs text-muted">Días restantes</dt><dd className="font-medium tabular-nums">{a.diasRestantes}</dd></div>
                  <div><dt className="text-xs text-muted">Disponible</dt><dd className="font-medium tabular-nums">{numero(a.disponible)}</dd></div>
                  <div><dt className="text-xs text-muted">Salida diaria prom.</dt><dd className="font-medium tabular-nums">{a.velocidadDiaria === null ? 'Información insuficiente' : `${numero(a.velocidadDiaria, 1)} u/día`}</dd></div>
                  <div><dt className="text-xs text-muted">Unidades en riesgo</dt><dd className="font-medium tabular-nums">{a.unidadesEnRiesgo === null ? '—' : numero(a.unidadesEnRiesgo)}</dd></div>
                  <div><dt className="text-xs text-muted">Riesgo económico</dt><dd className="font-medium tabular-nums">{a.riesgoEconomico === null ? '—' : soles(a.riesgoEconomico)}</dd></div>
                </dl>
                <p className="mt-3 rounded-lg bg-bg p-3 text-sm"><span className="font-medium">Por qué se generó: </span>{a.explicacion}</p>
                {!a.historialSuficiente && a.diasRestantes >= 0 && <div className="mt-2"><Aviso tipo="aviso">Predicción con información insuficiente: se aplicaron solo reglas de proximidad al vencimiento.</Aviso></div>}
                {a.recomendaciones.length > 0 && (
                  <ul className="mt-3 grid gap-1 text-sm">
                    {a.recomendaciones.map((r) => <li key={r} className="flex items-start gap-2"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-yellow-600" aria-hidden />{r}</li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Las recomendaciones son sugerencias: el sistema no ejecuta promociones ni cambia pedidos de forma automática.</p>
    </>
  );
}
