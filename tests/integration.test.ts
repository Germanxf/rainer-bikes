import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { runVersionedMigrations, setDb } from '../electron/db/connection';
import { PosService } from '../electron/services/PosService';
import { WorkOrderService } from '../electron/services/WorkOrderService';
import { CashShiftService } from '../electron/services/CashShiftService';
import { LockService } from '../electron/services/LockService';

describe("SUITE DE INTEGRACION COMPLETA - RAINER BIKE'S", () => {
  let testDb: Database.Database;

  beforeEach(() => {
    testDb = new Database(':memory:');
    testDb.pragma('foreign_keys = ON');

    // Inyectar conexión activa para todos los servicios
    setDb(testDb);

    // Ejecutar todas las migraciones sobre la base en memoria
    runVersionedMigrations(testDb);
  });

  afterEach(() => {
    try {
      setDb(null);
      testDb.close();
    } catch {}
  });

  describe('1. Migración 6: Reasignación de Categorías sobre Backup Real', () => {
    it('debe mapear correctamente los productos del backup a las 4 categorías canónicas', () => {
      const backupPath = path.resolve(process.cwd(), 'backups', 'rainerbikes_backup_2026-10-02T04-24-03-518Z.db');
      expect(fs.existsSync(backupPath)).toBe(true);

      const backupCopyPath = path.resolve(process.cwd(), 'data', 'test_backup_mig6.db');
      fs.mkdirSync(path.dirname(backupCopyPath), { recursive: true });
      if (fs.existsSync(backupCopyPath)) fs.unlinkSync(backupCopyPath);
      fs.copyFileSync(backupPath, backupCopyPath);

      const migDb = new Database(backupCopyPath);
      migDb.pragma('foreign_keys = ON');

      // Aplicar migraciones sobre el backup real
      runVersionedMigrations(migDb);

      // 1. Verificar que existan exactamente 4 categorías
      const categories: any[] = migDb.prepare('SELECT id, name FROM categories ORDER BY id ASC').all();
      expect(categories.length).toBe(4);
      const catNames = categories.map(c => c.name);
      expect(catNames).toContain('Repuestos y Accesorios');
      expect(catNames).toContain('Servicios de Taller');
      expect(catNames).toContain('Herramientas e Insumos');
      expect(catNames).toContain('Bicicletas');

      const idServicios = categories.find(c => c.name === 'Servicios de Taller').id;
      const idHerramientas = categories.find(c => c.name === 'Herramientas e Insumos').id;
      const idRepuestos = categories.find(c => c.name === 'Repuestos y Accesorios').id;

      // 2. Verificar que "Mantenimiento General" quede en Servicios de Taller
      const prodMantenimiento: any = migDb.prepare("SELECT * FROM products WHERE name LIKE '%Mantenimiento General%'").get();
      expect(prodMantenimiento).toBeDefined();
      expect(prodMantenimiento.category_id).toBe(idServicios);

      // 3. Verificar que "Aceite Lubricante" quede en Herramientas e Insumos
      const prodAceite: any = migDb.prepare("SELECT * FROM products WHERE name LIKE '%Aceite Lubricante%'").get();
      expect(prodAceite).toBeDefined();
      expect(prodAceite.category_id).toBe(idHerramientas);

      // 4. Verificar que "Pedales" quede en Repuestos y Accesorios
      const prodPedales: any = migDb.prepare("SELECT * FROM products WHERE name LIKE '%Pedales%'").get();
      expect(prodPedales).toBeDefined();
      expect(prodPedales.category_id).toBe(idRepuestos);

      migDb.close();
      if (fs.existsSync(backupCopyPath)) fs.unlinkSync(backupCopyPath);
    });
  });

  describe('2. POS: Reglas de Venta, Stock, Pago y Crédito (Fiado)', () => {
    it('debe rechazar venta con stock insuficiente', () => {
      const prod: any = testDb.prepare("SELECT id, current_stock FROM products WHERE is_service = 0 AND current_stock > 0 LIMIT 1").get();
      expect(prod).toBeDefined();

      const excessiveQty = prod.current_stock + 10;

      expect(() => {
        PosService.processSale({
          items: [{ product_id: prod.id, quantity: excessiveQty }],
          payments: [{ payment_method: 'CASH', amount: 1000 }]
        });
      }).toThrow(/Stock insuficiente/);
    });

    it('debe rechazar venta con pago incompleto', () => {
      const prod: any = testDb.prepare("SELECT id, sale_price FROM products WHERE sale_price > 5 LIMIT 1").get();
      expect(prod).toBeDefined();

      expect(() => {
        PosService.processSale({
          items: [{ product_id: prod.id, quantity: 1, price_override: 10.0 }],
          payments: [{ payment_method: 'CASH', amount: 5.0 }] // Pago menor al total
        });
      }).toThrow(/Pago incompleto/);
    });

    it('debe procesar venta a Crédito (Fiado) y registrar la deuda en customer_debts', () => {
      const cust: any = testDb.prepare("SELECT id, full_name FROM customers LIMIT 1").get();
      const prod: any = testDb.prepare("SELECT id, sale_price FROM products WHERE is_service = 0 AND sale_price > 0 LIMIT 1").get();

      const result = PosService.processSale({
        customer_id: cust.id,
        customer_name: cust.full_name,
        items: [{ product_id: prod.id, quantity: 1, price_override: prod.sale_price }],
        payments: [{ payment_method: 'CREDIT', amount: prod.sale_price }]
      });

      expect(result.success).toBe(true);

      const debt: any = testDb.prepare("SELECT * FROM customer_debts WHERE sale_id = ?").get(result.saleId);
      expect(debt).toBeDefined();
      expect(debt.customer_id).toBe(cust.id);
      expect(debt.total_amount).toBe(prod.sale_price);
      expect(debt.balance).toBe(prod.sale_price);
      expect(debt.status).toBe('PENDING');
    });
  });

  describe('3. Órdenes de Trabajo, Descuento Único de Stock y Anulación de Venta', () => {
    it('debe gestionar el ciclo de vida de la orden, descontar anticipo en POS y evitar doble descuento', () => {
      const cust: any = testDb.prepare("SELECT id FROM customers LIMIT 1").get();
      const bike: any = testDb.prepare("SELECT id FROM customer_bikes WHERE customer_id = ? LIMIT 1").get(cust.id);
      const part: any = testDb.prepare("SELECT id, current_stock, sale_price FROM products WHERE is_service = 0 AND current_stock >= 5 LIMIT 1").get();

      const initialStock = part.current_stock;

      // 1. Crear Orden PENDING con anticipo de $5.00 y 2 repuestos
      const order = WorkOrderService.createOrder({
        customer_id: cust.id,
        bike_id: bike.id,
        diagnosis: 'Centrado y cambio de repuesto',
        labor_cost: 15.0,
        advance_payment: 5.0,
        items: [{ product_id: part.id, quantity: 2, price_override: part.sale_price }]
      });

      expect(order.status).toBe('PENDING');
      // En PENDING aún no se descuenta el stock
      const stockAfterPending = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(part.id) as any;
      expect(stockAfterPending.current_stock).toBe(initialStock);

      // 2. Iniciar Trabajo (IN_PROGRESS) -> Descuenta stock
      WorkOrderService.updateOrderStatus(order.id, 'IN_PROGRESS');
      const stockAfterProgress = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(part.id) as any;
      expect(stockAfterProgress.current_stock).toBe(initialStock - 2);

      // 3. Pasar a READY
      WorkOrderService.updateOrderStatus(order.id, 'READY');

      // 4. Cobrar en POS incluyendo un ítem extra (ej. 1 producto adicional)
      const extraPart: any = testDb.prepare("SELECT id, current_stock, sale_price FROM products WHERE id != ? AND is_service = 0 AND current_stock >= 5 LIMIT 1").get(part.id);
      const initialExtraStock = extraPart.current_stock;

      // Total esperado: Mano obra ($15) + 2x Repuesto ($2 * sale_price) + 1x Extra ($1 * sale_price) - Anticipo ($5)
      const expectedSubtotal = 15.0 + (2 * part.sale_price) + extraPart.sale_price;
      const expectedFinalTotal = expectedSubtotal - 5.0;

      const saleResult = PosService.processSale({
        customer_id: cust.id,
        work_order_id: order.id,
        items: [
          { product_id: 999900 + order.id, unit_price: 15.0, price_override: 15.0, quantity: 1, is_service: 1 },
          { product_id: part.id, unit_price: part.sale_price, price_override: part.sale_price, quantity: 2, is_service: 0 },
          { product_id: extraPart.id, unit_price: extraPart.sale_price, price_override: extraPart.sale_price, quantity: 1, is_service: 0 }
        ],
        payments: [{ payment_method: 'CASH', amount: expectedFinalTotal }]
      });

      expect(saleResult.total).toBe(expectedFinalTotal);

      // El stock del repuesto de la orden NO debe haberse descontado dos veces
      const stockAfterSale = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(part.id) as any;
      expect(stockAfterSale.current_stock).toBe(initialStock - 2);

      // El stock del ítem extra SÍ debe haberse descontado
      const extraStockAfterSale = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(extraPart.id) as any;
      expect(extraStockAfterSale.current_stock).toBe(initialExtraStock - 1);

      // La orden pasa a DELIVERED
      const orderDelivered = WorkOrderService.getOrderById(order.id);
      expect(orderDelivered.status).toBe('DELIVERED');

      // 5. Anular la venta
      PosService.cancelSale(saleResult.saleId, 'Cliente canceló el cobro');

      // La orden debe volver a READY
      const orderAfterCancel = WorkOrderService.getOrderById(order.id);
      expect(orderAfterCancel.status).toBe('READY');

      // El repuesto de la orden NO se infla (sigue en initialStock - 2 porque la orden sigue en READY en taller)
      const stockAfterCancel = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(part.id) as any;
      expect(stockAfterCancel.current_stock).toBe(initialStock - 2);

      // El ítem extra SÍ se devuelve a su stock inicial
      const extraStockAfterCancel = testDb.prepare("SELECT current_stock FROM products WHERE id = ?").get(extraPart.id) as any;
      expect(extraStockAfterCancel.current_stock).toBe(initialExtraStock);
    });
  });

  describe('4. Caja y Arqueo: Anticipos, Abonos y Fiados', () => {
    it('debe calcular el efectivo esperado sumando ventas en efectivo, anticipos y abonos sin incluir fiados', () => {
      // Abrir caja con $50 iniciales
      const shift = CashShiftService.openShift(50.0, 1, 'Turno de prueba');
      expect(shift).toBeDefined();

      const cust: any = testDb.prepare("SELECT id FROM customers LIMIT 1").get();
      const bike: any = testDb.prepare("SELECT id FROM customer_bikes WHERE customer_id = ? LIMIT 1").get(cust.id);

      // 1. Anticipo en efectivo de $20 en orden de taller
      WorkOrderService.createOrder({
        customer_id: cust.id,
        bike_id: bike.id,
        diagnosis: 'Mantenimiento preventivo',
        labor_cost: 30.0,
        advance_payment: 20.0,
        advance_payment_method: 'CASH',
        items: []
      });

      // 2. Venta en Efectivo de $15.00
      const prod1: any = testDb.prepare("SELECT id, sale_price FROM products WHERE sale_price > 0 LIMIT 1").get();
      PosService.processSale({
        items: [{ product_id: prod1.id, unit_price: 15.0, price_override: 15.0, quantity: 1 }],
        payments: [{ payment_method: 'CASH', amount: 15.0 }]
      });

      // 3. Venta a Crédito (Fiado) de $40.00 (NO debe sumar al efectivo de caja)
      PosService.processSale({
        customer_id: cust.id,
        items: [{ product_id: prod1.id, unit_price: 40.0, price_override: 40.0, quantity: 1 }],
        payments: [{ payment_method: 'CREDIT', amount: 40.0 }]
      });

      // 4. Abono de Deuda en Efectivo de $10.00
      testDb.prepare(`
        INSERT INTO debt_payments (debt_id, cash_shift_id, amount, payment_method, user_id)
        VALUES (1, ?, 10.0, 'CASH', 1)
      `).run(shift.id);

      // 5. Gasto en Efectivo de $5.00
      testDb.prepare(`
        INSERT INTO expenses (cash_shift_id, expense_category_id, amount, payment_method, description)
        VALUES (?, 1, 5.0, 'CASH', 'Compra de franelas')
      `).run(shift.id);

      // Efectivo esperado: 50 (inicial) + 20 (anticipo) + 15 (venta cash) + 10 (abono deuda) - 5 (gasto) = $90.00
      const currentShiftData = CashShiftService.getCurrentShift();
      expect(currentShiftData?.summary.initial_cash).toBe(50.0);
      expect(currentShiftData?.summary.cash_sales).toBe(15.0);
      expect(currentShiftData?.summary.cash_advances).toBe(20.0);
      expect(currentShiftData?.summary.cash_debt_payments).toBe(10.0);
      expect(currentShiftData?.summary.cash_expenses).toBe(5.0);
      expect(currentShiftData?.summary.expected_cash).toBe(90.0);
    });
  });

  describe('5. Seguridad y Bloqueo con PIN (LockService)', () => {
    it('debe rechazar setupInitialPin si ya existe un PIN configurado', () => {
      const setup = LockService.setupInitialPin('4829');
      expect(setup.success).toBe(true);
      expect(setup.recoveryCode.length).toBe(12);

      // Intentar configurar nuevamente debe fallar
      expect(() => {
        LockService.setupInitialPin('9999');
      }).toThrow(/Ya existe un PIN configurado/);
    });

    it('debe persistir el bloqueo tras 5 intentos fallidos al reiniciar o instanciar de nuevo', () => {
      LockService.setupInitialPin('5555');

      // 4 intentos fallidos
      for (let i = 1; i <= 4; i++) {
        expect(() => LockService.verifyPin('0000')).toThrow(/PIN incorrecto/);
      }

      // 5to intento fallido -> Bloqueo temporal por 30s
      expect(() => LockService.verifyPin('0000')).toThrow(/Bloqueo temporal/);

      // Verificar que el estado refleje el bloqueo persistido en base de datos
      const status1 = LockService.getStatus();
      expect(status1.isTemporarilyBlocked).toBe(true);
      expect(status1.failedAttempts).toBe(5);

      // Simular intento subsiguiente: verifyPin sigue rechazando por tiempo de espera persistido
      expect(() => LockService.verifyPin('5555')).toThrow(/Demasiados intentos fallidos/);
    });

    it('debe recuperar acceso con código de 12 caracteres y generar un nuevo código', () => {
      const { recoveryCode } = LockService.setupInitialPin('1234');
      expect(recoveryCode.length).toBe(12);

      // Recuperar con el código válido y establecer nuevo PIN '9876'
      const recoveryResult = LockService.recoverWithCode(recoveryCode, '9876');
      expect(recoveryResult.success).toBe(true);
      expect(recoveryResult.newRecoveryCode.length).toBe(12);
      expect(recoveryResult.newRecoveryCode).not.toBe(recoveryCode);

      // El nuevo PIN debe funcionar
      const verifyNew = LockService.verifyPin('9876');
      expect(verifyNew.success).toBe(true);
    });
  });
});
