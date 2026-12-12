import { getDb } from '../db/connection';

export interface ProductInput {
  category_id?: number | null;
  subcategory?: string | null;
  sku?: string;
  name: string;
  brand?: string;
  model?: string;
  cost_price: number;
  sale_price: number;
  current_stock: number;
  min_stock?: number;
  unit_type?: string;
  image_path?: string | null;
  is_service?: number;
}

export class ProductService {
  static getAllProducts(search = '', categoryId?: number, onlyActive = true, subcategory?: string) {
    const db = getDb();
    let query = `
      SELECT p.*, c.name as category_name, c.color as category_color
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (onlyActive) {
      query += ` AND p.is_active = 1`;
    }

    if (categoryId) {
      query += ` AND p.category_id = ?`;
      params.push(categoryId);
    }

    if (subcategory && subcategory !== 'ALL') {
      query += ` AND p.subcategory = ?`;
      params.push(subcategory);
    }

    if (search.trim()) {
      query += ` AND (p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ? OR p.model LIKE ? OR p.subcategory LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term);
    }

    query += ` ORDER BY p.name ASC`;
    return db.prepare(query).all(...params);
  }

  static getLowStockProducts() {
    const db = getDb();
    return db.prepare(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = 1 AND p.is_service = 0 AND p.current_stock <= p.min_stock
      ORDER BY p.current_stock ASC
    `).all();
  }

  static getProductById(id: number) {
    const db = getDb();
    return db.prepare(`
      SELECT p.*, c.name as category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.id = ?
    `).get(id);
  }

  static createProduct(product: ProductInput, userId = 1) {
    const db = getDb();
    const createTx = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO products (
          category_id, subcategory, sku, name, brand, model,
          cost_price, sale_price, current_stock, min_stock,
          unit_type, image_path, is_service
        ) VALUES (
          @category_id, @subcategory, @sku, @name, @brand, @model,
          @cost_price, @sale_price, @current_stock, @min_stock,
          @unit_type, @image_path, @is_service
        )
      `);

      const result = stmt.run({
        category_id: product.category_id || null,
        subcategory: product.subcategory || '',
        sku: product.sku || `PROD-${Date.now().toString().slice(-6)}`,
        name: product.name,
        brand: product.brand || '',
        model: product.model || '',
        cost_price: Number(product.cost_price) || 0,
        sale_price: Number(product.sale_price) || 0,
        current_stock: Number(product.current_stock) || 0,
        min_stock: Number(product.min_stock) || 2,
        unit_type: product.unit_type || 'unit',
        image_path: product.image_path || null,
        is_service: product.is_service ? 1 : 0
      });

      const newId = Number(result.lastInsertRowid);

      // Registrar movimiento de stock inicial si no es servicio
      if (!product.is_service && Number(product.current_stock) > 0) {
        db.prepare(`
          INSERT INTO inventory_movements (
            product_id, movement_type, quantity, previous_stock, resulting_stock, user_id, notes
          ) VALUES (?, 'INITIAL', ?, 0, ?, ?, 'Inventario inicial al crear producto')
        `).run(newId, product.current_stock, product.current_stock, userId);
      }

      return newId;
    });

    return createTx();
  }

  static updateProduct(id: number, data: Partial<ProductInput> & { reason?: string }, userId = 1) {
    const db = getDb();
    const updateTx = db.transaction(() => {
      const current: any = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      if (!current) throw new Error('Producto no encontrado');

      const newCost = data.cost_price !== undefined ? Number(data.cost_price) : current.cost_price;
      const newPrice = data.sale_price !== undefined ? Number(data.sale_price) : current.sale_price;

      // Auditar historial si cambia el costo o el precio
      if (newCost !== current.cost_price || newPrice !== current.sale_price) {
        db.prepare(`
          INSERT INTO price_history (
            product_id, old_cost, new_cost, old_price, new_price, reason, user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, current.cost_price, newCost, current.sale_price, newPrice, data.reason || 'Actualización de precio', userId);
      }

      // Si se ajustó el stock manualmente
      if (data.current_stock !== undefined && Number(data.current_stock) !== current.current_stock) {
        const diff = Number(data.current_stock) - current.current_stock;
        const movementType = diff > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT';
        db.prepare(`
          INSERT INTO inventory_movements (
            product_id, movement_type, quantity, previous_stock, resulting_stock, user_id, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, movementType, Math.abs(diff), current.current_stock, Number(data.current_stock), userId, data.reason || 'Ajuste manual de inventario');
      }

      db.prepare(`
        UPDATE products SET
          category_id = COALESCE(@category_id, category_id),
          subcategory = CASE WHEN @subcategory IS NOT NULL THEN @subcategory ELSE subcategory END,
          sku = COALESCE(@sku, sku),
          name = COALESCE(@name, name),
          brand = COALESCE(@brand, brand),
          model = COALESCE(@model, model),
          cost_price = @cost_price,
          sale_price = @sale_price,
          current_stock = @current_stock,
          min_stock = COALESCE(@min_stock, min_stock),
          unit_type = COALESCE(@unit_type, unit_type),
          image_path = CASE WHEN @image_path IS NOT NULL THEN @image_path ELSE image_path END,
          is_service = COALESCE(@is_service, is_service),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = @id
      `).run({
        id,
        category_id: data.category_id !== undefined ? data.category_id : current.category_id,
        subcategory: data.subcategory !== undefined ? data.subcategory : current.subcategory,
        sku: data.sku || current.sku,
        name: data.name || current.name,
        brand: data.brand !== undefined ? data.brand : current.brand,
        model: data.model !== undefined ? data.model : current.model,
        cost_price: newCost,
        sale_price: newPrice,
        current_stock: data.current_stock !== undefined ? Number(data.current_stock) : current.current_stock,
        min_stock: data.min_stock !== undefined ? Number(data.min_stock) : current.min_stock,
        unit_type: data.unit_type || current.unit_type,
        image_path: data.image_path !== undefined ? data.image_path : null,
        is_service: data.is_service !== undefined ? (data.is_service ? 1 : 0) : current.is_service,
      });

      return this.getProductById(id);
    });

    return updateTx();
  }

  static deleteProduct(id: number) {
    const db = getDb();
    // Baja lógica para mantener integridad en ventas e historial
    return db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
  }

  static getPriceHistory(productId: number) {
    const db = getDb();
    return db.prepare(`
      SELECT ph.*, u.full_name as user_name
      FROM price_history ph
      LEFT JOIN users u ON ph.user_id = u.id
      WHERE ph.product_id = ?
      ORDER BY ph.created_at DESC
    `).all(productId);
  }

  static getKardex(productId: number) {
    const db = getDb();
    return db.prepare(`
      SELECT im.*, u.full_name as user_name
      FROM inventory_movements im
      LEFT JOIN users u ON im.user_id = u.id
      WHERE im.product_id = ?
      ORDER BY im.created_at DESC
    `).all(productId);
  }

  static getCategories() {
    const db = getDb();
    return db.prepare('SELECT * FROM categories ORDER BY name ASC').all();
  }

  static createCategory(name: string, description = '', color = '#06b6d4') {
    const db = getDb();
    return db.prepare('INSERT INTO categories (name, description, color) VALUES (?, ?, ?)').run(name, description, color);
  }
}
