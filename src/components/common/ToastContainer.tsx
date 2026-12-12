import React from 'react';
import { useToastStore } from '../../stores/useToastStore';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => {
        const tone = t.type ?? 'info';
        const Icon = ICONS[tone] ?? Info;

        return (
          <div key={t.id} className={`toast is-${tone}`}>
            <span className="toast-icon">
              <Icon size={19} color="currentColor" />
            </span>
            <div className="toast-body">
              <h5 className="toast-title">{t.title}</h5>
              {t.message && <p className="toast-message">{t.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="toast-close"
              aria-label="Cerrar notificación"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
