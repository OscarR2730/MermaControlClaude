import { useEffect, useId, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import {
  AlertOctagon, AlertTriangle, ArrowDown, ArrowUp, Ban, CalendarX, CheckCircle2, ChevronLeft, ChevronRight, Clock, Info, PackageX, X, type LucideIcon,
} from 'lucide-react';
import type { EstadoLote, NivelRiesgo } from '../models/types';
import { ETIQUETA_ESTADO, ETIQUETA_NIVEL } from '../models/constants';

/* ---------- Estructura de página ---------- */
export function PageHeader({ titulo, descripcion, acciones }: { titulo: string; descripcion?: string; acciones?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{titulo}</h2>
        {descripcion && <p className="mt-1 max-w-3xl text-sm text-muted">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function Seccion({ titulo, descripcion, acciones, children, className = '' }: { titulo?: string; descripcion?: string; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 sm:p-5 ${className}`}>
      {(titulo || acciones) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            {titulo && <h3 className="text-base font-semibold">{titulo}</h3>}
            {descripcion && <p className="mt-0.5 text-sm text-muted">{descripcion}</p>}
          </div>
          {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tono = 'neutro' | 'verde' | 'amarillo' | 'naranja' | 'rojo' | 'azul';
const BORDE_TONO: Record<Tono, string> = {
  neutro: 'bg-slate-400', verde: 'bg-emerald-500', amarillo: 'bg-yellow-500', naranja: 'bg-orange-500', rojo: 'bg-red-600', azul: 'bg-sky-500',
};

/** Tarjeta de indicador: el color acompaña al texto de la etiqueta, nunca lo reemplaza. */
export function StatCard({ etiqueta, valor, nota, Icono, tono = 'neutro' }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; Icono?: LucideIcon; tono?: Tono }) {
  return (
    <div className="card relative overflow-hidden p-4">
      <span className={`absolute inset-y-0 left-0 w-1 ${BORDE_TONO[tono]}`} aria-hidden />
      <div className="flex items-start justify-between gap-2 pl-1">
        <p className="text-sm text-muted">{etiqueta}</p>
        {Icono && <Icono className="h-4 w-4 shrink-0 text-muted" aria-hidden />}
      </div>
      <p className="mt-1.5 pl-1 text-2xl font-semibold tabular-nums tracking-tight">{valor}</p>
      {nota && <p className="mt-0.5 pl-1 text-xs text-muted">{nota}</p>}
    </div>
  );
}

export function Aviso({ tipo = 'info', titulo, children }: { tipo?: 'info' | 'aviso' | 'error' | 'exito'; titulo?: string; children: ReactNode }) {
  const est = {
    info: ['border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200', Info],
    aviso: ['border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-200', AlertTriangle],
    error: ['border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200', AlertOctagon],
    exito: ['border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200', CheckCircle2],
  }[tipo] as [string, LucideIcon];
  const Ico = est[1];
  return (
    <div role={tipo === 'error' ? 'alert' : 'note'} className={`flex gap-3 rounded-lg border p-3 text-sm ${est[0]}`}>
      <Ico className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0">{titulo && <p className="font-semibold">{titulo}</p>}<div>{children}</div></div>
    </div>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <p className="font-medium">{titulo}</p>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

/* ---------- Insignias (icono + texto: no dependen solo del color) ---------- */
const ESTADO_UI: Record<EstadoLote, { clase: string; Icono: LucideIcon }> = {
  disponible: { clase: 'badge-green', Icono: CheckCircle2 },
  preventivo: { clase: 'badge-yellow', Icono: Clock },
  advertencia: { clase: 'badge-orange', Icono: AlertTriangle },
  critico: { clase: 'badge-red', Icono: AlertOctagon },
  vence_hoy: { clase: 'badge-red', Icono: CalendarX },
  vencido: { clase: 'badge-solid-red', Icono: Ban },
  agotado: { clase: 'badge-gray', Icono: PackageX },
};
export function EstadoBadge({ estado }: { estado: EstadoLote }) {
  const { clase, Icono } = ESTADO_UI[estado];
  return <span className={clase}><Icono className="h-3 w-3" aria-hidden />{ETIQUETA_ESTADO[estado]}</span>;
}

const NIVEL_UI: Record<NivelRiesgo, { clase: string; Icono: LucideIcon }> = {
  bajo: { clase: 'badge-green', Icono: CheckCircle2 },
  moderado: { clase: 'badge-yellow', Icono: Clock },
  alto: { clase: 'badge-orange', Icono: AlertTriangle },
  critico: { clase: 'badge-solid-red', Icono: AlertOctagon },
};
export function NivelBadge({ nivel }: { nivel: NivelRiesgo }) {
  const { clase, Icono } = NIVEL_UI[nivel];
  return <span className={clase}><Icono className="h-3 w-3" aria-hidden />Riesgo {ETIQUETA_NIVEL[nivel].toLowerCase()}</span>;
}

/** Barra de días restantes (0 a `max`) con el valor escrito al lado. */
export function BarraDias({ dias, estado, max = 30 }: { dias: number; estado: EstadoLote; max?: number }) {
  const pct = estado === 'agotado' ? 0 : Math.max(0, Math.min(100, (dias / max) * 100));
  const color = estado === 'vencido' || estado === 'vence_hoy' || estado === 'critico' ? 'bg-red-600' : estado === 'advertencia' ? 'bg-orange-500' : estado === 'preventivo' ? 'bg-yellow-500' : estado === 'agotado' ? 'bg-slate-400' : 'bg-emerald-500';
  const texto = estado === 'agotado' ? '—' : dias < 0 ? `${dias} d` : `${dias} d`;
  return (
    <div className="flex items-center gap-2" role="img" aria-label={estado === 'agotado' ? 'Sin días: lote agotado' : `${dias} días restantes`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} /></div>
      <span className="w-10 text-xs tabular-nums text-muted">{texto}</span>
    </div>
  );
}

/* ---------- Modal accesible ---------- */
export function Modal({ abierto, titulo, onCerrar, children, pie, ancho = 'max-w-2xl' }: { abierto: boolean; titulo: string; onCerrar: () => void; children: ReactNode; pie?: ReactNode; ancho?: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const previo = useRef<HTMLElement | null>(null);
  // Referencia estable: si el efecto dependiera de onCerrar (nueva función en cada render) el foco saltaría al escribir.
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    if (!abierto) return;
    previo.current = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = ref.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])') ?? ref.current;
      el?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrarRef.current(); }
      if (e.key === 'Tab' && ref.current) { // atrapa el foco dentro del diálogo
        const f = ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const a = f[0], b = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; previo.current?.focus?.(); };
  }, [abierto]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        className={`modal-in flex max-h-[92vh] w-full flex-col rounded-t-xl border border-line bg-surface shadow-2xl sm:rounded-xl ${ancho}`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h3 id={id} className="text-base font-semibold">{titulo}</h3>
          <button className="btn-ghost btn-sm" onClick={onCerrar} aria-label="Cerrar ventana"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {pie && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{pie}</div>}
      </div>
    </div>
  );
}

/* ---------- Campos de formulario con etiqueta, ayuda y error asociados ---------- */
interface BaseCampo { etiqueta: string; error?: string; ayuda?: string }
function Envoltorio({ id, etiqueta, error, ayuda, children, className }: BaseCampo & { id: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="lbl">{etiqueta}</label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className="hint">{ayuda}</p>}
      {error && <p id={`${id}-error`} className="err" role="alert"><AlertTriangle className="h-3 w-3" aria-hidden />{error}</p>}
    </div>
  );
}
const describe = (id: string, error?: string, ayuda?: string) => (error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined);

export function Input({ etiqueta, error, ayuda, className, ...p }: BaseCampo & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda} className={className}>
    <input id={id} className="input" aria-invalid={!!error} aria-describedby={describe(id, error, ayuda)} {...p} />
  </Envoltorio>;
}
export function Select({ etiqueta, error, ayuda, className, children, ...p }: BaseCampo & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda} className={className}>
    <select id={id} className="input" aria-invalid={!!error} aria-describedby={describe(id, error, ayuda)} {...p}>{children}</select>
  </Envoltorio>;
}
export function Area({ etiqueta, error, ayuda, className, ...p }: BaseCampo & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Envoltorio id={id} etiqueta={etiqueta} error={error} ayuda={ayuda} className={className}>
    <textarea id={id} rows={3} className="input" aria-invalid={!!error} aria-describedby={describe(id, error, ayuda)} {...p} />
  </Envoltorio>;
}

/**
 * Entrada numérica con texto local: acepta punto o coma decimal y no borra lo escrito a medias (p. ej. "3.").
 * Entrega el número a quien la usa, o NaN si está vacía o no es válida.
 */
export function Numero({ valor, onCambio, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & BaseCampo & { valor: number; onCambio: (n: number) => void }) {
  const aTexto = (n: number) => (Number.isNaN(n) ? '' : String(n));
  const [txt, setTxt] = useState(aTexto(valor));
  const parsear = (t: string) => { const l = t.trim().replace(',', '.'); return l === '' || Number.isNaN(Number(l)) ? NaN : Number(l); };
  useEffect(() => {
    const actual = parsear(txt);
    if (!(Object.is(actual, valor) || (Number.isNaN(actual) && Number.isNaN(valor)))) setTxt(aTexto(valor)); // cambio externo (p. ej. valor por defecto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return <Input {...p} type="text" inputMode="decimal" value={txt} onChange={(e) => { setTxt(e.target.value); onCambio(parsear(e.target.value)); }} />;
}

/* ---------- Pestañas ---------- */
export function Pestanas<T extends string>({ valor, onCambio, opciones }: { valor: T; onCambio: (v: T) => void; opciones: { id: T; texto: string }[] }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {opciones.map((o) => (
        <button key={o.id} role="tab" aria-selected={valor === o.id} onClick={() => onCambio(o.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${valor === o.id ? 'border-brand-600 text-brand-700 dark:text-brand-400' : 'border-transparent text-muted hover:text-fg'}`}>
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/* ---------- Tabla interactiva ---------- */
export interface Columna<T> {
  clave: string; titulo: string; render?: (f: T) => ReactNode; valor?: (f: T) => string | number | null | undefined;
  derecha?: boolean; ordenable?: boolean;
}
interface PropsTabla<T> {
  filas: T[]; columnas: Columna<T>[]; getId: (f: T) => string; vacio?: ReactNode; tamPagina?: number;
  ordenInicial?: { clave: string; dir: 'asc' | 'desc' }; acciones?: (f: T) => ReactNode; caption?: string;
}

export function DataTable<T>({ filas, columnas, getId, vacio, tamPagina = 10, ordenInicial, acciones, caption }: PropsTabla<T>) {
  const [orden, setOrden] = useState(ordenInicial ?? null);
  const [pagina, setPagina] = useState(0);
  const valorDe = (c: Columna<T>, f: T) => (c.valor ? c.valor(f) : (f as Record<string, unknown>)[c.clave]) as string | number | null | undefined;
  const ordenadas = useMemo(() => {
    if (!orden) return filas;
    const c = columnas.find((x) => x.clave === orden.clave);
    if (!c) return filas;
    const dir = orden.dir === 'asc' ? 1 : -1;
    return [...filas].sort((a, b) => {
      const va = valorDe(c, a), vb = valorDe(c, b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es')) * dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, orden, columnas]);
  const paginas = Math.max(1, Math.ceil(ordenadas.length / tamPagina));
  const pag = Math.min(pagina, paginas - 1);
  useEffect(() => { if (pagina > paginas - 1) setPagina(0); }, [paginas, pagina]);
  const visibles = ordenadas.slice(pag * tamPagina, (pag + 1) * tamPagina);

  if (!filas.length) return <div className="rounded-lg border border-dashed border-line">{vacio ?? <Vacio titulo="No hay registros para mostrar" />}</div>;
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="tabla">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columnas.map((c) => {
                const activo = orden?.clave === c.clave;
                const ord = c.ordenable !== false;
                return (
                  <th key={c.clave} scope="col" aria-sort={activo ? (orden!.dir === 'asc' ? 'ascending' : 'descending') : undefined} className={c.derecha ? 'text-right' : ''}>
                    {ord ? (
                      <button className="inline-flex items-center gap-1 hover:text-fg" onClick={() => setOrden(activo ? { clave: c.clave, dir: orden!.dir === 'asc' ? 'desc' : 'asc' } : { clave: c.clave, dir: 'asc' })}>
                        {c.titulo}
                        {activo && (orden!.dir === 'asc' ? <ArrowUp className="h-3 w-3" aria-hidden /> : <ArrowDown className="h-3 w-3" aria-hidden />)}
                      </button>
                    ) : c.titulo}
                  </th>
                );
              })}
              {acciones && <th scope="col"><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={getId(f)}>
                {columnas.map((c) => <td key={c.clave} className={c.derecha ? 'num' : ''}>{c.render ? c.render(f) : String(valorDe(c, f) ?? '—')}</td>)}
                {acciones && <td className="whitespace-nowrap text-right">{acciones(f)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginas > 1 && (
        <div className="mt-2 flex items-center justify-between text-xs text-muted">
          <span>{ordenadas.length} registros · página {pag + 1} de {paginas}</span>
          <div className="flex gap-1">
            <button className="btn-secondary btn-sm" disabled={pag === 0} onClick={() => setPagina(pag - 1)} aria-label="Página anterior"><ChevronLeft className="h-3.5 w-3.5" /></button>
            <button className="btn-secondary btn-sm" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)} aria-label="Página siguiente"><ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
