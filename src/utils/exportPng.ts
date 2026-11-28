import { descargarBlob } from './download';

/**
 * Exporta el primer <svg> de un contenedor (gráficos de Recharts o SVG propio) como PNG de alta resolución.
 * El fondo toma el color de la tarjeta actual; para el informe se recomienda exportar en modo claro.
 */
export async function exportarGraficoPNG(contenedor: HTMLElement, nombre: string, escala = 3): Promise<void> {
  const svg = contenedor.querySelector('svg.recharts-surface, svg[data-exportable]') ?? contenedor.querySelector('svg');
  if (!svg) throw new Error('No se encontró el gráfico para exportar.');
  const caja = svg.getBoundingClientRect();
  const ancho = Math.max(1, Math.round(caja.width));
  const alto = Math.max(1, Math.round(caja.height));
  const clon = svg.cloneNode(true) as SVGSVGElement;
  clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clon.setAttribute('width', String(ancho));
  clon.setAttribute('height', String(alto));
  clon.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  clon.style.fontFamily = 'Inter Variable, Inter, Arial, sans-serif';
  const xml = new XMLSerializer().serializeToString(clon);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fallo) => {
      img.onload = () => ok();
      img.onerror = () => fallo(new Error('No se pudo generar la imagen del gráfico.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = ancho * escala;
    canvas.height = alto * escala;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('El navegador no permite crear la imagen.');
    const fondo = getComputedStyle(contenedor).getPropertyValue('--surface').trim();
    ctx.fillStyle = fondo ? `rgb(${fondo.split(/\s+/).join(',')})` : '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(escala, escala);
    ctx.drawImage(img, 0, 0, ancho, alto);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new Error('No se pudo crear el archivo PNG.');
    descargarBlob(`${nombre}.png`, blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}
