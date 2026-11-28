import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BellRing, Boxes, ClipboardList, FlaskConical, Gauge, History, Info, LineChart, Menu, Moon, Package, Route, Settings, Sun, Trash2, Warehouse, X,
} from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useTema } from '../hooks/useTema';
import { formatearFecha } from '../utils/dates';

const MENU = [
  { to: '/', texto: 'Panel principal', Icono: Gauge },
  { to: '/productos', texto: 'Productos', Icono: Package },
  { to: '/lotes', texto: 'Gestión de lotes', Icono: Boxes },
  { to: '/inventario', texto: 'Inventario', Icono: Warehouse },
  { to: '/despachos', texto: 'Despachos FEFO', Icono: Route },
  { to: '/alertas', texto: 'Alertas inteligentes', Icono: BellRing },
  { to: '/mermas', texto: 'Registro de mermas', Icono: Trash2 },
  { to: '/simulacion', texto: 'Simulación experimental', Icono: FlaskConical },
  { to: '/reportes', texto: 'Reportes y estadísticas', Icono: LineChart },
  { to: '/historial', texto: 'Historial de movimientos', Icono: History },
  { to: '/configuracion', texto: 'Configuración', Icono: Settings },
  { to: '/acerca', texto: 'Acerca del proyecto', Icono: Info },
];

export default function AppLayout() {
  const [abierto, setAbierto] = useState(false);
  const { alertasPendientes, hoy, config } = useDatos();
  const { oscuro, alternar } = useTema();
  const ubic = useLocation();
  const actual = MENU.find((m) => (m.to === '/' ? ubic.pathname === '/' : ubic.pathname.startsWith(m.to)));
  const criticas = alertasPendientes.filter((a) => a.nivel === 'critico' || a.nivel === 'alto').length;

  const nav = (
    <nav aria-label="Navegación principal" className="flex flex-col gap-0.5 px-3 pb-4">
      {MENU.map(({ to, texto, Icono }) => (
        <NavLink key={to} to={to} end={to === '/'} onClick={() => setAbierto(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
          <Icono className="h-[18px] w-[18px] shrink-0" aria-hidden />
          <span className="flex-1">{texto}</span>
          {to === '/alertas' && alertasPendientes.length > 0 && (
            <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${alertasPendientes.length} alertas pendientes`}>{alertasPendientes.length}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17rem_1fr]">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[70] focus:rounded focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-white">Saltar al contenido</a>
      {/* Barra lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto bg-nav lg:flex">
        <Marca />
        {nav}
        <p className="mt-auto px-5 pb-4 text-xs text-slate-400">Prototipo académico · datos locales del navegador</p>
      </aside>
      {/* Menú móvil */}
      {abierto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setAbierto(false)} />
          <div className="relative h-full w-72 overflow-y-auto bg-nav">
            <button className="absolute right-2 top-3 rounded p-2 text-slate-300 hover:bg-white/10" onClick={() => setAbierto(false)} aria-label="Cerrar menú"><X className="h-5 w-5" /></button>
            <Marca />
            {nav}
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur sm:px-6">
          <button className="btn-ghost btn-sm lg:hidden" onClick={() => setAbierto(true)} aria-label="Abrir menú"><Menu className="h-5 w-5" /></button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold sm:text-lg">{actual?.texto ?? 'MermaControl'}</h1>
          <p className="hidden text-sm text-muted sm:block">
            <span className="sr-only">Fecha del sistema: </span>{formatearFecha(hoy)}
            {config.fechaReferencia && <span className="ml-1 rounded bg-orange-100 px-1.5 py-0.5 text-xs font-medium text-orange-900 dark:bg-orange-500/15 dark:text-orange-300">fecha fija</span>}
          </p>
          <NavLink to="/alertas" className="btn-ghost btn-sm relative" aria-label={`Alertas pendientes: ${alertasPendientes.length}`}>
            <BellRing className="h-5 w-5" aria-hidden />
            {criticas > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">{criticas}</span>}
          </NavLink>
          <button className="btn-ghost btn-sm" onClick={alternar} aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} aria-pressed={oscuro}>
            {oscuro ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </header>
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Marca() {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600 text-white"><ClipboardList className="h-5 w-5" aria-hidden /></div>
      <div>
        <p className="text-base font-semibold leading-tight text-white">MermaControl</p>
        <p className="text-xs text-slate-400">Lotes, FEFO y mermas</p>
      </div>
    </div>
  );
}
