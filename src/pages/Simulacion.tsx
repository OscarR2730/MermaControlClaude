import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FastForward, FlaskConical, Pause, Play, RotateCcw, SkipForward, Trash2 } from 'lucide-react';
import { db, type SimulacionGuardada } from '../database/db';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, Input, Numero, PageHeader, Pestanas, Select, Seccion, StatCard, Vacio } from '../components/ui';
import { ChartCard, useGraf } from '../components/charts';
import { ConfigSimForm } from '../components/ConfigSimForm';
import { ResultadosSim } from '../components/ResultadosSim';
import { PALETA } from '../hooks/useTema';
import { CONFIG_SIM_DEFECTO, validarConfigSimulacion, type ConfigSimulacion } from '../simulation/config';
import { ejecutarSensibilidad, MotorSimulacion, resumenColumna, type FilaSensibilidad } from '../simulation/runner';
import { ORDEN_EVENTOS_DIARIOS, type RegistroEvaluacion } from '../simulation/engine';
import { cargarRegistros, eliminarSimulacion, guardarSimulacion } from '../services/simulaciones';
import { aCSV } from '../utils/csv';
import { descargarTexto } from '../utils/download';
import { formatearFecha, formatearFechaHora } from '../utils/dates';
import { numero, soles } from '../utils/format';

type Tab = 'config' | 'ejecucion' | 'resultados' | 'sensibilidad' | 'guardadas';
type Vel = 'lento' | 'normal' | 'rapido' | 'maximo';
const VEL: Record<Vel, { ms: number; dias: number; texto: string }> = {
  lento: { ms: 700, dias: 1, texto: 'Lento (1 día por 0,7 s)' }, normal: { ms: 250, dias: 1, texto: 'Normal (1 día por 0,25 s)' },
  rapido: { ms: 100, dias: 4, texto: 'Rápido (4 días por 0,1 s)' }, maximo: { ms: 0, dias: 9999, texto: 'Máxima (todo el periodo)' },
};

export default function Simulacion() {
  const { hoy } = useDatos();
  const { exito, error, confirmar } = useFeedback();
  const accion = useAccion();
  const g = useGraf();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('ver') ? 'resultados' : 'config');
  const [cfg, setCfg] = useState<ConfigSimulacion>(CONFIG_SIM_DEFECTO);
  const [nombre, setNombre] = useState('');
  const [vel, setVel] = useState<Vel>('normal');
  const motor = useRef<MotorSimulacion | null>(null);
  const [, setTick] = useState(0);
  const [corriendo, setCorriendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [selId, setSelId] = useState<string | null>(params.get('ver'));
  const [registros, setRegistros] = useState<RegistroEvaluacion[]>([]);

  const sims = useLiveQuery(() => db.simulaciones.orderBy('creadoEn').reverse().toArray(), [], [] as SimulacionGuardada[]) ?? [];
  const sel = sims.find((s) => s.id === (selId ?? sims[0]?.id));
  useEffect(() => { if (sel) cargarRegistros(sel.id).then(setRegistros).catch(() => setRegistros([])); else setRegistros([]); }, [sel?.id]);

  const m = motor.current;
  const enCurso = !!m && !m.terminado;
  const errores = useMemo(() => validarConfigSimulacion(cfg), [cfg]);

  const finalizar = useCallback(async (mot: MotorSimulacion) => {
    setCorriendo(false);
    setGuardando(true);
    const id = await accion(() => guardarSimulacion(mot.resultado(), nombre.trim() || `Simulación semilla ${mot.config.semilla}`, hoy));
    setGuardando(false);
    if (id) { setSelId(id); setParams({ ver: id }, { replace: true }); setTab('resultados'); exito('Simulación finalizada y guardada con su historial de eventos.'); }
  }, [accion, exito, hoy, nombre, setParams]);

  // Bucle de ejecución: avanza días según la velocidad elegida.
  useEffect(() => {
    if (!corriendo) return;
    const v = VEL[vel];
    const id = setInterval(() => {
      const mot = motor.current;
      if (!mot) return;
      mot.avanzarHasta(v.dias);
      setTick((t) => t + 1);
      if (mot.terminado) { clearInterval(id); void finalizar(mot); }
    }, Math.max(v.ms, 10));
    return () => clearInterval(id);
  }, [corriendo, vel, finalizar]);

  const crearMotor = (): MotorSimulacion | null => {
    if (errores.length) { error(errores[0]); return null; }
    try { motor.current = new MotorSimulacion(cfg); setTick((t) => t + 1); return motor.current; } catch (e) { error(e instanceof Error ? e.message : 'Configuración inválida.'); return null; }
  };
  const iniciar = () => { const mot = enCurso ? motor.current : crearMotor(); if (mot) { setTab('ejecucion'); setCorriendo(true); } };
  const paso = () => { const mot = enCurso ? motor.current! : crearMotor(); if (!mot) return; setTab('ejecucion'); mot.avanzarDia(); setTick((t) => t + 1); if (mot.terminado) void finalizar(mot); };
  const reiniciar = () => { setCorriendo(false); motor.current = null; setTick((t) => t + 1); };
  const completo = async () => {
    const mot = crearMotor(); if (!mot) return;
    setTab('ejecucion'); mot.avanzarHasta(mot.duracion); setTick((t) => t + 1); await finalizar(mot);
  };

  const borrar = async (s: SimulacionGuardada) => {
    if (!(await confirmar({ titulo: 'Eliminar simulación', peligro: true, confirmar: 'Eliminar', mensaje: `¿Eliminar "${s.nombre}" con sus ${numero(s.config.numLotes * 2)} registros y su historial de eventos?` }))) return;
    const ok = await accion(async () => { await eliminarSimulacion(s.id); return true; });
    if (ok) { exito('Simulación eliminada.'); if (selId === s.id) setSelId(null); }
  };

  const progreso = m ? Math.round((m.dia / m.duracion) * 100) : 0;
  const serieVivo = m ? m.pre.serie.map((p, i) => ({ dia: p.dia + 1, Pretest: p.vencidasAcum, Postest: m.post.serie[i]?.vencidasAcum ?? 0 })) : [];

  return (
    <>
      <PageHeader titulo="Simulación experimental" descripcion="Compara la gestión tradicional (pretest: FIFO manual, sin alertas) con la gestión inteligente (postest: FEFO, alertas y conteos digitales) sobre las mismas condiciones iniciales y la misma demanda." />
      <div className="mb-4"><Aviso tipo="aviso" titulo="Datos sintéticos">Las simulaciones usan datos sintéticos y supuestos declarados. No representan a una distribuidora real y no modifican el inventario de los demás módulos.</Aviso></div>
      <Pestanas valor={tab} onCambio={setTab} opciones={[
        { id: 'config', texto: 'Configuración' }, { id: 'ejecucion', texto: 'Ejecución' }, { id: 'resultados', texto: 'Resultados' },
        { id: 'sensibilidad', texto: 'Sensibilidad (semillas)' }, { id: 'guardadas', texto: `Guardadas (${sims.length})` },
      ]} />

      {tab === 'config' && (
        <div className="grid gap-4">
          <Seccion>
            <div className="flex flex-wrap items-end gap-3">
              <Input etiqueta="Nombre de la simulación" className="min-w-64 flex-1" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={`Simulación semilla ${cfg.semilla}`} />
              <button className="btn-secondary" onClick={() => setCfg(CONFIG_SIM_DEFECTO)} disabled={enCurso}><RotateCcw className="h-4 w-4" aria-hidden />Valores por defecto (8 semanas, 30 lotes)</button>
              <button className="btn-primary" onClick={iniciar} disabled={errores.length > 0}><Play className="h-4 w-4" aria-hidden />Ir a ejecutar</button>
            </div>
            {errores.length > 0 && <div className="mt-3"><Aviso tipo="error" titulo="Revise la configuración">{errores.map((e) => <p key={e}>{e}</p>)}</Aviso></div>}
            {enCurso && <p className="mt-3 text-sm text-muted">Hay una simulación en curso: reinícela para cambiar los parámetros.</p>}
          </Seccion>
          <ConfigSimForm cfg={cfg} onCambio={setCfg} deshabilitado={enCurso} />
          <Seccion titulo="Orden de los eventos de cada día simulado" descripcion="Se procesa siempre en este orden y de igual forma en ambos escenarios.">
            <ol className="list-decimal space-y-1 pl-5 text-sm">{ORDEN_EVENTOS_DIARIOS.map((o) => <li key={o}>{o.replace(/^\d+\.\s*/, '')}</li>)}</ol>
          </Seccion>
        </div>
      )}

      {tab === 'ejecucion' && (
        <div className="grid gap-4">
          <Seccion titulo="Control de la simulación">
            <div className="flex flex-wrap items-end gap-2">
              {corriendo ? <button className="btn-secondary" onClick={() => setCorriendo(false)}><Pause className="h-4 w-4" aria-hidden />Pausar</button>
                : <button className="btn-primary" onClick={iniciar} disabled={guardando || errores.length > 0}><Play className="h-4 w-4" aria-hidden />{enCurso ? 'Reanudar' : 'Iniciar'}</button>}
              <button className="btn-secondary" onClick={paso} disabled={corriendo || guardando || errores.length > 0}><SkipForward className="h-4 w-4" aria-hidden />Avanzar 1 día</button>
              <button className="btn-secondary" onClick={completo} disabled={corriendo || guardando || errores.length > 0}><FastForward className="h-4 w-4" aria-hidden />Ejecutar {cfg.duracionDias} días completos</button>
              <button className="btn-ghost" onClick={reiniciar} disabled={!m || guardando}><RotateCcw className="h-4 w-4" aria-hidden />Reiniciar</button>
              <div className="ml-auto w-56"><Select etiqueta="Velocidad" value={vel} onChange={(e) => setVel(e.target.value as Vel)}>{Object.entries(VEL).map(([k, v]) => <option key={k} value={k}>{v.texto}</option>)}</Select></div>
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-sm"><span>{m ? `Día ${Math.min(m.dia, m.duracion)} de ${m.duracion}` : 'Sin iniciar'}</span><span className="font-medium">{m ? `Fecha simulada: ${formatearFecha(m.fechaActual)}` : `Inicio: ${formatearFecha(cfg.fechaInicio)}`}</span></div>
              <div className="h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progreso} aria-label="Progreso de la simulación"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progreso}%` }} /></div>
              {guardando && <p className="mt-2 text-sm text-muted" role="status">Guardando resultados y eventos…</p>}
            </div>
          </Seccion>
          {m && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard etiqueta="Vencidas acumuladas · pretest" valor={numero(m.pre.serie.at(-1)?.vencidasAcum ?? 0)} tono="naranja" />
                <StatCard etiqueta="Vencidas acumuladas · postest" valor={numero(m.post.serie.at(-1)?.vencidasAcum ?? 0)} tono="verde" />
                <StatCard etiqueta="Pérdida acumulada · pretest" valor={soles(m.pre.serie.at(-1)?.perdidaAcum ?? 0)} tono="naranja" />
                <StatCard etiqueta="Pérdida acumulada · postest" valor={soles(m.post.serie.at(-1)?.perdidaAcum ?? 0)} tono="verde" nota={`${m.post.alertasGeneradas} alertas generadas`} />
              </div>
              <ChartCard titulo="Unidades vencidas acumuladas (en vivo)" archivo="simulacion-en-vivo" vacio={!serieVivo.length}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={serieVivo} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" /><XAxis dataKey="dia" tick={g.tick} /><YAxis tick={g.tick} width={60} /><Tooltip {...g.tooltip} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} />
                    <Line dataKey="Pretest" stroke={PALETA.naranja} strokeWidth={2.5} dot={false} isAnimationActive={false} /><Line dataKey="Postest" stroke={PALETA.verde} strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            </>
          )}
          {!m && <div className="card"><Vacio titulo="La simulación aún no se ha iniciado">Configure los parámetros y pulse Iniciar, Avanzar 1 día o Ejecutar días completos. Al terminar, los resultados y el historial de eventos se guardan automáticamente.</Vacio></div>}
        </div>
      )}

      {tab === 'resultados' && (
        <div className="grid gap-4">
          {sims.length > 1 && <div className="max-w-md"><Select etiqueta="Simulación" value={sel?.id ?? ''} onChange={(e) => { setSelId(e.target.value); setParams({ ver: e.target.value }, { replace: true }); }}>{sims.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {formatearFechaHora(s.creadoEn)}</option>)}</Select></div>}
          {sel && registros.length ? <ResultadosSim sim={sel} registros={registros} />
            : <div className="card"><Vacio titulo="Aún no hay resultados">Ejecute una simulación para generar el panel de comparación entre pretest y postest.</Vacio></div>}
        </div>
      )}

      {tab === 'sensibilidad' && <Sensibilidad cfg={cfg} />}

      {tab === 'guardadas' && (
        <Seccion titulo="Simulaciones guardadas" descripcion="Se conservan en este navegador junto con sus 60 registros y el historial de eventos de cada escenario.">
          <DataTable filas={sims} getId={(s) => s.id} caption="Simulaciones guardadas" vacio={<Vacio titulo="Aún no hay simulaciones guardadas" />} ordenInicial={undefined}
            columnas={[
              { clave: 'nombre', titulo: 'Nombre' }, { clave: 'creadoEn', titulo: 'Fecha', render: (s) => formatearFechaHora(s.creadoEn) },
              { clave: 'semilla', titulo: 'Semilla', derecha: true, valor: (s) => s.config.semilla },
              { clave: 'venc', titulo: 'Vencidas pre → post', derecha: true, ordenable: false, render: (s) => `${numero(s.pre.unidadesVencidas)} → ${numero(s.post.unidadesVencidas)}` },
              { clave: 'perd', titulo: 'Pérdida pre → post', derecha: true, ordenable: false, render: (s) => `${soles(s.pre.perdidaTotal)} → ${soles(s.post.perdidaTotal)}` },
            ]}
            acciones={(s) => (<>
              <button className="btn-secondary btn-sm" onClick={() => { setSelId(s.id); setParams({ ver: s.id }, { replace: true }); setTab('resultados'); }}>Ver</button>
              <button className="btn-ghost btn-sm text-red-600" onClick={() => borrar(s)} aria-label={`Eliminar ${s.nombre}`}><Trash2 className="h-4 w-4" /></button>
            </>)} />
        </Seccion>
      )}
    </>
  );
}

function Sensibilidad({ cfg }: { cfg: ConfigSimulacion }) {
  const { error, exito } = useFeedback();
  const [n, setN] = useState(10);
  const [inicial, setInicial] = useState(1);
  const [filas, setFilas] = useState<FilaSensibilidad[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const correr = () => {
    const errs = validarConfigSimulacion(cfg);
    if (errs.length) { error(`Configuración inválida: ${errs[0]}`); return; }
    if (!Number.isInteger(n) || n < 2 || n > 50) { error('Indique entre 2 y 50 semillas.'); return; }
    setOcupado(true);
    setTimeout(() => {
      try { setFilas(ejecutarSensibilidad(cfg, Array.from({ length: n }, (_, i) => inicial + i))); exito(`Se ejecutaron ${n} simulaciones.`); }
      catch (e) { error(e instanceof Error ? e.message : 'No se pudo ejecutar la sensibilidad.'); }
      setOcupado(false);
    }, 30);
  };
  const exportar = () => descargarTexto('sensibilidad_semillas.csv', aCSV(filas.map((f) => ({
    semilla: f.semilla, tasa_global_pre: f.tasaGlobalPre, tasa_global_post: f.tasaGlobalPost, vencidas_pre: f.vencidasPre, vencidas_post: f.vencidasPost, perdida_pre: f.perdidaPre, perdida_post: f.perdidaPost,
    reduccion_merma_fisica_pct: f.reduccionMermaFisicaPct, reduccion_perdida_pct: f.reduccionPerdidaPct, exactitud_pre: f.exactitudPre, exactitud_post: f.exactitudPost,
  })), ['semilla', 'tasa_global_pre', 'tasa_global_post', 'vencidas_pre', 'vencidas_post', 'perdida_pre', 'perdida_post', 'reduccion_merma_fisica_pct', 'reduccion_perdida_pct', 'exactitud_pre', 'exactitud_post']));
  const res = (k: keyof FilaSensibilidad, tit: string, suf = '') => { const r = resumenColumna(filas, k); return <tr key={k}><th scope="row" className="text-left font-medium">{tit}</th><td className="num">{r.n}</td><td className="num">{r.media === null ? '—' : `${numero(r.media, 2)}${suf}`}</td><td className="num">{r.desviacion === null ? '—' : `${numero(r.desviacion, 2)}${suf}`}</td></tr>; };
  return (
    <div className="grid gap-4">
      <Seccion titulo="Sensibilidad frente a la semilla" descripcion="Repite la configuración actual con distintas semillas (cada una genera otros lotes, fechas, costos y demanda) para ver cuánto varía el resultado. Estas ejecuciones no se guardan.">
        <div className="flex flex-wrap items-end gap-3">
          <Numero etiqueta="Número de semillas" className="w-40" min={2} max={50} valor={n} onCambio={setN} />
          <Numero etiqueta="Semilla inicial" className="w-40" valor={inicial} onCambio={setInicial} />
          <button className="btn-primary" onClick={correr} disabled={ocupado}><FlaskConical className="h-4 w-4" aria-hidden />{ocupado ? 'Ejecutando…' : 'Ejecutar'}</button>
          <button className="btn-secondary" onClick={exportar} disabled={!filas.length}><Download className="h-4 w-4" aria-hidden />Exportar CSV</button>
        </div>
      </Seccion>
      {filas.length > 0 && (
        <>
          <Seccion titulo="Resumen entre semillas">
            <div className="overflow-x-auto rounded-lg border border-line"><table className="tabla"><thead><tr><th scope="col">Medida</th><th scope="col" className="text-right">n válidos</th><th scope="col" className="text-right">Media</th><th scope="col" className="text-right">Desv. estándar muestral</th></tr></thead>
              <tbody>{res('reduccionMermaFisicaPct', 'Reducción relativa de mermas físicas', ' %')}{res('reduccionPerdidaPct', 'Reducción relativa de pérdidas', ' %')}{res('tasaGlobalPre', 'Tasa global de merma pretest', ' %')}{res('tasaGlobalPost', 'Tasa global de merma postest', ' %')}{res('exactitudPre', 'Exactitud pretest', ' %')}{res('exactitudPost', 'Exactitud postest', ' %')}</tbody></table></div>
            <p className="mt-2 text-xs text-muted">Las reducciones “no aplicables” (pretest = 0) se excluyen del resumen. Es una descripción de la variabilidad del simulador, no una prueba de significancia.</p>
          </Seccion>
          <Seccion titulo="Resultados por semilla">
            <DataTable filas={filas} getId={(f) => String(f.semilla)} caption="Sensibilidad por semilla" ordenInicial={{ clave: 'semilla', dir: 'asc' }}
              columnas={[
                { clave: 'semilla', titulo: 'Semilla', derecha: true },
                { clave: 'vencidasPre', titulo: 'Vencidas pre', derecha: true, render: (f) => numero(f.vencidasPre) }, { clave: 'vencidasPost', titulo: 'Vencidas post', derecha: true, render: (f) => numero(f.vencidasPost) },
                { clave: 'reduccionMermaFisicaPct', titulo: 'Reducción mermas', derecha: true, render: (f) => (f.reduccionMermaFisicaPct === null ? 'No aplicable' : `${numero(f.reduccionMermaFisicaPct, 2)} %`) },
                { clave: 'perdidaPre', titulo: 'Pérdida pre', derecha: true, render: (f) => soles(f.perdidaPre) }, { clave: 'perdidaPost', titulo: 'Pérdida post', derecha: true, render: (f) => soles(f.perdidaPost) },
                { clave: 'reduccionPerdidaPct', titulo: 'Reducción pérdida', derecha: true, render: (f) => (f.reduccionPerdidaPct === null ? 'No aplicable' : `${numero(f.reduccionPerdidaPct, 2)} %`) },
              ]} />
          </Seccion>
        </>
      )}
    </div>
  );
}
