/** Descarga un texto como archivo desde el navegador. */
export function descargarTexto(nombre: string, contenido: string, mime = 'text/csv;charset=utf-8'): void {
  descargarBlob(nombre, new Blob([contenido], { type: mime }));
}

export function descargarBlob(nombre: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
