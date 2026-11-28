import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useDatos } from '../hooks/useDatos';
import { DataTable, Input, PageHeader, Select, Seccion, Vacio } from '../components/ui';
import { aCSV } from '../utils/csv';
import { descargarTexto } from '../utils/download';
import { formatearFecha } from '../utils/dates';

const TIPOS: Record<string, string> = {
  producto_creado: 'Registro de producto', producto_editado: 'Edición de producto', producto_eliminado: 'Eliminación de producto', lote_creado: 'Registro de lote',
  lote_editado: 'Edición de lote', entrada: 'Entrada de almacén', despacho_fefo: 'Despacho FEFO', despacho_manual: 'Despacho manual', ajuste: 'Ajuste de inventario',
  merma: 'Registro de merma', configuracion: 'Cambio de configuración', simulacion: 'Ejecución de simulación', sistema: 'Sistema',
};

export default function Historial() {
  const { movimientos } = useDatos();
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const filas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return movimientos.filter((m) => (!tipo || m.tipo === tipo) && (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta) &&
      (!t || [m.descripcion, m.productoNombre ?? '', m.loteCodigo ?? ''].some((s) => s.toLowerCase().includes(t))));
  }, [movimientos, q, tipo, desde, hasta]);
  const exportar = () => descargarTexto('movimientos.csv', aCSV(filas.map((m) => ({ fecha: m.fecha, hora: m.hora, tipo: TIPOS[m.tipo] ?? m.tipo, producto: m.productoNombre, lote: m.loteCodigo, cantidad: m.cantidad, descripcion: m.descripcion })), ['fecha', 'hora', 'tipo', 'producto', 'lote', 'cantidad', 'descripcion']));
  return (
    <>
      <PageHeader titulo="Historial de movimientos" descripcion="Registro automático de todas las operaciones: es la base de la trazabilidad de cada lote."
        acciones={<button className="btn-secondary" onClick={exportar} disabled={!filas.length}><Download className="h-4 w-4" aria-hidden />Exportar CSV</button>} />
      <Seccion>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-[2.1rem] h-4 w-4 text-muted" aria-hidden /><Input etiqueta="Buscar" className="[&_input]:pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Producto, lote o descripción" /></div>
          <Select etiqueta="Tipo de operación" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todas</option>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Input etiqueta="Desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          <Input etiqueta="Hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <DataTable filas={filas} getId={(m) => m.id} caption="Movimientos" ordenInicial={{ clave: 'creadoEn', dir: 'desc' }} tamPagina={15}
          vacio={<Vacio titulo="No hay movimientos con estos filtros" />}
          columnas={[
            { clave: 'creadoEn', titulo: 'Fecha y hora', render: (m) => `${formatearFecha(m.fecha)} ${m.hora.slice(0, 5)}` },
            { clave: 'tipo', titulo: 'Operación', render: (m) => TIPOS[m.tipo] ?? m.tipo },
            { clave: 'productoNombre', titulo: 'Producto' },
            { clave: 'loteCodigo', titulo: 'Lote' },
            { clave: 'cantidad', titulo: 'Cantidad', derecha: true, render: (m) => (m.cantidad === 0 ? '—' : m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad) },
            { clave: 'descripcion', titulo: 'Descripción' },
          ]} />
      </Seccion>
    </>
  );
}
