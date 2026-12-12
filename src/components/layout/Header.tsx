import React, { useState, useEffect } from 'react';
import {
  Clock,
  ShieldCheck,
  DollarSign,
  Database,
  Calendar,
  Palette,
  Check,
  Lock,
  Sun,
  Moon,
  Menu
} from 'lucide-react';
import { formatDate, formatCurrency } from '../../utils/formatters';
import { useThemeStore, THEMES_LIST, type ThemeOption } from '../../stores/useThemeStore';
import { BottomSheet } from '../common/BottomSheet';

interface HeaderProps {
  currentShift: any;
  onOpenShiftPage: () => void;
  onTriggerManualBackup: () => void;
  onLockScreen?: () => void;
}

const ThemeRow: React.FC<{
  theme: ThemeOption;
  selected: boolean;
  onSelect: () => void;
}> = ({ theme, selected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    className={`theme-option${selected ? ' is-selected' : ''}`}
  >
    <span className="theme-option-dot" style={{ backgroundColor: theme.color }} />
    <span className="theme-option-text">
      <span className="theme-option-label">{theme.label}</span>
      <span className="theme-option-desc">{theme.desc}</span>
    </span>
    {selected && <Check size={15} color="var(--accent-primary)" />}
  </button>
);

export const Header: React.FC<HeaderProps> = ({
  currentShift,
  onOpenShiftPage,
  onTriggerManualBackup,
  onLockScreen
}) => {
  const [time, setTime] = useState(new Date().toLocaleTimeString('es-EC'));
  const [dateStr, setDateStr] = useState(formatDate(new Date()));
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const { currentTheme, setTheme } = useThemeStore();

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTime(now.toLocaleTimeString('es-EC'));
      setDateStr(formatDate(now));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeThemeObj = THEMES_LIST.find((t) => t.id === currentTheme) || THEMES_LIST[0];

  const handleMobileAction = (action: () => void) => {
    action();
    setIsMobileMenuOpen(false);
  };

  return (
    <header className="app-header">
      <div className="header-status">
        {currentShift ? (
          <button
            type="button"
            onClick={onOpenShiftPage}
            className="header-cash-btn"
            title="Ir a Caja y Turnos"
          >
            <span className="status-dot status-dot--ok" aria-hidden="true" />
            <span>Caja abierta</span>
            <span className="header-cash-meta">Turno #{currentShift.id}</span>
            <span className="header-cash-amount">
              {formatCurrency(currentShift.summary?.expected_cash || 0)}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenShiftPage}
            className="header-cash-btn"
            title="Abrir caja y turnos"
          >
            <span className="status-dot status-dot--warn" aria-hidden="true" />
            <span>Caja cerrada</span>
            <span className="header-cash-meta">Abrir turno</span>
          </button>
        )}

        <div className="header-clock">
          <div className="header-clock-item">
            <Calendar size={14} color="var(--text-dim)" />
            <span className="header-clock-date">{dateStr}</span>
          </div>
          <div className="header-clock-item">
            <Clock size={14} color="var(--text-dim)" />
            <span className="header-clock-time">{time}</span>
          </div>
        </div>
      </div>

      <div className="header-actions">
        <div className="header-desktop-actions">
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
              className="header-theme-btn"
              title="Cambiar tema de la interfaz"
              aria-expanded={isThemeMenuOpen}
              aria-haspopup="dialog"
            >
              <Palette size={15} color="var(--text-muted)" />
              <span>{activeThemeObj.label.split('&')[0].trim()}</span>
              <span className="header-theme-dot" style={{ backgroundColor: activeThemeObj.color }} />
            </button>

            {isThemeMenuOpen && (
              <div className="theme-popover" role="dialog" aria-label="Temas de la interfaz">
                <div className="theme-popover-label">
                  <Moon size={12} /> Modos oscuros
                </div>
                {THEMES_LIST.filter((t) => t.mode === 'dark').map((t) => (
                  <ThemeRow
                    key={t.id}
                    theme={t}
                    selected={currentTheme === t.id}
                    onSelect={() => {
                      setTheme(t.id);
                      setIsThemeMenuOpen(false);
                    }}
                  />
                ))}

                <div className="theme-popover-label">
                  <Sun size={12} /> Modos claros
                </div>
                {THEMES_LIST.filter((t) => t.mode === 'light').map((t) => (
                  <ThemeRow
                    key={t.id}
                    theme={t}
                    selected={currentTheme === t.id}
                    onSelect={() => {
                      setTheme(t.id);
                      setIsThemeMenuOpen(false);
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {onLockScreen && (
            <button
              type="button"
              onClick={onLockScreen}
              className="header-icon-btn"
              title="Bloquear pantalla"
              aria-label="Bloquear pantalla"
            >
              <Lock size={16} />
            </button>
          )}

          <button
            type="button"
            onClick={onTriggerManualBackup}
            className="header-icon-btn"
            title="Crear copia de respaldo"
            aria-label="Crear copia de respaldo"
          >
            <Database size={16} />
          </button>

          <div className="header-user">
            <span className="header-user-avatar" aria-hidden="true">R</span>
            <span className="header-user-name">Rainer</span>
          </div>
        </div>

        <button
          type="button"
          className="header-mobile-menu-btn"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Abrir menú de la aplicación"
          title="Menú"
        >
          <Menu size={20} />
        </button>
      </div>

      <BottomSheet
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        title="Menú de la aplicación"
      >
        <section className="sheet-section" aria-label="Sesión">
          <div className="mobile-session-card">
            <div className="mobile-session-avatar">
              <ShieldCheck size={18} />
            </div>
            <div>
              <div className="mobile-session-name">Rainer</div>
              <div className="mobile-session-meta">Sesión local protegida</div>
            </div>
            <span className="mobile-session-dot" aria-hidden="true" />
          </div>
        </section>

        <section className="sheet-section" aria-label="Acciones rápidas">
          <div className="sheet-section-title">Acciones rápidas</div>
          <div className="sheet-actions">
            <button type="button" className="sheet-action" onClick={() => handleMobileAction(onOpenShiftPage)}>
              <DollarSign size={18} />
              <span>Ir a Caja y Turnos</span>
            </button>
            <button type="button" className="sheet-action" onClick={() => handleMobileAction(onTriggerManualBackup)}>
              <Database size={18} />
              <span>Crear respaldo ahora</span>
            </button>
            {onLockScreen && (
              <button type="button" className="sheet-action" onClick={() => handleMobileAction(onLockScreen)}>
                <Lock size={18} />
                <span>Bloquear pantalla</span>
              </button>
            )}
          </div>
        </section>

        <section className="sheet-section" aria-label="Tema de la interfaz">
          <div className="sheet-section-title">Tema de la interfaz</div>
          <div className="theme-grid">
            {THEMES_LIST.map((theme) => (
              <button
                key={theme.id}
                type="button"
                className={`theme-chip${currentTheme === theme.id ? ' is-selected' : ''}`}
                onClick={() => setTheme(theme.id)}
                aria-pressed={currentTheme === theme.id}
              >
                <span className="theme-chip-dot" style={{ backgroundColor: theme.color }} />
                <span>{theme.label}</span>
                {currentTheme === theme.id && <Check size={14} />}
              </button>
            ))}
          </div>
        </section>
      </BottomSheet>
    </header>
  );
};
