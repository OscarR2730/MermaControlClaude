import { Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout';
import Dashboard from './pages/Dashboard';
import Productos from './pages/Productos';
import Lotes from './pages/Lotes';
import Inventario from './pages/Inventario';
import Despachos from './pages/Despachos';
import Alertas from './pages/Alertas';
import Mermas from './pages/Mermas';
import Simulacion from './pages/Simulacion';
import Reportes from './pages/Reportes';
import Historial from './pages/Historial';
import Configuracion from './pages/Configuracion';
import Acerca from './pages/Acerca';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="productos" element={<Productos />} />
        <Route path="lotes" element={<Lotes />} />
        <Route path="inventario" element={<Inventario />} />
        <Route path="despachos" element={<Despachos />} />
        <Route path="alertas" element={<Alertas />} />
        <Route path="mermas" element={<Mermas />} />
        <Route path="simulacion" element={<Simulacion />} />
        <Route path="reportes" element={<Reportes />} />
        <Route path="historial" element={<Historial />} />
        <Route path="configuracion" element={<Configuracion />} />
        <Route path="acerca" element={<Acerca />} />
        <Route path="*" element={<Dashboard />} />
      </Route>
    </Routes>
  );
}
