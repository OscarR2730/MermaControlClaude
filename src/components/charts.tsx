import { useRef, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { useFeedback } from './Feedback';
import { exportarGraficoPNG } from '../utils/exportPng';
import { cincoNumeros } from '../statistics/descriptive';
import { coloresGrafico, useOscuro } from '../hooks/useTema';

/** Contenedor de gráfico con botón para descargar PNG de alta resolución (3x). */
export function ChartCard({ titulo, descripcion, archivo, alto = 288, children, vacio }: { titulo: string; descripcion?: string; archivo: string; alto?: number; children: ReactNode; vacio?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { error, exito } = useFeedback();
  const descargar = async () => {
    try { if (ref.current) { await exportarGraficoPNG(ref.current, archivo); exito('Gráfico descargado como PNG (3x).'); } }
    catch (e) { error(e instanceof Error ? e.message : 'No se pudo exportar el gráfico.'); }
  };
  return (
    <section className="card p-4" aria-label={titulo}>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{titulo}</h3>
          {descripcion && <p className="text-xs text-muted">{descripcion}</p>}
        </div>
        {!vacio && <button className="btn-ghost btn-sm shrink-0" onClick={descargar} title="Descargar PNG de alta resolución (para el informe, se recomienda el modo claro)"><Download className="h-3.5 w-3.5" aria-hidden />PNG</button>}
      </div>
      <div ref={ref} style={{ height: alto }}>
        {vacio ? <div className="grid h-full place-items-center text-sm text-muted">Aún no hay datos para este gráfico.</div> : children}
      </div>
    </section>
  );
}

/** Diagrama de caja (SVG propio): una caja por grupo. Cada grupo trae sus valores. */
export function BoxPlot({ grupos, oscuro, unidad = '' }: { grupos: { nombre: string; valores: number[]; color: string }[]; oscuro: boolean; unidad?: string }) {
  const c = coloresGrafico(oscuro);
  const datos = grupos.map((g) => ({ ...g, f: cincoNumeros(g.valores) })).filter((g) => g.f);
  if (!datos.length) return <div className="grid h-full place-items-center text-sm text-muted">Sin datos suficientes.</div>;
  const todos = datos.flatMap((g) => [g.f!.minimo, g.f!.maximo]);
  let min = Math.min(...todos), max = Math.max(...todos);
  if (min === max) { min -= 1; max += 1; }
  const W = 480, H = 270, m = { t: 14, r: 16, b: 34, l: 52 };
  const y = (v: number) => m.t + (1 - (v - min) / (max - min)) * (H - m.t - m.b);
  const ancho = (W - m.l - m.r) / datos.length;
  const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  return (
    <svg data-exportable viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Diagrama de caja comparativo">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke={c.rejilla} strokeDasharray="3 3" />
          <text x={m.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={c.texto}>{t.toFixed(max - min < 10 ? 1 : 0)}{unidad}</text>
        </g>
      ))}
      {datos.map((g, i) => {
        const f = g.f!;
        const cx = m.l + ancho * i + ancho / 2, w = Math.min(70, ancho * 0.5);
        return (
          <g key={g.nombre}>
            <line x1={cx} x2={cx} y1={y(f.bigoteSup)} y2={y(f.q3)} stroke={g.color} strokeWidth="1.5" />
            <line x1={cx} x2={cx} y1={y(f.q1)} y2={y(f.bigoteInf)} stroke={g.color} strokeWidth="1.5" />
            <line x1={cx - w / 4} x2={cx + w / 4} y1={y(f.bigoteSup)} y2={y(f.bigoteSup)} stroke={g.color} strokeWidth="1.5" />
            <line x1={cx - w / 4} x2={cx + w / 4} y1={y(f.bigoteInf)} y2={y(f.bigoteInf)} stroke={g.color} strokeWidth="1.5" />
            <rect x={cx - w / 2} y={y(f.q3)} width={w} height={Math.max(1, y(f.q1) - y(f.q3))} fill={g.color} fillOpacity="0.25" stroke={g.color} strokeWidth="1.5" rx="2" />
            <line x1={cx - w / 2} x2={cx + w / 2} y1={y(f.mediana)} y2={y(f.mediana)} stroke={g.color} strokeWidth="2.5" />
            {f.atipicos.map((o, k) => <circle key={k} cx={cx} cy={y(o)} r="3" fill="none" stroke={g.color} strokeWidth="1.5" />)}
            <text x={cx} y={H - 12} textAnchor="middle" fontSize="12" fill={c.texto} fontWeight="600">{g.nombre}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Estilos comunes de ejes y tooltips de Recharts según el tema. */
export function useGraf() {
  const oscuro = useOscuro();
  const c = coloresGrafico(oscuro);
  return {
    oscuro, c,
    tick: { fill: c.texto, fontSize: 12 },
    tooltip: { contentStyle: { background: c.fondoTooltip, border: `1px solid ${c.borde}`, borderRadius: 8, fontSize: 12 }, labelStyle: { color: c.texto, fontWeight: 600 }, itemStyle: { color: c.texto } },
  };
}
