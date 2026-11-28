import { db, type EventoSimDB, type RegistroDB, type SimulacionGuardada } from '../database/db';
import type { ISODate } from '../models/types';
import { nuevoMovimiento } from '../algorithms/operations';
import type { ResultadoSimulacion } from '../simulation/runner';
import { nuevoId } from '../utils/ids';

/** Persistencia de simulaciones (separada del inventario operativo). */

export async function guardarSimulacion(r: ResultadoSimulacion, nombre: string, hoy: ISODate): Promise<string> {
  const id = nuevoId('sim');
  const sim: SimulacionGuardada = {
    id, nombre, creadoEn: new Date().toISOString(), config: r.config, pre: r.pretest.metricas, post: r.postest.metricas,
    comparacion: r.comparacion, seriePre: r.pretest.serie, seriePost: r.postest.serie,
  };
  const eventos: EventoSimDB[] = [...r.pretest.eventos, ...r.postest.eventos].map((e) => ({ ...e, simulacionId: id }));
  const registros: RegistroDB[] = r.registros.map((x) => ({ ...x, id: `${id}:${x.etapa}:${x.idEmparejamiento}`, simulacionId: id }));
  await db.transaction('rw', [db.simulaciones, db.eventosSimulacion, db.resultadosExperimentales, db.movimientos], async () => {
    await db.simulaciones.add(sim);
    await db.eventosSimulacion.bulkAdd(eventos);
    await db.resultadosExperimentales.bulkAdd(registros);
    await db.movimientos.add(nuevoMovimiento({ tipo: 'simulacion', fecha: hoy, cantidad: 0, descripcion: `Simulación "${nombre}" ejecutada (semilla ${r.config.semilla}, ${r.config.duracionDias} días, ${r.config.numLotes} lotes)` }));
  });
  return id;
}

export async function eliminarSimulacion(id: string): Promise<void> {
  await db.transaction('rw', [db.simulaciones, db.eventosSimulacion, db.resultadosExperimentales], async () => {
    await db.simulaciones.delete(id);
    await db.eventosSimulacion.where('simulacionId').equals(id).delete();
    await db.resultadosExperimentales.where('simulacionId').equals(id).delete();
  });
}

export async function cargarRegistros(id: string): Promise<RegistroDB[]> {
  return (await db.resultadosExperimentales.where('simulacionId').equals(id).toArray()).sort((a, b) => a.etapa - b.etapa || a.idEmparejamiento - b.idEmparejamiento);
}
export async function cargarEventos(id: string): Promise<EventoSimDB[]> {
  return db.eventosSimulacion.where('simulacionId').equals(id).toArray();
}
