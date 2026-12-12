-- ========================================================
-- SCHEMA INICIAL PARA RAINERBIKE'S TALLER Y PUNTO DE VENTA
-- LOCALIZACIÓN ECUADOR (USD $, NOTA DE VENTA SIN RUC, IVA 0%)
-- ========================================================

PRAGMA foreign_keys = ON;

-- 1. USUARIOS (Preparado para multiusuario/roles/PIN)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK(role IN ('admin', 'cashier', 'mechanic')),
    pin_code TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. CATEGORÍAS
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    color TEXT DEFAULT '#06b6d4',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. PRODUCTOS Y SERVICIOS
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    sku TEXT UNIQUE,
    name TEXT NOT NULL,
    brand TEXT,
    model TEXT,
    cost_price REAL NOT NULL DEFAULT 0.0 CHECK(cost_price >= 0),
    sale_price REAL NOT NULL DEFAULT 0.0 CHECK(sale_price >= 0),
    current_stock REAL NOT NULL DEFAULT 0.0,
    min_stock REAL NOT NULL DEFAULT 2.0,
    unit_type TEXT NOT NULL DEFAULT 'unit' CHECK(unit_type IN ('unit', 'service', 'meter', 'liter')),
    image_path TEXT,
    is_service INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. HISTORIAL DE PRECIOS Y COSTOS (Auditoría)
CREATE TABLE IF NOT EXISTS price_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    old_cost REAL NOT NULL,
    new_cost REAL NOT NULL,
    old_price REAL NOT NULL,
    new_price REAL NOT NULL,
    reason TEXT,
    user_id INTEGER REFERENCES users(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. KARDEX / MOVIMIENTOS DE INVENTARIO
CREATE TABLE IF NOT EXISTS inventory_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK(movement_type IN ('SALE', 'PURCHASE', 'WORK_ORDER', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'INITIAL')),
    quantity REAL NOT NULL,
    previous_stock REAL NOT NULL,
    resulting_stock REAL NOT NULL,
    reference_id INTEGER,
    user_id INTEGER REFERENCES users(id),
    notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. CLIENTES Y SUS BICICLETAS
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    document_id TEXT, -- RUC/Cédula Opcional
    address TEXT,
    notes TEXT,
    loyalty_points INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_bikes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    brand TEXT NOT NULL,
    model TEXT,
    color TEXT,
    serial_number TEXT,
    wheel_size TEXT,
    transmission TEXT,
    image_path TEXT,
    notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. PUNTOS Y FIDELIZACIÓN
CREATE TABLE IF NOT EXISTS loyalty_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    points_change INTEGER NOT NULL,
    sale_id INTEGER REFERENCES sales(id),
    description TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. TURNOS DE CAJA (Apertura y Cierre)
CREATE TABLE IF NOT EXISTS cash_shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at DATETIME,
    initial_cash REAL NOT NULL DEFAULT 0.0,
    expected_cash REAL DEFAULT 0.0,
    actual_cash REAL DEFAULT 0.0,
    cash_difference REAL DEFAULT 0.0,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'CLOSED')),
    notes TEXT
);

-- 9. ÓRDENES DE SERVICIO / REPARACIONES
CREATE TABLE IF NOT EXISTS work_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    bike_id INTEGER NOT NULL REFERENCES customer_bikes(id),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED')),
    diagnosis TEXT NOT NULL,
    work_performed TEXT,
    reception_condition TEXT,
    photos TEXT,
    labor_cost REAL NOT NULL DEFAULT 0.0,
    parts_cost REAL NOT NULL DEFAULT 0.0,
    total_cost REAL NOT NULL DEFAULT 0.0,
    advance_payment REAL NOT NULL DEFAULT 0.0,
    advance_payment_method TEXT,
    advance_shift_id INTEGER,
    stock_deducted INTEGER NOT NULL DEFAULT 0,
    started_at DATETIME,
    recommended_maintenance_date DATE,
    promised_at DATETIME,
    delivered_at DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS work_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    work_order_id INTEGER NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity REAL NOT NULL DEFAULT 1.0,
    unit_price REAL NOT NULL,
    subtotal REAL NOT NULL
);

-- 10. VENTAS Y NOTAS DE VENTA
CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_number TEXT UNIQUE NOT NULL,
    tipo_documento TEXT NOT NULL DEFAULT 'NOTA_VENTA',
    cash_shift_id INTEGER REFERENCES cash_shifts(id),
    customer_id INTEGER REFERENCES customers(id),
    work_order_id INTEGER REFERENCES work_orders(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    subtotal REAL NOT NULL DEFAULT 0.0,
    discount_amount REAL NOT NULL DEFAULT 0.0,
    tax_rate REAL NOT NULL DEFAULT 0.0,
    tax_amount REAL NOT NULL DEFAULT 0.0,
    total REAL NOT NULL DEFAULT 0.0,
    change_amount REAL DEFAULT 0.0,
    status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED', 'CANCELLED')),
    cancellation_reason TEXT,
    cancelled_at DATETIME,
    notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1.0,
    unit_cost REAL NOT NULL DEFAULT 0.0,
    unit_price REAL NOT NULL DEFAULT 0.0,
    price_override REAL,
    discount REAL NOT NULL DEFAULT 0.0,
    subtotal REAL NOT NULL DEFAULT 0.0,
    is_service INTEGER NOT NULL DEFAULT 0
);

-- 11. MÉTODOS DE PAGO POR VENTA
CREATE TABLE IF NOT EXISTS sale_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    payment_method TEXT NOT NULL CHECK(payment_method IN ('CASH', 'CARD', 'TRANSFER', 'OTHER', 'CREDIT')),
    amount REAL NOT NULL CHECK(amount > 0),
    reference_number TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 12. GASTOS Y EGRESOS
CREATE TABLE IF NOT EXISTS expense_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cash_shift_id INTEGER REFERENCES cash_shifts(id),
    expense_category_id INTEGER REFERENCES expense_categories(id),
    amount REAL NOT NULL CHECK(amount > 0),
    description TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'CASH',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 13. PROVEEDORES Y COMPRAS
CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact_name TEXT,
    phone TEXT,
    email TEXT,
    ruc_nit TEXT, -- Opcional
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER REFERENCES suppliers(id),
    invoice_number TEXT,
    total REAL NOT NULL,
    notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS purchase_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity REAL NOT NULL,
    unit_cost REAL NOT NULL,
    subtotal REAL NOT NULL
);

-- 14. CONFIGURACIÓN DEL NEGOCIO Y BACKUPS
CREATE TABLE IF NOT EXISTS business_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS database_backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    backup_type TEXT NOT NULL DEFAULT 'MANUAL' CHECK(backup_type IN ('MANUAL', 'AUTOMATIC', 'CLOUD_HOOK')),
    status TEXT NOT NULL DEFAULT 'SUCCESS',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ========================================================
-- SEMILLAS POR DEFECTO (Ecuador: USD $, IVA 0%, Sin RUC inicial)
-- ========================================================

-- Usuarios iniciales
INSERT OR IGNORE INTO users (id, username, full_name, role, pin_code) 
VALUES 
(1, 'admin', 'Rainer (Propietario)', 'admin', NULL),
(2, 'mecanico1', 'Técnico de Taller', 'mechanic', NULL);

-- Categorías iniciales para taller y tienda
INSERT OR IGNORE INTO categories (id, name, description, color) VALUES
(1, 'Repuestos', 'Cadenas, piñones, pastillas, cables, cámaras', '#06b6d4'),
(2, 'Accesorios', 'Luces, timbres, cascos, candados, portabotellas', '#10b981'),
(3, 'Servicios y Taller', 'Mantenimientos, ajustes, centrado, mano de obra', '#f59e0b'),
(4, 'Lubricantes y Químicos', 'Grasas, aceites de cadena, desengrasantes', '#8b5cf6'),
(5, 'Herramientas', 'Llaves Allen, tronchacadenas, extractores', '#ec4899'),
(6, 'Bicicletas Completas', 'MTB, Ruta, Urbanas, Gravel', '#3b82f6');

-- Categorías de gastos comunes
INSERT OR IGNORE INTO expense_categories (id, name) VALUES
(1, 'Alquiler del Local'),
(2, 'Servicios Básicos (Luz, Agua, Internet)'),
(3, 'Sueldos y Adelantos'),
(4, 'Herramientas e Insumos de Taller'),
(5, 'Publicidad y Marketing'),
(6, 'Otros Gastos Generales');

-- Configuraciones de negocio por defecto (Ecuador)
INSERT OR IGNORE INTO business_settings (key, value) VALUES
('business_name', 'RainerBike''s Taller de Bicicletas'),
('business_slogan', 'Mantenimiento profesional, repuestos y accesorios'),
('document_id', ''), -- Opcional, sin RUC inicial
('phone', '099 123 4567'),
('email', 'contacto@rainerbikes.ec'),
('address', 'Calle Principal y Los Pinos, Ecuador'),
('currency_symbol', '$'),
('currency_code', 'USD'),
('tax_name', 'IVA'),
('tax_rate', '0.0'), -- IVA 0% por defecto (sin RUC)
('receipt_type', 'NOTA_VENTA'), -- Nota de Venta interna por defecto
('app_theme', 'slate_cyan'),
('onboarding_completed', 'true'),
('loyalty_amount_per_point', '10.0'),
('loyalty_point_discount_value', '0.50'),
('auto_backup_enabled', 'true'),
('backup_folder_path', '');

-- Productos y Servicios Iniciales con precios reales de taller de barrio (Ecuador USD)
INSERT OR IGNORE INTO products (id, category_id, sku, name, brand, model, cost_price, sale_price, current_stock, min_stock, unit_type, is_service) VALUES
(1, 3, 'SRV-PAR-001', 'Parchada de Tubo / Llanta', 'Mano de Obra', 'Taller', 0.00, 1.00, 999, 0, 'service', 1),
(2, 3, 'SRV-MAN-002', 'Mantenimiento Básico (Lavado, Engrase y Ajuste)', 'Mano de Obra', 'Taller', 0.00, 8.00, 999, 0, 'service', 1),
(3, 3, 'SRV-MNC-003', 'Mantenimiento General Completo', 'Mano de Obra', 'Taller', 0.00, 15.00, 999, 0, 'service', 1),
(4, 3, 'SRV-CAL-004', 'Calibración / Ajuste de Frenos y Cambios', 'Mano de Obra', 'Taller', 0.00, 2.50, 999, 0, 'service', 1),
(5, 3, 'SRV-CEN-005', 'Centrado de Rin / Rueda', 'Mano de Obra', 'Taller', 0.00, 3.00, 999, 0, 'service', 1),
(6, 1, 'REP-TUB-006', 'Tubo / Cámara Rin 26 x 1.95 Válvula Americana', 'Kenda', 'Rin 26', 1.80, 3.50, 10, 3, 'unit', 0),
(7, 1, 'REP-TUB-007', 'Tubo / Cámara Rin 29 x 2.10 Válvula Americana', 'Kenda', 'Rin 29', 2.20, 4.00, 8, 3, 'unit', 0),
(8, 1, 'REP-PAR-008', 'Parche Individual para Tubo', 'Red Sun', 'Estándar', 0.10, 0.35, 50, 10, 'unit', 0),
(9, 1, 'REP-ZAP-009', 'Zapatas de Freno V-Brake (Par)', 'Genérico', 'V-Brake', 0.80, 2.00, 12, 4, 'unit', 0),
(10, 1, 'REP-PAS-010', 'Pastillas de Freno Mecánico / Hidráulico', 'Shimano', 'B01S/B05S', 1.50, 3.50, 8, 3, 'unit', 0),
(11, 1, 'REP-CAB-011', 'Cable de Freno o Cambio con Funda', 'Genérico', 'Inox', 0.60, 1.50, 20, 5, 'unit', 0),
(12, 4, 'LUB-ACE-012', 'Aceite Lubricante para Cadena 60ml', 'LimpiaBici', '60ml', 0.90, 2.00, 10, 3, 'unit', 0),
(13, 1, 'REP-CAD-013', 'Cadena 6 / 7 / 8 Velocidades', 'KMC', 'Z51', 3.00, 6.00, 6, 2, 'unit', 0),
(14, 1, 'REP-EJE-014', 'Eje de Centro Sellado con Rodamientos', 'Neco', 'Sellado', 2.50, 5.00, 4, 2, 'unit', 0),
(15, 2, 'ACC-PED-015', 'Pedales de Resina / Plástico Reforzado', 'Feimin', 'MTB', 2.00, 4.50, 6, 2, 'unit', 0),
(16, 2, 'ACC-PUN-016', 'Puños / Manillares de Goma', 'Genérico', 'Goma', 1.00, 2.50, 8, 3, 'unit', 0);

-- Clientes Iniciales de Ejemplo
INSERT OR IGNORE INTO customers (id, full_name, phone, email, document_id, address, notes, loyalty_points) VALUES
(1, 'Carlos Mendoza Rivera', '0998112233', 'carlos.mendoza@email.ec', '', 'Urb. Los Ceibos Mz 4', 'Cliente frecuente de MTB los fines de semana', 45),
(2, 'Ana Lucía Morales', '0981445566', 'ana.morales@gmail.com', '', 'Calle 10 de Agosto 118', 'Usa la bicicleta para ir al trabajo diario', 20),
(3, 'Club Ciclista del Valle', '0994889900', 'vallecycling@club.ec', '', 'Av. Interoceánica Km 12', 'Grupo ciclista de ruta y gravel', 120);

-- Bicicletas de Clientes
INSERT OR IGNORE INTO customer_bikes (id, customer_id, brand, model, color, serial_number, wheel_size, transmission) VALUES
(1, 1, 'Trek', 'Marlin 7 Gen 2', 'Azul Marino / Naranja', 'WTU2910481P', '29"', 'Shimano Deore 1x10'),
(2, 1, 'Specialized', 'Chisel Comp', 'Gris Grafito', 'WSBC6048190X', '29"', 'SRAM SX Eagle 1x12'),
(3, 2, 'Giant', 'Escape 3 Disc', 'Negro Mate', 'GA81920391M', '700c', 'Shimano Tourney 3x7');
