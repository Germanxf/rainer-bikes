import React, { useState, useEffect } from 'react';
import { 
  DollarSign, 
  Lock, 
  Unlock, 
  CreditCard, 
  ArrowRightLeft, 
  CheckCircle2, 
  History,
  TrendingDown
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export const CashShiftPage: React.FC<{ onShiftStatusChange?: () => void }> = ({ onShiftStatusChange }) => {
  const [currentShift, setCurrentShift] = useState<any | null>(null);
  const [shiftHistory, setShiftHistory] = useState<any[]>([]);

  // Formularios Apertura (Por defecto $0.00 para taller sin fondo de vueltos)
  const [initialCashInput, setInitialCashInput] = useState('0.00');
  const [openNotes, setOpenNotes] = useState('');

  // Formularios Cierre
  const [actualCashCounted, setActualCashCounted] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [isCloseFormOpen, setIsCloseFormOpen] = useState(false);

  const { showToast } = useToastStore();

  const loadShiftData = async () => {
    try {
      const active = await api.cashShift.getCurrent();
      const history = await api.cashShift.getHistory(20);
      setCurrentShift(active);
      setShiftHistory(history || []);
      if (onShiftStatusChange) onShiftStatusChange();
    } catch (err: any) {
      console.error('Error cargando turno de caja:', err);
    }
  };

  useEffect(() => {
    loadShiftData();
  }, []);

  const handleOpenShift = async (valToOpen?: number) => {
    const val = valToOpen !== undefined ? valToOpen : (parseFloat(initialCashInput) || 0);
    try {
      await api.cashShift.open(val, 1, openNotes);
      showToast('¡Caja Abierta con Éxito!', `Turno iniciado con fondo inicial: ${formatCurrency(val)}`, 'success');
      loadShiftData();
    } catch (err: any) {
      showToast('Error al abrir caja', err.message, 'error');
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentShift) return;
    const counted = parseFloat(actualCashCounted) || 0;
    try {
      await api.cashShift.close(currentShift.id, counted, closeNotes);
      showToast('Caja Cerrada Exitosamente', `Efectivo arqueado: ${formatCurrency(counted)}`, 'success');
      setActualCashCounted('');
      setCloseNotes('');
      setIsCloseFormOpen(false);
      loadShiftData();
    } catch (err: any) {
      showToast('Error al cerrar caja', err.message, 'error');
    }
  };

  const expectedCash = currentShift?.summary?.expected_cash || 0;
  const actualCount = parseFloat(actualCashCounted) || 0;
  const difference = actualCashCounted !== '' ? actualCount - expectedCash : null;

  return (
    <div className="page-stack">
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Caja</h1>
          <p className="page-subtitle">
            Revisa el efectivo del turno y ciérralo cuando termines.
          </p>
        </div>
      </header>

      <div className="cash-shift-grid">
        {/* Panel Estado Actual de Caja */}
        {currentShift ? (
          <section className="panel shift-panel">
            <div className="shift-hero">
              <div className="shift-hero-main">
                <span className="badge badge-green">
                  <CheckCircle2 size={13} /> Caja abierta
                </span>
                <h2 className="shift-hero-title">Turno en curso</h2>
                <p className="shift-hero-meta">Inicio: {formatDateTime(currentShift.opened_at)}</p>
              </div>
              <div className="shift-hero-stat">
                <span>Fondo inicial</span>
                <strong>{formatCurrency(currentShift.initial_cash || 0)}</strong>
              </div>
            </div>

            {/* Desglose del turno, disponible bajo demanda */}
            <details className="shift-breakdown">
              <summary>Ver desglose por medio de pago</summary>
              <div className="shift-breakdown-content">
                <div className="shift-metrics">
                  <div className="shift-metric">
                    <span className="shift-metric-label">
                      <DollarSign size={13} /> Efectivo
                    </span>
                    <strong className="shift-metric-value is-green">
                      {formatCurrency(currentShift.summary?.cash_sales || 0)}
                    </strong>
                  </div>
                  <div className="shift-metric">
                    <span className="shift-metric-label">
                      <CreditCard size={13} /> Tarjeta
                    </span>
                    <strong className="shift-metric-value is-sky">
                      {formatCurrency(currentShift.summary?.card_sales || 0)}
                    </strong>
                  </div>
                  <div className="shift-metric">
                    <span className="shift-metric-label">
                      <ArrowRightLeft size={13} /> Transferencias
                    </span>
                    <strong className="shift-metric-value is-yellow">
                      {formatCurrency(currentShift.summary?.transfer_sales || 0)}
                    </strong>
                  </div>
                </div>

                <div className="shift-expense">
                  <div className="shift-expense-label">
                    <TrendingDown size={16} /> Gastos del taller
                  </div>
                  <span className="shift-expense-value">
                    -{formatCurrency(currentShift.summary?.cash_expenses || 0)}
                  </span>
                </div>
                <div className="shift-expense is-owner-draw">
                  <div className="shift-expense-label">
                    <ArrowRightLeft size={16} /> Retiros personales
                  </div>
                  <span className="shift-expense-value">
                    -{formatCurrency(currentShift.summary?.cash_owner_withdrawals || 0)}
                  </span>
                </div>
              </div>
            </details>

            {/* Total efectivo esperado — la cifra principal del turno */}
              <div className="shift-total">
                <div>
                  <span className="shift-total-label">Efectivo esperado</span>
                  <p className="shift-total-hint">Disponible al cierre del turno</p>
                </div>
                <div className="shift-total-value">{formatCurrency(expectedCash)}</div>
              </div>

              {!isCloseFormOpen && (
                <button type="button" onClick={() => setIsCloseFormOpen(true)} className="btn btn-primary shift-quick">
                  <Lock size={18} /> Cerrar caja
                </button>
              )}
            </section>
        ) : (
          <section className="panel shift-panel">
            <div className="shift-hero">
              <div className="shift-hero-main">
                <span className="badge badge-yellow">Caja cerrada</span>
                <h2 className="shift-hero-title">Apertura de turno</h2>
                <p className="shift-hero-meta">
                  Para empezar a registrar ventas y cobros en el taller, abre el turno.
                </p>
              </div>
            </div>

            <button type="button" onClick={() => handleOpenShift(0)} className="btn btn-primary shift-quick">
              <Unlock size={18} /> Abrir caja
            </button>
            <p className="shift-quick-hint">El fondo inicial será $0.00. Si necesitas otro monto, puedes indicarlo antes de abrir.</p>

            <details className="shift-advanced">
              <summary>Abrir con un fondo inicial distinto</summary>
              <form onSubmit={(e) => { e.preventDefault(); handleOpenShift(); }} className="shift-form">
                <div className="field">
                  <label className="field-label" htmlFor="initial-cash">Fondo inicial ($ USD)</label>
                  <input
                    id="initial-cash"
                    type="text"
                    inputMode="decimal"
                    value={initialCashInput}
                    onChange={(e) => setInitialCashInput(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="input-field shift-amount-input"
                    placeholder="0.00"
                  />
                  <div className="shift-quick-amounts">
                    {['0.00', '10.00', '20.00', '50.00'].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setInitialCashInput(val)}
                        className="pos-chip"
                      >
                        ${val}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="open-notes">Notas de apertura <span className="field-optional">(opcional)</span></label>
                  <input
                    id="open-notes"
                    type="text"
                    placeholder="Ej. Turno de mañana"
                    value={openNotes}
                    onChange={(e) => setOpenNotes(e.target.value)}
                    className="input-field"
                  />
                </div>

                <button type="submit" className="btn btn-secondary">
                  <Unlock size={18} /> Abrir con {formatCurrency(parseFloat(initialCashInput || '0'))}
                </button>
              </form>
            </details>
          </section>
        )}

        {/* Formulario de cierre, se muestra solo cuando el usuario decide cerrar */}
        {currentShift && isCloseFormOpen && (
          <section className="panel shift-panel shift-close-panel">
            <div className="shift-panel-head">
              <h3>
                <Lock size={18} /> Cerrar caja
              </h3>
              <p>Cuenta el efectivo físico. Después verás si coincide con el monto esperado.</p>
            </div>

            <form onSubmit={handleCloseShift} className="shift-form">
              <div className="field">
                <label className="field-label" htmlFor="actual-cash">Efectivo contado ($ USD) *</label>
                <input
                  id="actual-cash"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0.00"
                  value={actualCashCounted}
                  onChange={(e) => setActualCashCounted(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="input-field shift-amount-input"
                />
              </div>

              {difference !== null && (
                <div
                  className={`shift-result ${
                    Math.abs(difference) < 0.01 ? 'is-even' : difference > 0 ? 'is-over' : 'is-under'
                  }`}
                >
                  <span>Diferencia</span>
                  <strong>
                    {Math.abs(difference) < 0.01
                      ? 'Cuadre exacto'
                      : difference > 0
                        ? `Sobrante ${formatCurrency(difference)}`
                        : `Faltante ${formatCurrency(Math.abs(difference))}`}
                  </strong>
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="close-notes">Nota <span className="field-optional">(opcional)</span></label>
                <textarea
                  id="close-notes"
                  rows={2}
                  placeholder="Observación de cierre, si hace falta"
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="shift-close-actions">
                <button type="button" onClick={() => setIsCloseFormOpen(false)} className="btn btn-secondary">
                  Volver
                </button>
                <button type="submit" className="btn btn-danger">
                  <Lock size={18} /> Confirmar cierre
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      {/* Historial de Turnos Anteriores */}
      <details className="panel shift-history">
        <summary className="shift-history-summary">
          <History size={16} />
          <span>Historial de cierres</span>
          <span className="shift-history-count">{shiftHistory.length}</span>
        </summary>
        <div className="table-container cash-history-scroll">
          <table className="data-table cash-history-table">
            <thead>
              <tr>
                <th>Turno</th>
                <th>Apertura</th>
                <th>Cierre</th>
                <th>Fondo inicial</th>
                <th>Esperado</th>
                <th>Contado</th>
                <th>Diferencia</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {shiftHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="table-empty">
                    No hay registros de turnos de caja anteriores.
                  </td>
                </tr>
              ) : (
                shiftHistory.map((sh) => (
                  <tr key={sh.id}>
                    <td className="cell-strong">#{sh.id}</td>
                    <td className="cell-date">{formatDateTime(sh.opened_at)}</td>
                    <td className="cell-date">{sh.closed_at ? formatDateTime(sh.closed_at) : '—'}</td>
                    <td>{formatCurrency(sh.initial_cash || 0)}</td>
                    <td>{formatCurrency(sh.expected_cash || 0)}</td>
                    <td>{formatCurrency(sh.actual_cash || 0)}</td>
                    <td className={`cell-strong ${Number(sh.cash_difference || 0) >= 0 ? 'amount-positive' : 'amount-negative'}`}>
                      {formatCurrency(sh.cash_difference || 0)}
                    </td>
                    <td>
                      <span className={`badge ${sh.status === 'OPEN' ? 'badge-green' : 'badge-purple'}`}>
                        {sh.status === 'OPEN' ? 'Abierta' : 'Cerrada'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
};
