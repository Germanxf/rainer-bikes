import { defineConfig, type PluginOption } from 'vite';
import path from 'path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(async ({ mode }) => {
  const isWeb = mode === 'web';
  const plugins: PluginOption[] = [react()];

  // La ruta web (Vercel) no debe cargar nada del stack de Electron.
  if (!isWeb) {
    const { default: electron } = await import('vite-plugin-electron');
    const { default: renderer } = await import('vite-plugin-electron-renderer');

    plugins.push(
      electron([
        {
          // Main process entry file
          entry: 'electron/main.ts',
          vite: {
            build: {
              outDir: 'dist-electron',
              rollupOptions: {
                external: ['better-sqlite3', 'exceljs'],
              },
            },
          },
        },
        {
          entry: 'electron/preload.ts',
          onstart(options) {
            // Notify the Renderer process to reload the page when the Preload scripts build is complete
            options.reload();
          },
          vite: {
            build: {
              outDir: 'dist-electron',
            },
          },
        },
      ]),
      renderer()
    );
  }

  return {
    define: {
      __RAINER_WEB_MODE__: JSON.stringify(isWeb),
    },
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'src'),
      },
    },
    server: {
      port: 5173,
    },
  };
});
