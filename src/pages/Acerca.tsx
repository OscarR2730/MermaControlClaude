import { useState, type ReactNode } from 'react';
import { Save } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { useAccion, useFeedback } from '../components/Feedback';
import { Area, Aviso, PageHeader, Seccion } from '../components/ui';
import { guardarConfiguracion } from '../services/operaciones';

export default function Acerca() {
  const { config, hoy } = useDatos();
  const { exito } = useFeedback();
  const accion = useAccion();
  const [integrantes, setIntegrantes] = useState(config.integrantes);
  const [asesor, setAsesor] = useState(config.asesor);
  const guardar = async () => { const ok = await accion(async () => { await guardarConfiguracion({ ...config, integrantes, asesor }, hoy); return true; }); if (ok) exito('Datos del equipo guardados.'); };
  const P = ({ t, children }: { t: string; children: ReactNode }) => <Seccion titulo={t}><div className="space-y-2 text-sm leading-relaxed">{children}</div></Seccion>;
  return (
    <>
      <PageHeader titulo="Acerca del proyecto" descripcion="MermaControl · Universidad César Vallejo · Escuela Profesional de Ingeniería de Sistemas · 2026" />
      <div className="mb-5"><Aviso tipo="aviso" titulo="Prototipo académico">MermaControl es un prototipo desarrollado para evaluar alternativas tecnológicas de gestión de inventarios mediante escenarios simulados. No es un producto comercial ni ha sido validado en una distribuidora real; todos los resultados experimentales provienen de datos sintéticos.</Aviso></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <P t="Investigación">
          <p className="font-medium">«Sistema inteligente de gestión de lotes y reducción de mermas por vencimiento en una distribuidora mayorista de alimentos, Lima, 2026».</p>
          <p><strong>Objetivo general.</strong> Evaluar el efecto de un sistema de gestión de lotes con despacho FEFO y alertas preventivas sobre las mermas por vencimiento y la exactitud del inventario, frente a la gestión tradicional, mediante una comparación pretest–postest en escenarios simulados.</p>
        </P>
        <P t="Problemática">
          <p>Los distribuidores mayoristas de alimentos perecibles pierden productos que vencen antes de venderse. Las causas típicas son el control manual de lotes, la salida por orden de llegada sin considerar la fecha de vencimiento, la falta de alertas oportunas y las diferencias entre el stock registrado y el físico. Esas pérdidas son económicas y también desperdicio de alimentos.</p>
        </P>
        <P t="Criterio FEFO">
          <p><strong>FEFO (First Expired, First Out)</strong>: sale primero el lote con la fecha de vencimiento más próxima. Se excluyen lotes vencidos, bloqueados o agotados; en empate de fecha sale el de ingreso más antiguo; si un lote no alcanza, el despacho se completa con el siguiente.</p>
          <p>La gestión tradicional se modela con <strong>FIFO</strong> por fecha de ingreso, que coincide con FEFO solo cuando los lotes más antiguos también son los que vencen antes.</p>
        </P>
        <P t="Alertas inteligentes">
          <p>Son reglas transparentes y reproducibles, no un modelo de aprendizaje automático. Combinan los días restantes, la cantidad disponible, la velocidad promedio de salida de los últimos N días y la posición del lote en la cola FEFO. La demanda estimada se asigna en orden de prioridad, sin contarla dos veces. Con historial insuficiente, solo se usan las reglas de proximidad.</p>
        </P>
        <P t="Indicadores evaluados">
          <ul className="list-disc space-y-1 pl-5">
            <li>% de merma = unidades vencidas / cantidad inicial × 100 (promedio por lote y tasa global son cálculos distintos).</li>
            <li>Pérdida económica = unidades vencidas × costo unitario.</li>
            <li>Exactitud del inventario = [1 − |físico − registrado| / físico] × 100.</li>
            <li>Cumplimiento FEFO = operaciones que respetaron el orden / operaciones totales.</li>
            <li>Reducción relativa = (pretest − postest) / pretest × 100.</li>
          </ul>
        </P>
        <P t="ODS 12, meta 12.3">
          <p>Alineado con el Objetivo de Desarrollo Sostenible 12 (producción y consumo responsables), meta 12.3: reducir a la mitad el desperdicio mundial de alimentos per cápita en la venta al por menor y a nivel de los consumidores, y reducir las pérdidas de alimentos en las cadenas de producción y suministro.</p>
        </P>
        <P t="Limitaciones del prototipo">
          <ul className="list-disc space-y-1 pl-5">
            <li>Los datos viven en el navegador (IndexedDB): no hay usuarios, permisos ni sincronización.</li>
            <li>Los resultados experimentales son sintéticos y dependen de supuestos declarados (demanda, errores de registro, frecuencia de conteos).</li>
            <li>Una simulación no es evidencia estadística de eficacia en una empresa real; el análisis inferencial debe hacerse en SPSS.</li>
            <li>Cantidades enteras; sin lectura de códigos de barras ni integración con sistemas externos.</li>
            <li>El motor de alertas usa un modelo de flujo simple con velocidad promedio constante.</li>
          </ul>
        </P>
        <Seccion titulo="Integrantes y asesor" descripcion="Campos editables; se guardan en este navegador.">
          <div className="grid gap-3">
            <Area etiqueta="Integrantes (uno por línea)" value={integrantes} onChange={(e) => setIntegrantes(e.target.value)} placeholder="Apellidos y nombres" />
            <Area etiqueta="Asesor" rows={2} value={asesor} onChange={(e) => setAsesor(e.target.value)} />
            <div><button className="btn-primary" onClick={guardar}><Save className="h-4 w-4" aria-hidden />Guardar</button></div>
          </div>
        </Seccion>
      </div>
    </>
  );
}
