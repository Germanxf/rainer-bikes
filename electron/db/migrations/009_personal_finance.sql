-- Finanzas personales: ledger aislado de ventas, gastos operativos y caja del taller.
CREATE TABLE IF NOT EXISTS personal_finance_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('INCOME', 'EXPENSE')),
  name TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (entry_type, name)
);

CREATE TABLE IF NOT EXISTS personal_recurring_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('INCOME', 'EXPENSE')),
  category_id INTEGER NOT NULL REFERENCES personal_finance_categories(id),
  amount REAL NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'CASH'
    CHECK (payment_method IN ('CASH', 'CARD', 'TRANSFER', 'OTHER')),
  source_type TEXT NOT NULL DEFAULT 'PERSONAL'
    CHECK (source_type IN ('PERSONAL', 'BUSINESS_DRAW')),
  cadence TEXT NOT NULL CHECK (cadence IN ('WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY')),
  next_due_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS personal_finance_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('INCOME', 'EXPENSE')),
  category_id INTEGER NOT NULL REFERENCES personal_finance_categories(id),
  amount REAL NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'CASH'
    CHECK (payment_method IN ('CASH', 'CARD', 'TRANSFER', 'OTHER')),
  source_type TEXT NOT NULL DEFAULT 'PERSONAL'
    CHECK (source_type IN ('PERSONAL', 'BUSINESS_DRAW')),
  recurring_rule_id INTEGER REFERENCES personal_recurring_rules(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
  void_reason TEXT,
  voided_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS personal_monthly_budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month_key TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES personal_finance_categories(id),
  limit_amount REAL NOT NULL CHECK (limit_amount > 0),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (month_key, category_id)
);

-- Retiro del negocio vinculado a un ingreso personal. No es gasto operativo ni utilidad.
CREATE TABLE IF NOT EXISTS owner_draws (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  personal_entry_id INTEGER NOT NULL UNIQUE REFERENCES personal_finance_entries(id),
  cash_shift_id INTEGER REFERENCES cash_shifts(id),
  amount REAL NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'CARD', 'TRANSFER', 'OTHER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
  void_reason TEXT,
  voided_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_personal_entries_date
  ON personal_finance_entries(entry_date, status, entry_type);
CREATE INDEX IF NOT EXISTS idx_personal_entries_category
  ON personal_finance_entries(category_id, entry_date, status);
CREATE INDEX IF NOT EXISTS idx_personal_recurring_due
  ON personal_recurring_rules(is_active, next_due_date);
CREATE INDEX IF NOT EXISTS idx_personal_budgets_month
  ON personal_monthly_budgets(month_key);
CREATE INDEX IF NOT EXISTS idx_owner_draws_shift
  ON owner_draws(cash_shift_id, status, payment_method);

INSERT OR IGNORE INTO personal_finance_categories (entry_type, name, is_system) VALUES
  ('INCOME', 'Sueldo', 1),
  ('INCOME', 'Bonos y comisiones', 1),
  ('INCOME', 'Otros ingresos', 1),
  ('EXPENSE', 'Vivienda', 1),
  ('EXPENSE', 'Alimentación', 1),
  ('EXPENSE', 'Transporte', 1),
  ('EXPENSE', 'Servicios básicos', 1),
  ('EXPENSE', 'Salud', 1),
  ('EXPENSE', 'Educación', 1),
  ('EXPENSE', 'Deudas', 1),
  ('EXPENSE', 'Ocio', 1),
  ('EXPENSE', 'Otros gastos', 1);
