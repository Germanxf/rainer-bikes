import { getDb } from '../db/connection';
import { roundMoney, getLocalDateString } from '../utils/money';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export interface WorkOrderItemInput {
  product_id: number;
  quantity: number;
  unit_price?: number;
  price_override?: number;
  subtotal?: number;
}

export interface WorkOrderInput {
  customer_id: number;
  bike_id: number;
  diagnosis: string;
  work_performed?: string;
  reception_condition?: string;
  photos?: string[]; // Rutas o base64
  labor_cost: number;
  parts_cost?: number;
  total_cost?: number;
  advance_payment?: number;
  advance_payment_method?: 'CASH' | 'TRANSFER';
  status?: 'PENDING' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELLED';
  recommended_maintenance_date?: string;
  promised_at?: string;
  items: WorkOrderItemInput[];
}

export class WorkOrderService {
  static getPhotosDirectory(): string {
    let baseDir = '';
    if (app && app.isPackaged) {
      baseDir = path.join(app.getPath('userData'), 'photos', 'work_orders');
    } else {
      baseDir = path.resolve(process.cwd(), 'data', 'photos', 'work_orders');
    }
    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    return baseDir;
  }

  static savePhoto(base64OrPath: string, orderCode: string, index: number): string {
    if (!base64OrPath) return '';
    if (!base64OrPath.startsWith('data:image')) {
      // Ya es una ruta de archivo local guardada
      return base64OrPath;
    }

    try {
      const photosDir = this.getPhotosDirectory();
      const matches = base64OrPath.match(/^data:image\/([a-zA-Z+]+);base64,(.+)$/);
      const ext = matches ? (matches[1] === 'jpeg' ? 'jpg' : matches[1]) : 'jpg';
      const base64Data = matches ? matches[2] : base64OrPath;
      
      const fileName = `${orderCode.replace(/[^a-zA-Z0-9_-]/g, '_')}_photo_${index}_${Date.now()}.${ext}`;
      const destPath = path.join(photosDir, fileName);
      
      fs.writeFileSync(destPath, Buffer.from(base64Data, 'base64'));
      return destPath;
    } catch (e) {
      console.error('Error guardando foto de orden:', e);
      return '';
    }
  }

  static generateCode(): string {
    const db = getDb();
    const year = new Date().getFullYear();
    const counterKey = `work_orders_${year}`;

    const counterRow: any = db.prepare(`
      INSERT INTO counters (name, value) VALUES (?, 1)
      ON CONFLICT(name) DO UPDATE SET value = value + 1
      RETURNING value;
    `).get(counterKey);

    const nextSeq = String(counterRow?.value || 1).padStart(4, '0');
    return `OT-${year}-${nextSeq}`;
  }

  static getAllOrders(status?: string, customerId?: number) {
    const db = getDb();
    let query = `
      SELECT wo.*,
             datetime(wo.created_at, 'localtime') as created_at_local,
             datetime(wo.started_at, 'localtime') as started_at_local,
             datetime(wo.delivered_at, 'localtime') as delivered_at_local,
             COALESCE(c.full_name, 'Consumidor Final') as customer_name,
             COALESCE(c.phone, '') as customer_phone,
             COALESCE(cb.brand, 'Bicicleta') as bike_brand,
             COALESCE(cb.model, '') as bike_model,
             COALESCE(cb.color, '') as bike_color,
             COALESCE(cb.serial_number, '') as bike_serial
      FROM work_orders wo
      LEFT JOIN customers c ON wo.customer_id = c.id
      LEFT JOIN customer_bikes cb ON wo.bike_id = cb.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (status && status !== 'ALL') {
      query += ` AND wo.status = ?`;
      params.push(status);
    }

    if (customerId) {
      query += ` AND wo.customer_id = ?`;
      params.push(customerId);
    }

    query += ` ORDER BY wo.created_at DESC`;
    const orders: any[] = db.prepare(query).all(...params);
    
    return orders.map((o) => ({
      ...o,
      photos: o.photos ? JSON.parse(o.photos) : []
    }));
  }

  static getOrderById(id: number) {
    const db = getDb();
    const order: any = db.prepare(`
      SELECT wo.*,
             datetime(wo.created_at, 'localtime') as created_at_local,
             datetime(wo.started_at, 'localtime') as started_at_local,
             datetime(wo.delivered_at, 'localtime') as delivered_at_local,
             COALESCE(c.full_name, 'Consumidor Final') as customer_name,
             COALESCE(c.phone, '') as customer_phone,
             COALESCE(c.email, '') as customer_email,
             COALESCE(cb.brand, 'Bicicleta') as bike_brand,
             COALESCE(cb.model, '') as bike_model,
             COALESCE(cb.color, '') as bike_color,
             COALESCE(cb.serial_number, '') as bike_serial
      FROM work_orders wo
      LEFT JOIN customers c ON wo.customer_id = c.id
      LEFT JOIN customer_bikes cb ON wo.bike_id = cb.id
      WHERE wo.id = ?
    `).get(id);

    if (!order) return null;

    const items = db.prepare(`
      SELECT woi.*, p.name as product_name, p.sku, p.brand, p.is_service, p.current_stock
      FROM work_order_items woi
      JOIN products p ON woi.product_id = p.id
      WHERE woi.work_order_id = ?
    `).all(id);

    return {
      ...order,
      photos: order.photos ? JSON.parse(order.photos) : [],
      items
    };
  }

  static createOrder(input: WorkOrderInput) {
    const db = getDb();
    const createTx = db.transaction(() => {
      const code = this.generateCode();
      const laborCost = roundMoney(input.labor_cost || 0);

      // Guardar fotos copiadas
      const savedPhotos: string[] = [];
      if (input.photos && Array.isArray(input.photos)) {
        input.photos.slice(0, 4).forEach((photoData, idx) => {
          const savedPath = this.savePhoto(photoData, code, idx + 1);
          if (savedPath) savedPhotos.push(savedPath);
        });
      }

      // Validar y calcular repuestos con precio de catálogo en el servidor
      let partsCost = 0;
      const validatedItems: any[] = [];

      for (const item of input.items || []) {
        const prod: any = db.prepare('SELECT id, name, sale_price, is_service, current_stock FROM products WHERE id = ?').get(item.product_id);
        if (!prod) throw new Error(`El producto con ID ${item.product_id} no existe.`);

        const unitPrice = item.price_override !== undefined ? roundMoney(item.price_override) : roundMoney(prod.sale_price);
        const qty = Math.max(1, Number(item.quantity) || 1);
        const subtotal = roundMoney(unitPrice * qty);
        partsCost = roundMoney(partsCost + subtotal);

        validatedItems.push({
          product_id: prod.id,
          quantity: qty,
          unit_price: unitPrice,
          subtotal,
          is_service: prod.is_service,
          prod
        });
      }

      const totalCost = roundMoney(laborCost + partsCost);
      const advancePayment = roundMoney(Math.max(0, Number(input.advance_payment) || 0));

      // Si hay anticipo, buscar turno de caja abierto
      let advanceShiftId: number | null = null;
      if (advancePayment > 0) {
        const currentShift: any = db.prepare("SELECT id FROM cash_shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1").get();
        if (currentShift) {
          advanceShiftId = currentShift.id;
        }
      }

      const initialStatus = input.status || 'PENDING';
      let stockDeducted = 0;
      let startedAt: string | null = null;

      // Si se crea directamente en IN_PROGRESS, descontar stock de repuestos
      if (initialStatus === 'IN_PROGRESS') {
        startedAt = new Date().toISOString();
        stockDeducted = 1;
      }

      const insertStmt = db.prepare(`
        INSERT INTO work_orders (
          code, customer_id, bike_id, status, diagnosis, work_performed,
          reception_condition, photos, labor_cost, parts_cost, total_cost,
          advance_payment, advance_payment_method, advance_shift_id,
          stock_deducted, started_at, recommended_maintenance_date, promised_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?
        )
      `).run(
        code,
        input.customer_id,
        input.bike_id,
        initialStatus,
        input.diagnosis,
        input.work_performed || '',
        input.reception_condition || '',
        JSON.stringify(savedPhotos),
        laborCost,
        partsCost,
        totalCost,
        advancePayment,
        input.advance_payment_method || (advancePayment > 0 ? 'CASH' : null),
        advanceShiftId,
        stockDeducted,
        startedAt,
        input.recommended_maintenance_date || null,
        input.promised_at || null
      );

      const orderId = Number(insertStmt.lastInsertRowid);

      const insertItemStmt = db.prepare(`
        INSERT INTO work_order_items (work_order_id, product_id, quantity, unit_price, subtotal)
        VALUES (?, ?, ?, ?, ?)
      `);

      for (const item of validatedItems) {
        insertItemStmt.run(orderId, item.product_id, item.quantity, item.unit_price, item.subtotal);

        // Descontar stock si entra en IN_PROGRESS inmediatamente
        if (stockDeducted === 1 && !item.is_service) {
          const prevStock = item.prod.current_stock;
          const nextStock = roundMoney(prevStock - item.quantity);
          db.prepare('UPDATE products SET current_stock = ? WHERE id = ?').run(nextStock, item.product_id);
          db.prepare(`
            INSERT INTO inventory_movements (product_id, movement_type, quantity, previous_stock, resulting_stock, reference_id, user_id, notes)
            VALUES (?, 'WORK_ORDER', ?, ?, ?, ?, 1, ?)
          `).run(item.product_id, item.quantity, prevStock, nextStock, orderId, `Consumo en Orden de Taller ${code}`);
        }
      }

      return this.getOrderById(orderId);
    });

    return createTx();
  }

  static updateOrder(id: number, input: Partial<WorkOrderInput>) {
    const db = getDb();
    const updateTx = db.transaction(() => {
      const existing: any = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
      if (!existing) throw new Error(`La orden de trabajo #${id} no existe.`);
      if (existing.status === 'DELIVERED') {
        throw new Error('No se puede editar una orden que ya fue ENTREGADA y facturada.');
      }

      const laborCost = input.labor_cost !== undefined ? roundMoney(input.labor_cost) : existing.labor_cost;

      // Si se enviaron items nuevos, recalcular y actualizar
      let partsCost = existing.parts_cost;
      if (input.items) {
        // Eliminar items previos y volver a insertar
        db.prepare('DELETE FROM work_order_items WHERE work_order_id = ?').run(id);

        partsCost = 0;
        const insertItemStmt = db.prepare(`
          INSERT INTO work_order_items (work_order_id, product_id, quantity, unit_price, subtotal)
          VALUES (?, ?, ?, ?, ?)
        `);

        for (const item of input.items) {
          const prod: any = db.prepare('SELECT id, sale_price FROM products WHERE id = ?').get(item.product_id);
          const unitPrice = item.price_override !== undefined ? roundMoney(item.price_override) : (prod ? roundMoney(prod.sale_price) : roundMoney(item.unit_price || 0));
          const qty = Math.max(1, Number(item.quantity) || 1);
          const subtotal = roundMoney(unitPrice * qty);
          partsCost = roundMoney(partsCost + subtotal);

          insertItemStmt.run(id, item.product_id, qty, unitPrice, subtotal);
        }
      }

      const totalCost = roundMoney(laborCost + partsCost);

      db.prepare(`
        UPDATE work_orders SET
          diagnosis = COALESCE(?, diagnosis),
          work_performed = COALESCE(?, work_performed),
          reception_condition = COALESCE(?, reception_condition),
          labor_cost = ?,
          parts_cost = ?,
          total_cost = ?,
          recommended_maintenance_date = COALESCE(?, recommended_maintenance_date),
          promised_at = COALESCE(?, promised_at)
        WHERE id = ?
      `).run(
        input.diagnosis !== undefined ? input.diagnosis : null,
        input.work_performed !== undefined ? input.work_performed : null,
        input.reception_condition !== undefined ? input.reception_condition : null,
        laborCost,
        partsCost,
        totalCost,
        input.recommended_maintenance_date !== undefined ? input.recommended_maintenance_date : null,
        input.promised_at !== undefined ? input.promised_at : null,
        id
      );

      return this.getOrderById(id);
    });

    return updateTx();
  }

  static updateOrderStatus(id: number, status: 'PENDING' | 'IN_PROGRESS' | 'READY' | 'DELIVERED' | 'CANCELLED') {
    const db = getDb();
    const updateTx = db.transaction(() => {
      const order: any = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(id);
      if (!order) throw new Error('Orden no encontrada.');

      const items: any[] = db.prepare(`
        SELECT woi.*, p.is_service, p.current_stock, p.name as prod_name
        FROM work_order_items woi
        JOIN products p ON woi.product_id = p.id
        WHERE woi.work_order_id = ?
      `).all(id);

      let startedAt = order.started_at;
      let deliveredAt = order.delivered_at;
      let stockDeducted = order.stock_deducted || 0;

      // 1. Pasar a IN_PROGRESS: Descontar repuestos si no se habían descontado
      if (status === 'IN_PROGRESS') {
        if (!startedAt) startedAt = new Date().toISOString();
        if (stockDeducted === 0) {
          for (const item of items) {
            if (!item.is_service) {
              const prevStock = item.current_stock;
              const nextStock = roundMoney(prevStock - item.quantity);
              db.prepare('UPDATE products SET current_stock = ? WHERE id = ?').run(nextStock, item.product_id);
              db.prepare(`
                INSERT INTO inventory_movements (product_id, movement_type, quantity, previous_stock, resulting_stock, reference_id, user_id, notes)
                VALUES (?, 'WORK_ORDER', ?, ?, ?, ?, 1, ?)
              `).run(item.product_id, item.quantity, prevStock, nextStock, id, `Descuento en Orden de Taller ${order.code}`);
            }
          }
          stockDeducted = 1;
        }
      }

      // 2. Pasar a CANCELLED: Devolver stock si ya había sido descontado
      if (status === 'CANCELLED') {
        if (stockDeducted === 1) {
          for (const item of items) {
            if (!item.is_service) {
              const currentProd: any = db.prepare('SELECT current_stock FROM products WHERE id = ?').get(item.product_id);
              const prevStock = currentProd ? currentProd.current_stock : 0;
              const nextStock = roundMoney(prevStock + item.quantity);
              db.prepare('UPDATE products SET current_stock = ? WHERE id = ?').run(nextStock, item.product_id);
              db.prepare(`
                INSERT INTO inventory_movements (product_id, movement_type, quantity, previous_stock, resulting_stock, reference_id, user_id, notes)
                VALUES (?, 'ADJUSTMENT_IN', ?, ?, ?, ?, 1, ?)
              `).run(item.product_id, item.quantity, prevStock, nextStock, id, `Devolución por Cancelación de Orden ${order.code}`);
            }
          }
          stockDeducted = 0;
        }
      }

      // 3. Pasar a DELIVERED
      if (status === 'DELIVERED') {
        if (!deliveredAt) deliveredAt = new Date().toISOString();
      }

      db.prepare(`
        UPDATE work_orders SET
          status = ?,
          started_at = ?,
          delivered_at = ?,
          stock_deducted = ?
        WHERE id = ?
      `).run(status, startedAt, deliveredAt, stockDeducted, id);

      return this.getOrderById(id);
    });

    return updateTx();
  }

  static getMaintenanceReminders() {
    const db = getDb();
    return db.prepare(`
      SELECT wo.id, wo.code, wo.recommended_maintenance_date,
             c.id as customer_id, c.full_name as customer_name, c.phone as customer_phone,
             cb.brand as bike_brand, cb.model as bike_model
      FROM work_orders wo
      JOIN customers c ON wo.customer_id = c.id
      JOIN customer_bikes cb ON wo.bike_id = cb.id
      WHERE wo.recommended_maintenance_date IS NOT NULL
        AND date(wo.recommended_maintenance_date, 'localtime') <= date('now', 'localtime', '+15 days')
      ORDER BY wo.recommended_maintenance_date ASC
    `).all();
  }
}
