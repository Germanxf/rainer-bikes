import React, { useState, useEffect } from 'react';
import { 
  Calculator, 
  Plus, 
  DollarSign, 
  PieChart, 
  ArrowUpRight, 
  ArrowDownRight, 
  Calendar,
  X
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export const AccountingPage: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstDayOfMonthStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(firstDayOfMonthStr);
  const [endDate, setEndDate] = useState(todayStr);

  const [summary, setSummary] = useState<any | null>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  // Modales
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    amount: '',
    expense_category_id: '',
    description: '',
    payment_method: 'CASH',
  });

  const { showToast } = useToastStore();

  const loadFinancialData = async () => {
    try {
      const sum = await api.accounting.getSummary(startDate, endDate);
      const expList = await api.accounting.getExpenses(startDate, endDate);
      const cats = await api.accounting.getExpenseCategories();
      setSummary(sum);
      setExpenses(expList || []);
      setCategories(cats || []);
    } catch (err) {
      console.error('Error cargando contabilidad:', err);
    }
  };

  useEffect(() => {
    loadFinancialData();
  }, [startDate, endDate]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.accounting.createExpense({
        amount: parseFloat(expenseForm.amount) || 0,
        expense_category_id: expenseForm.expense_category_id ? parseInt(expenseForm.expense_category_id) : null,
        description: expenseForm.description,
        payment_method: expenseForm.payment_method,
      });

      showToast('Gasto Registrado', `${formatCurrency(parseFloat(expenseForm.amount))} registrado correctamente`, 'success');
      setIsExpenseModalOpen(false);
      setExpenseForm({ amount: '', expense_category_id: '', description: '', payment_method: 'CASH' });
      loadFinancialData();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  return (
    <div className="accounting-page page-stack">
      {/* Header & Filtro de Fecha */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Contabilidad &amp; cuentas claras</h1>
          <p className="page-subtitle">
            Ingresos por notas de venta, egresos operativos, costo de reposición y utilidad neta
          </p>
        </div>

        <div className="page-actions accounting-header-actions">
          <div className="accounting-date-controls date-range">
            <Calendar size={15} color="var(--text-muted)" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Fecha inicial"
            />
            <span className="date-range-sep">al</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Fecha final"
            />
          </div>

          <button onClick={() => setIsExpenseModalOpen(true)} className="btn btn-secondary">
            <Plus size={16} /> Registrar egreso
          </button>
        </div>
      </header>

      {/* Tarjetas de Resumen Financiero */}
      {summary && (
        <div className="ledger-grid">
          {/* Ingresos Brutos */}
          <div className="panel ledger-card is-income">
            <div className="ledger-head">
              <span>(+) Ingresos</span>
              <ArrowUpRight size={17} />
            </div>
            <div className="ledger-value">{formatCurrency(summary.sales?.gross_income || 0)}</div>
            <span className="ledger-note">{summary.sales?.count || 0} notas de venta</span>
          </div>

          {/* Costo Mercancía */}
          <div className="panel ledger-card is-cost">
            <div className="ledger-head">
              <span>(−) Costo de repuestos (COGS)</span>
              <DollarSign size={17} />
            </div>
            <div className="ledger-value">{formatCurrency(summary.cogs || 0)}</div>
            <span className="ledger-note">Costo de reposición estimado</span>
          </div>

          {/* Total Gastos */}
          <div className="panel ledger-card is-expense">
            <div className="ledger-head">
              <span>(−) Gastos y egresos</span>
              <ArrowDownRight size={17} />
            </div>
            <div className="ledger-value">{formatCurrency(summary.expenses?.total || 0)}</div>
            <span className="ledger-note">{summary.expenses?.count || 0} gastos operativos</span>
          </div>

          {/* Ganancia Neta */}
          <div className="panel ledger-card is-profit">
            <div className="ledger-head">
              <span>(=) Ganancia neta</span>
              <DollarSign size={17} />
            </div>
            <div className="ledger-value">{formatCurrency(summary.net_profit || 0)}</div>
            <span className="ledger-note is-strong">Margen: {summary.margin_percentage || '0'}%</span>
          </div>
        </div>
      )}

      {/* Tabla de Egresos / Gastos */}
      <div className="table-container panel accounting-table" style={{ padding: 0 }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Categoría del gasto</th>
              <th>Descripción</th>
              <th>Medio de pago</th>
              <th>Monto ($ USD)</th>
            </tr>
          </thead>
          <tbody>
            {expenses.length === 0 ? (
              <tr>
                <td colSpan={5} className="table-empty">
                  No hay gastos u egresos registrados en este período.
                </td>
              </tr>
            ) : (
              expenses.map((e) => (
                <tr key={e.id}>
                  <td className="cell-date">{formatDateTime(e.created_at)}</td>
                  <td>
                    <span className="badge badge-purple">{e.category_name || 'Gasto general'}</span>
                  </td>
                  <td className="cell-strong">{e.description}</td>
                  <td>
                    <span className="badge badge-blue">{e.payment_method}</span>
                  </td>
                  <td className="cell-strong amount-negative">-{formatCurrency(e.amount)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL NUEVO GASTO */}
      {isExpenseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h3>Registrar Gasto / Egreso de Taller</h3>
              <button onClick={() => setIsExpenseModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="modal-body">
              <div>
                <label className="field-label">Monto del Gasto ($ USD) *</label>
                <input
                  type="text"
                  required
                  placeholder="0.00"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value.replace(/[^0-9.]/g, '') })}
                  className="input-field"
                  style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--tone-red)' }}
                />
              </div>

              <div>
                <label className="field-label">Categoría de Gasto</label>
                <select
                  value={expenseForm.expense_category_id}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expense_category_id: e.target.value })}
                  className="input-field"
                >
                  <option value="">-- Seleccionar Categoría --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="field-label">Descripción / Concepto *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Compra de desengrasante y trapos para taller"
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="field-label">Medio de Pago</label>
                <select
                  value={expenseForm.payment_method}
                  onChange={(e) => setExpenseForm({ ...expenseForm, payment_method: e.target.value })}
                  className="input-field"
                >
                  <option value="CASH">Efectivo de Caja Diaria</option>
                  <option value="CARD">Tarjeta Débito / Crédito</option>
                  <option value="TRANSFER">Transferencia Bancaria</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsExpenseModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  Guardar Egreso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
