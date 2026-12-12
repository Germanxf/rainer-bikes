import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

export type PersonalEntryType = 'INCOME' | 'EXPENSE';
export type PersonalPaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
export type PersonalSourceType = 'PERSONAL' | 'BUSINESS_DRAW';
export type PersonalCadence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';

export interface PersonalEntryInput {
  entry_type: PersonalEntryType;
  category_id: number;
  amount: number;
  description: string;
  entry_date: string;
  payment_method?: PersonalPaymentMethod;
  source_type?: PersonalSourceType;
}

export interface PersonalRecurringInput extends Omit<PersonalEntryInput, 'entry_date'> {
  cadence: PersonalCadence;
  next_due_date: string;
}

const PAYMENT_METHODS = new Set<PersonalPaymentMethod>(['CASH', 'CARD', 'TRANSFER', 'OTHER']);
const CADENCES = new Set<PersonalCadence>(['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY']);
const ENTRY_TYPES = new Set<PersonalEntryType>(['INCOME', 'EXPENSE']);

function normalizeAmount(value: unknown): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('El monto debe ser mayor que cero.');
  }
  const rounded = roundMoney(amount);
  if (rounded <= 0) throw new Error('El monto debe ser al menos $0.01.');
  return rounded;
}

function normalizeDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Selecciona una fecha válida.');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error('La fecha seleccionada no existe.');
  }
  return value;
}

function normalizeMonth(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) {
    throw new Error('Selecciona un mes válido.');
  }
  const month = Number(value.slice(5, 7));
  if (month < 1 || month > 12) throw new Error('Selecciona un mes válido.');
  return value;
}

function getMonthBounds(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  return { startDate: `${monthKey}-01`, endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}` };
}

function nextOccurrence(dateValue: string, cadence: PersonalCadence): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (cadence === 'WEEKLY') date.setDate(date.getDate() + 7);
  if (cadence === 'BIWEEKLY') date.setDate(date.getDate() + 14);
  if (cadence === 'MONTHLY') {
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  }
  if (cadence === 'YEARLY') {
    date.setDate(1);
    date.setFullYear(date.getFullYear() + 1);
    date.setMonth(month - 1);
    date.setDate(Math.min(day, new Date(date.getFullYear(), month, 0).getDate()));
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function normalizeEntryInput(input: PersonalEntryInput) {
  if (!input || !ENTRY_TYPES.has(input.entry_type)) throw new Error('Tipo de movimiento inválido.');
  const categoryId = Number(input.category_id);
  if (!Number.isInteger(categoryId) || categoryId <= 0) throw new Error('Selecciona una categoría.');
  const description = String(input.description || '').trim();
  if (!description || description.length > 160) throw new Error('La descripción es obligatoria y debe tener hasta 160 caracteres.');
  const paymentMethod = input.payment_method || 'CASH';
  if (!PAYMENT_METHODS.has(paymentMethod)) throw new Error('Método de pago inválido.');
  const sourceType = input.source_type || 'PERSONAL';
  if (sourceType !== 'PERSONAL' && sourceType !== 'BUSINESS_DRAW') throw new Error('Origen del ingreso inválido.');
  if (sourceType === 'BUSINESS_DRAW' && input.entry_type !== 'INCOME') {
    throw new Error('Un retiro del taller solo puede registrarse como ingreso personal.');
  }

  return {
    entryType: input.entry_type,
    categoryId,
    amount: normalizeAmount(input.amount),
    description,
    entryDate: normalizeDate(input.entry_date),
    paymentMethod,
    sourceType
  };
}

export class PersonalFinanceService {
  static getOverview(monthInput: string) {
    const db = getDb();
    const monthKey = normalizeMonth(monthInput);
    const { startDate, endDate } = getMonthBounds(monthKey);

    const totals: any = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'INCOME' THEN amount ELSE 0 END), 0) AS income_total,
        COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' THEN amount ELSE 0 END), 0) AS expense_total,
        COUNT(*) AS movement_count
      FROM personal_finance_entries
      WHERE status = 'ACTIVE' AND entry_date BETWEEN ? AND ?
    `).get(startDate, endDate);

    const entries = db.prepare(`
      SELECT e.*, c.name AS category_name, od.id AS owner_draw_id
      FROM personal_finance_entries e
      JOIN personal_finance_categories c ON c.id = e.category_id
      LEFT JOIN owner_draws od ON od.personal_entry_id = e.id AND od.status = 'ACTIVE'
      WHERE e.status = 'ACTIVE' AND e.entry_date BETWEEN ? AND ?
      ORDER BY e.entry_date DESC, e.id DESC
    `).all(startDate, endDate);

    const categories = db.prepare(`
      SELECT id, entry_type, name, is_system
      FROM personal_finance_categories
      WHERE is_active = 1
      ORDER BY entry_type, is_system DESC, name COLLATE NOCASE
    `).all();

    const budgets = db.prepare(`
      SELECT
        b.id,
        b.month_key,
        b.category_id,
        b.limit_amount,
        c.name AS category_name,
        COALESCE(SUM(e.amount), 0) AS spent
      FROM personal_monthly_budgets b
      JOIN personal_finance_categories c ON c.id = b.category_id
      LEFT JOIN personal_finance_entries e
        ON e.category_id = b.category_id
        AND e.entry_type = 'EXPENSE'
        AND e.status = 'ACTIVE'
        AND e.entry_date BETWEEN ? AND ?
      WHERE b.month_key = ?
      GROUP BY b.id, b.month_key, b.category_id, b.limit_amount, c.name
      ORDER BY c.name COLLATE NOCASE
    `).all(startDate, endDate, monthKey);

    const recurringRules = db.prepare(`
      SELECT r.*, c.name AS category_name
      FROM personal_recurring_rules r
      JOIN personal_finance_categories c ON c.id = r.category_id
      WHERE r.is_active = 1
      ORDER BY r.next_due_date, r.id
    `).all();

    const income = roundMoney(Number(totals?.income_total) || 0);
    const expenses = roundMoney(Number(totals?.expense_total) || 0);

    return {
      month: monthKey,
      summary: {
        income,
        expenses,
        available: roundMoney(income - expenses),
        movement_count: Number(totals?.movement_count) || 0
      },
      entries,
      categories,
      budgets,
      recurring_rules: recurringRules
    };
  }

  static createEntry(input: PersonalEntryInput) {
    const db = getDb();
    const data = normalizeEntryInput(input);

    const transaction = db.transaction(() => {
      const category: any = db.prepare(`
        SELECT id, entry_type FROM personal_finance_categories
        WHERE id = ? AND is_active = 1
      `).get(data.categoryId);
      if (!category || category.entry_type !== data.entryType) {
        throw new Error('La categoría no corresponde al tipo de movimiento.');
      }

      let cashShiftId: number | null = null;
      if (data.sourceType === 'BUSINESS_DRAW' && data.paymentMethod === 'CASH') {
        const shift: any = db.prepare(`
          SELECT id FROM cash_shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1
        `).get();
        if (!shift) throw new Error('Abre la caja del taller antes de registrar un retiro en efectivo.');
        cashShiftId = Number(shift.id);
      }

      const result = db.prepare(`
        INSERT INTO personal_finance_entries (
          entry_type, category_id, amount, description, entry_date,
          payment_method, source_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        data.entryType,
        data.categoryId,
        data.amount,
        data.description,
        data.entryDate,
        data.paymentMethod,
        data.sourceType
      );
      const entryId = Number(result.lastInsertRowid);

      if (data.sourceType === 'BUSINESS_DRAW') {
        db.prepare(`
          INSERT INTO owner_draws (personal_entry_id, cash_shift_id, amount, payment_method)
          VALUES (?, ?, ?, ?)
        `).run(entryId, cashShiftId, data.amount, data.paymentMethod);
      }

      return db.prepare(`
        SELECT e.*, c.name AS category_name
        FROM personal_finance_entries e
        JOIN personal_finance_categories c ON c.id = e.category_id
        WHERE e.id = ?
      `).get(entryId);
    });

    return transaction();
  }

  static voidEntry(entryIdInput: number, reasonInput: string) {
    const entryId = Number(entryIdInput);
    const reason = String(reasonInput || '').trim();
    if (!Number.isInteger(entryId) || entryId <= 0) throw new Error('Movimiento inválido.');
    if (reason.length < 3 || reason.length > 240) throw new Error('Indica un motivo de anulación (3 a 240 caracteres).');

    const db = getDb();
    const transaction = db.transaction(() => {
      const entry: any = db.prepare(`
        SELECT id, status FROM personal_finance_entries WHERE id = ?
      `).get(entryId);
      if (!entry || entry.status !== 'ACTIVE') throw new Error('El movimiento ya no está activo.');

      db.prepare(`
        UPDATE personal_finance_entries
        SET status = 'VOIDED', void_reason = ?, voided_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'ACTIVE'
      `).run(reason, entryId);
      db.prepare(`
        UPDATE owner_draws
        SET status = 'VOIDED', void_reason = ?, voided_at = CURRENT_TIMESTAMP
        WHERE personal_entry_id = ? AND status = 'ACTIVE'
      `).run(reason, entryId);

      return { success: true, id: entryId };
    });

    return transaction();
  }

  static createCategory(entryTypeInput: PersonalEntryType, nameInput: string) {
    if (!ENTRY_TYPES.has(entryTypeInput)) throw new Error('Tipo de categoría inválido.');
    const name = String(nameInput || '').trim();
    if (!name || name.length > 60) throw new Error('El nombre debe tener entre 1 y 60 caracteres.');

    const db = getDb();
    try {
      const result = db.prepare(`
        INSERT INTO personal_finance_categories (entry_type, name)
        VALUES (?, ?)
      `).run(entryTypeInput, name);
      return db.prepare(`SELECT id, entry_type, name, is_system FROM personal_finance_categories WHERE id = ?`)
        .get(result.lastInsertRowid);
    } catch (error: any) {
      if (String(error?.message || '').includes('UNIQUE')) throw new Error('Ya existe una categoría con ese nombre.');
      throw error;
    }
  }

  static saveBudget(monthInput: string, categoryIdInput: number, limitInput: number) {
    const month = normalizeMonth(monthInput);
    const categoryId = Number(categoryIdInput);
    if (!Number.isInteger(categoryId) || categoryId <= 0) throw new Error('Selecciona una categoría de gasto.');
    const limit = normalizeAmount(limitInput);
    const db = getDb();
    const category: any = db.prepare(`
      SELECT id FROM personal_finance_categories
      WHERE id = ? AND entry_type = 'EXPENSE' AND is_active = 1
    `).get(categoryId);
    if (!category) throw new Error('El presupuesto debe pertenecer a una categoría de gasto activa.');

    db.prepare(`
      INSERT INTO personal_monthly_budgets (month_key, category_id, limit_amount)
      VALUES (?, ?, ?)
      ON CONFLICT(month_key, category_id)
      DO UPDATE SET limit_amount = excluded.limit_amount, updated_at = CURRENT_TIMESTAMP
    `).run(month, categoryId, limit);
    return { success: true, month, category_id: categoryId, limit_amount: limit };
  }

  static removeBudget(monthInput: string, categoryIdInput: number) {
    const month = normalizeMonth(monthInput);
    const categoryId = Number(categoryIdInput);
    if (!Number.isInteger(categoryId) || categoryId <= 0) throw new Error('Presupuesto inválido.');
    return getDb().prepare(`DELETE FROM personal_monthly_budgets WHERE month_key = ? AND category_id = ?`)
      .run(month, categoryId).changes > 0;
  }

  static createRecurringRule(input: PersonalRecurringInput) {
    if (!input || !ENTRY_TYPES.has(input.entry_type)) throw new Error('Tipo de movimiento inválido.');
    const categoryId = Number(input.category_id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) throw new Error('Selecciona una categoría.');
    const amount = normalizeAmount(input.amount);
    const description = String(input.description || '').trim();
    if (!description || description.length > 160) throw new Error('La descripción es obligatoria y debe tener hasta 160 caracteres.');
    const paymentMethod = input.payment_method || 'CASH';
    if (!PAYMENT_METHODS.has(paymentMethod)) throw new Error('Método de pago inválido.');
    const sourceType = input.source_type || 'PERSONAL';
    if (sourceType !== 'PERSONAL' && sourceType !== 'BUSINESS_DRAW') throw new Error('Origen del ingreso inválido.');
    if (sourceType === 'BUSINESS_DRAW' && input.entry_type !== 'INCOME') {
      throw new Error('Un retiro del taller solo puede registrarse como ingreso personal.');
    }
    if (!CADENCES.has(input.cadence)) throw new Error('Frecuencia recurrente inválida.');
    const nextDueDate = normalizeDate(input.next_due_date);

    const db = getDb();
    const category: any = db.prepare(`
      SELECT id, entry_type FROM personal_finance_categories
      WHERE id = ? AND is_active = 1
    `).get(categoryId);
    if (!category || category.entry_type !== input.entry_type) {
      throw new Error('La categoría no corresponde al tipo de movimiento.');
    }

    const result = db.prepare(`
      INSERT INTO personal_recurring_rules (
        entry_type, category_id, amount, description, payment_method,
        source_type, cadence, next_due_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(input.entry_type, categoryId, amount, description, paymentMethod, sourceType, input.cadence, nextDueDate);
    return db.prepare(`
      SELECT r.*, c.name AS category_name
      FROM personal_recurring_rules r
      JOIN personal_finance_categories c ON c.id = r.category_id
      WHERE r.id = ?
    `).get(result.lastInsertRowid);
  }

  static confirmRecurringRule(ruleIdInput: number, entryDateInput?: string) {
    const ruleId = Number(ruleIdInput);
    if (!Number.isInteger(ruleId) || ruleId <= 0) throw new Error('Movimiento recurrente inválido.');
    const db = getDb();
    const transaction = db.transaction(() => {
      const rule: any = db.prepare(`
        SELECT * FROM personal_recurring_rules WHERE id = ? AND is_active = 1
      `).get(ruleId);
      if (!rule) throw new Error('El movimiento recurrente ya no está activo.');

      const entryDate = entryDateInput ? normalizeDate(entryDateInput) : normalizeDate(rule.next_due_date);
      const category: any = db.prepare(`
        SELECT id, entry_type FROM personal_finance_categories
        WHERE id = ? AND is_active = 1
      `).get(rule.category_id);
      if (!category || category.entry_type !== rule.entry_type) throw new Error('La categoría recurrente ya no está disponible.');

      let cashShiftId: number | null = null;
      if (rule.source_type === 'BUSINESS_DRAW' && rule.payment_method === 'CASH') {
        const shift: any = db.prepare(`
          SELECT id FROM cash_shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1
        `).get();
        if (!shift) throw new Error('Abre la caja del taller antes de confirmar este retiro en efectivo.');
        cashShiftId = Number(shift.id);
      }

      const result = db.prepare(`
        INSERT INTO personal_finance_entries (
          entry_type, category_id, amount, description, entry_date,
          payment_method, source_type, recurring_rule_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        rule.entry_type,
        rule.category_id,
        roundMoney(rule.amount),
        rule.description,
        entryDate,
        rule.payment_method,
        rule.source_type,
        rule.id
      );
      const entryId = Number(result.lastInsertRowid);
      if (rule.source_type === 'BUSINESS_DRAW') {
        db.prepare(`
          INSERT INTO owner_draws (personal_entry_id, cash_shift_id, amount, payment_method)
          VALUES (?, ?, ?, ?)
        `).run(entryId, cashShiftId, roundMoney(rule.amount), rule.payment_method);
      }

      const nextDueDate = nextOccurrence(normalizeDate(rule.next_due_date), rule.cadence);
      db.prepare(`
        UPDATE personal_recurring_rules SET next_due_date = ? WHERE id = ?
      `).run(nextDueDate, rule.id);

      return db.prepare(`
        SELECT e.*, c.name AS category_name
        FROM personal_finance_entries e
        JOIN personal_finance_categories c ON c.id = e.category_id
        WHERE e.id = ?
      `).get(entryId);
    });
    return transaction();
  }

  static setRecurringRuleActive(ruleIdInput: number, activeInput: boolean) {
    const ruleId = Number(ruleIdInput);
    if (!Number.isInteger(ruleId) || ruleId <= 0) throw new Error('Movimiento recurrente inválido.');
    const active = activeInput ? 1 : 0;
    const result = getDb().prepare(`
      UPDATE personal_recurring_rules SET is_active = ? WHERE id = ?
    `).run(active, ruleId);
    if (result.changes === 0) throw new Error('No se encontró el movimiento recurrente.');
    return { success: true, is_active: Boolean(active) };
  }
}
