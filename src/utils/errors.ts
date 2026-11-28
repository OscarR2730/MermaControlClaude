/** Error de regla de negocio: su mensaje está pensado para mostrarse tal cual al usuario. */
export class ErrorNegocio extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorNegocio';
  }
}

export function mensajeDeError(e: unknown): string {
  if (e instanceof ErrorNegocio) return e.message;
  if (e instanceof Error) return `Ocurrió un error inesperado: ${e.message}`;
  return 'Ocurrió un error inesperado.';
}
