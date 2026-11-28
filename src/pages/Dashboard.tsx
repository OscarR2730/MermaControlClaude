import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertOctagon, Boxes, CalendarClock, CalendarX, CheckCheck, Database, FlaskConical, Layers, Package, Route, Target, TrendingDown, Trash2 } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, DataTable, NivelBadge, PageHeader, Select, Seccion, StatCard } from '../components/ui';
import { ChartCard, useGraf } from '../components/charts';
import { COLOR_ESTADO, PALETA } from '../hooks/useTema';
import { ETIQUETA_ESTADO } from '../models/constants';
import type { EstadoLote } from '../models/types';
import { resumirExactitud } from '../algorithms/inventory';
import { porcentajeCumplimiento } from '../algorithms/fefo';
import { cargarDatosDemo } from '../services/respaldo';
import { guardarSimulacion } from '../services/simulaciones';
import { ejecutarSimulacion } from '../simulation/runner';
import { CONFIG_SIM_DEFECTO } from '../simulation/config';
import { lunesDe, mesDe, formatearFecha } from '../utils/dates';
import { numero, porcentaje, soles } from '../utils/format';
import { useNavigate } from 'react-router-dom';

type Periodo = 'dia' | 'semana' | 'mes';

export default function Dashboard() {
  const d = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const nav = useNavigate();
  const g = useGraf();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [ocupado, setOcupado] = useState(false);

  const k = useMemo(() => {
    const L = d.lotesVista;
    const vigentes = L.filter((l) => l.estado !== 'agotado' && l.estado !== 'vencido');
    const mermasVenc = d.mermas.filter((m) => m.motivo === 'vencimiento');
    const ultimo = new Map<string, { fisico: number; registrado: number; t: string }>();
    for (const c of d.inventarios) { const p = ultimo.get(c.loteId); if (!p || p.t < c.creadoEn) ultimo.set(c.loteId, { fisico: c.fisico, registrado: c.registrado, t: c.creadoEn }); }
    return {
      productos: d.productos.length,
      activos: vigentes.length,
      unidades: vigentes.reduce((s, l) => s + l.cantidadDisponible, 0),
      proximos: L.filter((l) => ['preventivo', 'advertencia', 'critico', 'vence_hoy'].includes(l.estado)).length,
      vencidos: L.filter((l) => l.estado === 'vencido').length,
      descartadas: d.lotes.reduce((s, l) => s + l.descartadaVencimiento, 0),
      perdidas: mermasVenc.reduce((s, m) => s + m.perdida, 0),
      exactitud: resumirExactitud([...ultimo.values()]),
      fefo: porcentajeCumplimiento(d.despachos),
      criticas: d.alertasPendientes.filter((a) => a.nivel === 'critico').length,
      mermasVenc,
    };
  }, [d]);

  const evolucion = useMemo(() => {
    const clave = (f: string) => (periodo === 'dia' ? f : periodo === 'semana' ? lunesDe(f) : mesDe(f));
    const m = new Map<string, number>();
    for (const x of k.mermasVenc) m.set(clave(x.fecha), (m.get(clave(x.fecha)) ?? 0) + x.cantidad);
    return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, u]) => ({ periodo: periodo === 'mes' ? f : formatearFecha(f), unidades: u }));
  }, [k.mermasVenc, periodo]);

  const perdidaMensual = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of k.mermasVenc) m.set(mesDe(x.fecha), (m.get(mesDe(x.fecha)) ?? 0) + x.perdida);
    return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([mes, p]) => ({ mes, perdida: Math.round(p * 100) / 100 }));
  }, [k.mermasVenc]);

  const porEstado = useMemo(() => {
    const m = new Map<EstadoLote, number>();
    for (const l of d.lotesVista) m.set(l.estado, (m.get(l.estado) ?? 0) + 1);
    return [...m.entries()].map(([e, n]) => ({ estado: ETIQUETA_ESTADO[e], clave: e, lotes: n }));
  }, [d.lotesVista]);

  const topProductos = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of k.mermasVenc) m.set(x.productoId, (m.get(x.productoId) ?? 0) + x.cantidad);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, u]) => ({ producto: d.productoPorId.get(id)?.nombre ?? '—', unidades: u }));
  }, [k.mermasVenc, d.productoPorId]);

  const porCategoria = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of d.lotesVista) if (l.estado !== 'vencido') m.set(l.categoria?.nombre ?? 'Sin categoría', (m.get(l.categoria?.nombre ?? 'Sin categoría') ?? 0) + l.cantidadDisponible);
    return [...m.entries()].filter(([, u]) => u > 0).map(([categoria, unidades]) => ({ categoria, unidades }));
  }, [d.lotesVista]);

  const riesgoLotes = useMemo(() => d.alertas.filter((a) => a.nivelNum >= 1).map((a) => ({
    lote: a.codigo, valor: Math.round((a.riesgoEconomico ?? a.disponible * a.costoUnitario) * 100) / 100, nivel: a.nivel,
  })).sort((x, y) => y.valor - x.valor).slice(0, 8), [d.alertas]);

  const atencion = useMemo(() => {
    const m = new Map<string, { productoId: string; nivelNum: number; riesgo: number; dias: number; stock: number; lotes: number }>();
    for (const a of d.alertas) {
      if (a.nivelNum < 1) continue;
      const p = m.get(a.productoId) ?? { productoId: a.productoId, nivelNum: 0, riesgo: 0, dias: Infinity, stock: 0, lotes: 0 };
      p.nivelNum = Math.max(p.nivelNum, a.nivelNum); p.riesgo += a.riesgoEconomico ?? a.disponible * a.costoUnitario; p.dias = Math.min(p.dias, a.diasRestantes);
      p.stock += a.disponible; p.lotes++;
      m.set(a.productoId, p);
    }
    return [...m.values()].sort((a, b) => b.nivelNum - a.nivelNum || b.riesgo - a.riesgo);
  }, [d.alertas]);

  const demo = async () => {
    if (d.productos.length && !(await confirmar({ titulo: 'Reemplazar datos', peligro: true, confirmar: 'Cargar demostración', mensaje: 'Se reemplazará el inventario actual (productos, lotes, despachos, mermas y movimientos) por datos sintéticos de demostración. Las simulaciones guardadas se conservan.' }))) return;
    setOcupado(true);
    const ok = await accion(async () => { await cargarDatosDemo(d.hoy); return true; });
    setOcupado(false);
    if (ok) exito('Datos de demostración cargados (sintéticos).');
  };
  const simDefecto = async () => {
    setOcupado(true);
    const id = await accion(async () => guardarSimulacion(ejecutarSimulacion(CONFIG_SIM_DEFECTO), 'Simulación predeterminada', d.hoy));
    setOcupado(false);
    if (id) { exito('Simulación ejecutada y guardada.'); nav('/simulacion?ver=' + id); }
  };

  const sinDatos = d.productos.length === 0;
  return (
    <>
      <PageHeader titulo="Panel principal" descripcion={`Indicadores calculados con los datos registrados al ${formatearFecha(d.hoy)}.`}
        acciones={<>
          <button className="btn-secondary" onClick={demo} disabled={ocupado}><Database className="h-4 w-4" aria-hidden />Cargar datos de demostración</button>
          <button className="btn-primary" onClick={simDefecto} disabled={ocupado}><FlaskConical className="h-4 w-4" aria-hidden />Ejecutar simulación predeterminada</button>
        </>} />
      {sinDatos && <div className="mb-5"><Aviso titulo="El inventario está vacío">Registre productos y lotes, o cargue los datos de demostración (sintéticos) para ver el panel completo. Los datos se guardan solo en este navegador.</Aviso></div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard etiqueta="Productos registrados" valor={numero(k.productos)} Icono={Package} />
        <StatCard etiqueta="Lotes activos" valor={numero(k.activos)} Icono={Boxes} tono="verde" nota="Con stock y sin vencer" />
        <StatCard etiqueta="Unidades disponibles" valor={numero(k.unidades)} Icono={Layers} tono="verde" />
        <StatCard etiqueta="Lotes próximos a vencer" valor={numero(k.proximos)} Icono={CalendarClock} tono="naranja" nota="Entre 0 y 30 días" />
        <StatCard etiqueta="Lotes vencidos" valor={numero(k.vencidos)} Icono={CalendarX} tono="rojo" nota="Con stock por retirar" />
        <StatCard etiqueta="Unidades descartadas por vencimiento" valor={numero(k.descartadas)} Icono={Trash2} tono="rojo" />
        <StatCard etiqueta="Pérdidas por vencimiento" valor={soles(k.perdidas)} Icono={TrendingDown} tono="rojo" />
        <StatCard etiqueta="Exactitud del inventario" valor={k.exactitud.mediaPct === null ? 'Sin conteos' : porcentaje(k.exactitud.mediaPct)} Icono={Target} tono="azul"
          nota={k.exactitud.nValidos ? `${k.exactitud.nValidos} lotes con conteo` : 'Registre conteos físicos'} />
        <StatCard etiqueta="Cumplimiento FEFO" valor={k.fefo === null ? 'Sin despachos' : porcentaje(k.fefo)} Icono={Route} tono="verde" nota="Despachos que respetaron el orden" />
        <StatCard etiqueta="Alertas críticas pendientes" valor={numero(k.criticas)} Icono={k.criticas ? AlertOctagon : CheckCheck} tono={k.criticas ? 'rojo' : 'verde'} />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <ChartCard titulo="Evolución de las mermas por vencimiento" archivo="evolucion-mermas" vacio={!evolucion.length}
          descripcion="Unidades descartadas por vencimiento según el periodo elegido.">
          <div className="mb-1 flex justify-end"><div className="w-36"><Select etiqueta="Periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}><option value="dia">Día</option><option value="semana">Semana</option><option value="mes">Mes</option></Select></div></div>
          <ResponsiveContainer width="100%" height="85%">
            <LineChart data={evolucion} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" /><XAxis dataKey="periodo" tick={g.tick} /><YAxis tick={g.tick} allowDecimals={false} /><Tooltip {...g.tooltip} />
              <Line type="monotone" dataKey="unidades" name="Unidades" stroke={PALETA.rojo} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Distribución de lotes según su estado" archivo="lotes-por-estado" vacio={!porEstado.length}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={porEstado} dataKey="lotes" nameKey="estado" innerRadius={55} outerRadius={95} paddingAngle={2} label={(e) => `${e.estado}: ${e.lotes}`} labelLine={false}>
                {porEstado.map((e) => <Cell key={e.clave} fill={COLOR_ESTADO[e.clave]} stroke="none" />)}
              </Pie>
              <Tooltip {...g.tooltip} /><Legend wrapperStyle={{ fontSize: 12, color: g.c.texto }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Pérdidas económicas mensuales por vencimiento" archivo="perdidas-mensuales" vacio={!perdidaMensual.length}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={perdidaMensual} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
              <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="mes" tick={g.tick} /><YAxis tick={g.tick} tickFormatter={(v) => `S/ ${v}`} width={70} />
              <Tooltip {...g.tooltip} formatter={(v: number) => soles(v)} /><Bar dataKey="perdida" name="Pérdida" fill={PALETA.naranja} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Productos con mayor cantidad de mermas" archivo="productos-mayor-merma" vacio={!topProductos.length} descripcion="Unidades descartadas por vencimiento.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topProductos} layout="vertical" margin={{ top: 5, right: 12, left: 10, bottom: 5 }}>
              <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tick={g.tick} allowDecimals={false} /><YAxis type="category" dataKey="producto" tick={g.tick} width={130} />
              <Tooltip {...g.tooltip} /><Bar dataKey="unidades" name="Unidades" fill={PALETA.rojo} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Distribución del inventario por categoría" archivo="inventario-categoria" vacio={!porCategoria.length} descripcion="Unidades disponibles (sin lotes vencidos).">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={porCategoria} margin={{ top: 5, right: 12, left: 0, bottom: 30 }}>
              <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" vertical={false} /><XAxis dataKey="categoria" tick={g.tick} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis tick={g.tick} />
              <Tooltip {...g.tooltip} /><Bar dataKey="unidades" name="Unidades" fill={PALETA.verde} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard titulo="Lotes con mayor riesgo de vencimiento" archivo="lotes-mayor-riesgo" vacio={!riesgoLotes.length}
          descripcion="Riesgo económico estimado; sin historial suficiente se muestra el valor total del lote.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={riesgoLotes} layout="vertical" margin={{ top: 5, right: 12, left: 10, bottom: 5 }}>
              <CartesianGrid stroke={g.c.rejilla} strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tick={g.tick} tickFormatter={(v) => `S/ ${v}`} /><YAxis type="category" dataKey="lote" tick={g.tick} width={70} />
              <Tooltip {...g.tooltip} formatter={(v: number) => soles(v)} /><Bar dataKey="valor" name="Riesgo (S/)" fill={PALETA.naranja} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="mt-5">
        <Seccion titulo="Productos que requieren atención inmediata" descripcion="Ordenados por nivel de riesgo y valor en riesgo." acciones={<Link to="/alertas" className="btn-secondary btn-sm">Ver alertas</Link>}>
          <DataTable filas={atencion} getId={(a) => a.productoId} caption="Productos con riesgo" tamPagina={8}
            vacio={<p className="px-4 py-8 text-center text-sm text-muted">No hay productos con riesgo moderado o superior.</p>}
            columnas={[
              { clave: 'producto', titulo: 'Producto', valor: (a) => d.productoPorId.get(a.productoId)?.nombre },
              { clave: 'nivelNum', titulo: 'Nivel', render: (a) => <NivelBadge nivel={(['bajo', 'moderado', 'alto', 'critico'] as const)[a.nivelNum]} /> },
              { clave: 'dias', titulo: 'Vence en', derecha: true, render: (a) => (a.dias < 0 ? `Vencido (${a.dias} d)` : `${a.dias} d`) },
              { clave: 'lotes', titulo: 'Lotes en alerta', derecha: true },
              { clave: 'stock', titulo: 'Unidades', derecha: true, render: (a) => numero(a.stock) },
              { clave: 'riesgo', titulo: 'Valor en riesgo', derecha: true, render: (a) => soles(a.riesgo) },
            ]} />
        </Seccion>
      </div>
    </>
  );
}
