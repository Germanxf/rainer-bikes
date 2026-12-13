import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  Search, 
  DollarSign, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  User, 
  Plus, 
  ArrowRightLeft, 
  FileText, 
  MessageCircle,
  X
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

export const DebtsPage: React.FC = () => {
  const [debts, setDebts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PARTIAL' | 'PAID'>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDebt, setSelectedDebt] = useState<any | null>(null);
  
  // Modal de Abono
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'TRANSFER' | 'CARD'>('CASH');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const { showToast } = useToastStore();

  const loadDebts = async () => {
    try {
      // Se carga la cartera completa (sin canceladas) para que el total por cobrar sea global
      const data = await api.debts.getAll(undefined, 'ALL');
      setDebts(data || []);
    } catch (e) {
      console.error('Error cargando deudas:', e);
    }
  };

  useEffect(() => {
    loadDebts();
  }, []);

  const filteredDebts = debts
    .filter((d) => statusFilter === 'ALL' || d.status === statusFilter)
    .filter((d) => {
      const q = searchQuery.toLowerCase();
      const cust = (d.customer_name || '').toLowerCase();
      const doc = (d.customer_doc || '').toLowerCase();
      const sale = (d.sale_receipt_number || '').toLowerCase();
      return cust.includes(q) || doc.includes(q) || sale.includes(q);
    });

  const totalOutstanding = debts
    .filter((d) => d.status !== 'PAID' && d.status !== 'CANCELLED')
    .reduce((acc, d) => acc + Number(d.remaining_balance || 0), 0);

  const handleOpenPayModal = (debt: any) => {
    setSelectedDebt(debt);
    setPayAmount(String(debt.remaining_balance ?? 0));
    setPayMethod('CASH');
    setPayRef('');
    setPayNotes('');
    setIsPayModalOpen(true);
  };

  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDebt) return;
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      showToast('Monto Inválido', 'Ingrese un valor mayor a cero', 'warning');
      return;
    }
    if (amt > selectedDebt.remaining_balance) {
      showToast('Monto Excedido', `El saldo pendiente es ${formatCurrency(selectedDebt.remaining_balance)}`, 'error');
      return;
    }

    try {
      await api.debts.pay(selectedDebt.id, amt, payMethod, payRef, 1, payNotes);
      showToast('¡Abono Registrado!', `Abono de ${formatCurrency(amt)} aplicado a la cuenta de ${selectedDebt.customer_name}`, 'success');
      setIsPayModalOpen(false);
      loadDebts();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleNotifyWhatsApp = async (debt: any) => {
    const phone = debt.customer_phone ? debt.customer_phone.replace(/\D/g, '') : '';
    if (!phone) {
      showToast('Sin Teléfono', 'El cliente no tiene teléfono para WhatsApp', 'warning');
      return;
    }

    const finalPhone = phone.startsWith('593') ? phone : phone.startsWith('0') ? '593' + phone.slice(1) : '593' + phone;
    const msg = `¡Hola ${debt.customer_name}! Te saludamos de RainerBike's 🚲. Te informamos que mantienes un saldo pendiente de ${formatCurrency(debt.remaining_balance)} correspondiente a tu compra (${debt.sale_receipt_number || 'Nota de Venta'}). ¡Agradecemos tu preferencia!`;

    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(msg);
    } catch {}

    const url = `https://web.whatsapp.com/send?phone=${finalPhone}&text=${encodeURIComponent(msg)}`;
    await api.system.openExternal(url);
    showToast('WhatsApp', 'Abriendo recordatorio de pago', 'info');
  };

  return (
    <div className="page-stack">
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Cuentas por cobrar &amp; créditos</h1>
          <p className="page-subtitle">
            Saldos pendientes, abonos parciales y crédito en taller
          </p>
        </div>

        {/* Total Saldo Global Pendiente */}
        <div className="outstanding-pill">
          <span className="outstanding-pill-label">Total por cobrar</span>
          <span className="outstanding-pill-value">
            {formatCurrency(totalOutstanding)}
          </span>
        </div>
      </header>

      {/* Filtros */}
      <div className="panel" style={{ padding: '0.85rem 1rem', display: 'flex', gap: '0.85rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
          <input
            type="text"
            placeholder="Buscar por cliente, cédula o nota de venta..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field"
            style={{ paddingLeft: '2.5rem' }}
          />
        </div>

        <div className="debt-status-tabs pos-chips" style={{ display: 'flex', gap: '0.4rem' }}>
          {[
            { id: 'PENDING', label: 'Pendientes' },
            { id: 'PARTIAL', label: 'Con abonos' },
            { id: 'PAID', label: 'Saldadas' },
            { id: 'ALL', label: 'Todas' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id as any)}
              className={`pos-chip${statusFilter === tab.id ? ' is-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid de Deudas */}
      <div className="debts-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1rem' }}>
        {filteredDebts.length === 0 ? (
          <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
            No hay cuentas por cobrar registradas en esta vista.
          </div>
        ) : (
          filteredDebts.map((debt) => {
            const isFullyPaid = debt.status === 'PAID';
            const hasPayments = debt.payments && debt.payments.length > 0;

            return (
              <div key={debt.id} className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.85rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent-cyan)', fontFamily: 'monospace' }}>
                      {debt.sale_receipt_number || 'Crédito Directo'}
                    </span>
                    <span className={`badge ${isFullyPaid ? 'badge-green' : 'badge-yellow'}`}>
                      {isFullyPaid ? 'Saldada' : debt.status === 'PARTIAL' ? 'Abonos Parciales' : 'Pendiente Total'}
                    </span>
                  </div>

                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 0.25rem 0' }}>
                    <User size={16} color="var(--accent-primary)" /> {debt.customer_name}
                  </h3>
                  {debt.customer_phone && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
                      Tel: {debt.customer_phone}
                    </p>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', backgroundColor: 'var(--bg-surface)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem', marginTop: '0.65rem', border: '1px solid var(--border-subtle)' }}>
                    <div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>MONTO INICIAL</span>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {formatCurrency(debt.initial_amount)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>SALDO PENDIENTE</span>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: isFullyPaid ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
                        {formatCurrency(debt.remaining_balance)}
                      </div>
                    </div>
                  </div>

                  {debt.notes && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem', fontStyle: 'italic' }}>
                      &ldquo;{debt.notes}&rdquo;
                    </p>
                  )}

                  {/* Historial de Abonos */}
                  {hasPayments && (
                    <div style={{ marginTop: '0.65rem', borderTop: '1px dashed var(--border-subtle)', paddingTop: '0.5rem' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-sky)' }}>Historial de Abonos:</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.25rem', maxHeight: '90px', overflowY: 'auto' }}>
                        {debt.payments.map((p: any) => (
                          <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                            <span>{p.created_at ? formatDate(p.created_at) : 'Hoy'} ({p.payment_method})</span>
                            <span style={{ fontWeight: 700, color: 'var(--accent-emerald)' }}>+{formatCurrency(p.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.65rem' }}>
                  {debt.customer_phone && (
                    <button
                      type="button"
                      onClick={() => handleNotifyWhatsApp(debt)}
                      className="btn btn-secondary"
                      style={{ padding: '0.45rem 0.65rem', color: '#25D366' }}
                      title="Enviar recordatorio por WhatsApp"
                    >
                      <MessageCircle size={15} />
                    </button>
                  )}

                  {!isFullyPaid && (
                    <button
                      onClick={() => handleOpenPayModal(debt)}
                      className="btn btn-primary"
                      style={{ flex: 1, justifyContent: 'center', padding: '0.45rem', fontSize: '0.825rem', fontWeight: 800 }}
                    >
                      <DollarSign size={15} /> Registrar Abono
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL REGISTRAR ABONO */}
      {isPayModalOpen && selectedDebt && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <div>
                <h3>Registrar Abono</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', margin: 0 }}>
                  {selectedDebt.customer_name} &bull; Saldo: {formatCurrency(selectedDebt.remaining_balance)}
                </p>
              </div>
              <button onClick={() => setIsPayModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRegisterPayment} className="modal-body">
              <div>
                <label className="field-label">Monto a Abonar ($) *</label>
                <input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="input-field"
                  style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--accent-emerald)' }}
                  autoFocus
                />
              </div>

              <div>
                <label className="field-label">Método de Pago</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem', marginTop: '0.25rem' }}>
                  {[
                    { id: 'CASH', label: 'Efectivo' },
                    { id: 'TRANSFER', label: 'Transferencia / DeUna' },
                    { id: 'CARD', label: 'Tarjeta' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPayMethod(m.id as any)}
                      style={{
                        padding: '0.5rem',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        borderRadius: '0.4rem',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: payMethod === m.id ? 'var(--accent-primary)' : 'var(--bg-surface)',
                        color: payMethod === m.id ? 'var(--accent-primary-text)' : 'var(--text-main)',
                        cursor: 'pointer'
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {payMethod !== 'CASH' && (
                <div>
                  <label className="field-label">Nro. de Referencia / Comprobante</label>
                  <input
                    type="text"
                    placeholder="Ej. Transf #982173"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="input-field"
                  />
                </div>
              )}

              <div>
                <label className="field-label">Nota o Comentario</label>
                <input
                  type="text"
                  placeholder="Ej. Pago parcial fin de mes"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="input-field"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsPayModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-emerald" style={{ fontWeight: 900 }}>
                  CONFIRMAR ABONO
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
