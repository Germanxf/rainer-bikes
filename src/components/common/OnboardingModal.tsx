import React, { useState } from 'react';
import { Sparkles, Bike, Store, DollarSign, Palette, CheckCircle2, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { useToastStore } from '../../stores/useToastStore';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onClose, onComplete }) => {
  const [step, setStep] = useState(1);
  const [businessName, setBusinessName] = useState("RainerBike's");
  const [phone, setPhone] = useState('099 123 4567');
  const [address, setAddress] = useState('Ecuador');
  const [theme, setTheme] = useState('slate_cyan');

  const { showToast } = useToastStore();

  if (!isOpen) return null;

  const handleFinish = async () => {
    try {
      await api.settings.update({
        business_name: businessName,
        phone,
        address,
        app_theme: theme,
        receipt_type: 'NOTA_VENTA',
        tax_rate: '0.0',
        currency_code: 'USD',
        currency_symbol: '$',
        onboarding_completed: 'true'
      });

      if (theme === 'orange') {
        document.documentElement.setAttribute('data-theme', 'orange');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }

      showToast('¡Bienvenido a RainerBike\'s!', 'Configuración inicial guardada con éxito', 'success');
      onComplete();
      onClose();
    } catch (e: any) {
      showToast('Error', e.message, 'error');
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: '580px', backgroundColor: '#090d16', border: '1px solid var(--border-focus)' }}>
        {/* Header con Logo */}
        <div style={{ padding: '1.5rem', textAlign: 'center', borderBottom: '1px solid var(--border-subtle)', background: 'linear-gradient(180deg, rgba(6, 182, 212, 0.15), transparent)' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 0.75rem auto',
            boxShadow: '0 6px 16px rgba(6, 182, 212, 0.3)'
          }}>
            <Bike size={28} color="#ffffff" />
          </div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f8fafc' }}>
            ¡Bienvenido a Rainer<span style={{ color: 'var(--accent-primary)' }}>Bike's</span>!
          </h2>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '0.2rem' }}>
            Asistente de configuración rápida para tu taller (Ecuador &bull; 100% Offline &bull; USD $)
          </p>
        </div>

        {/* Contenido según Paso */}
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                <Store size={18} /> Paso 1: Datos Básicos de tu Taller
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: '#cbd5e1', fontWeight: 700 }}>Nombre del Taller / Tienda</label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="input-field"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', color: '#cbd5e1', fontWeight: 700 }}>Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: '#cbd5e1', fontWeight: 700 }}>Ciudad / Ubicación</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div style={{ backgroundColor: '#070b14', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.4 }}>
                💡 <b>Sin complicaciones fiscales:</b> El sistema emite <b>Notas de Venta internas con IVA 0%</b> por defecto. No necesitas RUC para operar de inmediato.
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                <Palette size={18} /> Paso 2: Elige el Estilo Visual de tu Taller
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div
                  onClick={() => setTheme('slate_cyan')}
                  style={{
                    padding: '1rem',
                    borderRadius: '0.75rem',
                    border: `2px solid ${theme === 'slate_cyan' ? '#06b6d4' : 'var(--border-subtle)'}`,
                    backgroundColor: '#070b14',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.5rem',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, #06b6d4, #0f172a)', border: '2px solid #06b6d4' }} />
                  <div>
                    <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.9rem' }}>Neon Slate & Cyan</div>
                    <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Moderno &bull; Tecnológico</div>
                  </div>
                </div>

                <div
                  onClick={() => setTheme('orange')}
                  style={{
                    padding: '1rem',
                    borderRadius: '0.75rem',
                    border: `2px solid ${theme === 'orange' ? '#ea580c' : 'var(--border-subtle)'}`,
                    backgroundColor: '#0c0d10',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.5rem',
                    textAlign: 'center'
                  }}
                >
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, #ea580c, #1f222b)', border: '2px solid #ea580c' }} />
                  <div>
                    <div style={{ fontWeight: 800, color: '#f9fafb', fontSize: '0.9rem' }}>Grafito & Naranja</div>
                    <div style={{ fontSize: '0.7rem', color: '#9ca3af' }}>Taller Ciclismo Pro</div>
                  </div>
                </div>
              </div>

              <div style={{ backgroundColor: '#070b14', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', fontSize: '0.8rem', color: '#34d399' }}>
                ✓ Moneda fijada a <b>Dólar Estadounidense ($ USD)</b><br />
                ✓ Formato de fecha estándar <b>DD/MM/AAAA</b><br />
                ✓ Apertura de caja en <b>$0.00</b> lista
              </div>
            </div>
          )}
        </div>

        {/* Footer con Navegación de Pasos */}
        <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#070b14' }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ fontSize: '0.8rem' }}>
            Omitir por ahora
          </button>

          {step === 1 ? (
            <button onClick={() => setStep(2)} className="btn btn-primary">
              Siguiente <ArrowRight size={16} />
            </button>
          ) : (
            <button onClick={handleFinish} className="btn btn-emerald" style={{ padding: '0.65rem 1.5rem' }}>
              <CheckCircle2 size={16} /> ¡Comenzar a Trabajar!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
