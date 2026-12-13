import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { runVersionedMigrations, setDb } from '../electron/db/connection';
import { PosService } from '../electron/services/PosService';
import { WorkOrderService } from '../electron/services/WorkOrderService';
import { CashShiftService } from '../electron/services/CashShiftService';
import { LockService } from '../electron/services/LockService';
import { DebtService } from '../electron/services/DebtService';
import { PurchasesService } from '../electron/services/PurchasesService';
import { PersonalFinanceService } from '../electron/services/PersonalFinanceService';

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

  describe('6. Cuentas por Cobrar: abonos parciales, saldo y transición de estado', () => {
    it('debe registrar abono parcial (PENDING -> PARTIAL -> PAID) validando el saldo y el historial', () => {
      const cust: any = testDb.prepare('SELECT id, full_name FROM customers LIMIT 1').get();
      const prod: any = testDb.prepare('SELECT id FROM products WHERE is_service = 0 AND current_stock >= 1 LIMIT 1').get();

      const sale = PosService.processSale({
        customer_id: cust.id,
        customer_name: cust.full_name,
        items: [{ product_id: prod.id, quantity: 1, price_override: 100 }],
        payments: [{ payment_method: 'CREDIT', amount: 100 }]
      });

      const debt: any = testDb.prepare('SELECT * FROM customer_debts WHERE sale_id = ?').get(sale.saleId);
      expect(debt.status).toBe('PENDING');
      expect(debt.balance).toBe(100);

      // Abono parcial: 30 de 100
      const partial = DebtService.payDebt(debt.id, 30, 'CASH', '', 1, 'Abono parcial');
      expect(partial.paidAmount).toBe(30);
      expect(partial.remainingBalance).toBe(70);
      expect(partial.status).toBe('PARTIAL');

      const afterPartial: any = testDb.prepare('SELECT status, balance FROM customer_debts WHERE id = ?').get(debt.id);
      expect(afterPartial.status).toBe('PARTIAL');
      expect(afterPartial.balance).toBe(70);

      const history: any[] = testDb.prepare('SELECT * FROM debt_payments WHERE debt_id = ?').all(debt.id);
      expect(history.length).toBe(1);
      expect(history[0].amount).toBe(30);
      expect(history[0].user_id).toBe(1);

      // El listado expone remaining_balance/inicial y normaliza el filtro legado
      const listed: any[] = DebtService.getDebts(undefined, 'PARTIALLY_PAID');
      const listedDebt = listed.find((d) => d.id === debt.id);
      expect(listedDebt).toBeDefined();
      expect(listedDebt.remaining_balance).toBe(70);
      expect(listedDebt.initial_amount).toBe(100);

      // Sobreabono rechazado
      expect(() => DebtService.payDebt(debt.id, 1000, 'CASH')).toThrow(/no puede superar el saldo pendiente/);

      // Abono final: salda la deuda
      const settled = DebtService.payDebt(debt.id, 70, 'CASH');
      expect(settled.remainingBalance).toBe(0);
      expect(settled.status).toBe('PAID');

      const afterSettled: any = testDb.prepare('SELECT status, balance FROM customer_debts WHERE id = ?').get(debt.id);
      expect(afterSettled.status).toBe('PAID');
      expect(afterSettled.balance).toBe(0);

      // No se permite abonar una deuda ya saldada
      expect(() => DebtService.payDebt(debt.id, 1, 'CASH')).toThrow(/totalmente saldada/);
    });

    it('debe rechazar crédito superior al saldo a financiar y registrar solo el saldo real', () => {
      const cust: any = testDb.prepare('SELECT id FROM customers LIMIT 1').get();
      const prod: any = testDb.prepare('SELECT id, current_stock FROM products WHERE is_service = 0 AND current_stock >= 2 LIMIT 1').get();

      // Caso válido: total 100, efectivo 40 + crédito 60 -> deuda 60
      const sale = PosService.processSale({
        customer_id: cust.id,
        items: [{ product_id: prod.id, quantity: 1, price_override: 100 }],
        payments: [
          { payment_method: 'CASH', amount: 40 },
          { payment_method: 'CREDIT', amount: 60 }
        ]
      });
      const debt: any = testDb.prepare('SELECT * FROM customer_debts WHERE sale_id = ?').get(sale.saleId);
      expect(debt.total_amount).toBe(60);
      expect(debt.balance).toBe(60);

      // Caso inválido: crédito excede lo que realmente se financia (60 + 60 > 100)
      expect(() => PosService.processSale({
        customer_id: cust.id,
        items: [{ product_id: prod.id, quantity: 1, price_override: 100 }],
        payments: [
          { payment_method: 'CASH', amount: 60 },
          { payment_method: 'CREDIT', amount: 60 }
        ]
      })).toThrow(/excede el saldo a financiar/);
    });
  });

  describe('7. Compras: redondeo monetario y validación de producto', () => {
    it('debe redondear totales a 2 decimales y actualizar stock y costo ponderado', () => {
      const prod: any = testDb.prepare('SELECT id, current_stock, cost_price FROM products WHERE is_service = 0 AND current_stock > 0 LIMIT 1').get();
      const prevStock = Number(prod.current_stock);
      const prevCost = Number(prod.cost_price);

      const result = PurchasesService.registerPurchase({
        invoice_number: 'TEST-REDONDEO',
        items: [{ product_id: prod.id, quantity: 3, unit_cost: 0.1, subtotal: 0.30000000000000004 }]
      });

      // 0.1 * 3 = 0.30000000000000004 -> debe persistirse como 0.30
      expect(result.total).toBe(0.3);
      const purchase: any = testDb.prepare('SELECT total FROM purchases WHERE id = ?').get(result.purchaseId);
      expect(purchase.total).toBe(0.3);
      const item: any = testDb.prepare('SELECT subtotal FROM purchase_items WHERE purchase_id = ?').get(result.purchaseId);
      expect(item.subtotal).toBe(0.3);

      const after: any = testDb.prepare('SELECT current_stock, cost_price FROM products WHERE id = ?').get(prod.id);
      expect(after.current_stock).toBe(prevStock + 3);
      const weighted = Math.round((((prevStock * prevCost) + (3 * 0.1)) / (prevStock + 3) + Number.EPSILON) * 100) / 100;
      expect(after.cost_price).toBe(weighted);
    });

    it('debe rechazar productos inexistentes o cantidades inválidas sin dejar escrituras parciales', () => {
      const purchasesBefore: any = testDb.prepare('SELECT COUNT(*) as count FROM purchases').get();

      expect(() => PurchasesService.registerPurchase({
        invoice_number: 'TEST-INVALIDO',
        items: [{ product_id: 999999, quantity: 1, unit_cost: 1, subtotal: 1 }]
      })).toThrow(/no existe/);

      const realProd: any = testDb.prepare('SELECT id FROM products WHERE is_service = 0 LIMIT 1').get();
      expect(() => PurchasesService.registerPurchase({
        invoice_number: 'TEST-CANTIDAD',
        items: [{ product_id: realProd.id, quantity: 0, unit_cost: 1, subtotal: 0 }]
      })).toThrow(/mayor a 0/);

      const purchasesAfter: any = testDb.prepare('SELECT COUNT(*) as count FROM purchases').get();
      const itemsAfter: any = testDb.prepare('SELECT COUNT(*) as count FROM purchase_items').get();
      expect(purchasesAfter.count).toBe(purchasesBefore.count);
      expect(itemsAfter.count).toBe(0);
    });
  });

  describe('8. Taller y cobros: anticipo y crédito', () => {
    it('debe exigir cliente al cobrar una orden a crédito y registrar la deuda por el saldo real', () => {
      const cust: any = testDb.prepare('SELECT id, full_name FROM customers LIMIT 1').get();
      const bike: any = testDb.prepare('SELECT id FROM customer_bikes WHERE customer_id = ? LIMIT 1').get(cust.id);

      const order = WorkOrderService.createOrder({
        customer_id: cust.id,
        bike_id: bike.id,
        diagnosis: 'Cambio de cadena',
        labor_cost: 100,
        advance_payment: 20,
        items: []
      });

      const items = [{
        product_id: 999900 + order.id,
        description: 'Mano de obra',
        quantity: 1,
        unit_price: 100,
        price_override: 100,
        is_service: 1
      }];

      // Sin cliente en el payload -> rechazo
      expect(() => PosService.processSale({
        work_order_id: order.id,
        items,
        payments: [{ payment_method: 'CREDIT', amount: 80 }]
      })).toThrow(/obligatorio seleccionar un cliente/);

      // Con cliente -> deuda por 100 - 20 de anticipo
      const sale = PosService.processSale({
        customer_id: cust.id,
        work_order_id: order.id,
        items,
        payments: [{ payment_method: 'CREDIT', amount: 80 }]
      });

      expect(sale.total).toBe(80);
      const debt: any = testDb.prepare('SELECT * FROM customer_debts WHERE sale_id = ?').get(sale.saleId);
      expect(debt).toBeDefined();
      expect(debt.customer_id).toBe(cust.id);
      expect(debt.total_amount).toBe(80);
      expect(debt.balance).toBe(80);
      expect(WorkOrderService.getOrderById(order.id).status).toBe('DELIVERED');
    });

    it('no debe producir totales negativos cuando el anticipo supera el costo de la orden', () => {
      const cust: any = testDb.prepare('SELECT id FROM customers LIMIT 1').get();
      const bike: any = testDb.prepare('SELECT id FROM customer_bikes WHERE customer_id = ? LIMIT 1').get(cust.id);

      const order = WorkOrderService.createOrder({
        customer_id: cust.id,
        bike_id: bike.id,
        diagnosis: 'Ajuste de frenos',
        labor_cost: 10,
        advance_payment: 25,
        items: []
      });

      const sale = PosService.processSale({
        work_order_id: order.id,
        items: [{ product_id: 999901 + order.id, quantity: 1, unit_price: 10, price_override: 10, is_service: 1 }],
        payments: []
      });

      expect(sale.advancePayment).toBe(25);
      expect(sale.total).toBe(0);
    });
  });

  describe('9. Caja: cierre y arqueo con diferencia', () => {
    it('debe guardar efectivo esperado, contado y diferencia al cerrar el turno', () => {
      const shift = CashShiftService.openShift(50, 1, 'Turno de cierre');
      const prod: any = testDb.prepare('SELECT id FROM products WHERE sale_price > 0 AND current_stock > 0 LIMIT 1').get();

      PosService.processSale({
        items: [{ product_id: prod.id, quantity: 1, price_override: 15 }],
        payments: [{ payment_method: 'CASH', amount: 15 }]
      });

      const closed: any = CashShiftService.closeShift(shift.id, 60, 'Faltante de prueba');
      expect(closed.status).toBe('CLOSED');
      expect(closed.expected_cash).toBe(65);
      expect(closed.actual_cash).toBe(60);
      expect(closed.cash_difference).toBe(-5);
      expect(CashShiftService.getCurrentShift()).toBeNull();
    });
  });

  describe('10. Presupuestos: período YYYY-MM y ejecución real', () => {
    it('debe filtrar por mes y calcular el gastado solo con movimientos ACTIVE del período', () => {
      const expenseCat: any = testDb.prepare("SELECT id FROM personal_finance_categories WHERE entry_type = 'EXPENSE' ORDER BY id LIMIT 1").get();
      const incomeCat: any = testDb.prepare("SELECT id FROM personal_finance_categories WHERE entry_type = 'INCOME' ORDER BY id LIMIT 1").get();

      const marchEntry = PersonalFinanceService.createEntry({
        entry_type: 'EXPENSE',
        category_id: expenseCat.id,
        amount: 40,
        description: 'Mercado de marzo',
        entry_date: '2026-03-05'
      }) as any;

      PersonalFinanceService.createEntry({
        entry_type: 'EXPENSE',
        category_id: expenseCat.id,
        amount: 999,
        description: 'Gasto de abril',
        entry_date: '2026-04-02'
      });

      const voided = PersonalFinanceService.createEntry({
        entry_type: 'EXPENSE',
        category_id: expenseCat.id,
        amount: 15,
        description: 'Registro duplicado',
        entry_date: '2026-03-10'
      }) as any;
      PersonalFinanceService.voidEntry(voided.id, 'Registro duplicado');

      PersonalFinanceService.saveBudget('2026-03', expenseCat.id, 100);

      const overview: any = PersonalFinanceService.getOverview('2026-03');
      expect(overview.month).toBe('2026-03');
      expect(overview.summary.expenses).toBe(40);

      const budget = overview.budgets.find((b: any) => b.category_id === expenseCat.id);
      expect(budget).toBeDefined();
      expect(budget.spent).toBe(40); // excluye el anulado (15) y el de abril (999)
      expect(budget.limit_amount).toBe(100);
      expect(overview.budgets.every((b: any) => b.month_key === '2026-03')).toBe(true);

      // Upsert del límite para el mismo mes/categoría
      PersonalFinanceService.saveBudget('2026-03', expenseCat.id, 150);
      const updated: any = PersonalFinanceService.getOverview('2026-03');
      expect(updated.budgets.find((b: any) => b.category_id === expenseCat.id).limit_amount).toBe(150);

      // Validaciones de categoría y período
      expect(() => PersonalFinanceService.saveBudget('2026-03', incomeCat.id, 50)).toThrow(/categoría de gasto/);
      expect(() => PersonalFinanceService.getOverview('2026-13')).toThrow(/mes válido/);
      expect(marchEntry.amount).toBe(40);
    });
  });

  describe('11. Bloqueo por PIN: estado de sesión y timeout', () => {
    it('debe reflejar el bloqueo manual y liberarlo al verificar el PIN', () => {
      LockService.setupInitialPin('4321');

      const locked = LockService.lock();
      expect(locked.isLocked).toBe(true);
      expect(LockService.getStatus().isLocked).toBe(true);
      expect(LockService.isCurrentlyLocked()).toBe(true);

      const unlocked = LockService.verifyPin('4321');
      expect(unlocked.success).toBe(true);
      expect(LockService.getStatus().isLocked).toBe(false);
      expect(LockService.isCurrentlyLocked()).toBe(false);
    });

    it('debe sumar intento fallido al cambiar PIN y propagar lock_timeout_minutes', () => {
      LockService.setupInitialPin('1111');
      testDb.prepare("UPDATE business_settings SET value = '3' WHERE key = 'lock_timeout_minutes'").run();
      expect(LockService.getStatus().timeoutMinutes).toBe(3);

      expect(() => LockService.changePin('0000', '2222')).toThrow(/PIN incorrecto/);
      expect(LockService.getStatus().failedAttempts).toBe(1);

      // El PIN original sigue vigente
      expect(LockService.verifyPin('1111').success).toBe(true);
    });
  });
});
