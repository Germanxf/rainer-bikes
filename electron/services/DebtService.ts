import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

export class DebtService {
  static getDebts(customerId?: number, status?: string) {
    const db = getDb();
    let query = `
      SELECT cd.*,
             datetime(cd.created_at, 'localtime') as created_at_local,
             datetime(cd.updated_at, 'localtime') as updated_at_local,
             c.full_name as customer_name,
             c.phone as customer_phone,
             c.document_id as customer_doc,
             s.receipt_number as sale_receipt_number
      FROM customer_debts cd
      JOIN customers c ON cd.customer_id = c.id
      LEFT JOIN sales s ON cd.sale_id = s.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (customerId) {
      query += ` AND cd.customer_id = ?`;
      params.push(customerId);
    }

    if (status && status !== 'ALL') {
      query += ` AND cd.status = ?`;
      params.push(status);
    } else {
      // Por defecto no mostrar las canceladas
      query += ` AND cd.status != 'CANCELLED'`;
    }

    query += ` ORDER BY cd.remaining_balance DESC, cd.created_at DESC`;
    const debts = db.prepare(query).all(...params);

    // Para cada deuda, obtener su historial de abonos
    const getPaymentsStmt = db.prepare(`
      SELECT dp.*, datetime(dp.created_at, 'localtime') as created_at_local
      FROM debt_payments dp
      WHERE dp.debt_id = ?
      ORDER BY dp.created_at DESC
    `);

    return debts.map((d: any) => ({
      ...d,
      payments: getPaymentsStmt.all(d.id)
    }));
  }

  static payDebt(debtId: number, amount: number, paymentMethod = 'CASH', referenceNumber = '', userId = 1, notes = '') {
    const db = getDb();
    const payTx = db.transaction(() => {
      const debt: any = db.prepare('SELECT * FROM customer_debts WHERE id = ?').get(debtId);
      if (!debt) throw new Error('Deuda no encontrada.');
      if (debt.status === 'PAID') throw new Error('Esta deuda ya se encuentra totalmente saldada.');
      if (debt.status === 'CANCELLED') throw new Error('Esta deuda fue anulada.');

      const payAmount = roundMoney(amount);
      if (payAmount <= 0) throw new Error('El monto del abono debe ser mayor a 0.');

      const currentRemaining = roundMoney(debt.remaining_balance);
      const newRemaining = roundMoney(Math.max(0, currentRemaining - payAmount));
      const newStatus = newRemaining === 0 ? 'PAID' : 'PARTIALLY_PAID';

      // Buscar turno de caja abierto
      let currentShift: any = db.prepare("SELECT id FROM cash_shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1").get();
      if (!currentShift) {
        const newShiftResult = db.prepare(`
          INSERT INTO cash_shifts (user_id, initial_cash, notes)
          VALUES (?, 0.0, 'Apertura automática por abono a cuenta por cobrar')
        `).run(userId);
        currentShift = { id: newShiftResult.lastInsertRowid };
      }

      // Registrar abono
      db.prepare(`
        INSERT INTO debt_payments (debt_id, cash_shift_id, amount, payment_method, reference_number, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(debtId, currentShift.id, payAmount, paymentMethod, referenceNumber || null, notes || 'Abono a deuda');

      // Actualizar saldo de la deuda
      db.prepare(`
        UPDATE customer_debts SET
          remaining_balance = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(newRemaining, newStatus, debtId);

      return {
        debtId,
        paidAmount: payAmount,
        remainingBalance: newRemaining,
        status: newStatus
      };
    });

    return payTx();
  }
}
