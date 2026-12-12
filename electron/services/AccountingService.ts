import { getDb } from '../db/connection';

export interface ExpenseInput {
  expense_category_id?: number | null;
  cash_shift_id?: number | null;
  amount: number;
  description: string;
  payment_method?: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
}

export class AccountingService {
  static getExpenseCategories() {
    const db = getDb();
    return db.prepare('SELECT * FROM expense_categories ORDER BY name ASC').all();
  }

  static createExpenseCategory(name: string) {
    const db = getDb();
    return db.prepare('INSERT INTO expense_categories (name) VALUES (?)').run(name);
  }

  static createExpense(input: ExpenseInput) {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO expenses (expense_category_id, cash_shift_id, amount, description, payment_method)
      VALUES (?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      input.expense_category_id || null,
      input.cash_shift_id || null,
      Number(input.amount),
      input.description,
      input.payment_method || 'CASH'
    );
    return db.prepare(`
      SELECT e.*, ec.name as category_name
      FROM expenses e
      LEFT JOIN expense_categories ec ON e.expense_category_id = ec.id
      WHERE e.id = ?
    `).get(result.lastInsertRowid);
  }

  static getExpenses(startDate?: string, endDate?: string, categoryId?: number) {
    const db = getDb();
    let query = `
      SELECT e.*, ec.name as category_name
      FROM expenses e
      LEFT JOIN expense_categories ec ON e.expense_category_id = ec.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (startDate) {
      query += ` AND date(e.created_at) >= date(?)`;
      params.push(startDate);
    }
    if (endDate) {
      query += ` AND date(e.created_at) <= date(?)`;
      params.push(endDate);
    }
    if (categoryId) {
      query += ` AND e.expense_category_id = ?`;
      params.push(categoryId);
    }

    query += ` ORDER BY e.created_at DESC`;
    return db.prepare(query).all(...params);
  }

  static getFinancialSummary(startDate: string, endDate: string) {
    const db = getDb();

    // 1. Total ventas e impuestos
    const salesData: any = db.prepare(`
      SELECT 
        COALESCE(SUM(total), 0) as gross_income,
        COALESCE(SUM(subtotal), 0) as subtotal_income,
        COALESCE(SUM(tax_amount), 0) as total_taxes,
        COALESCE(SUM(discount_amount), 0) as total_discounts,
        COUNT(id) as total_sales_count
      FROM sales
      WHERE status = 'COMPLETED'
        AND date(created_at) >= date(?)
        AND date(created_at) <= date(?)
    `).get(startDate, endDate);

    // 2. Costo de mercancía vendida (COGS)
    const cogsData: any = db.prepare(`
      SELECT 
        COALESCE(SUM(si.unit_cost * si.quantity), 0) as total_cogs
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id
      WHERE s.status = 'COMPLETED'
        AND date(s.created_at) >= date(?)
        AND date(s.created_at) <= date(?)
    `).get(startDate, endDate);

    // 3. Total egresos / gastos operativos
    const expensesData: any = db.prepare(`
      SELECT 
        COALESCE(SUM(amount), 0) as total_expenses,
        COUNT(id) as expenses_count
      FROM expenses
      WHERE date(created_at) >= date(?)
        AND date(created_at) <= date(?)
    `).get(startDate, endDate);

    const grossIncome = Number(salesData?.gross_income || 0);
    const totalCogs = Number(cogsData?.total_cogs || 0);
    const totalExpenses = Number(expensesData?.total_expenses || 0);
    const grossProfit = grossIncome - totalCogs; // Utilidad Bruta
    const netProfit = grossProfit - totalExpenses; // Utilidad Neta

    return {
      period: { startDate, endDate },
      sales: {
        gross_income: grossIncome,
        subtotal: Number(salesData?.subtotal_income || 0),
        taxes: Number(salesData?.total_taxes || 0),
        discounts: Number(salesData?.total_discounts || 0),
        count: Number(salesData?.total_sales_count || 0)
      },
      cogs: totalCogs,
      gross_profit: grossProfit,
      expenses: {
        total: totalExpenses,
        count: Number(expensesData?.expenses_count || 0)
      },
      net_profit: netProfit,
      margin_percentage: grossIncome > 0 ? ((netProfit / grossIncome) * 100).toFixed(2) : 0
    };
  }
}
