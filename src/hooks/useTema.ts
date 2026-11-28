import { useCallback, useEffect, useState } from 'react';

/** Modo claro/oscuro. Se guarda en localStorage (preferencia visual, no datos del inventario). */
export function useTema() {
  const [oscuro, setOscuro] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', oscuro);
    try { localStorage.setItem('mc-tema', oscuro ? 'oscuro' : 'claro'); } catch { /* almacenamiento no disponible */ }
  }, [oscuro]);
  const alternar = useCallback(() => setOscuro((o) => !o), []);
  return { oscuro, alternar };
}

/** Colores concretos para los gráficos (los SVG exportados a PNG no pueden leer variables CSS). */
export function coloresGrafico(oscuro: boolean) {
  return oscuro
    ? { texto: '#94a3b8', rejilla: '#24364a', fondoTooltip: '#0f1d2c', borde: '#23364a' }
    : { texto: '#475569', rejilla: '#e2e8f0', fondoTooltip: '#ffffff', borde: '#dfe6ed' };
}
export const PALETA = {
  verde: '#059669', azul: '#1e3a5f', celeste: '#0284c7', rojo: '#dc2626', naranja: '#ea580c', amarillo: '#ca8a04', gris: '#64748b', verdeClaro: '#34d399',
};
export const COLOR_ESTADO: Record<string, string> = {
  disponible: '#059669', preventivo: '#ca8a04', advertencia: '#ea580c', critico: '#dc2626', vence_hoy: '#9f1239', vencido: '#7f1d1d', agotado: '#94a3b8',
};

/** Observa la clase "dark" del documento (la comparten todas las pantallas sin estado duplicado). */
export function useOscuro(): boolean {
  const [o, setO] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const obs = new MutationObserver(() => setO(document.documentElement.classList.contains('dark')));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return o;
}
