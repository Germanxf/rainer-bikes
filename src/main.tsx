import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initializeApiMode } from './services/api';
import './index.css';

declare const __RAINER_WEB_MODE__: boolean;

async function bootstrap() {
  // En web detecta /api/health antes de montar; si no existe, usa demo local persistido.
  await initializeApiMode();

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );

  // La PWA solo aplica a la versión web; Electron carga por file:// y no usa service worker.
  if (__RAINER_WEB_MODE__ && import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('[PWA] No se pudo registrar el service worker:', error);
      });
    });
  }
}

void bootstrap();
