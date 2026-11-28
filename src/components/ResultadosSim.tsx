import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Aviso, DataTable, Select, Seccion, StatCard } from './ui';
import { ChartCard, useGraf } from './charts';
import { ExportSpss } from './ExportSpss';
import type { SimulacionGuardada } from '../database/db';
import type { RegistroEvaluacion } from '../simulation/engine';
import { PALETA } from '../hooks/useTema';
import { numero, porcentaje, soles } from '../utils/format';

const fmtPP = (n: number | null) => (n === null ? 'No aplicable' : `${n > 0 ? '+' : ''}${numero(n, 2)} pp`);
const fmtRed = (n: number | null) => (n === null ? 'No aplicable' : `${numero(n, 2)} %`);

/** Panel de comparación pretest vs. postest de una simulación finalizada. Muestra siempre los valores reales obtenidos. */
export function ResultadosSim({ sim, registros }: { sim: SimulacionGuardada; registros: RegistroEvaluacion[] }) {
  const g = useGraf();
  const [etapa, setEtapa] = useState('');
  const a = sim.pre, b = sim.post, c = sim.comparacion;
  const filas = useMemo(() => registros.filter((r) => !etapa || String(r.etapa) === etapa), [registros, etapa]);

  const tabla: { ind: string; pre: string; post: string; nota?: string }[] = [
    { ind: 'Lotes evaluados', pre: numero(a.lotesEvaluados), post: numero(b.lotesEvaluados) },
    { ind: 'Cantidad inicial de productos (u)', pre: numero(a.cantidadInicial), post: numero(b.cantidadInicial), nota: 'Idéntica por diseño' },
    { ind: 'Unidades despachadas', pre: numero(a.unidadesDespachadas), post: numero(b.unidadesDespachadas) },
    { ind: 'Unidades vencidas', pre: numero(a.unidadesVencidas), post: numero(b.unidadesVencidas) },
    { ind: '% promedio de merma por lote', pre: porcentaje(a.mermaPromedioPorLotePct, 2), post: porcentaje(b.mermaPromedioPorLotePct, 2), nota: 'Promedio de los % de cada lote' },
    { ind: 'Tasa global de merma', pre: porcentaje(a.tasaGlobalMermaPct, 2), post: porcentaje(b.tasaGlobalMermaPct, 2), nota: 'Σ vencidas / Σ cantidad inicial' },
    { ind: 'Pérdidas económicas totales', pre: soles(a.perdidaTotal), post: soles(b.perdidaTotal) },
    { ind: 'Pérdida económica promedio por lote', pre: a.perdidaPromedioPorLote === null ? '—' : soles(a.perdidaPromedioPorLote), post: b.perdidaPromedioPorLote === null ? '—' : soles(b.perdidaPromedioPorLote) },
    { ind: 'Exactitud del inventario (media por lote)', pre: porcentaje(a.exactitudMediaPct, 2), post: porcentaje(b.exactitudMediaPct, 2), nota: 'Fotografía del último cierre con stock físico' },
    { ind: 'Casos con físico = 0 (concordantes / con discrepancia)', pre: `${a.fisicoCeroConcordantes} / ${a.fisicoCeroDiscrepantes}`, post: `${b.fisicoCeroConcordantes} / ${b.fisicoCeroDiscrepantes}`, nota: 'Se excluyen del promedio de exactitud' },
    { ind: 'Cumplimiento FEFO', pre: porcentaje(a.cumplimientoFEFOPct, 1), post: porcentaje(b.cumplimientoFEFOPct, 1), nota: `${a.operacionesDespacho} / ${b.operacionesDespacho} operaciones de despacho` },
    { ind: 'Alertas generadas', pre: numero(a.alertasGeneradas), post: numero(b.alertasGeneradas), nota: 'El pretest no tiene alertas' },
    { ind: 'Satisfacción de la demanda', pre: porcentaje(a.satisfaccionDemandaPct, 1), post: porcentaje(b.satisfaccionDemandaPct, 1), nota: 'Demanda atendida / demanda total' },
  ];

  const barras = (fn: (m: typeof a) => number | null) => [{ nombre: 'Pretest', valor: fn(a) ?? 0 }, { nombre: 'Postest', valor: fn(b) ?? 0 }];
  const cmp = (titulo: string, datos: { nombre: string; valor: number }[], fmt?: (v: number) => string, archivo = titulo) => (
    <ChartCard titulo={titulo} archivo={archivo.toLowerCase().replace(/[^a-z0-9]+/g, '-')} alto={240}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{ top: 15, right: 12, left: 0, bottom: 5 }}>
          <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="nombre" tick={g.tick} /><YAxis tick={g.tick} width={64} tickFormatter={fmt} />
          <Tooltip {...g.tooltip} formatter={(v: number) => (fmt ? fmt(v) : numero(v, 2))} />
          <Bar dataKey="valor" name={titulo} radius={[4, 4, 0, 0]} label={{ position: 'top', fill: g.c.texto, fontSize: 11, formatter: (v: number) => (fmt ? fmt(v) : numero(v, 1)) }}>
            {datos.map((d) => <Cell key={d.nombre} fill={d.nombre === 'Pretest' ? PALETA.naranja : PALETA.verde} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );

  const serie = sim.seriePre.map((p, i) => ({ dia: p.dia + 1, Pretest: p.vencidasAcum, Postest: sim.seriePost[i]?.vencidasAcum ?? 0, PretestS: p.perdidaAcum, PostestS: sim.seriePost[i]?.perdidaAcum ?? 0 }));

  return (
    <div className="grid gap-4">
      <Aviso tipo="aviso" titulo="Datos sintéticos">Todos los resultados provienen de datos sintéticos y condiciones simuladas (semilla {sim.config.semilla}, {sim.config.duracionDias} días, {sim.config.numLotes} lotes por escenario). No representan resultados de una distribuidora real. Los valores mostrados son los obtenidos por el simulador, sean o no favorables al sistema inteligente.</Aviso>
      {sim.config.promocionesActivas && <Aviso tipo="aviso" titulo="Incluye acciones comerciales simuladas">Esta simulación activó promociones derivadas de alertas ({numero(b.unidadesPromocion)} unidades promocionadas; costo de descuento supuesto {soles(b.costoPromocion)}, no incluido en las pérdidas). Son supuestos adicionales: evalúe este resultado por separado del que usa solo FEFO y alertas informativas.</Aviso>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard etiqueta="Reducción relativa de mermas físicas" valor={fmtRed(c.reduccionMermaFisicaPct)} tono={c.reduccionMermaFisicaPct !== null && c.reduccionMermaFisicaPct < 0 ? 'rojo' : 'verde'} nota={`${numero(a.unidadesVencidas)} → ${numero(b.unidadesVencidas)} unidades`} />
        <StatCard etiqueta="Reducción relativa de pérdidas" valor={fmtRed(c.reduccionPerdidaPct)} tono={c.reduccionPerdidaPct !== null && c.reduccionPerdidaPct < 0 ? 'rojo' : 'verde'} nota={`${soles(a.perdidaTotal)} → ${soles(b.perdidaTotal)}`} />
        <StatCard etiqueta="Diferencia monetaria (pre − post)" valor={soles(c.diferenciaMonetaria)} tono={c.diferenciaMonetaria < 0 ? 'rojo' : 'verde'} nota="Positivo: el postest perdió menos" />
        <StatCard etiqueta="Cambio en la exactitud" valor={fmtPP(c.exactitudDifPP)} tono="azul" nota="Postest − pretest, en puntos porcentuales" />
      </div>

      <Seccion titulo="Tabla comparativa">
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="tabla"><caption className="sr-only">Comparación de indicadores entre pretest y postest</caption>
            <thead><tr><th scope="col">Indicador</th><th scope="col" className="text-right">Pretest (tradicional)</th><th scope="col" className="text-right">Postest (inteligente)</th><th scope="col">Nota</th></tr></thead>
            <tbody>{tabla.map((f) => <tr key={f.ind}><th scope="row" className="text-left font-medium">{f.ind}</th><td className="num">{f.pre}</td><td className="num">{f.post}</td><td className="text-xs text-muted">{f.nota}</td></tr>)}</tbody>
          </table>
        </div>
      </Seccion>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cmp('Unidades vencidas', barras((m) => m.unidadesVencidas), (v) => numero(v), 'resultados-unidades-vencidas')}
        {cmp('Pérdidas económicas (S/)', barras((m) => m.perdidaTotal), (v) => `S/ ${numero(v, 0)}`, 'resultados-perdidas')}
        {cmp('Tasa global de merma (%)', barras((m) => m.tasaGlobalMermaPct), (v) => `${numero(v, 1)} %`, 'resultados-tasa-global')}
        {cmp('Merma promedio por lote (%)', barras((m) => m.mermaPromedioPorLotePct), (v) => `${numero(v, 1)} %`, 'resultados-merma-promedio')}
        {cmp('Exactitud del inventario (%)', barras((m) => m.exactitudMediaPct), (v) => `${numero(v, 1)} %`, 'resultados-exactitud')}
        {cmp('Cumplimiento FEFO (%)', barras((m) => m.cumplimientoFEFOPct), (v) => `${numero(v, 1)} %`, 'resultados-fefo')}
      </div>
      <ChartCard titulo="Evolución de las unidades vencidas acumuladas" archivo="resultados-evolucion-vencidas" descripcion="Por día simulado; compara pretest y postest.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={serie} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
            <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" /><XAxis dataKey="dia" tick={g.tick} label={{ value: 'Día', position: 'insideBottom', offset: -2, fill: g.c.texto, fontSize: 12 }} /><YAxis tick={g.tick} width={60} />
            <Tooltip {...g.tooltip} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} />
            <Line type="monotone" dataKey="Pretest" stroke={PALETA.naranja} strokeWidth={2.5} dot={false} /><Line type="monotone" dataKey="Postest" stroke={PALETA.verde} strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <Seccion titulo="Registros de evaluación" acciones={<div className="w-40"><Select etiqueta="Etapa" value={etapa} onChange={(e) => setEtapa(e.target.value)}><option value="">Ambas</option><option value="1">1 · Pretest</option><option value="2">2 · Postest</option></Select></div>}>
        <DataTable filas={filas} getId={(r) => `${r.etapa}-${r.idEmparejamiento}`} caption="Registros experimentales" tamPagina={10} ordenInicial={{ clave: 'idEmparejamiento', dir: 'asc' }}
          columnas={[
            { clave: 'lote', titulo: 'Lote' }, { clave: 'idEmparejamiento', titulo: 'Par', derecha: true }, { clave: 'etapa', titulo: 'Etapa', render: (r) => (r.etapa === 1 ? 'Pretest' : 'Postest') },
            { clave: 'producto', titulo: 'Producto' }, { clave: 'cantidadInicial', titulo: 'Inicial', derecha: true },
            { clave: 'unidadesDespachadas', titulo: 'Despachadas', derecha: true }, { clave: 'unidadesVencidas', titulo: 'Vencidas', derecha: true },
            { clave: 'mermaPct', titulo: 'Merma %', derecha: true, render: (r) => numero(r.mermaPct, 2) }, { clave: 'perdidaSoles', titulo: 'Pérdida', derecha: true, render: (r) => soles(r.perdidaSoles) },
            { clave: 'exactitudPct', titulo: 'Exactitud %', derecha: true, render: (r) => (r.exactitudPct === null ? 'Físico = 0' : numero(r.exactitudPct, 2)) },
          ]} />
      </Seccion>
      <ExportSpss registros={registros} />
    </div>
  );
}
