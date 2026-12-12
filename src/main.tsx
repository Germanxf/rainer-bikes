import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// La PWA solo aplica a la versión web; Electron carga por file:// y no usa service worker.
declare const __RAINER_WEB_MODE__: boolean;

if (__RAINER_WEB_MODE__ && import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error) => {
      console.warn('[PWA] No se pudo registrar el service worker:', error);
    });
  });
}
