import { useRef, useState } from 'react';
import { DatabaseBackup, Download, FileUp, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Aviso, Input, Numero, PageHeader, Seccion } from '../components/ui';
import type { Categoria, ConfigApp, Umbrales } from '../models/types';
import { UMBRALES_DEFECTO } from '../models/constants';
import { validarUmbrales } from '../algorithms/status';
import { crearCategoria, eliminarCategoria, guardarConfiguracion, guardarUmbralesCategoria } from '../services/operaciones';
import { cargarDatosDemo, exportarRespaldo, importarLotesCSV, importarProductosCSV, PLANTILLA_LOTES, PLANTILLA_PRODUCTOS, restablecerSistema, restaurarRespaldo, type ResultadoImportacion } from '../services/respaldo';
import { descargarTexto } from '../utils/download';
import { hoyISO } from '../utils/dates';

export default function Configuracion() {
  const { config, categorias, hoy } = useDatos();
  const { exito, error, confirmar } = useFeedback();
  const accion = useAccion();
  const [cfg, setCfg] = useState<ConfigApp>(config);
  const [fija, setFija] = useState(!!config.fechaReferencia);
  const [nuevaCat, setNuevaCat] = useState('');
  const [importe, setImporte] = useState<{ tipo: string; r: ResultadoImportacion } | null>(null);
  const refRestaurar = useRef<HTMLInputElement>(null);
  const refProd = useRef<HTMLInputElement>(null);
  const refLote = useRef<HTMLInputElement>(null);
  const setU = (k: keyof Umbrales, v: number) => setCfg((c) => ({ ...c, umbrales: { ...c.umbrales, [k]: v } }));
  const errU = validarUmbrales(cfg.umbrales);

  const guardar = async () => {
    const ok = await accion(async () => { await guardarConfiguracion({ ...cfg, fechaReferencia: fija ? cfg.fechaReferencia || hoyISO() : '' }, hoy); return true; });
    if (ok) exito('Configuración guardada.');
  };
  const leer = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('No se pudo leer el archivo.')); r.readAsText(f); });

  const respaldo = async () => {
    const txt = await accion(() => exportarRespaldo());
    if (txt) { descargarTexto(`mermacontrol-respaldo-${hoyISO()}.json`, txt, 'application/json'); exito('Copia de seguridad descargada.'); }
  };
  const restaurar = async (f: File | undefined) => {
    if (!f) return;
    const txt = await leer(f).catch((e) => { error(e.message); return null; });
    if (txt === null) return;
    if (!(await confirmar({ titulo: 'Restaurar copia de seguridad', peligro: true, confirmar: 'Restaurar', mensaje: 'Se reemplazarán TODOS los datos actuales (inventario, simulaciones y configuración) por los del archivo. Esta acción no se puede deshacer.' }))) return;
    const ok = await accion(async () => { await restaurarRespaldo(txt); return true; });
    if (ok) exito('Copia restaurada correctamente.');
  };
  const importar = async (tipo: 'productos' | 'lotes', f: File | undefined) => {
    if (!f) return;
    const txt = await leer(f).catch((e) => { error(e.message); return null; });
    if (txt === null) return;
    const r = await accion(() => (tipo === 'productos' ? importarProductosCSV(txt, hoy) : importarLotesCSV(txt, hoy)));
    if (r) { setImporte({ tipo, r }); (r.errores.length ? error : exito)(`Importación de ${tipo}: ${r.importados} registro(s) importado(s), ${r.errores.length} con error.`); }
  };
  const demo = async () => {
    if (!(await confirmar({ titulo: 'Cargar datos de demostración', peligro: true, confirmar: 'Reemplazar inventario', mensaje: 'Se reemplazará el inventario actual por datos sintéticos de demostración. Configuración y simulaciones guardadas se conservan.' }))) return;
    const ok = await accion(async () => { await cargarDatosDemo(hoy); return true; });
    if (ok) exito('Datos de demostración cargados.');
  };
  const reset = async () => {
    if (!(await confirmar({ titulo: 'Restablecer el sistema', peligro: true, confirmar: 'Borrar todo', mensaje: 'Se eliminarán TODOS los datos locales: productos, lotes, movimientos, simulaciones y configuración. Descargue antes una copia de seguridad si la necesita.' }))) return;
    const ok = await accion(async () => { await restablecerSistema(); return true; });
    if (ok) { exito('Sistema restablecido.'); setCfg({ ...config, fechaReferencia: '' }); setFija(false); }
  };
  const addCat = async () => {
    const ok = await accion(async () => { await crearCategoria(nuevaCat, hoy); return true; });
    if (ok) { exito('Categoría creada.'); setNuevaCat(''); }
  };

  return (
    <>
      <PageHeader titulo="Configuración" descripcion="Umbrales de alerta, parámetros del motor de alertas, categorías y gestión de los datos locales." />
      <div className="grid gap-5">
        <Seccion titulo="Umbrales de alerta y parámetros" descripcion="Días restantes que activan cada estado de lote: crítico ≤ valor, advertencia ≤ valor, preventivo ≤ valor.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Numero etiqueta="Preventivo (hasta … días)" min={1} step="1" valor={cfg.umbrales.preventivo} onCambio={(n) => setU('preventivo', n)} />
            <Numero etiqueta="Advertencia (hasta … días)" min={1} step="1" valor={cfg.umbrales.advertencia} onCambio={(n) => setU('advertencia', n)} />
            <Numero etiqueta="Crítico (hasta … días)" min={1} step="1" valor={cfg.umbrales.critico} onCambio={(n) => setU('critico', n)} />
            <Numero etiqueta="Ventana de velocidad de salida (días)" min={1} max={60} step="1" valor={cfg.ventanaVelocidadDias} onCambio={(n) => setCfg((c) => ({ ...c, ventanaVelocidadDias: n }))} ayuda="Periodo histórico para el promedio diario de salida." />
            <Numero etiqueta="Mínimo de despachos de historial" min={1} step="1" valor={cfg.minDespachosHistorial} onCambio={(n) => setCfg((c) => ({ ...c, minDespachosHistorial: n }))} ayuda="Con menos despachos, la predicción se marca como insuficiente." />
            <div>
              <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={fija} onChange={(e) => setFija(e.target.checked)} />Usar fecha de referencia fija</label>
              <p className="hint mb-2">Útil para demostraciones: el sistema calcula días restantes con esta fecha en lugar de la del equipo.</p>
              <Input etiqueta="Fecha de referencia" type="date" disabled={!fija} value={cfg.fechaReferencia} onChange={(e) => setCfg((c) => ({ ...c, fechaReferencia: e.target.value }))} />
            </div>
          </div>
          {errU && <div className="mt-3"><Aviso tipo="error">{errU}</Aviso></div>}
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={guardar} disabled={!!errU}><Save className="h-4 w-4" aria-hidden />Guardar configuración</button>
            <button className="btn-secondary" onClick={() => setCfg((c) => ({ ...c, umbrales: { ...UMBRALES_DEFECTO } }))}><RotateCcw className="h-4 w-4" aria-hidden />Valores por defecto</button>
          </div>
        </Seccion>

        <Seccion titulo="Categorías y umbrales por categoría" descripcion="Una categoría puede usar sus propios umbrales (por ejemplo, más estrictos para productos de vida corta).">
          <div className="grid gap-2">{categorias.map((c) => <FilaCategoria key={c.id + JSON.stringify(c.umbrales)} cat={c} global={config.umbrales} />)}</div>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <Input etiqueta="Nueva categoría" className="min-w-64" value={nuevaCat} onChange={(e) => setNuevaCat(e.target.value)} />
            <button className="btn-secondary" onClick={addCat} disabled={!nuevaCat.trim()}>Agregar categoría</button>
          </div>
        </Seccion>

        <Seccion titulo="Datos del sistema" descripcion="Los datos se guardan únicamente en este navegador (IndexedDB). No se sincronizan entre dispositivos ni usuarios: use las copias de seguridad para trasladarlos.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button className="btn-secondary justify-start" onClick={respaldo}><DatabaseBackup className="h-4 w-4" aria-hidden />Descargar copia de seguridad (JSON)</button>
            <button className="btn-secondary justify-start" onClick={() => refRestaurar.current?.click()}><Upload className="h-4 w-4" aria-hidden />Restaurar copia de seguridad</button>
            <button className="btn-secondary justify-start" onClick={demo}><FileUp className="h-4 w-4" aria-hidden />Cargar datos de demostración</button>
            <button className="btn-secondary justify-start" onClick={() => refProd.current?.click()}><Upload className="h-4 w-4" aria-hidden />Importar productos (CSV)</button>
            <button className="btn-secondary justify-start" onClick={() => refLote.current?.click()}><Upload className="h-4 w-4" aria-hidden />Importar lotes (CSV)</button>
            <button className="btn-danger justify-start" onClick={reset}><Trash2 className="h-4 w-4" aria-hidden />Restablecer el sistema</button>
          </div>
          <input ref={refRestaurar} type="file" accept=".json,application/json" className="sr-only" aria-label="Archivo de copia de seguridad" onChange={(e) => { restaurar(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={refProd} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Archivo CSV de productos" onChange={(e) => { importar('productos', e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={refLote} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Archivo CSV de lotes" onChange={(e) => { importar('lotes', e.target.files?.[0]); e.target.value = ''; }} />
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <button className="btn-ghost btn-sm" onClick={() => descargarTexto('plantilla-productos.csv', PLANTILLA_PRODUCTOS)}><Download className="h-3.5 w-3.5" aria-hidden />Plantilla de productos</button>
            <button className="btn-ghost btn-sm" onClick={() => descargarTexto('plantilla-lotes.csv', PLANTILLA_LOTES)}><Download className="h-3.5 w-3.5" aria-hidden />Plantilla de lotes</button>
          </div>
          {importe && (
            <div className="mt-3"><Aviso tipo={importe.r.errores.length ? 'aviso' : 'exito'} titulo={`Importación de ${importe.tipo}: ${importe.r.importados} importado(s), ${importe.r.errores.length} con error`}>
              {importe.r.errores.length > 0 && <ul className="mt-1 list-disc pl-5">{importe.r.errores.slice(0, 10).map((e) => <li key={e.fila}>Fila {e.fila}: {e.mensaje}</li>)}{importe.r.errores.length > 10 && <li>… y {importe.r.errores.length - 10} más.</li>}</ul>}
            </Aviso></div>
          )}
          <p className="mt-3 text-xs text-muted">Los lotes se importan después de los productos (se enlazan por el código SKU). Las filas con error no detienen la importación de las demás.</p>
        </Seccion>
      </div>
    </>
  );
}

function FilaCategoria({ cat, global }: { cat: Categoria; global: Umbrales }) {
  const { hoy } = useDatos();
  const { exito, confirmar } = useFeedback();
  const accion = useAccion();
  const [propios, setPropios] = useState(!!cat.umbrales);
  const [u, setU] = useState<Umbrales>(cat.umbrales ?? global);
  const err = propios ? validarUmbrales(u) : null;
  const guardar = async () => { const ok = await accion(async () => { await guardarUmbralesCategoria(cat.id, propios ? u : undefined, hoy); return true; }); if (ok) exito(`Umbrales de "${cat.nombre}" guardados.`); };
  const borrar = async () => {
    if (!(await confirmar({ titulo: 'Eliminar categoría', peligro: true, confirmar: 'Eliminar', mensaje: `¿Eliminar la categoría "${cat.nombre}"? Solo es posible si no tiene productos.` }))) return;
    const ok = await accion(async () => { await eliminarCategoria(cat.id, hoy); return true; });
    if (ok) exito('Categoría eliminada.');
  };
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-line p-3">
      <div className="min-w-48 flex-1"><p className="text-sm font-medium">{cat.nombre}</p>
        <label className="mt-1 flex items-center gap-2 text-xs text-muted"><input type="checkbox" className="h-4 w-4 accent-brand-600" checked={propios} onChange={(e) => setPropios(e.target.checked)} />Usar umbrales propios</label></div>
      {propios && <>
        <Numero etiqueta="Preventivo" className="w-28" min={1} valor={u.preventivo} onCambio={(n) => setU({ ...u, preventivo: n })} />
        <Numero etiqueta="Advertencia" className="w-28" min={1} valor={u.advertencia} onCambio={(n) => setU({ ...u, advertencia: n })} />
        <Numero etiqueta="Crítico" className="w-28" min={1} valor={u.critico} onCambio={(n) => setU({ ...u, critico: n })} />
      </>}
      <button className="btn-secondary btn-sm" onClick={guardar} disabled={!!err}>Guardar</button>
      <button className="btn-ghost btn-sm text-red-600" onClick={borrar} aria-label={`Eliminar categoría ${cat.nombre}`}><Trash2 className="h-4 w-4" /></button>
      {err && <p className="err w-full" role="alert">{err}</p>}
    </div>
  );
}
