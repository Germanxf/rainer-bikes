import React, { useState, useEffect } from 'react';
import {
  PiggyBank,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate } from '../utils/formatters';

type EntryType = 'INCOME' | 'EXPENSE';
type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
type Cadence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';

interface PersonalCategory {
  id: number;
  entry_type: EntryType;
  name: string;
  is_system: number;
}

interface PersonalEntry {
  id: number;
  entry_type: EntryType;
  category_id: number;
  amount: number;
  description: string;
  entry_date: string;
  payment_method: string;
  source_type: 'PERSONAL' | 'BUSINESS_DRAW';
  recurring_rule_id: number | null;
  status: 'ACTIVE' | 'VOIDED';
  void_reason?: string | null;
  category_name: string;
  owner_draw_id?: number | null;
}

interface PersonalBudget {
  id: number;
  month_key: string;
  category_id: number;
  limit_amount: number;
  category_name: string;
  spent: number;
}

interface PersonalRecurringRule {
  id: number;
  entry_type: EntryType;
  category_id: number;
  amount: number;
  description: string;
  payment_method: string;
  source_type: 'PERSONAL' | 'BUSINESS_DRAW';
  cadence: Cadence;
  next_due_date: string;
  is_active: number;
  category_name: string;
}

interface PersonalOverview {
  month: string;
  summary: { income: number; expenses: number; available: number; movement_count: number };
  entries: PersonalEntry[];
  categories: PersonalCategory[];
  budgets: PersonalBudget[];
  recurring_rules: PersonalRecurringRule[];
}

const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'CARD', label: 'Tarjeta' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'OTHER', label: 'Otro' },
];

const CADENCE_OPTIONS: { value: Cadence; label: string }[] = [
  { value: 'WEEKLY', label: 'Semanal' },
  { value: 'BIWEEKLY', label: 'Quincenal' },
  { value: 'MONTHLY', label: 'Mensual' },
  { value: 'YEARLY', label: 'Anual' },
];

const CADENCE_LABELS: Record<Cadence, string> = {
  WEEKLY: 'Semanal',
  BIWEEKLY: 'Quincenal',
  MONTHLY: 'Mensual',
  YEARLY: 'Anual',
};

const todayInput = () => new Date().toISOString().slice(0, 10);

export const PersonalFinancePage: React.FC = () => {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [overview, setOverview] = useState<PersonalOverview | null>(null);

  // Registro de movimiento
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entry_type: 'INCOME' as EntryType,
    category_id: '',
    amount: '',
    description: '',
    entry_date: todayInput(),
    payment_method: 'CASH' as PaymentMethod,
  });

  // Anulación de movimiento
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<PersonalEntry | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Categorías
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryForm, setCategoryForm] = useState({ entry_type: 'EXPENSE' as EntryType, name: '' });

  // Presupuestos del mes seleccionado
  const [budgetCategoryId, setBudgetCategoryId] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');

  // Reglas recurrentes
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    entry_type: 'EXPENSE' as EntryType,
    category_id: '',
    amount: '',
    description: '',
    payment_method: 'CASH' as PaymentMethod,
    cadence: 'MONTHLY' as Cadence,
    next_due_date: todayInput(),
  });

  const { showToast } = useToastStore();

  const loadOverview = async (targetMonth?: string) => {
    try {
      const data = (await api.personalFinance.getOverview(targetMonth || month)) as PersonalOverview;
      setOverview(data);
    } catch (e) {
      console.error('Error cargando finanzas personales:', e);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [month]);

  const entryCategories = (overview?.categories || []).filter((c) => c.entry_type === entryForm.entry_type);
  const budgetCategories = (overview?.categories || []).filter((c) => c.entry_type === 'EXPENSE');
  const ruleCategories = (overview?.categories || []).filter((c) => c.entry_type === ruleForm.entry_type);

  const openVoidModal = (entry: PersonalEntry) => {
    setVoidTarget(entry);
    setVoidReason('');
    setIsVoidModalOpen(true);
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(entryForm.amount);
    if (!entryForm.category_id || isNaN(amount) || amount <= 0 || !entryForm.description.trim()) {
      showToast('Datos inválidos', 'Selecciona una categoría, un monto mayor a cero y una descripción', 'warning');
      return;
    }
    try {
      await api.personalFinance.createEntry({
        entry_type: entryForm.entry_type,
        category_id: Number(entryForm.category_id),
        amount,
        description: entryForm.description.trim(),
        entry_date: entryForm.entry_date,
        payment_method: entryForm.payment_method,
      });
      showToast('Movimiento registrado', 'Entrada creada en el ledger personal', 'success');
      setIsEntryModalOpen(false);
      setEntryForm({
        entry_type: 'INCOME',
        category_id: '',
        amount: '',
        description: '',
        entry_date: todayInput(),
        payment_method: 'CASH',
      });
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo registrar el movimiento', 'error');
    }
  };

  const handleVoidEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const reason = voidReason.trim();
    if (reason.length < 3 || reason.length > 240) {
      showToast('Motivo inválido', 'Indica un motivo de 3 a 240 caracteres', 'warning');
      return;
    }
    try {
      await api.personalFinance.voidEntry(voidTarget.id, reason);
      showToast('Movimiento anulado', 'El registro quedó anulado con su motivo', 'success');
      setIsVoidModalOpen(false);
      setVoidTarget(null);
      setVoidReason('');
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo anular el movimiento', 'error');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!categoryForm.name.trim()) throw new Error('El nombre es obligatorio');
      await api.personalFinance.createCategory(categoryForm.entry_type, categoryForm.name.trim());
      showToast('Categoría creada', `${categoryForm.name.trim()} se agregó al ledger personal`, 'success');
      setIsCategoryModalOpen(false);
      setCategoryForm({ entry_type: 'EXPENSE', name: '' });
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo crear la categoría', 'error');
    }
  };

  const handleAddBudget = async () => {
    const limit = parseFloat(budgetLimit);
    if (!budgetCategoryId || isNaN(limit) || limit <= 0) {
      showToast('Datos inválidos', 'Selecciona una categoría de gasto y un límite mayor a cero', 'warning');
      return;
    }
    try {
      await api.personalFinance.saveBudget(month, Number(budgetCategoryId), limit);
      showToast('Presupuesto guardado', 'Se actualizó el límite del mes seleccionado', 'success');
      setBudgetCategoryId('');
      setBudgetLimit('');
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo guardar el presupuesto', 'error');
    }
  };

  const handleRemoveBudget = async (categoryId: number) => {
    try {
      await api.personalFinance.removeBudget(month, categoryId);
      showToast('Presupuesto eliminado', 'Se quitó el límite del mes seleccionado', 'success');
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo eliminar el presupuesto', 'error');
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(ruleForm.amount);
    if (!ruleForm.category_id || isNaN(amount) || amount <= 0 || !ruleForm.description.trim() || !ruleForm.next_due_date) {
      showToast('Datos inválidos', 'Completa categoría, monto (>0), descripción y fecha de próxima ocurrencia', 'warning');
      return;
    }
    try {
      await api.personalFinance.createRecurringRule({
        entry_type: ruleForm.entry_type,
        category_id: Number(ruleForm.category_id),
        amount,
        description: ruleForm.description.trim(),
        payment_method: ruleForm.payment_method,
        source_type: 'PERSONAL',
        cadence: ruleForm.cadence,
        next_due_date: ruleForm.next_due_date,
      });
      showToast('Recordatorio creado', 'Queda como recordatorio hasta confirmar', 'success');
      setIsRuleModalOpen(false);
      setRuleForm({
        entry_type: 'EXPENSE',
        category_id: '',
        amount: '',
        description: '',
        payment_method: 'CASH',
        cadence: 'MONTHLY',
        next_due_date: todayInput(),
      });
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo crear la regla recurrente', 'error');
    }
  };

  const handleConfirmRule = async (rule: PersonalRecurringRule) => {
    try {
      await api.personalFinance.confirmRecurringRule(rule.id);
      showToast('Recordatorio confirmado', 'Se creó la entrada en el ledger', 'success');
      loadOverview();
    } catch (err: any) {
      showToast('Error', err?.message || 'No se pudo confirmar el recordatorio', 'error');
    }
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Finanzas Personales</h1>
          <p className="page-subtitle">
            Ingresos, gastos, presupuestos y recordatorios recurrentes, separados del taller y de la caja
          </p>
        </div>
        <div className="page-actions">
          <input
            type="month"
            className="input-field"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Mes"
          />
          <button type="button" className="btn btn-primary" onClick={() => setIsEntryModalOpen(true)}>
            <Plus size={16} /> Registrar movimiento
          </button>
        </div>
      </header>

      {!overview ? (
        <p className="empty-note">Cargando datos de finanzas personales…</p>
      ) : (
        <>
          {/* Resumen del mes */}
          <div className="ledger-grid">
            <div className="panel ledger-card is-income">
              <div className="ledger-head">
                <span>(+) Ingresos</span>
                <ArrowUpRight size={17} />
              </div>
              <div className="ledger-value">{formatCurrency(overview.summary.income)}</div>
              <span className="ledger-note">{overview.summary.movement_count} movimientos</span>
            </div>
            <div className="panel ledger-card is-expense">
              <div className="ledger-head">
                <span>(-) Gastos</span>
                <ArrowDownRight size={17} />
              </div>
              <div className="ledger-value">{formatCurrency(overview.summary.expenses)}</div>
              <span className="ledger-note">Gastos del mes</span>
            </div>
            <div className="panel ledger-card is-profit">
              <div className="ledger-head">
                <span>=) Disponible</span>
                <PiggyBank size={17} />
              </div>
              <div className="ledger-value">{formatCurrency(overview.summary.available)}</div>
              <span className="ledger-note">Ingresos menos gastos</span>
            </div>
          </div>

          {/* Movimientos del mes */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="section-title">Movimientos del mes</h2>
                <p className="section-subtitle">Entradas activas del ledger personal</p>
              </div>
            </div>
            <div className="table-container" style={{ padding: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Categoría</th>
                    <th>Descripción</th>
                    <th>Origen</th>
                    <th className="cell-strong">Monto</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {overview.entries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="table-empty">No hay movimientos para {overview.month}.</td>
                    </tr>
                  ) : (
                    overview.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="cell-date">{formatDate(entry.entry_date)}</td>
                        <td><span className="badge badge-blue">{entry.category_name || 'Categoría'}</span></td>
                        <td className="cell-strong">{entry.description}</td>
                        <td>{entry.source_type === 'BUSINESS_DRAW' ? 'Retiro del negocio' : 'Personal'}</td>
                        <td className={entry.entry_type === 'INCOME' ? 'cell-strong amount-positive' : 'cell-strong amount-negative'}>
                          {entry.entry_type === 'INCOME' ? '+' : '-'}{' '}{formatCurrency(entry.amount)}
                        </td>
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => openVoidModal(entry)}>Anular</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Categorías */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="section-title">Categorías</h2>
                <p className="section-subtitle">Ingresos y gastos del ledger personal</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsCategoryModalOpen(true)}>
                <Plus size={14} /> Nueva categoría
              </button>
            </div>
            <div className="data-list">
              {overview.categories.map((category) => (
                <div key={category.id} className="data-list-row">
                  <div className="data-list-main">
                    <div className="data-list-title">{category.name}</div>
                    <div className="data-list-meta">
                      {category.entry_type === 'INCOME' ? 'Ingreso' : 'Gasto'}{category.is_system ? ' · sistema' : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Presupuestos */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="section-title">Presupuestos</h2>
                <p className="section-subtitle">Límites mensuales por categoría de gasto</p>
              </div>
            </div>
            <div className="table-container" style={{ padding: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th className="cell-strong">Gastado</th>
                    <th className="cell-strong">Límite</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {overview.budgets.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="table-empty">Sin presupuestos para {overview.month}.</td>
                    </tr>
                  ) : (
                    overview.budgets.map((budget) => (
                      <tr key={budget.id}>
                        <td>{budget.category_name || 'Categoría'}</td>
                        <td className="cell-strong">{formatCurrency(budget.spent)}</td>
                        <td className="cell-strong">{formatCurrency(budget.limit_amount)}</td>
                        <td>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleRemoveBudget(budget.category_id)}>Quitar</button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="form-grid">
              <select
                className="input-field"
                value={budgetCategoryId}
                onChange={(e) => setBudgetCategoryId(e.target.value)}
                aria-label="Categoría de gasto para nuevo presupuesto"
              >
                <option value="">-- Categoría de gasto --</option>
                {budgetCategories.map((category) => (
                  <option key={category.id} value={String(category.id)}>{category.name}</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Límite ($)"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                className="input-field"
                aria-label="Límite del presupuesto"
              />
              <button type="button" className="btn btn-secondary" onClick={handleAddBudget}>Guardar presupuesto</button>
            </div>
          </section>

          {/* Recordatorios recurrentes */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="section-title">Recordatorios recurrentes</h2>
                <p className="section-subtitle">Se confirman para crear la entrada</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsRuleModalOpen(true)}>
                <Plus size={14} /> Nueva regla
              </button>
            </div>
            <div className="data-list">
              {overview.recurring_rules.map((rule) => (
                <div key={rule.id} className="data-list-row">
                  <div className="data-list-main">
                    <div className="data-list-title">{rule.description}</div>
                    <div className="data-list-meta">
                      {rule.entry_type === 'INCOME' ? 'Ingreso' : 'Gasto'} · {rule.category_name} · {CADENCE_LABELS[rule.cadence]} · próximo {formatDate(rule.next_due_date)}
                    </div>
                  </div>
                  <div className="data-list-amount">{formatCurrency(rule.amount)}</div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleConfirmRule(rule)}>Confirmar</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Modal: registrar movimiento */}
      {isEntryModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h3>Registrar Movimiento</h3>
              <button onClick={() => setIsEntryModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateEntry} className="modal-body">
              <div>
                <label className="field-label" htmlFor="entry-type">Tipo</label>
                <select
                  id="entry-type"
                  className="input-field"
                  value={entryForm.entry_type}
                  onChange={(e) => setEntryForm({ ...entryForm, entry_type: e.target.value as EntryType, category_id: '' })}
                >
                  <option value="INCOME">Ingreso</option>
                  <option value="EXPENSE">Gasto</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="entry-category">Categoría</label>
                <select
                  id="entry-category"
                  className="input-field"
                  value={entryForm.category_id}
                  onChange={(e) => setEntryForm({ ...entryForm, category_id: e.target.value })}
                >
                  <option value="">-- Seleccionar --</option>
                  {entryCategories.map((category) => (
                    <option key={category.id} value={String(category.id)}>{category.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="entry-amount">Monto ($ USD) *</label>
                <input
                  id="entry-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={entryForm.amount}
                  onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="entry-date">Fecha *</label>
                <input
                  id="entry-date"
                  type="date"
                  required
                  value={entryForm.entry_date}
                  onChange={(e) => setEntryForm({ ...entryForm, entry_date: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="entry-method">Medio de pago</label>
                <select
                  id="entry-method"
                  className="input-field"
                  value={entryForm.payment_method}
                  onChange={(e) => setEntryForm({ ...entryForm, payment_method: e.target.value as PaymentMethod })}
                >
                  {PAYMENT_METHOD_OPTIONS.map((method) => (
                    <option key={method.value} value={method.value}>{method.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="entry-description">Descripción *</label>
                <input
                  id="entry-description"
                  required
                  placeholder="Ej. Sueldo de enero"
                  value={entryForm.description}
                  onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })}
                  className="input-field"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsEntryModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: anular movimiento */}
      {isVoidModalOpen && voidTarget && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3>Anular movimiento</h3>
              <button onClick={() => setIsVoidModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleVoidEntry} className="modal-body">
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                Se anulará «{voidTarget.description}» el {formatDate(voidTarget.entry_date)}. El motivo es obligatorio.
              </p>
              <div>
                <label className="field-label" htmlFor="void-reason">Motivo *</label>
                <input
                  id="void-reason"
                  required
                  minLength={3}
                  maxLength={240}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="input-field"
                  placeholder="Ej. Error en el cobro"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsVoidModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-danger">Anular movimiento</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: nueva categoría */}
      {isCategoryModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3>Nueva categoría</h3>
              <button onClick={() => setIsCategoryModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateCategory} className="modal-body">
              <div>
                <label className="field-label" htmlFor="category-type">Tipo</label>
                <select
                  id="category-type"
                  className="input-field"
                  value={categoryForm.entry_type}
                  onChange={(e) => setCategoryForm({ ...categoryForm, entry_type: e.target.value as EntryType })}
                >
                  <option value="INCOME">Ingreso</option>
                  <option value="EXPENSE">Gasto</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="category-name">Nombre *</label>
                <input
                  id="category-name"
                  required
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  className="input-field"
                  placeholder="Ej. Suscripciones"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsCategoryModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: nueva regla recurrente */}
      {isRuleModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>Nueva regla recurrente</h3>
              <button onClick={() => setIsRuleModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateRule} className="modal-body">
              <div>
                <label className="field-label" htmlFor="rule-type">Tipo</label>
                <select
                  id="rule-type"
                  className="input-field"
                  value={ruleForm.entry_type}
                  onChange={(e) => setRuleForm({ ...ruleForm, entry_type: e.target.value as EntryType, category_id: '' })}
                >
                  <option value="INCOME">Ingreso</option>
                  <option value="EXPENSE">Gasto</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rule-category">Categoría</label>
                <select
                  id="rule-category"
                  className="input-field"
                  value={ruleForm.category_id}
                  onChange={(e) => setRuleForm({ ...ruleForm, category_id: e.target.value })}
                >
                  <option value="">-- Seleccionar --</option>
                  {ruleCategories.map((category) => (
                    <option key={category.id} value={String(category.id)}>{category.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rule-amount">Monto ($ USD) *</label>
                <input
                  id="rule-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={ruleForm.amount}
                  onChange={(e) => setRuleForm({ ...ruleForm, amount: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="rule-description">Descripción *</label>
                <input
                  id="rule-description"
                  required
                  value={ruleForm.description}
                  onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })}
                  className="input-field"
                  placeholder="Ej. Renta mensual"
                />
              </div>
              <div>
                <label className="field-label" htmlFor="rule-method">Medio de pago</label>
                <select
                  id="rule-method"
                  className="input-field"
                  value={ruleForm.payment_method}
                  onChange={(e) => setRuleForm({ ...ruleForm, payment_method: e.target.value as PaymentMethod })}
                >
                  {PAYMENT_METHOD_OPTIONS.map((method) => (
                    <option key={method.value} value={method.value}>{method.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rule-cadence">Frecuencia</label>
                <select
                  id="rule-cadence"
                  className="input-field"
                  value={ruleForm.cadence}
                  onChange={(e) => setRuleForm({ ...ruleForm, cadence: e.target.value as Cadence })}
                >
                  {CADENCE_OPTIONS.map((cadence) => (
                    <option key={cadence.value} value={cadence.value}>{cadence.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rule-next">Próxima fecha *</label>
                <input
                  id="rule-next"
                  type="date"
                  required
                  value={ruleForm.next_due_date}
                  onChange={(e) => setRuleForm({ ...ruleForm, next_due_date: e.target.value })}
                  className="input-field"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsRuleModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">Crear regla</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
