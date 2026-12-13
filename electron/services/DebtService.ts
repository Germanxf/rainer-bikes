import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

export class DebtService {
  static getDebts(customerId?: number, status?: string) {
    const db = getDb();
    let query = `
      SELECT cd.*,
             cd.total_amount as initial_amount,
             cd.balance as remaining_balance,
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

    // Compatibilidad: el estado canónico en BD es 'PARTIAL'
    const normalizedStatus = status === 'PARTIALLY_PAID' ? 'PARTIAL' : status;
    if (normalizedStatus && normalizedStatus !== 'ALL') {
      query += ` AND cd.status = ?`;
      params.push(normalizedStatus);
    } else {
      // Por defecto no mostrar las canceladas
      query += ` AND cd.status != 'CANCELLED'`;
    }

    query += ` ORDER BY cd.balance DESC, cd.created_at DESC`;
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

      const currentRemaining = roundMoney(debt.balance);
      if (payAmount > currentRemaining + 0.009) {
        throw new Error(
          `El abono ($${payAmount.toFixed(2)}) no puede superar el saldo pendiente ($${currentRemaining.toFixed(2)}).`
        );
      }

      const newRemaining = roundMoney(Math.max(0, currentRemaining - payAmount));
      const newStatus = newRemaining <= 0 ? 'PAID' : 'PARTIAL';

      const allowedMethods = ['CASH', 'TRANSFER', 'CARD'];
      const method = allowedMethods.includes(paymentMethod) ? paymentMethod : 'CASH';

      // Buscar turno de caja abierto
      let currentShift: any = db.prepare("SELECT id FROM cash_shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1").get();
      if (!currentShift) {
        const newShiftResult = db.prepare(`
          INSERT INTO cash_shifts (user_id, initial_cash, notes)
          VALUES (?, 0.0, 'Apertura automática por abono a cuenta por cobrar')
        `).run(userId);
        currentShift = { id: newShiftResult.lastInsertRowid };
      }

      // Trazabilidad: solo se persiste el usuario si existe (FK)
      const existingUser: any = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
      const paymentUserId = existingUser ? userId : null;

      // Registrar abono
      db.prepare(`
        INSERT INTO debt_payments (debt_id, cash_shift_id, amount, payment_method, reference_number, user_id, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(debtId, currentShift.id, payAmount, method, referenceNumber || null, paymentUserId, notes || 'Abono a deuda');

      // Actualizar saldo de la deuda
      db.prepare(`
        UPDATE customer_debts SET
          balance = ?,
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
