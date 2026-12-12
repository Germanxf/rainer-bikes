import { getDb } from '../db/connection';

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
      const total = input.items.reduce((acc, it) => acc + (Number(it.unit_cost) * Number(it.quantity)), 0);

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
          current_stock = current_stock + ?,
          cost_price = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

      const insertKardexStmt = db.prepare(`
        INSERT INTO inventory_movements (
          product_id, movement_type, quantity, previous_stock, resulting_stock, reference_id, notes
        ) VALUES (?, 'PURCHASE', ?, ?, ?, ?, ?)
      `);

      for (const item of input.items) {
        const itemSubtotal = Number(item.unit_cost) * Number(item.quantity);
        insertItemStmt.run(purchaseId, item.product_id, item.quantity, item.unit_cost, itemSubtotal);

        // Obtener stock y costo actual para Costo Promedio Ponderado
        const currentProd: any = db.prepare('SELECT current_stock, cost_price, sale_price FROM products WHERE id = ?').get(item.product_id);
        const prevStock = Number(currentProd.current_stock);
        const prevCost = Number(currentProd.cost_price);
        const addedQty = Number(item.quantity);
        const newCost = Number(item.unit_cost);

        const newStock = prevStock + addedQty;
        // Fórmula de Costo Promedio Ponderado: ((StockActual * CostoActual) + (StockNuevo * CostoNuevo)) / StockTotal
        let weightedCost = newCost;
        if (newStock > 0 && prevStock > 0) {
          weightedCost = ((prevStock * prevCost) + (addedQty * newCost)) / newStock;
        }

        updateProductStmt.run(addedQty, Number(weightedCost.toFixed(2)), item.product_id);

        insertKardexStmt.run(
          item.product_id,
          addedQty,
          prevStock,
          newStock,
          purchaseId,
          `Compra Factura/Guía ${input.invoice_number || `ID-${purchaseId}`}`
        );
      }

      return { purchaseId, total, itemsCount: input.items.length };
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
