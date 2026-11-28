import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db, type SimulacionGuardada } from '../database/db';
import { useDatos } from '../hooks/useDatos';
import { Aviso, DataTable, PageHeader, Pestanas, Select, Seccion, Vacio } from '../components/ui';
import { BoxPlot, ChartCard, useGraf } from '../components/charts';
import { ExportSpss } from '../components/ExportSpss';
import { PALETA } from '../hooks/useTema';
import { ETIQUETA_MOTIVO } from '../models/constants';
import { histograma, resumir, variacionPorcentual, type Resumen } from '../statistics/descriptive';
import type { RegistroEvaluacion } from '../simulation/engine';
import { cargarRegistros } from '../services/simulaciones';
import { lunesDe, mesDe, formatearFecha, formatearFechaHora } from '../utils/dates';
import { numero, porcentaje, soles } from '../utils/format';

type Tab = 'sistema' | 'experimental';
const VARS: Record<string, { texto: string; f: (r: RegistroEvaluacion) => number | null; dec: number }> = {
  merma_pct: { texto: 'Merma (%)', f: (r) => r.mermaPct, dec: 2 },
  perdida_soles: { texto: 'Pérdida (S/)', f: (r) => r.perdidaSoles, dec: 2 },
  unidades_vencidas: { texto: 'Unidades vencidas', f: (r) => r.unidadesVencidas, dec: 1 },
  unidades_despachadas: { texto: 'Unidades despachadas', f: (r) => r.unidadesDespachadas, dec: 1 },
  exactitud_pct: { texto: 'Exactitud del inventario (%)', f: (r) => r.exactitudPct, dec: 2 },
};

export default function Reportes() {
  const [tab, setTab] = useState<Tab>('sistema');
  return (
    <>
      <PageHeader titulo="Reportes y estadísticas" descripcion="Estadística descriptiva calculada automáticamente y gráficos exportables en PNG de alta resolución para el informe y las diapositivas. No se calculan valores p: el análisis inferencial se hace en IBM SPSS." />
      <Pestanas valor={tab} onCambio={setTab} opciones={[{ id: 'sistema', texto: 'Mermas del sistema' }, { id: 'experimental', texto: 'Resultados experimentales' }]} />
      {tab === 'sistema' ? <Sistema /> : <Experimental />}
    </>
  );
}

function FilaResumen({ nombre, r, dec = 2 }: { nombre: string; r: Resumen; dec?: number }) {
  const f = (v: number | null) => (v === null ? '—' : numero(v, dec));
  return <tr><th scope="row" className="text-left font-medium">{nombre}</th><td className="num">{r.n}</td><td className="num">{f(r.media)}</td><td className="num">{f(r.mediana)}</td><td className="num">{f(r.desviacion)}</td><td className="num">{f(r.minimo)}</td><td className="num">{f(r.maximo)}</td><td className="num">{numero(r.suma, dec)}</td></tr>;
}
const CABECERA = <thead><tr><th scope="col">Grupo</th><th scope="col" className="text-right">n</th><th scope="col" className="text-right">Media</th><th scope="col" className="text-right">Mediana</th><th scope="col" className="text-right">Desv. estándar (muestral)</th><th scope="col" className="text-right">Mínimo</th><th scope="col" className="text-right">Máximo</th><th scope="col" className="text-right">Total</th></tr></thead>;

function Sistema() {
  const { mermas, productoPorId, categoriaPorId, lotes } = useDatos();
  const g = useGraf();
  const [agrupar, setAgrupar] = useState<'mes' | 'semana' | 'producto' | 'categoria' | 'lote'>('mes');
  const [solo, setSolo] = useState<'vencimiento' | 'todas'>('vencimiento');
  const base = useMemo(() => mermas.filter((m) => solo === 'todas' || m.motivo === 'vencimiento'), [mermas, solo]);
  const grupos = useMemo(() => {
    const m = new Map<string, { registros: number; unidades: number; perdida: number }>();
    for (const x of base) {
      const k = agrupar === 'mes' ? mesDe(x.fecha) : agrupar === 'semana' ? lunesDe(x.fecha) : agrupar === 'producto' ? productoPorId.get(x.productoId)?.nombre ?? '—'
        : agrupar === 'categoria' ? categoriaPorId.get(productoPorId.get(x.productoId)?.categoriaId ?? '')?.nombre ?? '—' : lotes.find((l) => l.id === x.loteId)?.codigo ?? '—';
      const v = m.get(k) ?? { registros: 0, unidades: 0, perdida: 0 };
      v.registros++; v.unidades += x.cantidad; v.perdida += x.perdida; m.set(k, v);
    }
    const temporal = agrupar === 'mes' || agrupar === 'semana';
    const arr = [...m.entries()].map(([grupo, v]) => ({ grupo: agrupar === 'semana' ? `Sem. ${formatearFecha(grupo)}` : grupo, clave: grupo, ...v }));
    arr.sort((a, b) => (temporal ? (a.clave < b.clave ? -1 : 1) : b.perdida - a.perdida));
    return arr.map((x, i) => ({ ...x, variacion: temporal && i > 0 ? variacionPorcentual(arr[i - 1].perdida, x.perdida) : null }));
  }, [base, agrupar, productoPorId, categoriaPorId, lotes]);
  const cantidades = base.map((m) => m.cantidad);
  const hist = histograma(cantidades).map((c) => ({ rango: `${numero(c.desde, 0)}–${numero(c.hasta, 0)}`, registros: c.conteo }));
  const porMotivo = Object.entries(ETIQUETA_MOTIVO).map(([k, v]) => ({ motivo: v, unidades: mermas.filter((m) => m.motivo === k).reduce((s, m) => s + m.cantidad, 0) })).filter((x) => x.unidades > 0);
  const COL = [PALETA.rojo, PALETA.naranja, PALETA.amarillo, PALETA.gris, PALETA.celeste];
  const temporal = agrupar === 'mes' || agrupar === 'semana';

  if (!mermas.length) return <div className="card"><Vacio titulo="Aún no hay mermas registradas">Registre mermas o cargue los datos de demostración para ver reportes del inventario.</Vacio></div>;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <Select etiqueta="Agrupar por" value={agrupar} onChange={(e) => setAgrupar(e.target.value as typeof agrupar)}><option value="mes">Mes</option><option value="semana">Semana</option><option value="producto">Producto</option><option value="categoria">Categoría</option><option value="lote">Lote</option></Select>
        <Select etiqueta="Mermas incluidas" value={solo} onChange={(e) => setSolo(e.target.value as typeof solo)}><option value="vencimiento">Solo por vencimiento</option><option value="todas">Todos los motivos</option></Select>
      </div>
      <Seccion titulo="Resumen por grupo">
        <DataTable filas={grupos} getId={(x) => x.clave} caption="Mermas por grupo" ordenInicial={undefined}
          columnas={[
            { clave: 'grupo', titulo: 'Grupo' }, { clave: 'registros', titulo: 'Registros', derecha: true },
            { clave: 'unidades', titulo: 'Unidades', derecha: true, render: (x) => numero(x.unidades) }, { clave: 'perdida', titulo: 'Pérdida', derecha: true, render: (x) => soles(x.perdida) },
            ...(temporal ? [{ clave: 'variacion', titulo: 'Variación de la pérdida', derecha: true, render: (x: (typeof grupos)[number]) => (x.variacion === null ? '—' : `${x.variacion > 0 ? '+' : ''}${numero(x.variacion, 1)} %`) }] : []),
          ]} />
      </Seccion>
      <Seccion titulo="Estadística descriptiva de la cantidad por registro de merma"><div className="overflow-x-auto rounded-lg border border-line"><table className="tabla"><caption className="sr-only">Estadística descriptiva</caption>{CABECERA}<tbody><FilaResumen nombre="Unidades por merma" r={resumir(cantidades)} /><FilaResumen nombre="Pérdida por merma (S/)" r={resumir(base.map((m) => m.perdida))} /></tbody></table></div></Seccion>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard titulo={`Pérdida por ${agrupar}`} archivo={`reporte-perdida-${agrupar}`}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={grupos} margin={{ top: 5, right: 12, left: 0, bottom: 30 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="grupo" tick={g.tick} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis tick={g.tick} width={64} tickFormatter={(v) => `S/ ${v}`} /><Tooltip {...g.tooltip} formatter={(v: number) => soles(v)} /><Bar dataKey="perdida" name="Pérdida" fill={PALETA.naranja} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Unidades descartadas por motivo" archivo="reporte-mermas-motivo">
          <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={porMotivo} dataKey="unidades" nameKey="motivo" innerRadius={55} outerRadius={95} paddingAngle={2} label={(e) => `${e.motivo}: ${e.unidades}`} labelLine={false}>{porMotivo.map((_, i) => <Cell key={i} fill={COL[i % COL.length]} stroke="none" />)}</Pie><Tooltip {...g.tooltip} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} /></PieChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Histograma de unidades por registro de merma" archivo="reporte-histograma-mermas" descripcion="Clases según la regla de Sturges.">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={hist} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="rango" tick={g.tick} /><YAxis allowDecimals={false} tick={g.tick} /><Tooltip {...g.tooltip} /><Bar dataKey="registros" name="Registros" fill={PALETA.azul} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Evolución temporal de las mermas" archivo="reporte-evolucion-temporal" vacio={!temporal} descripcion="Disponible al agrupar por mes o semana.">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={grupos} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" /><XAxis dataKey="grupo" tick={g.tick} /><YAxis tick={g.tick} /><Tooltip {...g.tooltip} /><Line dataKey="unidades" name="Unidades" stroke={PALETA.rojo} strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

function histPar(a: number[], b: number[]) {
  const h = histograma([...a, ...b]);
  const cuenta = (v: number[], c: { desde: number; hasta: number }, ultima: boolean) => v.filter((x) => x >= c.desde && (x < c.hasta || (ultima && x <= c.hasta))).length;
  return h.map((c, i) => ({ rango: `${numero(c.desde, 1)}–${numero(c.hasta, 1)}`, Pretest: cuenta(a, c, i === h.length - 1), Postest: cuenta(b, c, i === h.length - 1) }));
}

function Experimental() {
  const g = useGraf();
  const sims = useLiveQuery(() => db.simulaciones.orderBy('creadoEn').reverse().toArray(), [], [] as SimulacionGuardada[]) ?? [];
  const [id, setId] = useState('');
  const [v, setV] = useState('merma_pct');
  const [regs, setRegs] = useState<RegistroEvaluacion[]>([]);
  const sim = sims.find((s) => s.id === (id || sims[0]?.id));
  useEffect(() => { if (sim) cargarRegistros(sim.id).then(setRegs).catch(() => setRegs([])); else setRegs([]); }, [sim?.id]);

  const def = VARS[v];
  const pre = regs.filter((r) => r.etapa === 1).map(def.f).filter((x): x is number => x !== null);
  const post = regs.filter((r) => r.etapa === 2).map(def.f).filter((x): x is number => x !== null);
  const rPre = resumir(pre), rPost = resumir(post);
  const varMedia = rPre.media !== null && rPost.media !== null ? variacionPorcentual(rPre.media, rPost.media) : null;
  const hist = useMemo(() => histPar(pre, post), [pre.join(','), post.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const medias = [{ nombre: 'Pretest', valor: rPre.media ?? 0 }, { nombre: 'Postest', valor: rPost.media ?? 0 }];
  const serie = sim ? sim.seriePre.map((p, i) => ({ dia: p.dia + 1, Pretest: Math.round(p.perdidaAcum * 100) / 100, Postest: Math.round((sim.seriePost[i]?.perdidaAcum ?? 0) * 100) / 100 })) : [];

  if (!sim) return <div className="card"><Vacio titulo="Aún no hay simulaciones">Ejecute una simulación en el módulo Simulación experimental para generar estos reportes.</Vacio></div>;
  return (
    <div className="grid gap-4">
      <Aviso tipo="aviso" titulo="Datos sintéticos">Los reportes experimentales usan datos simulados (semilla {sim.config.semilla}); no provienen de una distribuidora real.</Aviso>
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-3xl">
        <Select etiqueta="Simulación" value={sim.id} onChange={(e) => setId(e.target.value)}>{sims.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {formatearFechaHora(s.creadoEn)}</option>)}</Select>
        <Select etiqueta="Variable" value={v} onChange={(e) => setV(e.target.value)}>{Object.entries(VARS).map(([k, x]) => <option key={k} value={k}>{x.texto}</option>)}</Select>
      </div>
      <Seccion titulo={`Estadística descriptiva: ${def.texto}`}>
        <div className="overflow-x-auto rounded-lg border border-line"><table className="tabla"><caption className="sr-only">Estadística descriptiva por etapa</caption>{CABECERA}<tbody><FilaResumen nombre="Pretest" r={rPre} dec={def.dec} /><FilaResumen nombre="Postest" r={rPost} dec={def.dec} /></tbody></table></div>
        <p className="mt-2 text-sm text-muted">Variación porcentual de la media (postest respecto a pretest): <strong className="text-fg">{varMedia === null ? 'No aplicable' : `${varMedia > 0 ? '+' : ''}${porcentaje(varMedia, 2)}`}</strong>. {v === 'exactitud_pct' && 'Los lotes con físico = 0 quedan fuera de esta variable.'}</p>
      </Seccion>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard titulo={`Media de ${def.texto.toLowerCase()}`} archivo={`experimental-media-${v}`}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={medias} margin={{ top: 15, right: 12, left: 0, bottom: 5 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="nombre" tick={g.tick} /><YAxis tick={g.tick} width={60} /><Tooltip {...g.tooltip} /><Bar dataKey="valor" name="Media" radius={[4, 4, 0, 0]}>{medias.map((d) => <Cell key={d.nombre} fill={d.nombre === 'Pretest' ? PALETA.naranja : PALETA.verde} />)}</Bar></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo={`Diagrama de caja: ${def.texto}`} archivo={`experimental-caja-${v}`} descripcion="Caja = cuartiles; línea gruesa = mediana; círculos = valores atípicos.">
          <BoxPlot oscuro={g.oscuro} grupos={[{ nombre: 'Pretest', valores: pre, color: PALETA.naranja }, { nombre: 'Postest', valores: post, color: PALETA.verde }]} />
        </ChartCard>
        <ChartCard titulo={`Histograma: ${def.texto}`} archivo={`experimental-histograma-${v}`} descripcion="Clases comunes para ambas etapas (regla de Sturges).">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={hist} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="rango" tick={g.tick} /><YAxis allowDecimals={false} tick={g.tick} /><Tooltip {...g.tooltip} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} /><Bar dataKey="Pretest" fill={PALETA.naranja} radius={[3, 3, 0, 0]} /><Bar dataKey="Postest" fill={PALETA.verde} radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Comparación económica: pérdida acumulada por día" archivo="experimental-perdida-acumulada">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={serie} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}><CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" /><XAxis dataKey="dia" tick={g.tick} /><YAxis tick={g.tick} width={70} tickFormatter={(x) => `S/ ${x}`} /><Tooltip {...g.tooltip} formatter={(x: number) => soles(x)} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} /><Line dataKey="Pretest" stroke={PALETA.naranja} strokeWidth={2.5} dot={false} /><Line dataKey="Postest" stroke={PALETA.verde} strokeWidth={2.5} dot={false} /></LineChart></ResponsiveContainer>
        </ChartCard>
      </div>
      {regs.length > 0 && <ExportSpss registros={regs} />}
    </div>
  );
}
