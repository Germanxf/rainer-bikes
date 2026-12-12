import { getDb } from '../db/connection';

export interface CustomerInput {
  full_name: string;
  phone?: string;
  email?: string;
  document_id?: string;
  address?: string;
  notes?: string;
}

export interface CustomerBikeInput {
  customer_id: number;
  brand: string;
  model?: string;
  color?: string;
  serial_number?: string;
  wheel_size?: string;
  transmission?: string;
  image_path?: string | null;
  notes?: string;
}

export class CustomerService {
  static getAllCustomers(search = '') {
    const db = getDb();
    let query = `
      SELECT c.*,
             COUNT(DISTINCT cb.id) as bikes_count,
             COUNT(DISTINCT s.id) as sales_count,
             COALESCE(SUM(s.total), 0) as total_spent
      FROM customers c
      LEFT JOIN customer_bikes cb ON c.id = cb.customer_id
      LEFT JOIN sales s ON c.id = s.customer_id AND s.status = 'COMPLETED'
      WHERE 1=1
    `;
    const params: any[] = [];

    if (search.trim()) {
      query += ` AND (c.full_name LIKE ? OR c.phone LIKE ? OR c.document_id LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    query += ` GROUP BY c.id ORDER BY c.full_name ASC`;
    return db.prepare(query).all(...params);
  }

  static getCustomerById(id: number) {
    const db = getDb();
    const customer: any = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!customer) return null;

    const bikes = db.prepare('SELECT * FROM customer_bikes WHERE customer_id = ? ORDER BY created_at DESC').all(id);
    const recentSales = db.prepare('SELECT * FROM sales WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10').all(id);
    const recentOrders = db.prepare(`
      SELECT wo.*, cb.brand as bike_brand, cb.model as bike_model, cb.image_path as bike_image
      FROM work_orders wo
      JOIN customer_bikes cb ON wo.bike_id = cb.id
      WHERE wo.customer_id = ?
      ORDER BY wo.created_at DESC LIMIT 10
    `).all(id);
    const loyaltyHistory = db.prepare('SELECT * FROM loyalty_transactions WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10').all(id);

    return {
      ...customer,
      bikes,
      recentSales,
      recentOrders,
      loyaltyHistory
    };
  }

  static createCustomer(input: CustomerInput) {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO customers (full_name, phone, email, document_id, address, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      input.full_name,
      input.phone || null,
      input.email || null,
      input.document_id || null,
      input.address || null,
      input.notes || null
    );
    return this.getCustomerById(Number(result.lastInsertRowid));
  }

  static updateCustomer(id: number, input: Partial<CustomerInput>) {
    const db = getDb();
    db.prepare(`
      UPDATE customers SET
        full_name = COALESCE(?, full_name),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        document_id = COALESCE(?, document_id),
        address = COALESCE(?, address),
        notes = COALESCE(?, notes)
      WHERE id = ?
    `).run(
      input.full_name ?? null,
      input.phone ?? null,
      input.email ?? null,
      input.document_id ?? null,
      input.address ?? null,
      input.notes ?? null,
      id
    );
    return this.getCustomerById(id);
  }

  static addCustomerBike(input: CustomerBikeInput) {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO customer_bikes (
        customer_id, brand, model, color, serial_number, wheel_size, transmission, image_path, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      input.customer_id,
      input.brand,
      input.model || null,
      input.color || null,
      input.serial_number || null,
      input.wheel_size || null,
      input.transmission || null,
      input.image_path || null,
      input.notes || null
    );
    return db.prepare('SELECT * FROM customer_bikes WHERE id = ?').get(result.lastInsertRowid);
  }

  static getCustomerBikes(customerId: number) {
    const db = getDb();
    return db.prepare('SELECT * FROM customer_bikes WHERE customer_id = ? ORDER BY created_at DESC').all(customerId);
  }

  static adjustLoyaltyPoints(customerId: number, pointsChange: number, description: string) {
    const db = getDb();
    const customer: any = db.prepare('SELECT loyalty_points FROM customers WHERE id = ?').get(customerId);
    if (!customer) throw new Error('Cliente no encontrado');

    const currentPoints = Number(customer.loyalty_points) || 0;
    const newPoints = Math.max(0, currentPoints + pointsChange);

    db.prepare('UPDATE customers SET loyalty_points = ? WHERE id = ?').run(newPoints, customerId);
    db.prepare(`
      INSERT INTO loyalty_transactions (customer_id, points_change, description)
      VALUES (?, ?, ?)
    `).run(customerId, pointsChange, description || 'Ajuste manual de puntos');

    return this.getCustomerById(customerId);
  }
}
