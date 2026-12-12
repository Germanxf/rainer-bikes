import { app, BrowserWindow, Menu } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase } from './db/connection';
import { registerIpcHandlers } from './ipc/registerIpc';
import { BackupService } from './services/BackupService';
import { startWebServer } from './webServer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let win: BrowserWindow | null = null;
let isQuitting = false;
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];

function createWindow() {
  const iconPath = path.resolve(__dirname, '../public/icon.ico');
  win = new BrowserWindow({
    title: "RainerBike's - Repuestos y Mantenimiento",
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#08090d',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      nodeIntegration: false,
      contextIsolation: true,
      devTools: Boolean(VITE_DEV_SERVER_URL), // Deshabilitar DevTools en producción
    },
  });

  win.maximize();

  // En producción, desactivar menú superior para impedir abrir DevTools
  if (!VITE_DEV_SERVER_URL) {
    Menu.setApplicationMenu(null);
    win.webContents.on('devtools-opened', () => {
      win?.webContents.closeDevTools();
    });
  }

  // Abrir enlaces externos (como WhatsApp Web) en el navegador del sistema
  win.webContents.setWindowOpenHandler(({ url }) => {
    import('electron').then(({ shell }) => {
      shell.openExternal(url);
    });
    return { action: 'deny' };
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    const distPath = path.resolve(__dirname, '../dist', 'index.html');
    win.loadFile(distPath);
  }

  win.on('closed', () => {
    win = null;
  });
}

// Respaldo confiable al cerrar: event.preventDefault() en before-quit
app.on('before-quit', async (event) => {
  if (!isQuitting) {
    event.preventDefault();
    isQuitting = true;
    try {
      console.log('[App] Realizando copia de seguridad automática antes de cerrar...');
      await BackupService.createBackup('AUTOMATIC');
      console.log('[App] Copia de seguridad completada con éxito.');
    } catch (e) {
      console.error('[App] Error en copia de seguridad de cierre:', e);
    } finally {
      app.exit(0);
    }
  }
});

app.whenReady().then(() => {
  initDatabase();
  registerIpcHandlers();
  if (app.isPackaged || process.env.RAINER_WEB_ENABLE === 'true') {
    void startWebServer(path.resolve(__dirname, '../dist')).catch((error: unknown) => {
      console.error('[Web] No se pudo iniciar el servidor:', error);
    });
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
