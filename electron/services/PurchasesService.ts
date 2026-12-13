import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

export interface PurchaseItemInput {
  product_id: number;
  quantity: number;
  unit_cost: number;
  subtotal: number;
}

export interface PurchaseInput {
  supplier_id?: number | null;
  invoice_number?: string;
  notes?: string;
  items: PurchaseItemInput[];
}

export class PurchasesService {
  static getSuppliers() {
    const db = getDb();
    return db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all();
  }

  static createSupplier(name: string, contactName = '', phone = '', email = '', rucNit = '') {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO suppliers (name, contact_name, phone, email, ruc_nit)
      VALUES (?, ?, ?, ?, ?)
    `);
    const res = stmt.run(name, contactName, phone, email, rucNit);
    return db.prepare('SELECT * FROM suppliers WHERE id = ?').get(res.lastInsertRowid);
  }

  static registerPurchase(input: PurchaseInput) {
    const db = getDb();
    const purchaseTx = db.transaction(() => {
      if (!Array.isArray(input.items) || input.items.length === 0) {
        throw new Error('La entrada de mercadería debe incluir al menos un producto.');
      }

      // 1. Validar y normalizar ítems ANTES de escribir (error claro + rollback)
      const preparedItems = input.items.map((item) => {
        const productId = Number(item.product_id);
        const quantity = Number(item.quantity);
        const unitCost = Number(item.unit_cost);

        if (!Number.isInteger(productId) || productId <= 0) {
          throw new Error(`Producto inválido en la entrada de mercadería (ID: ${item.product_id}).`);
        }
        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error(`La cantidad del producto ID ${productId} debe ser mayor a 0.`);
        }
        if (!Number.isFinite(unitCost) || unitCost < 0) {
          throw new Error(`El costo unitario del producto ID ${productId} no puede ser negativo.`);
        }

        const prod: any = db.prepare('SELECT current_stock, cost_price FROM products WHERE id = ?').get(productId);
        if (!prod) {
          throw new Error(`El producto con ID ${productId} no existe en el catálogo.`);
        }

        return {
          productId,
          quantity,
          unitCost: roundMoney(unitCost),
          subtotal: roundMoney(quantity * unitCost),
          prevStock: Number(prod.current_stock) || 0,
          prevCost: Number(prod.cost_price) || 0,
        };
      });

      const total = roundMoney(preparedItems.reduce((acc, item) => roundMoney(acc + item.subtotal), 0));

      const insertPurchase = db.prepare(`
        INSERT INTO purchases (supplier_id, invoice_number, total, notes)
        VALUES (?, ?, ?, ?)
      `).run(input.supplier_id || null, input.invoice_number || null, total, input.notes || null);

      const purchaseId = Number(insertPurchase.lastInsertRowid);

      const insertItemStmt = db.prepare(`
        INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, subtotal)
        VALUES (?, ?, ?, ?, ?)
      `);

      const updateProductStmt = db.prepare(`
        UPDATE products SET
          current_stock = ?,
          cost_price = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

      const insertKardexStmt = db.prepare(`
        INSERT INTO inventory_movements (
          product_id, movement_type, quantity, previous_stock, resulting_stock, reference_id, notes
        ) VALUES (?, 'PURCHASE', ?, ?, ?, ?, ?)
      `);

      for (const item of preparedItems) {
        insertItemStmt.run(purchaseId, item.productId, item.quantity, item.unitCost, item.subtotal);

        const newStock = roundMoney(item.prevStock + item.quantity);

        // Fórmula de Costo Promedio Ponderado: ((StockActual * CostoActual) + (StockNuevo * CostoNuevo)) / StockTotal
        let weightedCost = item.unitCost;
        if (newStock > 0 && item.prevStock > 0) {
          weightedCost = roundMoney(
            ((item.prevStock * item.prevCost) + (item.quantity * item.unitCost)) / newStock
          );
        }

        updateProductStmt.run(newStock, weightedCost, item.productId);

        insertKardexStmt.run(
          item.productId,
          item.quantity,
          item.prevStock,
          newStock,
          purchaseId,
          `Compra Factura/Guía ${input.invoice_number || `ID-${purchaseId}`}`
        );
      }

      return { purchaseId, total, itemsCount: preparedItems.length };
    });

    return purchaseTx();
  }

  static getPurchases() {
    const db = getDb();
    return db.prepare(`
      SELECT p.*, s.name as supplier_name, COUNT(pi.id) as items_count
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN purchase_items pi ON p.id = pi.purchase_id
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `).all();
  }
}
