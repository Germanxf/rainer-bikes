import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Database, 
  Store, 
  Percent, 
  Save, 
  RotateCcw, 
  HardDriveDownload,
  FileText,
  Lock,
  KeyRound,
  Shield,
  MessageCircle,
  FolderOpen,
  AlertTriangle,
  CheckCircle2,
  Clock
} from 'lucide-react';
import { api } from '../services/api';
import { isRemoteWebMode } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { useCartStore } from '../stores/useCartStore';

interface SettingsPageProps {
  onUpdateLockTimeout?: (mins: number) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onUpdateLockTimeout }) => {
  const [settings, setSettings] = useState<Record<string, string>>({
    business_name: "Rainer Bike's",
    business_slogan: 'Repuestos y Mantenimiento',
    document_id: '',
    phone: '099 123 4567',
    email: 'contacto@rainerbikes.ec',
    address: 'Ecuador',
    receipt_type: 'NOTA_VENTA',
    tax_rate: '0.0',
    lock_timeout_minutes: '10',
    backup_folder_path: '',
    backup_folder_secondary: '',
    whatsapp_ready_template: '¡Hola {cliente}! Te saludamos de RainerBike\'s 🚲. Tu bicicleta ({bicicleta}) ya se encuentra LISTA para retiro. Total: ${total}. ¡Te esperamos!',
    whatsapp_reminder_template: '¡Hola {cliente}! Te saludamos de RainerBike\'s 🚲. Tu bicicleta ({bicicleta}) ya cumplió su periodo para mantenimiento preventivo. ¡Visítanos para mantenerla al 100%!'
  });

  const [backups, setBackups] = useState<any[]>([]);
  const [backupHealth, setBackupHealth] = useState<any | null>(null);

  // Formulario Cambio de PIN
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinChangeError, setPinChangeError] = useState('');
  const [pinChangeSuccess, setPinChangeSuccess] = useState('');

  const { showToast } = useToastStore();
  const { setTaxRate } = useCartStore();

  const loadSettingsAndBackups = async () => {
    try {
      const sett = await api.settings.getAll();
      const bkList = await api.backups.getList();
      const health = await api.backups.checkHealth();
      if (sett) {
        setSettings((prev) => ({ ...prev, ...sett }));
      }
      setBackups(bkList || []);
      setBackupHealth(health);
    } catch (err) {
      console.error('Error cargando configuración:', err);
    }
  };

  useEffect(() => {
    loadSettingsAndBackups();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.settings.update(settings);
      setTaxRate(parseFloat(settings.tax_rate) || 0);
      if (onUpdateLockTimeout) {
        onUpdateLockTimeout(parseInt(settings.lock_timeout_minutes || '10', 10));
      }
      showToast('Configuración Guardada', 'Parámetros del taller actualizados permanentemente', 'success');
    } catch (err: any) {
      showToast('Error al guardar', err.message, 'error');
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinChangeError('');
    setPinChangeSuccess('');

    if (newPin !== confirmNewPin) {
      setPinChangeError('Los nuevos PINs no coinciden.');
      return;
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinChangeError('El nuevo PIN debe tener entre 4 y 6 dígitos numéricos.');
      return;
    }

    try {
      await api.lock.changePin(currentPin, newPin);
      setPinChangeSuccess('¡PIN de seguridad actualizado correctamente!');
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      showToast('PIN Actualizado', 'La clave de bloqueo fue modificada', 'success');
    } catch (err: any) {
      setPinChangeError(err.message || 'Error al cambiar PIN');
    }
  };

  const handleSelectPrimaryFolder = async () => {
    try {
      const selected = await api.system.selectFolder();
      if (selected) {
        setSettings((prev) => ({ ...prev, backup_folder_path: selected }));
        showToast('Carpeta Principal Asignada', selected, 'info');
      }
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleSelectSecondaryFolder = async () => {
    try {
      const selected = await api.system.selectFolder();
      if (selected) {
        setSettings((prev) => ({ ...prev, backup_folder_secondary: selected }));
        showToast('Carpeta Secundaria (USB / Nube) Asignada', selected, 'info');
      }
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleCreateManualBackup = async () => {
    try {
      const res = await api.backups.create('MANUAL');
      showToast(
        'Respaldo Exitoso',
        `Copia creada (${(res.sizeBytes / 1024).toFixed(1)} KB)${res.secondaryCopied ? ' + Sincronizado a destino secundario' : ''}`,
        'success'
      );
      loadSettingsAndBackups();
    } catch (err: any) {
      showToast('Error en respaldo', err.message, 'error');
    }
  };

  const handleRestoreBackup = async (filePath: string) => {
    if (confirm('ADVERTENCIA CRÍTICA: Restaurar un respaldo reemplazará la base de datos actual. Antes de continuar, el sistema generará una copia de seguridad automática. ¿Desea proceder?')) {
      try {
        await api.backups.restore(filePath);
        showToast('Base de Datos Restaurada', 'La base de datos fue restablecida con éxito', 'success');
      } catch (err: any) {
        showToast('Error al restaurar', err.message, 'error');
      }
    }
  };

  return (
    <div className="page-stack" style={{ paddingBottom: '3rem' }}>
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Configuración &amp; seguridad</h1>
          <p className="page-subtitle">
            {isRemoteWebMode
              ? 'Datos del taller, plantillas de WhatsApp y copias descargables del servidor'
              : 'Datos del taller, PIN de seguridad, WhatsApp y respaldos de base de datos'}
          </p>
        </div>
      </header>

      <div className="settings-layout" style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '1.25rem' }}>
        {/* Columna Izquierda: Ajustes Generales y WhatsApp */}
        <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* SECCIÓN 1: Datos del Taller */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Store size={18} color="var(--accent-primary)" /> Datos del Negocio (Cabecera de Notas)
            </h3>

            <div className="settings-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="field-label">Nombre Comercial</label>
                <input
                  type="text"
                  required
                  value={settings.business_name}
                  onChange={(e) => setSettings({ ...settings, business_name: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="field-label">Eslogan o Subtítulo</label>
                <input
                  type="text"
                  value={settings.business_slogan}
                  onChange={(e) => setSettings({ ...settings, business_slogan: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <div className="settings-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="field-label">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  value={settings.phone}
                  onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="field-label">Dirección / Ubicación</label>
                <input
                  type="text"
                  value={settings.address}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {/* SECCIÓN 2: Inactividad y Bloqueo */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Clock size={18} color="var(--accent-amber)" /> {isRemoteWebMode ? 'Tiempo de Sesión por Inactividad' : 'Tiempo de Bloqueo por Inactividad'}
            </h3>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
              Si no se detecta movimiento de mouse o teclado durante este tiempo, el sistema protegerá la pantalla automáticamente:
            </p>

            <div className="settings-timeout-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.4rem' }}>
              {[
                { val: '1', label: '1 min' },
                { val: '5', label: '5 min' },
                { val: '10', label: '10 min (Recomendado)' },
                { val: '15', label: '15 min' },
                { val: '0', label: 'Nunca' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setSettings({ ...settings, lock_timeout_minutes: opt.val })}
                  style={{
                    padding: '0.6rem 0.3rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    borderRadius: '0.5rem',
                    border: '1px solid var(--border-medium)',
                    backgroundColor: settings.lock_timeout_minutes === opt.val ? 'var(--accent-primary)' : 'var(--bg-surface)',
                    color: settings.lock_timeout_minutes === opt.val ? 'var(--accent-primary-text)' : 'var(--text-main)',
                    cursor: 'pointer'
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* SECCIÓN 3: Plantillas de Mensajes de WhatsApp */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MessageCircle size={18} color="#25D366" /> Plantillas de Mensajes de WhatsApp
            </h3>

            <div>
              <label className="field-label">
                Mensaje: "Bicicleta Lista para Retiro" (Variables: &#123;cliente&#125;, &#123;bicicleta&#125;, &#123;total&#125;)
              </label>
              <textarea
                rows={2}
                value={settings.whatsapp_ready_template}
                onChange={(e) => setSettings({ ...settings, whatsapp_ready_template: e.target.value })}
                className="input-field"
                style={{ resize: 'vertical' }}
              />
            </div>

            <div>
              <label className="field-label">
                Mensaje: "Recordatorio de Mantenimiento Preventivo" (Variables: &#123;cliente&#125;, &#123;bicicleta&#125;)
              </label>
              <textarea
                rows={2}
                value={settings.whatsapp_reminder_template}
                onChange={(e) => setSettings({ ...settings, whatsapp_reminder_template: e.target.value })}
                className="input-field"
                style={{ resize: 'vertical' }}
              />
            </div>
          </div>

          {/* Botón Guardar Cambios */}
          <button type="submit" className="btn btn-primary" style={{ padding: '0.85rem', fontWeight: 900, justifyContent: 'center' }}>
            <Save size={18} /> GUARDAR CONFIGURACIÓN GENERAL
          </button>
        </form>

        {/* Columna Derecha: Seguridad PIN & Respaldos */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* SECCIÓN: Cambiar PIN de Seguridad */}
          {!isRemoteWebMode && <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <KeyRound size={18} color="var(--accent-primary)" /> Cambiar PIN de Seguridad
            </h3>

            {pinChangeError && (
              <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid var(--tone-red)', padding: '0.5rem', borderRadius: '0.4rem', color: 'var(--tone-red)', fontSize: '0.75rem' }}>
                {pinChangeError}
              </div>
            )}

            {pinChangeSuccess && (
              <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid var(--tone-green)', padding: '0.5rem', borderRadius: '0.4rem', color: 'var(--tone-green)', fontSize: '0.75rem' }}>
                {pinChangeSuccess}
              </div>
            )}

            <form onSubmit={handleChangePin} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div>
                <label className="field-label">PIN Actual</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="••••"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                  className="input-field"
                />
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label className="field-label">Nuevo PIN (4-6 dígitos)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="••••"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Confirmar Nuevo</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="••••"
                    value={confirmNewPin}
                    onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                    className="input-field"
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-secondary" style={{ padding: '0.65rem', fontWeight: 800, justifyContent: 'center', marginTop: '0.25rem' }}>
                Actualizar Clave PIN
              </button>
            </form>

            {/* Aviso de seguridad sobre BitLocker */}
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', backgroundColor: 'var(--bg-surface)', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', lineHeight: 1.35 }}>
              🛡️ <strong>Aviso de Seguridad:</strong> El PIN bloquea la pantalla y rechaza llamadas del sistema en ejecución. Para proteger los archivos <code>.db</code> físicamente en disco contra copias no autorizadas, utilice la contraseña de usuario de Windows y/o BitLocker.
            </div>
          </div>}

          {/* SECCIÓN: Respaldos SQLite & Segundo Destino */}
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Database size={18} color="var(--accent-primary)" /> Respaldos Confiables (Retención 30 días)
              </h3>
              <button onClick={handleCreateManualBackup} className="btn btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.75rem' }}>
                <HardDriveDownload size={14} /> Crear Copia
              </button>
            </div>

            {/* Alerta de Salud de Backups */}
            {backupHealth?.isOutdated && (
              <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--tone-red)', padding: '0.5rem 0.75rem', borderRadius: '0.4rem', color: 'var(--tone-red)', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={15} />
                <span>Advertencia: Han pasado más de 3 días sin generar una copia de seguridad.</span>
              </div>
            )}

            {/* Carpeta Secundaria (USB / Drive) */}
            {!isRemoteWebMode && <div>
              <label className="field-label">Segundo Destino de Copia (USB o Carpeta Google Drive / OneDrive):</label>
              <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.2rem' }}>
                <input
                  type="text"
                  readOnly
                  placeholder="Sin carpeta secundaria seleccionada"
                  value={settings.backup_folder_secondary || ''}
                  className="input-field"
                  style={{ fontSize: '0.75rem' }}
                />
                <button type="button" onClick={handleSelectSecondaryFolder} className="btn btn-secondary" style={{ padding: '0.4rem 0.65rem' }}>
                  <FolderOpen size={15} />
                </button>
              </div>
            </div>}

            {/* Lista de últimos respaldos */}
            <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {backups.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  No hay copias de seguridad registradas.
                </div>
              ) : (
                backups.map((bk) => (
                  <div key={bk.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.4rem 0.6rem', backgroundColor: 'var(--bg-surface)', borderRadius: '0.4rem', border: '1px solid var(--border-subtle)', fontSize: '0.725rem' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{bk.file_path ? bk.file_path.split('\\').pop() : 'Respaldo'}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{(bk.file_size_bytes / 1024).toFixed(0)} KB &bull; {bk.backup_type}</div>
                    </div>
                    {!isRemoteWebMode && <button
                      onClick={() => handleRestoreBackup(bk.file_path)}
                      className="btn btn-secondary"
                      style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', color: 'var(--accent-rose)' }}
                      title="Restaurar esta versión de base de datos"
                    >
                      <RotateCcw size={12} /> Restaurar
                    </button>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
