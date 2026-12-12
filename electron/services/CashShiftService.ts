import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

export class CashShiftService {
  static getCurrentShift() {
    const db = getDb();
    const shift: any = db.prepare(`
      SELECT cs.*, u.full_name as user_name
      FROM cash_shifts cs
      JOIN users u ON cs.user_id = u.id
      WHERE cs.status = 'OPEN'
      ORDER BY cs.opened_at DESC
      LIMIT 1
    `).get();

    if (!shift) return null;

    // 1. Ventas por método de pago en este turno
    const salesSummary: any = db.prepare(`
      SELECT 
        COALESCE(SUM(CASE WHEN sp.payment_method = 'CASH' THEN sp.amount ELSE 0 END), 0) as cash_sales,
        COALESCE(SUM(CASE WHEN sp.payment_method = 'CARD' THEN sp.amount ELSE 0 END), 0) as card_sales,
        COALESCE(SUM(CASE WHEN sp.payment_method = 'TRANSFER' THEN sp.amount ELSE 0 END), 0) as transfer_sales,
        COALESCE(SUM(CASE WHEN sp.payment_method = 'CREDIT' THEN sp.amount ELSE 0 END), 0) as credit_sales,
        COALESCE(SUM(sp.amount), 0) as total_sales,
        COUNT(DISTINCT s.id) as transactions_count
      FROM sales s
      JOIN sale_payments sp ON s.id = sp.sale_id
      WHERE s.cash_shift_id = ? AND s.status = 'COMPLETED'
    `).get(shift.id);

    // 2. Anticipos en efectivo de órdenes de taller recibidos durante este turno
    const advancesSummary: any = db.prepare(`
      SELECT 
        COALESCE(SUM(advance_payment), 0) as cash_advances,
        COUNT(id) as advances_count
      FROM work_orders
      WHERE (advance_shift_id = ? OR (advance_shift_id IS NULL AND datetime(created_at, 'localtime') >= datetime(?, 'localtime')))
        AND (advance_payment_method = 'CASH' OR advance_payment_method IS NULL)
        AND advance_payment > 0
        AND status != 'CANCELLED'
    `).get(shift.id, shift.opened_at);

    // 3. Abonos en efectivo de cuentas por cobrar (deudas) recibidos durante este turno
    const debtPaymentsSummary: any = db.prepare(`
      SELECT 
        COALESCE(SUM(amount), 0) as cash_debt_payments,
        COUNT(id) as debt_payments_count
      FROM debt_payments
      WHERE (cash_shift_id = ? OR (cash_shift_id IS NULL AND datetime(created_at, 'localtime') >= datetime(?, 'localtime')))
        AND payment_method = 'CASH'
    `).get(shift.id, shift.opened_at);

    // 4. Gastos en efectivo registrados en este turno
    const expensesSummary: any = db.prepare(`
      SELECT 
        COALESCE(SUM(amount), 0) as total_expenses,
        COUNT(id) as expenses_count
      FROM expenses
      WHERE cash_shift_id = ? AND payment_method = 'CASH'
    `).get(shift.id);

    // 5. Retiros personales del propietario: afectan la gaveta, no la utilidad del taller
    const ownerDrawsSummary: any = db.prepare(`
      SELECT
        COALESCE(SUM(amount), 0) as total_owner_draws,
        COUNT(id) as owner_draws_count
      FROM owner_draws
      WHERE cash_shift_id = ? AND payment_method = 'CASH' AND status = 'ACTIVE'
    `).get(shift.id);

    const initialCash = roundMoney(Number(shift.initial_cash) || 0);
    const cashSales = roundMoney(Number(salesSummary?.cash_sales) || 0);
    const cashAdvances = roundMoney(Number(advancesSummary?.cash_advances) || 0);
    const cashDebtPayments = roundMoney(Number(debtPaymentsSummary?.cash_debt_payments) || 0);
    const cashExpenses = roundMoney(Number(expensesSummary?.total_expenses) || 0);
    const cashOwnerDraws = roundMoney(Number(ownerDrawsSummary?.total_owner_draws) || 0);

    // Efectivo físico: los retiros personales bajan el saldo de caja, no la utilidad neta.
    const expectedCash = roundMoney(initialCash + cashSales + cashAdvances + cashDebtPayments - cashExpenses - cashOwnerDraws);

    return {
      ...shift,
      summary: {
        initial_cash: initialCash,
        cash_sales: cashSales,
        card_sales: roundMoney(Number(salesSummary?.card_sales) || 0),
        transfer_sales: roundMoney(Number(salesSummary?.transfer_sales) || 0),
        credit_sales: roundMoney(Number(salesSummary?.credit_sales) || 0),
        total_sales: roundMoney(Number(salesSummary?.total_sales) || 0),
        cash_advances: cashAdvances,
        cash_debt_payments: cashDebtPayments,
        transactions_count: Number(salesSummary?.transactions_count || 0),
        cash_expenses: cashExpenses,
        expenses_count: Number(expensesSummary?.expenses_count || 0),
        cash_owner_withdrawals: cashOwnerDraws,
        owner_withdrawals_count: Number(ownerDrawsSummary?.owner_draws_count || 0),
        expected_cash: expectedCash
      }
    };
  }

  static openShift(initialCash = 0, userId = 1, notes = '') {
    const db = getDb();
    const existing = this.getCurrentShift();
    if (existing) {
      throw new Error('Ya existe una caja abierta actualmente.');
    }

    const stmt = db.prepare(`
      INSERT INTO cash_shifts (user_id, initial_cash, notes)
      VALUES (?, ?, ?)
    `);
    stmt.run(userId, roundMoney(initialCash), notes);
    return this.getCurrentShift();
  }

  static closeShift(shiftId: number, actualCashCounted: number, notes = '') {
    const db = getDb();
    const closeTx = db.transaction(() => {
      const shiftData = this.getCurrentShift();
      if (!shiftData || shiftData.id !== shiftId) {
        throw new Error('El turno de caja especificado no está abierto.');
      }

      const expectedCash = shiftData.summary.expected_cash;
      const actualCash = roundMoney(actualCashCounted);
      const difference = roundMoney(actualCash - expectedCash);

      db.prepare(`
        UPDATE cash_shifts SET
          closed_at = CURRENT_TIMESTAMP,
          expected_cash = ?,
          actual_cash = ?,
          cash_difference = ?,
          status = 'CLOSED',
          notes = CASE WHEN ? != '' THEN ? ELSE notes END
        WHERE id = ?
      `).run(
        expectedCash,
        actualCash,
        difference,
        notes,
        notes,
        shiftId
      );

      return db.prepare('SELECT * FROM cash_shifts WHERE id = ?').get(shiftId);
    });

    return closeTx();
  }

  static getShiftHistory(limit = 30) {
    const db = getDb();
    return db.prepare(`
      SELECT cs.*, u.full_name as user_name
      FROM cash_shifts cs
      JOIN users u ON cs.user_id = u.id
      ORDER BY cs.opened_at DESC
      LIMIT ?
    `).all(limit);
  }
}
