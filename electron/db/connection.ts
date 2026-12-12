import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { app, dialog } from 'electron';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbInstance: Database.Database | null = null;

export function getDatabasePath(): string {
  if (app && app.isPackaged) {
    const userDataPath = app.getPath('userData');
    const dataDir = path.join(userDataPath, 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    return path.join(dataDir, 'rainerbikes.db');
  }
  // En modo desarrollo local
  const devDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(devDir)) {
    fs.mkdirSync(devDir, { recursive: true });
  }
  return path.join(devDir, 'rainerbikes_dev.db');
}

export function getBackupsDirectory(): string {
  if (app && app.isPackaged) {
    const userDataPath = app.getPath('userData');
    const bDir = path.join(userDataPath, 'backups');
    if (!fs.existsSync(bDir)) fs.mkdirSync(bDir, { recursive: true });
    return bDir;
  }
  const devDir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(devDir)) fs.mkdirSync(devDir, { recursive: true });
  return devDir;
}

export function setDb(db: Database.Database | null): void {
  dbInstance = db;
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function initDatabase(customPath?: string): Database.Database {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath || getDatabasePath();
  console.log(`[Database] Conectando a SQLite en: ${dbPath}`);

  const db = new Database(dbPath);

  // Optimizaciones de SQLite
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
    db.pragma('synchronous = NORMAL');
  }
  db.pragma('foreign_keys = ON');

  // Ejecutar migraciones versionadas
  runVersionedMigrations(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch (e) {
      console.warn('[Database] Error cerrando conexión:', e);
    }
    dbInstance = null;
  }
}

export interface Migration {
  version: number;
  name: string;
  run: (db: Database.Database) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_initial_schema_and_tables',
    run: (db) => {
      // Crear tabla de control de migraciones
      db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      // Cargar esquema base
      let schemaPath = path.resolve(__dirname, 'migrations', '001_initial_schema.sql');
      if (!fs.existsSync(schemaPath) && app && app.isPackaged) {
        schemaPath = path.join(process.resourcesPath, 'migrations', '001_initial_schema.sql');
      }
      if (!fs.existsSync(schemaPath)) {
        schemaPath = path.resolve(process.cwd(), 'electron', 'db', 'migrations', '001_initial_schema.sql');
      }

      if (!fs.existsSync(schemaPath)) {
        throw new Error(`[Database Error] Archivo de esquema inicial 001_initial_schema.sql no encontrado en: ${schemaPath}`);
      }

      const sqlContent = fs.readFileSync(schemaPath, 'utf-8');
      if (!sqlContent || sqlContent.trim().length === 0) {
        throw new Error(`[Database Error] El archivo de esquema inicial está vacío: ${schemaPath}`);
      }

      db.exec(sqlContent);
    }
  },
  {
    version: 2,
    name: '002_canonical_categories_reassignment',
    run: (db) => {
      db.exec(`
        INSERT OR IGNORE INTO categories (id, name, description, color) VALUES
        (1, 'Repuestos y Accesorios', 'Llantas, aros, tubos, catalinas, pedales, ejes, montura, pilar y accesorios', '#06b6d4'),
        (2, 'Servicios de Taller', 'Mantenimientos, ajustes de cambios y frenos, centrado de aros y mano de obra', '#f59e0b'),
        (3, 'Herramientas e Insumos', 'Herramientas de banco, lubricantes, químicos, parches y consumibles de taller', '#10b981'),
        (4, 'Bicicletas', 'Bicicletas LPV (Listas Para Venta), Bicicletas MP (Materia Prima / Taller) y completas', '#8b5cf6');
      `);
    }
  },
  {
    version: 3,
    name: '003_counters_and_safety_fields',
    run: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS counters (
          name TEXT PRIMARY KEY,
          value INTEGER NOT NULL DEFAULT 0
        );
      `);

      const prodCols: any[] = db.prepare("PRAGMA table_info(products)").all();
      if (!prodCols.some(c => c.name === 'subcategory')) {
        db.exec("ALTER TABLE products ADD COLUMN subcategory TEXT;");
      }
      if (!prodCols.some(c => c.name === 'image_path')) {
        db.exec("ALTER TABLE products ADD COLUMN image_path TEXT;");
      }

      const salesCols: any[] = db.prepare("PRAGMA table_info(sales)").all();
      if (!salesCols.some(c => c.name === 'customer_name')) {
        db.exec("ALTER TABLE sales ADD COLUMN customer_name TEXT;");
      }
      if (!salesCols.some(c => c.name === 'cancellation_reason')) {
        db.exec("ALTER TABLE sales ADD COLUMN cancellation_reason TEXT;");
      }
      if (!salesCols.some(c => c.name === 'cancelled_at')) {
        db.exec("ALTER TABLE sales ADD COLUMN cancelled_at DATETIME;");
      }
      if (!salesCols.some(c => c.name === 'change_amount')) {
        db.exec("ALTER TABLE sales ADD COLUMN change_amount REAL DEFAULT 0;");
      }

      const woCols: any[] = db.prepare("PRAGMA table_info(work_orders)").all();
      if (!woCols.some(c => c.name === 'advance_payment')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN advance_payment REAL DEFAULT 0;");
      }
      if (!woCols.some(c => c.name === 'advance_payment_method')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN advance_payment_method TEXT;");
      }
      if (!woCols.some(c => c.name === 'advance_shift_id')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN advance_shift_id INTEGER;");
      }
      if (!woCols.some(c => c.name === 'reception_condition')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN reception_condition TEXT;");
      }
      if (!woCols.some(c => c.name === 'photos')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN photos TEXT;");
      }
      if (!woCols.some(c => c.name === 'stock_deducted')) {
        db.exec("ALTER TABLE work_orders ADD COLUMN stock_deducted INTEGER DEFAULT 0;");
      }
    }
  },
  {
    version: 4,
    name: '004_customer_debts_and_credit',
    run: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS customer_debts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
          sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
          total_amount REAL NOT NULL,
          balance REAL NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'PARTIAL', 'PAID', 'CANCELLED')),
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS debt_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          debt_id INTEGER NOT NULL REFERENCES customer_debts(id) ON DELETE CASCADE,
          cash_shift_id INTEGER REFERENCES cash_shifts(id),
          amount REAL NOT NULL,
          payment_method TEXT NOT NULL CHECK(payment_method IN ('CASH', 'TRANSFER', 'CARD')),
          reference_number TEXT,
          user_id INTEGER REFERENCES users(id),
          notes TEXT,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
    }
  },
  {
    version: 5,
    name: '005_business_settings_clean_defaults',
    run: (db) => {
      db.exec(`
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('business_name', 'Rainer Bike''s');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('business_slogan', 'Repuestos y Mantenimiento');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('phone', '099 123 4567');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('address', 'Ecuador');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('receipt_type', 'NOTA_VENTA');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('tax_rate', '0.0');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('auto_backup_enabled', 'true');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('backup_folder_secondary', '');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('lock_timeout_minutes', '10');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('whatsapp_ready_template', '¡Hola {cliente}! Te saludamos de RainerBike''s 🚲. Tu bicicleta ({bicicleta}) ya se encuentra LISTA para retiro. Total: {total}. ¡Te esperamos!');
        INSERT OR IGNORE INTO business_settings (key, value) VALUES ('whatsapp_reminder_template', '¡Hola {cliente}! Te saludamos de RainerBike''s 🚲. Tu bicicleta ({bicicleta}) ya cumplió su periodo para mantenimiento preventivo. ¡Visítanos para mantenerla al 100%!');
      `);
    }
  },
  {
    version: 6,
    name: '006_fix_categories_product_mapping',
    run: (db) => {
      // 1. Asegurar la existencia de las 4 categorías canónicas
      const canonicalCategories = [
        { name: 'Repuestos y Accesorios', desc: 'Llantas, aros, tubos, catalinas, pedales, ejes, montura, pilar y accesorios', color: '#06b6d4' },
        { name: 'Servicios de Taller', desc: 'Mantenimientos, ajustes de cambios y frenos, centrado de aros y mano de obra', color: '#f59e0b' },
        { name: 'Herramientas e Insumos', desc: 'Herramientas de banco, lubricantes, químicos, parches y consumibles de taller', color: '#10b981' },
        { name: 'Bicicletas', desc: 'Bicicletas LPV (Listas Para Venta), Bicicletas MP (Materia Prima / Taller) y completas', color: '#8b5cf6' }
      ];

      for (const cat of canonicalCategories) {
        db.prepare(`
          INSERT OR IGNORE INTO categories (name, description, color)
          VALUES (?, ?, ?)
        `).run(cat.name, cat.desc, cat.color);
      }

      // Obtener IDs canónicos
      const getCatId = (name: string): number => {
        const row: any = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
        return row?.id || 1;
      };

      const idRepuestos = getCatId('Repuestos y Accesorios');
      const idServicios = getCatId('Servicios de Taller');
      const idHerramientas = getCatId('Herramientas e Insumos');
      const idBicicletas = getCatId('Bicicletas');

      // 2. Reasignar productos mapeando según el nombre de su categoría anterior
      // "Repuestos y Accesorios" y "Accesorios" -> Repuestos y Accesorios
      db.prepare(`
        UPDATE products
        SET category_id = ?
        WHERE category_id IN (
          SELECT id FROM categories WHERE name IN ('Repuestos y Accesorios', 'Accesorios', 'Repuestos')
        )
      `).run(idRepuestos);

      // "Servicios y Taller" -> Servicios de Taller
      db.prepare(`
        UPDATE products
        SET category_id = ?
        WHERE category_id IN (
          SELECT id FROM categories WHERE name IN ('Servicios y Taller', 'Servicios', 'Taller')
        )
      `).run(idServicios);

      // "Lubricantes y Químicos" y "Herramientas" -> Herramientas e Insumos
      db.prepare(`
        UPDATE products
        SET category_id = ?
        WHERE category_id IN (
          SELECT id FROM categories WHERE name IN ('Lubricantes y Químicos', 'Herramientas', 'Lubricantes', 'Químicos')
        )
      `).run(idHerramientas);

      // "Bicicletas Completas" -> Bicicletas
      db.prepare(`
        UPDATE products
        SET category_id = ?
        WHERE category_id IN (
          SELECT id FROM categories WHERE name IN ('Bicicletas Completas', 'Bicicletas', 'Bicis')
        )
      `).run(idBicicletas);

      // Mapeo semántico de seguridad por nombre de producto para items huérfanos
      db.prepare(`
        UPDATE products SET category_id = ?
        WHERE category_id NOT IN (?, ?, ?, ?) OR category_id IS NULL
      `).run(idRepuestos, idRepuestos, idServicios, idHerramientas, idBicicletas);

      // 3. Eliminar todas las categorías viejas que no sean las 4 canónicas
      db.prepare(`
        DELETE FROM categories
        WHERE id NOT IN (?, ?, ?, ?)
      `).run(idRepuestos, idServicios, idHerramientas, idBicicletas);

      // 4. Asegurar descripciones y colores oficiales
      db.prepare("UPDATE categories SET name = 'Repuestos y Accesorios', description = 'Llantas, aros, tubos, catalinas, pedales, ejes, montura, pilar y accesorios', color = '#06b6d4' WHERE id = ?").run(idRepuestos);
      db.prepare("UPDATE categories SET name = 'Servicios de Taller', description = 'Mantenimientos, ajustes de cambios y frenos, centrado de aros y mano de obra', color = '#f59e0b' WHERE id = ?").run(idServicios);
      db.prepare("UPDATE categories SET name = 'Herramientas e Insumos', description = 'Herramientas de banco, lubricantes, químicos, parches y consumibles de taller', color = '#10b981' WHERE id = ?").run(idHerramientas);
      db.prepare("UPDATE categories SET name = 'Bicicletas', description = 'Bicicletas LPV (Listas Para Venta), Bicicletas MP (Materia Prima / Taller) y completas', color = '#8b5cf6' WHERE id = ?").run(idBicicletas);
    }
  },
  {
    version: 7,
    name: '007_rebuild_sale_payments_allow_credit',
    run: (db) => {
      // Reconstruir tabla sale_payments para admitir 'CREDIT' en el CHECK constraint
      db.pragma('foreign_keys = OFF');
      db.exec(`
        CREATE TABLE IF NOT EXISTS sale_payments_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'CARD', 'TRANSFER', 'OTHER', 'CREDIT')),
          amount REAL NOT NULL,
          reference_number TEXT,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        INSERT INTO sale_payments_new (id, sale_id, payment_method, amount, reference_number, created_at)
        SELECT id, sale_id, payment_method, amount, reference_number, created_at FROM sale_payments;

        DROP TABLE sale_payments;
        ALTER TABLE sale_payments_new RENAME TO sale_payments;
      `);
      db.pragma('foreign_keys = ON');
    }
  },
  {
    version: 8,
    name: '008_clean_user_pin_seed',
    run: (db) => {
      // Poner en NULL los PINs planos previos en tabla users
      db.exec(`UPDATE users SET pin_code = NULL WHERE pin_code IS NOT NULL;`);
    }
  },
  {
    version: 9,
    name: '009_personal_finance',
    run: (db) => {
      let migrationPath = path.resolve(__dirname, 'migrations', '009_personal_finance.sql');
      if (!fs.existsSync(migrationPath) && app && app.isPackaged) {
        migrationPath = path.join(process.resourcesPath, 'migrations', '009_personal_finance.sql');
      }
      if (!fs.existsSync(migrationPath)) {
        migrationPath = path.resolve(process.cwd(), 'electron', 'db', 'migrations', '009_personal_finance.sql');
      }
      if (!fs.existsSync(migrationPath)) {
        throw new Error(`[Database Error] Archivo 009_personal_finance.sql no encontrado en: ${migrationPath}`);
      }
      db.exec(fs.readFileSync(migrationPath, 'utf-8'));
    }
  }
];

export function runVersionedMigrations(db: Database.Database): void {
  // 1. Asegurar tabla de migraciones
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const appliedRows: any[] = db.prepare('SELECT version FROM schema_migrations').all();
  const appliedVersions = new Set(appliedRows.map((r) => r.version));
  const pendingMigrations = MIGRATIONS.filter((m) => !appliedVersions.has(m.version));

  if (pendingMigrations.length > 0) {
    // Si la base de datos es un archivo físico existente con tablas y datos, crear un backup sincrónico de seguridad
    try {
      if (db.name && db.name !== '' && db.name !== ':memory:' && fs.existsSync(db.name)) {
        const tablesCount: any = db.prepare("SELECT COUNT(*) as count FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != 'schema_migrations'").get();
        if (tablesCount && tablesCount.count > 0) {
          const backupDir = getBackupsDirectory();
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const backupPath = path.join(backupDir, `pre_migration_backup_${timestamp}.db`);
          fs.copyFileSync(db.name, backupPath);
          console.log(`[Migrations] Backup de seguridad previo a migración creado en: ${backupPath}`);
        }
      }
    } catch (e) {
      console.warn('[Migrations] No se pudo crear backup de pre-migración:', e);
    }
  }

  for (const mig of MIGRATIONS) {
    if (!appliedVersions.has(mig.version)) {
      console.log(`[Migrations] Ejecutando migración v${mig.version}: ${mig.name}`);
      try {
        db.transaction(() => {
          mig.run(db);
          db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(mig.version, mig.name);
        })();
      } catch (err: any) {
        console.error(`[Migrations] ERROR FATAL en migración v${mig.version} (${mig.name}):`, err);
        if (dialog) {
          dialog.showErrorBox(
            'Error en Base de Datos',
            `Falló la migración v${mig.version} (${mig.name}):\n\n${err.message}\n\nLa aplicación no continuará para evitar corrupción de datos.`
          );
        }
        throw new Error(`Migration v${mig.version} failed: ${err.message}`);
      }
    }
  }
}
