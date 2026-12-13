/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_WEB_API_MODE?: 'auto' | 'remote' | 'local';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
