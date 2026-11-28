import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Modal } from './ui';

/** Mensajes emergentes (éxito, error, advertencia) y diálogos de confirmación con promesas. */
type Tipo = 'exito' | 'error' | 'aviso';
interface Toast { id: number; tipo: Tipo; texto: string }
interface OpcionesConfirmar { titulo: string; mensaje: ReactNode; confirmar?: string; peligro?: boolean }

interface Ctx {
  exito: (t: string) => void;
  error: (t: string) => void;
  aviso: (t: string) => void;
  confirmar: (o: OpcionesConfirmar) => Promise<boolean>;
}
const FeedbackCtx = createContext<Ctx | null>(null);

export function useFeedback(): Ctx {
  const c = useContext(FeedbackCtx);
  if (!c) throw new Error('useFeedback debe usarse dentro de FeedbackProvider');
  return c;
}

const ESTILO: Record<Tipo, { clase: string; Icono: typeof Info }> = {
  exito: { clase: 'border-emerald-500 bg-surface', Icono: CheckCircle2 },
  error: { clase: 'border-red-500 bg-surface', Icono: XCircle },
  aviso: { clase: 'border-orange-500 bg-surface', Icono: AlertTriangle },
};
const COLOR_ICONO: Record<Tipo, string> = { exito: 'text-emerald-600', error: 'text-red-600', aviso: 'text-orange-600' };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialogo, setDialogo] = useState<(OpcionesConfirmar & { resolver: (v: boolean) => void }) | null>(null);
  const contador = useRef(0);

  const push = useCallback((tipo: Tipo, texto: string) => {
    const id = ++contador.current;
    setToasts((t) => [...t, { id, tipo, texto }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === 'error' ? 8000 : 4500);
  }, []);

  const confirmar = useCallback((o: OpcionesConfirmar) => new Promise<boolean>((resolver) => setDialogo({ ...o, resolver })), []);
  const cerrar = (v: boolean) => { dialogo?.resolver(v); setDialogo(null); };

  const valor: Ctx = {
    exito: (t) => push('exito', t), error: (t) => push('error', t), aviso: (t) => push('aviso', t), confirmar,
  };

  return (
    <FeedbackCtx.Provider value={valor}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite" role="status">
        {toasts.map((t) => {
          const { clase, Icono } = ESTILO[t.tipo];
          return (
            <div key={t.id} className={`pointer-events-auto flex items-start gap-3 rounded-lg border-l-4 p-3 shadow-lg ring-1 ring-line ${clase}`}>
              <Icono className={`mt-0.5 h-5 w-5 shrink-0 ${COLOR_ICONO[t.tipo]}`} aria-hidden />
              <p className="flex-1 text-sm">
                <span className="sr-only">{t.tipo === 'exito' ? 'Éxito: ' : t.tipo === 'error' ? 'Error: ' : 'Advertencia: '}</span>
                {t.texto}
              </p>
              <button className="text-muted hover:text-fg" aria-label="Cerrar mensaje" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><X className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>
      <Modal abierto={!!dialogo} titulo={dialogo?.titulo ?? ''} onCerrar={() => cerrar(false)} ancho="max-w-md"
        pie={<>
          <button className="btn-secondary" onClick={() => cerrar(false)}>Cancelar</button>
          <button className={dialogo?.peligro ? 'btn-danger' : 'btn-primary'} onClick={() => cerrar(true)}>{dialogo?.confirmar ?? 'Confirmar'}</button>
        </>}>
        <div className="text-sm text-fg">{dialogo?.mensaje}</div>
      </Modal>
    </FeedbackCtx.Provider>
  );
}

/** Ejecuta una acción asíncrona mostrando el mensaje de error si falla. */
export function useAccion() {
  const { error } = useFeedback();
  return useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try { return await fn(); } catch (e) {
      error(e instanceof Error && e.name === 'ErrorNegocio' ? e.message : `Ocurrió un error inesperado: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  }, [error]);
}
