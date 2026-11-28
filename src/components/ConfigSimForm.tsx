import { Numero, Input, Seccion } from './ui';
import { CATALOGO_SIM } from '../simulation/catalog';
import type { ConfigSimulacion } from '../simulation/config';

/** Formulario de todos los parámetros del simulador. Cada grupo indica qué supuesto representa. */
export function ConfigSimForm({ cfg, onCambio, deshabilitado }: { cfg: ConfigSimulacion; onCambio: (c: ConfigSimulacion) => void; deshabilitado?: boolean }) {
  const set = <K extends keyof ConfigSimulacion>(k: K, v: ConfigSimulacion[K]) => onCambio({ ...cfg, [k]: v });
  const n = (k: keyof ConfigSimulacion, etiqueta: string, extra: { min?: number; max?: number; step?: string; ayuda?: string } = {}) => (
    <Numero etiqueta={etiqueta} disabled={deshabilitado} min={extra.min} max={extra.max} step={extra.step ?? '1'} ayuda={extra.ayuda} valor={cfg[k] as number} onCambio={(v) => set(k, v as never)} />
  );
  const alternarProducto = (id: string) => set('productosIds', cfg.productosIds.includes(id) ? cfg.productosIds.filter((x) => x !== id) : [...cfg.productosIds, id]);
  return (
    <div className="grid gap-4">
      <Seccion titulo="Periodo y lotes de referencia" descripcion="Los lotes se generan una sola vez a partir de la semilla; cada escenario recibe una copia idéntica.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {n('semilla', 'Semilla aleatoria', { ayuda: 'Misma semilla + misma configuración = mismos resultados.' })}
          <Input etiqueta="Fecha inicial" type="date" disabled={deshabilitado} value={cfg.fechaInicio} onChange={(e) => set('fechaInicio', e.target.value)} />
          {n('duracionDias', 'Duración (días)', { min: 7, max: 365, ayuda: '56 días = 8 semanas.' })}
          {n('numLotes', 'Cantidad de lotes', { min: 1, max: 500, ayuda: '30 lotes → 60 registros (30 + 30).' })}
          {n('cantidadMin', 'Cantidad inicial mínima por lote', { min: 1 })}
          {n('cantidadMax', 'Cantidad inicial máxima por lote', { min: 1 })}
          {n('ventanaIngresoDias', 'Ventana de fechas de ingreso (días)', { min: 1, ayuda: 'Los lotes ingresan en los primeros N días.' })}
          {n('frecuenciaAbastecimientoDias', 'Frecuencia de abastecimiento (días)', { min: 1 })}
          {n('factorVidaUtil', 'Factor de vida útil al ingreso', { min: 0.1, step: '0.1', ayuda: 'Multiplica los días de vencimiento del catálogo.' })}
          {n('factorCosto', 'Factor de costos unitarios', { min: 0.1, step: '0.05' })}
        </div>
        <fieldset className="mt-4"><legend className="lbl">Tipos de producto</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CATALOGO_SIM.map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" disabled={deshabilitado} checked={cfg.productosIds.includes(p.id)} onChange={() => alternarProducto(p.id)} />
                <span className="flex-1">{p.nombre}</span><span className="text-xs text-muted">{p.vidaMin}–{p.vidaMax} d</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Seccion>

      <Seccion titulo="Demanda y despachos (compartidos por ambos escenarios)" descripcion="La demanda diaria se genera antes de simular y es idéntica en pretest y postest. Existe mientras el producto tiene lotes de referencia en el periodo.">
        <div className="grid gap-4 sm:grid-cols-3">
          {n('factorDemanda', 'Factor de demanda', { min: 0.1, step: '0.05', ayuda: 'Demanda media = factor × oferta del producto / días de actividad.' })}
          {n('variabilidadDemanda', 'Variabilidad de la demanda (CV)', { min: 0, step: '0.05' })}
          {n('frecuenciaDespachoDias', 'Frecuencia de despachos (días)', { min: 1, max: 30 })}
        </div>
      </Seccion>

      <Seccion titulo="Registro y control de inventarios" descripcion="Modelo explícito de errores de registro y de correcciones por conteo. Son supuestos: el resultado de exactitud depende de ellos.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {n('probErrorRegistroPretest', 'Prob. de error de registro — pretest (manual)', { min: 0, max: 1, step: '0.01', ayuda: 'Por transacción (entrada, salida o descarte).' })}
          {n('probErrorRegistroPostest', 'Prob. de error de registro — postest (digital)', { min: 0, max: 1, step: '0.01' })}
          {n('magnitudErrorMaxPct', 'Magnitud máxima del error (fracción de la transacción)', { min: 0, max: 1, step: '0.01' })}
          {n('frecuenciaConteoPretest', 'Conteo físico cada … días — pretest', { min: 0, ayuda: '0 = sin conteos.' })}
          {n('frecuenciaConteoPostest', 'Conteo físico cada … días — postest', { min: 0 })}
        </div>
      </Seccion>

      <Seccion titulo="Alertas preventivas (solo postest)" descripcion="Por defecto las alertas solo informan y no modifican la demanda ni las pérdidas.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Numero etiqueta="Umbral preventivo (días)" disabled={deshabilitado} valor={cfg.umbrales.preventivo} onCambio={(v) => set('umbrales', { ...cfg.umbrales, preventivo: v })} />
          <Numero etiqueta="Umbral advertencia (días)" disabled={deshabilitado} valor={cfg.umbrales.advertencia} onCambio={(v) => set('umbrales', { ...cfg.umbrales, advertencia: v })} />
          <Numero etiqueta="Umbral crítico (días)" disabled={deshabilitado} valor={cfg.umbrales.critico} onCambio={(v) => set('umbrales', { ...cfg.umbrales, critico: v })} />
          {n('ventanaVelocidadDias', 'Ventana de velocidad (días)', { min: 1 })}
          {n('minDespachosHistorial', 'Mínimo de despachos de historial', { min: 1 })}
        </div>
        <div className="mt-4 rounded-lg border border-orange-300 bg-orange-50 p-3 dark:border-orange-500/40 dark:bg-orange-500/10">
          <label className="flex items-start gap-2 text-sm font-medium"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" disabled={deshabilitado} checked={cfg.promocionesActivas} onChange={(e) => set('promocionesActivas', e.target.checked)} />
            <span>Simular promociones derivadas de alertas (supuesto adicional)<span className="block text-xs font-normal text-muted">Si se activa, los productos con alerta alta o crítica reciben un aumento de demanda y un costo de descuento. Esos efectos son supuestos adicionales y los resultados deben interpretarse por separado.</span></span></label>
          {cfg.promocionesActivas && (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {n('upliftPromocion', 'Aumento de demanda por promoción', { min: 0, max: 1, step: '0.05' })}
              {n('descuentoPromocion', 'Descuento sobre el costo de lo vendido', { min: 0, max: 1, step: '0.05' })}
            </div>
          )}
        </div>
      </Seccion>
    </div>
  );
}
