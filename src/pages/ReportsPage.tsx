import React, { useState, useEffect } from 'react';
import { 
  FileSpreadsheet, 
  Download, 
  TrendingUp, 
  Boxes, 
  PieChart, 
  CheckCircle2,
  FolderCog,
  Folder,
  X,
  Check,
  Sparkles
} from 'lucide-react';
import { api } from '../services/api';
import { isRemoteWebMode } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { 
  exportSalesExcel, 
  exportInventoryExcel, 
  exportBalanceExcel 
} from '../utils/excelDownloader';

export const ReportsPage: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstDayOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

  const [salesStartDate, setSalesStartDate] = useState(firstDayOfMonthStr);
  const [salesEndDate, setSalesEndDate] = useState(todayStr);

  const [balanceStartDate, setBalanceStartDate] = useState(firstDayOfMonthStr);
  const [balanceEndDate, setBalanceEndDate] = useState(todayStr);

  const [baseFolder, setBaseFolder] = useState<string>('Escritorio/RainerBikes_Descargas');
  const [lastExportedFileName, setLastExportedFileName] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Modal para cambiar ruta de carpeta
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [tempFolderPath, setTempFolderPath] = useState('');

  const { showToast } = useToastStore();

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await api.settings.getAll();
        if (settings?.backup_folder_path) {
          setBaseFolder(settings.backup_folder_path);
        }
      } catch (e) {
        console.error('Error cargando ruta base:', e);
      }
    };
    loadSettings();
  }, []);

  const handleOpenFolderModal = () => {
    setTempFolderPath(baseFolder);
    setIsFolderModalOpen(true);
  };

  const handleSaveFolderSetting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempFolderPath.trim()) return;
    try {
      const cleanPath = tempFolderPath.trim();
      setBaseFolder(cleanPath);
      await api.settings.update({ backup_folder_path: cleanPath });
      showToast('Carpeta Guardada', `Ruta configurada en: ${cleanPath}`, 'success');
      setIsFolderModalOpen(false);
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleExportSales = async () => {
    try {
      setIsExporting(true);
      setExportMessage(null);

      const sales = await api.pos.getSales(salesStartDate, salesEndDate);
      const fileName = `Reporte_Ventas_${salesStartDate}_${salesEndDate}.xlsx`;

      // Generar y descargar archivo Excel .xlsx nativo formateado
      await exportSalesExcel(sales || [], salesStartDate, salesEndDate, fileName);

      setLastExportedFileName(fileName);
      setExportMessage(`Reporte de ventas exportado en formato Excel (.xlsx)`);
      showToast('Excel Descargado', `Archivo ${fileName} listo en tus descargas`, 'success');

      // Intentar guardar en backend en Electron si aplica
      try {
        await api.excel.exportSales(salesStartDate, salesEndDate);
      } catch {}
    } catch (err: any) {
      showToast('Error al exportar', err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportInventory = async () => {
    try {
      setIsExporting(true);
      setExportMessage(null);

      const products = await api.products.getAll();
      const fileName = `Inventario_Valorizado_${todayStr}.xlsx`;

      // Generar y descargar archivo Excel .xlsx nativo formateado
      await exportInventoryExcel(products || [], fileName);

      setLastExportedFileName(fileName);
      setExportMessage(`Inventario valorizado exportado en formato Excel (.xlsx)`);
      showToast('Excel Descargado', `Archivo ${fileName} listo en tus descargas`, 'success');

      try {
        await api.excel.exportInventory();
      } catch {}
    } catch (err: any) {
      showToast('Error al exportar', err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportBalance = async () => {
    try {
      setIsExporting(true);
      setExportMessage(null);

      const summary = await api.accounting.getSummary(balanceStartDate, balanceEndDate);
      const fileName = `Balance_Cuentas_Claras_${balanceStartDate}_${balanceEndDate}.xlsx`;

      // Generar y descargar archivo Excel .xlsx nativo formateado
      await exportBalanceExcel(summary, balanceStartDate, balanceEndDate, fileName);

      setLastExportedFileName(fileName);
      setExportMessage(`Reporte de Cuentas Claras exportado en formato Excel (.xlsx)`);
      showToast('Excel Descargado', `Archivo ${fileName} listo en tus descargas`, 'success');

      try {
        await api.excel.exportBalance(balanceStartDate, balanceEndDate);
      } catch {}
    } catch (err: any) {
      showToast('Error al exportar', err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="reports-page page-stack">
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Centro de reportes Excel</h1>
          <p className="page-subtitle">
            Libros .xlsx con hojas separadas, formato y fórmulas automáticas
          </p>
        </div>
      </header>

      {/* Selector de Carpeta Base Personalizada */}
      {!isRemoteWebMode && <div className="panel" style={{ padding: '0.85rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', backgroundColor: 'var(--bg-surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <FolderCog size={22} color="var(--accent-primary)" />
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Carpeta de Destino: <span style={{ color: 'var(--accent-primary)', fontFamily: 'monospace' }}>{baseFolder}</span>
            </div>
            <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Subcarpetas organizadas: 📁 <b>Ventas_Notas</b> &bull; 📁 <b>Inventario_Kardex</b> &bull; 📁 <b>Cuentas_Claras</b>
            </div>
          </div>
        </div>

        <button 
          onClick={handleOpenFolderModal} 
          className="btn btn-secondary"
          style={{ fontSize: '0.8rem', padding: '0.45rem 0.85rem', whiteSpace: 'nowrap' }}
        >
          <Folder size={15} /> Cambiar Carpeta de Descargas...
        </button>
      </div>}

      {/* Banner de Confirmación Limpio de Exportación */}
      {exportMessage && lastExportedFileName && (
        <div style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--accent-emerald)',
          padding: '0.9rem 1.25rem',
          borderRadius: '0.75rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem'
        }}>
          <CheckCircle2 size={22} color="var(--accent-emerald)" />
          <div>
            <div style={{ color: 'var(--text-main)', fontSize: '0.9rem', fontWeight: 800 }}>{exportMessage}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Archivo descargado: <span style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>{lastExportedFileName}</span>
            </div>
          </div>
        </div>
      )}

      {/* Grid de Reportes Disponibles */}
      <div className="reports-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
        {/* 1. Reporte de Ventas */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem', borderTop: '4px solid var(--accent-primary)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <TrendingUp size={20} color="var(--accent-primary)" />
              <h3>Reporte de Notas de Venta</h3>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Listado completo de notas de venta emitidas con columnas separadas para fecha, cliente, subtotal, descuento, total ($) y método de pago.
            </p>

            <div className="reports-date-range" style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', alignItems: 'center' }}>
              <input
                type="date"
                value={salesStartDate}
                onChange={(e) => setSalesStartDate(e.target.value)}
                className="input-field"
                style={{ fontSize: '0.85rem' }}
              />
              <span style={{ color: 'var(--text-muted)' }}>a</span>
              <input
                type="date"
                value={salesEndDate}
                onChange={(e) => setSalesEndDate(e.target.value)}
                className="input-field"
                style={{ fontSize: '0.85rem' }}
              />
            </div>
          </div>

          <button
            onClick={handleExportSales}
            disabled={isExporting}
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
          >
            <Download size={16} /> Exportar Notas de Venta a Excel (.xlsx)
          </button>
        </div>

        {/* 2. Inventario Valorizado */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem', borderTop: '4px solid var(--accent-emerald)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <Boxes size={20} color="var(--accent-emerald)" />
              <h3>Inventario Físico & Valorizado</h3>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Catálogo de repuestos con SKU, stock, costo unitario, precio de venta, fórmulas de valorización total y sumatorias automáticas.
            </p>

            <div style={{ backgroundColor: 'var(--bg-surface)', padding: '0.75rem', borderRadius: '0.5rem', marginTop: '1rem', fontSize: '0.775rem', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
              Se organizará en la subcarpeta 📁 <b>Inventario_Kardex</b>.
            </div>
          </div>

          <button
            onClick={handleExportInventory}
            disabled={isExporting}
            className="btn btn-emerald"
            style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
          >
            <Download size={16} /> Exportar Inventario a Excel (.xlsx)
          </button>
        </div>

        {/* 3. Cuentas Claras / Balance */}
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem', borderTop: '4px solid var(--accent-purple)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <PieChart size={20} color="var(--accent-purple)" />
              <h3>Balance de Cuentas Claras</h3>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
              Estado de resultados simple: Total facturado, deducción de costo de mercancía, gastos de local y ganancia líquida en bolsillo.
            </p>

            <div className="reports-date-range" style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', alignItems: 'center' }}>
              <input
                type="date"
                value={balanceStartDate}
                onChange={(e) => setBalanceStartDate(e.target.value)}
                className="input-field"
                style={{ fontSize: '0.85rem' }}
              />
              <span style={{ color: 'var(--text-muted)' }}>a</span>
              <input
                type="date"
                value={balanceEndDate}
                onChange={(e) => setBalanceEndDate(e.target.value)}
                className="input-field"
                style={{ fontSize: '0.85rem' }}
              />
            </div>
          </div>

          <button
            onClick={handleExportBalance}
            disabled={isExporting}
            className="btn btn-secondary"
            style={{ width: '100%', padding: '0.85rem', fontWeight: 800 }}
          >
            <Download size={16} /> Exportar Cuentas Claras (.xlsx)
          </button>
        </div>
      </div>

      {/* MODAL PARA ELEGIR CARPETA DE DESCARGAS */}
      {!isRemoteWebMode && isFolderModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3>
                <FolderCog size={20} color="var(--accent-primary)" /> Configurar Carpeta de Descargas
              </h3>
              <button onClick={() => setIsFolderModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveFolderSetting} className="modal-body">
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700, marginBottom: '0.4rem', display: 'block' }}>
                  Ruta o Nombre de Carpeta Destino:
                </label>
                <input
                  type="text"
                  required
                  value={tempFolderPath}
                  onChange={(e) => setTempFolderPath(e.target.value)}
                  className="input-field"
                  placeholder="Ej. Escritorio/RainerBikes_Descargas o C:/RainerBikes"
                  style={{ fontFamily: 'monospace' }}
                />
              </div>

              {/* Rutas Rápidas Sugeridas */}
              <div>
                <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Opciones Rápidas:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.35rem' }}>
                  {[
                    'Escritorio/RainerBikes_Descargas',
                    'Documentos/RainerBikes_Reportes',
                    'C:/RainerBikes_Descargas',
                    'D:/RainerBikes/Reportes'
                  ].map((pathOption) => (
                    <button
                      key={pathOption}
                      type="button"
                      onClick={() => setTempFolderPath(pathOption)}
                      style={{
                        padding: '0.35rem 0.65rem',
                        borderRadius: '0.4rem',
                        fontSize: '0.725rem',
                        fontWeight: 700,
                        border: '1px solid var(--border-subtle)',
                        backgroundColor: tempFolderPath === pathOption ? 'rgba(6, 182, 212, 0.2)' : 'var(--bg-main)',
                        color: tempFolderPath === pathOption ? 'var(--accent-primary)' : 'var(--text-main)',
                        cursor: 'pointer'
                      }}
                    >
                      📁 {pathOption}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ backgroundColor: 'var(--bg-main)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                💡 <b>Organización automática:</b> Las descargas se clasificarán automáticamente en <b>Ventas_Notas/</b>, <b>Inventario_Kardex/</b> y <b>Cuentas_Claras/</b>.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsFolderModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.65rem 1.25rem', fontWeight: 800 }}>
                  <Check size={16} /> Guardar Ruta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
