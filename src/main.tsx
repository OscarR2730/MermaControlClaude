import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource-variable/inter';
import './styles/index.css';
import App from './App';
import { FeedbackProvider } from './components/Feedback';
import { DatosProvider } from './hooks/useDatos';

// HashRouter: las rutas viven después del "#", así GitHub Pages no necesita configuración de servidor.
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <HashRouter>
      <FeedbackProvider>
        <DatosProvider>
          <App />
        </DatosProvider>
      </FeedbackProvider>
    </HashRouter>
  </React.StrictMode>,
);
