import { getDb } from '../db/connection';
import { roundMoney, getLocalDateString } from '../utils/money';

export interface CartItem {
  product_id: number;
  description?: string;
  quantity: number;
  unit_cost?: number;
  unit_price?: number;
  price_override?: number;
  discount?: number;
  subtotal?: number;
  is_service?: number;
}

export interface PaymentItem {
  payment_method: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER' | 'CREDIT';
  amount: number;
  reference_number?: string;
}

export interface SalePayload {
  customer_id?: number | null;
  customer_name?: string;
  work_order_id?: number | null;
  user_id?: number;
  tipo_documento?: 'NOTA_VENTA';
  items: CartItem[];
  payments: PaymentItem[];
  discount_amount?: number;
  tax_rate?: number;
  notes?: string;
}

export class PosService {
  static getActiveShift(userId = 1) {
    const db = getDb();
    return db.prepare(`
      SELECT * FROM cash_shifts
      WHERE status = 'OPEN'
      ORDER BY datetime(opened_at, 'localtime') DESC
      LIMIT 1
    `).get();
  }

  static generateReceiptNumber(prefix = 'NV'): string {
    const db = getDb();
    const localDateKey = getLocalDateString(new Date(), '');
    const counterKey = `sales_${prefix.toLowerCase()}_${localDateKey}`;

    // Incremento atómico en tabla counters para evitar colisiones
    const countRow: any = db.prepare(`
      INSERT INTO counters (name, value) VALUES (?, 1)
      ON CONFLICT(name) DO UPDATE SET value = value + 1
      RETURNING value;
    `).get(counterKey);

    const nextSeq = String(countRow?.value || 1).padStart(4, '0');
    return `${prefix}-${localDateKey}-${nextSeq}`;
  }

  static processSale(payload: SalePayload) {
    const db = getDb();

    // Transacción atómica estricta
    const saleTx = db.transaction(() => {
      // 1. Verificar turno de caja abierto
      let currentShift: any = this.getActiveShift(payload.user_id || 1);
      if (!currentShift) {
        const newShiftResult = db.prepare(`
          INSERT INTO cash_shifts (user_id, initial_cash, notes)
          VALUES (?, 0.0, 'Apertura automática desde nota de venta')
        `).run(payload.user_id || 1);
        currentShift = { id: newShiftResult.lastInsertRowid };
      }

      // 2. Información de orden de trabajo si existe
      let wo: any = null;
      const woProductIds = new Set<number>();
      let advancePayment = 0;

      if (payload.work_order_id) {
        wo = db.prepare('SELECT id, advance_payment, stock_deducted, status FROM work_orders WHERE id = ?').get(payload.work_order_id);
        if (wo) {
          advancePayment = roundMoney(Math.max(0, Number(wo.advance_payment) || 0));
          const woItems: any[] = db.prepare('SELECT product_id FROM work_order_items WHERE work_order_id = ?').all(payload.work_order_id);
          woItems.forEach((i) => woProductIds.add(i.product_id));
        }
      }

      // 3. Seguridad: Resolver y validar productos en el Servidor (SQLite)
      const validatedItems: any[] = [];
      let subtotalRaw = 0;

      for (const item of payload.items) {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const itemDiscount = roundMoney(Math.max(0, Number(item.discount) || 0));

        // Buscar producto en la base de datos
        const dbProd: any = db.prepare(`
          SELECT id, sku, name, brand, cost_price, sale_price, current_stock, is_service
          FROM products
          WHERE id = ?
        `).get(item.product_id);

        let unitCost = 0;
        let unitPrice = 0;
        let description = item.description || '';
        let isService = 0;
        let isAlreadyDeducted = false;

        if (dbProd) {
          unitCost = roundMoney(dbProd.cost_price);
          // Si el cajero especificó price_override explícito, se usa; si no, precio oficial del catálogo
          if (item.price_override !== undefined && item.price_override !== null) {
            unitPrice = roundMoney(item.price_override);
          } else {
            unitPrice = roundMoney(dbProd.sale_price);
          }
          description = dbProd.name;
          isService = dbProd.is_service ? 1 : 0;

          // Validar stock físico en servidor solo para items que realmente deben descontarse
          if (!isService) {
            if (wo && wo.stock_deducted === 1 && woProductIds.has(item.product_id)) {
              isAlreadyDeducted = true;
            }

            if (!isAlreadyDeducted && dbProd.current_stock < qty) {
              throw new Error(
                `Stock insuficiente para "${dbProd.name}". Stock actual disponible: ${dbProd.current_stock}, Solicitado: ${qty}`
              );
            }
          }
        } else {
          // Si es un servicio dinámico de taller (ej. ID 999xxx)
          unitCost = 0;
          unitPrice = roundMoney(item.unit_price || 0);
          description = item.description || 'Servicio de Taller';
          isService = 1;
        }

        const itemSubtotal = roundMoney(Math.max(0, unitPrice * qty - itemDiscount));
        subtotalRaw = roundMoney(subtotalRaw + itemSubtotal);

        validatedItems.push({
          product_id: dbProd ? item.product_id : null,
          description,
          quantity: qty,
          unit_cost: unitCost,
          unit_price: unitPrice,
          price_override: item.price_override,
          discount: itemDiscount,
          subtotal: itemSubtotal,
          is_service: isService,
          already_deducted: isAlreadyDeducted
        });
      }

      // 4. Cálculos monetarios con roundMoney
      const globalDiscount = roundMoney(Math.max(0, Number(payload.discount_amount) || 0));
      const subtotalAfterDiscount = roundMoney(Math.max(0, subtotalRaw - globalDiscount));
      const taxRate = Number(payload.tax_rate) || 0;
      const taxAmount = roundMoney(subtotalAfterDiscount * taxRate);
      const calculatedTotal = roundMoney(subtotalAfterDiscount + taxAmount);

      // Descontar anticipo si viene de una orden de trabajo
      const finalTotal = roundMoney(Math.max(0, calculatedTotal - advancePayment));

      // 5. Validar Pagos en Servidor
      const validatedPayments: any[] = [];
      let totalPaid = 0;
      let hasCreditPayment = false;
      let creditAmount = 0;
      let cashPaidAmount = 0;

      for (const p of payload.payments) {
        const amt = roundMoney(Number(p.amount) || 0);
        if (amt > 0) {
          totalPaid = roundMoney(totalPaid + amt);
          if (p.payment_method === 'CASH') {
            cashPaidAmount = roundMoney(cashPaidAmount + amt);
          }
          if (p.payment_method === 'CREDIT') {
            hasCreditPayment = true;
            creditAmount = roundMoney(creditAmount + amt);
          }
          validatedPayments.push({
            payment_method: p.payment_method,
            amount: amt,
            reference_number: p.reference_number || null,
          });
        }
      }

      // Validación estricta: el total pagado debe cubrir el total a pagar (tolerancia máxima de medio centavo)
      if (totalPaid < finalTotal - 0.005) {
        throw new Error(
          `Pago incompleto. El total a pagar es $${finalTotal.toFixed(2)}, pero solo se registró $${totalPaid.toFixed(2)}.`
        );
      }

      // Si hay pago a crédito (Fiado), validar cliente obligatorio
      if (hasCreditPayment && !payload.customer_id) {
        throw new Error('Para ventas a Crédito (Fiado) es obligatorio seleccionar un cliente registrado.');
      }

      // Integridad de la cuenta por cobrar: el crédito no puede exceder el saldo realmente financiado
      const nonCreditPaid = roundMoney(totalPaid - creditAmount);
      const creditLimit = roundMoney(Math.max(0, finalTotal - nonCreditPaid));

      if (creditAmount > creditLimit + 0.009) {
        throw new Error(
          `El monto a Crédito ($${creditAmount.toFixed(2)}) excede el saldo a financiar ($${creditLimit.toFixed(2)}). ` +
          `Verifique los montos de efectivo, tarjeta y transferencia.`
        );
      }

      const creditApplied = roundMoney(Math.min(creditAmount, creditLimit));

      // Calcular vuelto entregado en efectivo
      const changeAmount = totalPaid > finalTotal ? roundMoney(totalPaid - finalTotal) : 0;

      // 6. Generar número de comprobante atómico
      const receiptNumber = this.generateReceiptNumber('NV');

      // 7. Insertar Venta Principal
      const insertSaleStmt = db.prepare(`
        INSERT INTO sales (
          receipt_number, tipo_documento, cash_shift_id, customer_id,
          customer_name, user_id, work_order_id, subtotal, discount_amount,
          tax_rate, tax_amount, total, change_amount, status, notes
        ) VALUES (
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, 'COMPLETED', ?
        )
      `);

      let saleNotes = payload.notes || '';
      if (advancePayment > 0) {
        saleNotes = `Anticipo de orden aplicado: $${advancePayment.toFixed(2)}. ${saleNotes}`.trim();
      }

      const saleResult = insertSaleStmt.run(
        receiptNumber,
        payload.tipo_documento || 'NOTA_VENTA',
        currentShift.id,
        payload.customer_id || null,
        payload.customer_name || 'Consumidor Final',
        payload.user_id || 1,
        payload.work_order_id || null,
        subtotalRaw,
        globalDiscount,
        taxRate,
        taxAmount,
        finalTotal,
        changeAmount,
        saleNotes || null
      );

      const saleId = Number(saleResult.lastInsertRowid);

      // 8. Insertar Ítems de la Venta y Actualizar Kárdex / Stock
      const insertItemStmt = db.prepare(`
        INSERT INTO sale_items (
          sale_id, product_id, description, quantity,
          unit_cost, unit_price, price_override, discount, subtotal, is_service
        ) VALUES (
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?
        )
      `);

      for (const it of validatedItems) {
        insertItemStmt.run(
          saleId,
          it.product_id,
          it.description,
          it.quantity,
          it.unit_cost,
          it.unit_price,
          it.price_override || null,
          it.discount,
          it.subtotal,
          it.is_service
        );

        // Descontar stock únicamente si NO es servicio y NO fue descontado previamente en taller
        if (!it.is_service && !it.already_deducted) {
          const curProd: any = db.prepare('SELECT current_stock FROM products WHERE id = ?').get(it.product_id);
          if (curProd) {
            const prevStock = curProd.current_stock;
            const newStock = roundMoney(prevStock - it.quantity);

            db.prepare('UPDATE products SET current_stock = ? WHERE id = ?').run(newStock, it.product_id);

            db.prepare(`
              INSERT INTO inventory_movements (
                product_id, movement_type, quantity,
                previous_stock, resulting_stock, reference_id, user_id, notes
              ) VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?)
            `).run(
              it.product_id,
              it.quantity,
              prevStock,
              newStock,
              saleId,
              payload.user_id || 1,
              `Venta en POS #${receiptNumber}`
            );
          }
        }
      }

      // 9. Insertar Pagos
      const insertPaymentStmt = db.prepare(`
        INSERT INTO sale_payments (
          sale_id, payment_method, amount, reference_number
        ) VALUES (?, ?, ?, ?)
      `);

      for (const p of validatedPayments) {
        insertPaymentStmt.run(saleId, p.payment_method, p.amount, p.reference_number);
      }

      // 10. Si hubo pago a Crédito (Fiado), registrar en customer_debts
      if (hasCreditPayment && payload.customer_id && creditApplied > 0) {
        db.prepare(`
          INSERT INTO customer_debts (customer_id, sale_id, total_amount, balance, status)
          VALUES (?, ?, ?, ?, 'PENDING')
        `).run(payload.customer_id, saleId, creditApplied, creditApplied);
      }

      // 11. Si viene de una Orden de Trabajo, marcarla como ENTREGADA
      if (payload.work_order_id) {
        db.prepare(`
          UPDATE work_orders
          SET status = 'DELIVERED', delivered_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(payload.work_order_id);
      }

      return {
        success: true,
        saleId,
        receiptNumber,
        total: finalTotal,
        subtotal: subtotalRaw,
        discount: globalDiscount,
        tax: taxAmount,
        advancePayment,
        changeAmount
      };
    });

    return saleTx();
  }

  static cancelSale(saleId: number, reason: string, userId = 1) {
    const db = getDb();
    const cancelTx = db.transaction(() => {
      const sale: any = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
      if (!sale) throw new Error('La nota de venta no existe.');
      if (sale.status === 'CANCELLED') throw new Error('Esta nota de venta ya fue anulada previamente.');

      // 1. Verificar si el turno de caja ya fue cerrado
      let warning = '';
      if (sale.cash_shift_id) {
        const shift: any = db.prepare('SELECT status, closed_at FROM cash_shifts WHERE id = ?').get(sale.cash_shift_id);
        if (shift && shift.status === 'CLOSED') {
          warning = `Advertencia: La venta pertenecía al turno cerrado el ${shift.closed_at}. Se anula para auditoría pero el turno previo permanece cerrado.`;
        }
      }

      // 2. Información de orden vinculada si existe
      let wo: any = null;
      const woProductIds = new Set<number>();
      if (sale.work_order_id) {
        wo = db.prepare('SELECT id, stock_deducted, status FROM work_orders WHERE id = ?').get(sale.work_order_id);
        if (wo) {
          const woItems: any[] = db.prepare('SELECT product_id FROM work_order_items WHERE work_order_id = ?').all(sale.work_order_id);
          woItems.forEach((i) => woProductIds.add(i.product_id));
        }
      }

      // 3. Devolver stock SOLO de los ítems que esta venta realmente descontó
      const saleItems: any[] = db.prepare(`
        SELECT si.*, p.current_stock
        FROM sale_items si
        LEFT JOIN products p ON si.product_id = p.id
        WHERE si.sale_id = ?
      `).all(saleId);

      for (const item of saleItems) {
        if (!item.is_service && item.current_stock !== null && item.current_stock !== undefined) {
          // Si vino de una orden que ya había descontado el stock de ese producto en taller,
          // la venta POS NO lo descontó, por lo que NO debe devolverlo (el taller lo sigue teniendo en READY)
          const wasDeductedBySale = !(wo && wo.stock_deducted === 1 && woProductIds.has(item.product_id));

          if (wasDeductedBySale) {
            const prevStock = item.current_stock;
            const nextStock = roundMoney(prevStock + item.quantity);

            db.prepare('UPDATE products SET current_stock = ? WHERE id = ?').run(nextStock, item.product_id);

            db.prepare(`
              INSERT INTO inventory_movements (
                product_id, movement_type, quantity,
                previous_stock, resulting_stock, reference_id, user_id, notes
              ) VALUES (?, 'ADJUSTMENT_IN', ?, ?, ?, ?, ?, ?)
            `).run(
              item.product_id,
              item.quantity,
              prevStock,
              nextStock,
              saleId,
              userId,
              `Devolución por Anulación de Nota #${sale.receipt_number}`
            );
          }
        }
      }

      // 4. Si la venta vino de una Orden de Trabajo, regresar la orden al estado 'READY'
      if (sale.work_order_id) {
        db.prepare(`
          UPDATE work_orders
          SET status = 'READY', delivered_at = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(sale.work_order_id);
      }

      // 5. Cancelar deudas pendientes asociadas a esta venta
      db.prepare(`
        UPDATE customer_debts
        SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP
        WHERE sale_id = ?
      `).run(saleId);

      // 6. Marcar venta como CANCELLED
      db.prepare(`
        UPDATE sales SET
          status = 'CANCELLED',
          cancellation_reason = ?,
          cancelled_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(reason, saleId);

      return {
        success: true,
        saleId,
        receiptNumber: sale.receipt_number,
        warning: warning || null
      };
    });

    return cancelTx();
  }

  static getSales(start?: string, end?: string, customerId?: number, paymentMethod?: string) {
    const db = getDb();
    let query = `
      SELECT s.*,
             datetime(s.created_at, 'localtime') as created_at_local,
             u.full_name as user_name
      FROM sales s
      LEFT JOIN users u ON s.user_id = u.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (start) {
      query += ` AND date(s.created_at, 'localtime') >= ?`;
      params.push(start);
    }
    if (end) {
      query += ` AND date(s.created_at, 'localtime') <= ?`;
      params.push(end);
    }
    if (customerId) {
      query += ` AND s.customer_id = ?`;
      params.push(customerId);
    }

    query += ` ORDER BY s.created_at DESC`;
    return db.prepare(query).all(...params);
  }

  static getSaleDetails(saleId: number) {
    const db = getDb();
    const sale: any = db.prepare(`
      SELECT s.*,
             datetime(s.created_at, 'localtime') as created_at_local,
             u.full_name as user_name,
             c.phone as customer_phone,
             c.email as customer_email,
             c.document_id as customer_document
      FROM sales s
      LEFT JOIN users u ON s.user_id = u.id
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.id = ?
    `).get(saleId);

    if (!sale) return null;

    const items = db.prepare(`
      SELECT si.*, p.sku, p.brand
      FROM sale_items si
      LEFT JOIN products p ON si.product_id = p.id
      WHERE si.sale_id = ?
    `).all(saleId);

    const payments = db.prepare(`
      SELECT * FROM sale_payments WHERE sale_id = ?
    `).all(saleId);

    return {
      ...sale,
      items,
      payments
    };
  }
}
