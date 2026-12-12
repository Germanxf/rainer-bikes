import React, { useState, useEffect, useRef } from 'react';
import { Lock, Shield, KeyRound, AlertTriangle, CheckCircle2, ArrowRight, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { api, isRemoteWebMode } from '../../services/api';

interface LockScreenProps {
  isLocked: boolean;
  onUnlocked: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ isLocked, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPinAfterRecovery, setNewPinAfterRecovery] = useState('');
  
  const [isSetup, setIsSetup] = useState(true);
  const [mode, setMode] = useState<'ENTER_PIN' | 'SETUP_PIN' | 'SHOW_RECOVERY' | 'RECOVER_WITH_CODE'>('ENTER_PIN');
  const [generatedCode, setGeneratedCode] = useState('');
  
  const [errorMsg, setErrorMsg] = useState('');
  const [cooldownSecs, setCooldownSecs] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showPinText, setShowPinText] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const checkStatus = async () => {
    try {
      const status = await api.lock.getStatus();
      setIsSetup(status.isSetup);
      if (!status.isSetup) {
        setMode('SETUP_PIN');
      } else {
        setMode('ENTER_PIN');
      }
      if (status.remainingCooldownSecs > 0) {
        setCooldownSecs(status.remainingCooldownSecs);
      }
    } catch (e) {
      console.error('Error checking lock status', e);
    }
  };

  useEffect(() => {
    if (isLocked) {
      setPin('');
      setErrorMsg('');
      checkStatus();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isLocked]);

  // Cooldown timer
  useEffect(() => {
    if (cooldownSecs <= 0) return;
    const interval = setInterval(() => {
      setCooldownSecs((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownSecs]);

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pin || cooldownSecs > 0) return;

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await api.lock.verifyPin(pin);
      if (res.success) {
        setPin('');
        onUnlocked();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'PIN Incorrecto');
      setPin('');
      checkStatus();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== confirmPin) {
      setErrorMsg('Los PINs ingresados no coinciden.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      setErrorMsg('El PIN debe contener de 4 a 6 dígitos numéricos.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await api.lock.setupInitialPin(pin);
      if (res.success) {
        setGeneratedCode(res.recoveryCode);
        setMode('SHOW_RECOVERY');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al configurar el PIN');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCode.trim()) {
      setErrorMsg('Ingrese el código de recuperación.');
      return;
    }
    if (!/^\d{4,6}$/.test(newPinAfterRecovery)) {
      setErrorMsg('El nuevo PIN debe tener entre 4 y 6 dígitos.');
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await api.lock.recoverWithCode(recoveryCode, newPinAfterRecovery);
      if (res.success) {
        setPin('');
        onUnlocked();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Código de recuperación inválido.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isLocked) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 999999,
      backgroundColor: 'rgba(5, 8, 15, 0.96)',
      backdropFilter: 'blur(16px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1.5rem',
      userSelect: 'none'
    }}>
      <div style={{
        maxWidth: '440px',
        width: '100%',
        backgroundColor: '#0b1120',
        border: '1px solid rgba(6, 182, 212, 0.3)',
        borderRadius: '1.25rem',
        padding: '2.25rem',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 35px rgba(6, 182, 212, 0.15)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        textAlign: 'center'
      }}>
        {/* Branding */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: 'rgba(6, 182, 212, 0.1)',
            border: '2px solid var(--accent-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-primary)',
            boxShadow: '0 0 20px rgba(6, 182, 212, 0.3)'
          }}>
            <Lock size={30} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f8fafc', margin: 0, letterSpacing: '-0.02em' }}>
            Rainer Bike's
          </h2>
          <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>
            {mode === 'SETUP_PIN' ? 'Configuración de Seguridad Inicial' :
             mode === 'SHOW_RECOVERY' ? 'Código de Recuperación Maestro' :
             mode === 'RECOVER_WITH_CODE' ? 'Recuperación de Acceso' :
             isRemoteWebMode ? 'Acceso web seguro' : 'Sistema Bloqueado por Seguridad'}
          </p>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div style={{
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid #ef4444',
            borderRadius: '0.5rem',
            padding: '0.65rem 0.85rem',
            color: '#fca5a5',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            textAlign: 'left'
          }}>
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Cooldown Warning */}
        {cooldownSecs > 0 && (
          <div style={{
            backgroundColor: 'rgba(245, 158, 11, 0.15)',
            border: '1px solid #f59e0b',
            borderRadius: '0.5rem',
            padding: '0.65rem',
            color: '#fde68a',
            fontSize: '0.825rem',
            fontWeight: 700
          }}>
            Bloqueo por intentos erróneos. Espere: {cooldownSecs}s
          </div>
        )}

        {/* MODE: ENTER PIN */}
        {mode === 'ENTER_PIN' && (
          <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                ref={inputRef}
                type={showPinText ? 'text' : 'password'}
                autoComplete={isRemoteWebMode ? 'current-password' : 'off'}
                inputMode={isRemoteWebMode ? 'text' : 'numeric'}
                pattern={isRemoteWebMode ? undefined : '[0-9]*'}
                maxLength={isRemoteWebMode ? 128 : 6}
                disabled={cooldownSecs > 0 || isLoading}
                placeholder={isRemoteWebMode ? 'Contraseña web' : 'Ingrese su PIN (4-6 dígitos)'}
                value={pin}
                onChange={(e) => setPin(isRemoteWebMode ? e.target.value : e.target.value.replace(/\D/g, ''))}
                className="input-field"
                style={{
                  fontSize: '1.4rem',
                  letterSpacing: '0.3em',
                  textAlign: 'center',
                  padding: '0.85rem 3rem 0.85rem 1rem',
                  fontWeight: 900
                }}
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPinText(!showPinText)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                {showPinText ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {/* PIN Numeric Keypad */}
            {!isRemoteWebMode && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
              {['1','2','3','4','5','6','7','8','9','C','0','⌫'].map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={cooldownSecs > 0}
                  onClick={() => {
                    if (k === 'C') setPin('');
                    else if (k === '⌫') setPin(prev => prev.slice(0, -1));
                    else if (pin.length < 6) setPin(prev => prev + k);
                  }}
                  style={{
                    padding: '0.75rem',
                    fontSize: '1.2rem',
                    fontWeight: 800,
                    borderRadius: '0.5rem',
                    backgroundColor: k === 'C' || k === '⌫' ? '#1e293b' : '#0f172a',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: k === 'C' ? '#f87171' : k === '⌫' ? '#38bdf8' : '#f8fafc',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  {k}
                </button>
              ))}
            </div>}

            <button
              type="submit"
              disabled={pin.length < (isRemoteWebMode ? 12 : 4) || cooldownSecs > 0 || isLoading}
              className="btn btn-primary"
              style={{ padding: '0.85rem', fontSize: '1rem', fontWeight: 900, justifyContent: 'center' }}
            >
              {isLoading ? 'Verificando...' : isRemoteWebMode ? 'INICIAR SESIÓN WEB' : 'DESBLOQUEAR PANTALLA'}
            </button>

            {!isRemoteWebMode && <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setMode('RECOVER_WITH_CODE');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#38bdf8',
                fontSize: '0.775rem',
                cursor: 'pointer',
                textDecoration: 'underline',
                marginTop: '0.25rem'
              }}
            >
              ¿Olvidó su PIN? Recuperar con código maestro
            </button>}
          </form>
        )}

        {/* MODE: SETUP PIN (PRIMER USO) */}
        {mode === 'SETUP_PIN' && (
          <form onSubmit={handleSetup} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', textAlign: 'left' }}>
            <p style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.4 }}>
              Crea tu PIN de seguridad maestro de 4 a 6 dígitos para proteger las ventas, caja y clientes de tu taller.
            </p>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Nuevo PIN (4-6 dígitos):</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                className="input-field"
                style={{ fontSize: '1.2rem', textAlign: 'center', letterSpacing: '0.2em' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Confirma tu PIN:</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                className="input-field"
                style={{ fontSize: '1.2rem', textAlign: 'center', letterSpacing: '0.2em' }}
              />
            </div>

            <button
              type="submit"
              disabled={pin.length < 4 || isLoading}
              className="btn btn-primary"
              style={{ padding: '0.85rem', fontWeight: 800, justifyContent: 'center', marginTop: '0.5rem' }}
            >
              {isLoading ? 'Guardando...' : 'GUARDAR Y GENERAR CÓDIGO'}
            </button>
          </form>
        )}

        {/* MODE: SHOW RECOVERY CODE */}
        {mode === 'SHOW_RECOVERY' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'center' }}>
            <div style={{
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid #10b981',
              borderRadius: '0.75rem',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              alignItems: 'center'
            }}>
              <CheckCircle2 size={28} color="#10b981" />
              <div style={{ fontSize: '0.85rem', color: '#a7f3d0', fontWeight: 700 }}>
                ¡PIN Maestro Configurado con Éxito!
              </div>
            </div>

            <div style={{ backgroundColor: '#0f172a', padding: '1rem', borderRadius: '0.5rem', border: '1px dashed #38bdf8' }}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.35rem' }}>
                Tu Código Único de Recuperación:
              </div>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#38bdf8', fontFamily: 'monospace', letterSpacing: '0.1em' }}>
                {generatedCode}
              </div>
            </div>

            <div style={{ fontSize: '0.75rem', color: '#f87171', lineHeight: 1.4, textAlign: 'left', backgroundColor: 'rgba(239, 68, 68, 0.08)', padding: '0.65rem', borderRadius: '0.5rem' }}>
              ⚠️ <strong>IMPORTANTE:</strong> Anota este código en un papel o lugar seguro. No se volverá a mostrar. Con él podrás restablecer tu PIN si lo olvidas.
            </div>

            <button
              onClick={() => {
                onUnlocked();
              }}
              className="btn btn-primary"
              style={{ padding: '0.85rem', fontWeight: 900, justifyContent: 'center' }}
            >
              ENTIENDO Y ENTRAR AL SISTEMA
            </button>
          </div>
        )}

        {/* MODE: RECOVER WITH CODE */}
        {mode === 'RECOVER_WITH_CODE' && (
          <form onSubmit={handleRecover} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', textAlign: 'left' }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Código de Recuperación (12 caracteres):</label>
              <input
                type="text"
                required
                placeholder="RBK-XXXX-YYYY"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                className="input-field"
                style={{ fontFamily: 'monospace', letterSpacing: '0.1em', fontWeight: 700 }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Nuevo PIN (4-6 dígitos):</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                placeholder="••••"
                value={newPinAfterRecovery}
                onChange={(e) => setNewPinAfterRecovery(e.target.value.replace(/\D/g, ''))}
                className="input-field"
                style={{ fontSize: '1.2rem', textAlign: 'center', letterSpacing: '0.2em' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setMode('ENTER_PIN');
                }}
                className="btn btn-secondary"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={!recoveryCode || newPinAfterRecovery.length < 4 || isLoading}
                className="btn btn-primary"
                style={{ flex: 1.5, justifyContent: 'center', fontWeight: 800 }}
              >
                {isLoading ? 'Restableciendo...' : 'RESTABLECER PIN'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
