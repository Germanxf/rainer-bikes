import React, { useState, useEffect, useRef } from 'react';
import { Sidebar, PageId } from './components/layout/Sidebar';
import { MobileNav } from './components/layout/MobileNav';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/common/ToastContainer';
import { OnboardingModal } from './components/common/OnboardingModal';
import { LockScreen } from './components/common/LockScreen';
import { DashboardPage } from './pages/DashboardPage';
import { PosPage } from './pages/PosPage';
import { InventoryPage } from './pages/InventoryPage';
import { WorkOrdersPage } from './pages/WorkOrdersPage';
import { CustomersPage } from './pages/CustomersPage';
import { DebtsPage } from './pages/DebtsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { CashShiftPage } from './pages/CashShiftPage';
import { AccountingPage } from './pages/AccountingPage';
import { ReportsPage } from './pages/ReportsPage';
import { PersonalFinancePage } from './pages/PersonalFinancePage';
import { SettingsPage } from './pages/SettingsPage';
import { api } from './services/api';
import { useToastStore } from './stores/useToastStore';
import { useThemeStore } from './stores/useThemeStore';

export const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [currentShift, setCurrentShift] = useState<any | null>(null);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [openOrdersCount, setOpenOrdersCount] = useState(0);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [timeoutMinutes, setTimeoutMinutes] = useState(10);
  const lastActivityRef = useRef(Date.now());
  const pageScrollRef = useRef<HTMLElement>(null);

  const { showToast } = useToastStore();
  const { initTheme } = useThemeStore();

  // Al cambiar de módulo, el contenido vuelve arriba (evita heredar scroll previo)
  useEffect(() => {
    pageScrollRef.current?.scrollTo({ top: 0 });
  }, [currentPage]);

  const loadGlobalStats = async () => {
    try {
      const shift = await api.cashShift.getCurrent();
      const lowStock = await api.products.getLowStock();
      const pendingOrders = await api.workOrders.getAll('PENDING');
      const progressOrders = await api.workOrders.getAll('IN_PROGRESS');

      setCurrentShift(shift);
      setLowStockCount(lowStock?.length || 0);
      setOpenOrdersCount((pendingOrders?.length || 0) + (progressOrders?.length || 0));
    } catch (e) {
      console.error('Error cargando estadísticas globales:', e);
    }
  };

  const checkInitialLockStatus = async () => {
    try {
      const status = await api.lock.getStatus();
      setIsLocked(status.isLocked);
      if (status.timeoutMinutes !== undefined) {
        setTimeoutMinutes(status.timeoutMinutes);
      }
    } catch (e) {
      console.error('Error al verificar estado de bloqueo:', e);
    }
  };

  useEffect(() => {
    initTheme();
    loadGlobalStats();
    checkInitialLockStatus();
    const interval = setInterval(loadGlobalStats, 10000);
    const handleAuthExpired = () => setIsLocked(true);
    window.addEventListener('rainer:auth-expired', handleAuthExpired);
    return () => {
      clearInterval(interval);
      window.removeEventListener('rainer:auth-expired', handleAuthExpired);
    };
  }, []);

  // Detector de Inactividad y Atajo Ctrl+L para Bloqueo Inmediato
  useEffect(() => {
    const handleActivity = () => {
      lastActivityRef.current = Date.now();
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('mousedown', handleActivity);
    window.addEventListener('touchstart', handleActivity);

    const inactivityInterval = setInterval(async () => {
      if (isLocked || timeoutMinutes <= 0) return;
      const elapsedMinutes = (Date.now() - lastActivityRef.current) / (1000 * 60);
      if (elapsedMinutes >= timeoutMinutes) {
        await api.lock.lockNow();
        setIsLocked(true);
        showToast('Bloqueo Automático', `Sistema bloqueado por ${timeoutMinutes} min de inactividad`, 'info');
      }
    }, 15000);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      clearInterval(inactivityInterval);
    };
  }, [isLocked, timeoutMinutes]);

  // Atajos de Teclado F1 a F11 y Ctrl+L
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      // Bloqueo manual con Ctrl + L
      if ((e.ctrlKey || e.metaKey) && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        await api.lock.lockNow();
        setIsLocked(true);
        showToast('Pantalla Bloqueada', 'Bloqueo manual activado', 'info');
        return;
      }

      // Si la pantalla está bloqueada, ignorar resto de atajos
      if (isLocked) return;

      switch (e.key) {
        case 'F1':
          e.preventDefault();
          setCurrentPage('pos');
          break;
        case 'F2':
          e.preventDefault();
          setCurrentPage('work-orders');
          break;
        case 'F3':
          e.preventDefault();
          setCurrentPage('inventory');
          break;
        case 'F4':
          e.preventDefault();
          setCurrentPage('customers');
          break;
        case 'F5':
          e.preventDefault();
          setCurrentPage('debts');
          break;
        case 'F6':
          e.preventDefault();
          setCurrentPage('cash-shift');
          break;
        case 'F7':
          e.preventDefault();
          setCurrentPage('dashboard');
          break;
        case 'F8':
          e.preventDefault();
          setCurrentPage('purchases');
          break;
        case 'F9':
          e.preventDefault();
          setCurrentPage('accounting');
          break;
        case 'F10':
          e.preventDefault();
          setCurrentPage('reports');
          break;
        case 'F11':
          e.preventDefault();
          setCurrentPage('settings');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked]);

  const handleManualBackup = async () => {
    try {
      const res = await api.backups.create('MANUAL');
      showToast('Respaldo Exitoso', `Copia guardada: ${res.filePath}`, 'success');
    } catch (err: any) {
      showToast('Error en respaldo', err.message, 'error');
    }
  };

  const handleManualLock = async () => {
    await api.lock.lockNow();
    setIsLocked(true);
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setCurrentPage} />;
      case 'pos':
        return <PosPage />;
      case 'work-orders':
        return <WorkOrdersPage onNavigateToPos={() => setCurrentPage('pos')} />;
      case 'inventory':
        return <InventoryPage />;
      case 'customers':
        return <CustomersPage />;
      case 'debts':
        return <DebtsPage />;
      case 'cash-shift':
        return <CashShiftPage onShiftStatusChange={loadGlobalStats} />;
      case 'purchases':
        return <PurchasesPage />;
      case 'accounting':
        return <AccountingPage />;
      case 'reports':
        return <ReportsPage />;
      case 'personal-finance':
        return <PersonalFinancePage />;
      case 'settings':
        return <SettingsPage onUpdateLockTimeout={(mins) => setTimeoutMinutes(mins)} />;
      default:
        return <DashboardPage onNavigate={setCurrentPage} />;
    }
  };

  return (
    <div className="app-container" data-page={currentPage}>
      {/* Notificaciones flotantes Toast */}
      <ToastContainer />

      {/* Pantalla de Bloqueo de Seguridad PIN (Cubre toda la vista) */}
      <LockScreen
        isLocked={isLocked}
        onUnlocked={() => {
          setIsLocked(false);
          lastActivityRef.current = Date.now();
          showToast('Sesión Desbloqueada', 'Acceso concedido a Rainer Bike\'s', 'success');
        }}
      />

      {/* Asistente de primer uso */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onComplete={loadGlobalStats}
      />

      {/* Barra Lateral de Navegación */}
      <Sidebar
        currentPage={currentPage}
        onSelectPage={setCurrentPage}
        lowStockCount={lowStockCount}
        openOrdersCount={openOrdersCount}
      />

      {/* Área Principal */}
      <div className="main-content">
        <Header
          currentShift={currentShift}
          onOpenShiftPage={() => setCurrentPage('cash-shift')}
          onTriggerManualBackup={handleManualBackup}
          onLockScreen={handleManualLock}
        />

        <main className="page-content" ref={pageScrollRef}>
          {renderPage()}
        </main>
      </div>

      {/* Navegación inferior para móvil */}
      <MobileNav
        currentPage={currentPage}
        onSelectPage={setCurrentPage}
        lowStockCount={lowStockCount}
        openOrdersCount={openOrdersCount}
      />
    </div>
  );
};
