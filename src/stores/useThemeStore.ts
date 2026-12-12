import { create } from 'zustand';
import { api } from '../services/api';

export interface ThemeOption {
  id: string;
  label: string;
  mode: 'dark' | 'light';
  color: string;
  desc: string;
}

export const THEMES_LIST: ThemeOption[] = [
  // Modos Oscuros (Dark Studio)
  { id: 'apex', label: 'Volt Apex & Titanium', mode: 'dark', color: '#a3e635', desc: 'Oscuro • S-Works & Ceramic' },
  { id: 'crimson', label: 'Crimson Apex & Carbon', mode: 'dark', color: '#f43f5e', desc: 'Oscuro • Dura-Ace Pro' },
  { id: 'orange', label: 'KTM Factory Racing', mode: 'dark', color: '#f97316', desc: 'Oscuro • Taller & Fox Orange' },
  { id: 'petronas', label: 'Petronas AMG Mint', mode: 'dark', color: '#2dd4bf', desc: 'Oscuro • Stealth & Navy' },
  
  // Modos Claros (Light Studio)
  { id: 'light_clean', label: 'Titanium Pure Light', mode: 'light', color: '#059669', desc: 'Claro • Blanco Pulido & Esmeralda' },
  { id: 'light_racing', label: 'Speed Light & Orange', mode: 'light', color: '#ea580c', desc: 'Claro • Deportivo & Ámbar' },
  { id: 'light_volt', label: 'Day Minimal Volt', mode: 'light', color: '#65a30d', desc: 'Claro • Clean Ceramic' },
];

interface ThemeState {
  currentTheme: string;
  setTheme: (themeId: string) => void;
  initTheme: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  currentTheme: typeof window !== 'undefined' ? (localStorage.getItem('rainerbikes_app_theme') || 'apex') : 'apex',

  setTheme: (themeId: string) => {
    set({ currentTheme: themeId });
    if (typeof window !== 'undefined') {
      localStorage.setItem('rainerbikes_app_theme', themeId);
      if (themeId === 'apex') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', themeId);
      }
      const themeColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim();
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor || '#08090d');
      // Guardar en base de datos SQLite silenciosamente
      api.settings.update({ app_theme: themeId }).catch(() => {});
    }
  },

  initTheme: async () => {
    let saved = localStorage.getItem('rainerbikes_app_theme');
    if (!saved) {
      try {
        const sett = await api.settings.getAll();
        if (sett?.app_theme) {
          saved = sett.app_theme;
        }
      } catch (e) {}
    }
    const themeToApply = saved || 'apex';
    get().setTheme(themeToApply);
  }
}));
