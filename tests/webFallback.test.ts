import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

let api: any;
const storage = new Map<string, string>();

const localStorageMock = {
  getItem: (key: string) => (storage.has(key) ? storage.get(key)! : null),
  setItem: (key: string, value: string) => { storage.set(key, value); },
  removeItem: (key: string) => { storage.delete(key); },
  clear: () => storage.clear(),
  key: (index: number) => Array.from(storage.keys())[index] ?? null,
  get length() { return storage.size; }
};

beforeAll(async () => {
  (globalThis as any).window = { localStorage: localStorageMock };
  (globalThis as any).localStorage = localStorageMock;
  ({ api } = await import('../src/services/api'));
});

beforeEach(() => {
  storage.clear();
});

describe('Fallback web local (sin backend /api)', () => {
  it('debe aplicar crédito acotado al saldo, descontar stock y permitir abonos parciales', async () => {
    const products = await api.products.getAll();
    const product = products.find((item: any) => item.id === 1);
    expect(product).toBeDefined();

    const sale = await api.pos.processSale({
      customer_id: 1,
      customer_name: 'Carlos Mendoza Rivera',
      items: [{ product_id: 1, quantity: 1, unit_price: product.sale_price }],
      payments: [
        { payment_method: 'CASH', amount: 1 },
        { payment_method: 'CREDIT', amount: 2.5 }
      ]
    });

    expect(sale.total).toBe(3.5);

    const debts = await api.debts.getAll(undefined, 'ALL');
    const debt = debts.find((item: any) => item.sale_id === sale.saleId);
    expect(debt).toBeDefined();
    expect(debt.remaining_balance).toBe(2.5);
    expect(debt.status).toBe('PENDING');

    const afterSale = await api.products.getById(1);
    expect(afterSale.current_stock).toBe(product.current_stock - 1);

    const partial = await api.debts.pay(debt.id, 1, 'CASH', '', 1, 'Abono');
    expect(partial.status).toBe('PARTIAL');
    expect(partial.remainingBalance).toBe(1.5);

    await expect(api.debts.pay(debt.id, 5, 'CASH')).rejects.toThrow(/no puede superar el saldo pendiente/);
  });

  it('debe rechazar un crédito superior al saldo realmente financiado', async () => {
    await expect(api.pos.processSale({
      customer_id: 1,
      items: [{ product_id: 1, quantity: 1, unit_price: 3.5 }],
      payments: [
        { payment_method: 'CASH', amount: 3 },
        { payment_method: 'CREDIT', amount: 1 }
      ]
    })).rejects.toThrow(/excede el saldo a financiar/);
  });

  it('debe redondear compras y actualizar stock/costo promedio en el fallback', async () => {
    const before = await api.products.getById(1);
    const result = await api.purchases.register({
      invoice_number: 'TEST-WEB',
      items: [{ product_id: 1, quantity: 3, unit_cost: 0.1, subtotal: 0.30000000000000004 }]
    });

    expect(result.total).toBe(0.3);
    const after = await api.products.getById(1);
    expect(after.current_stock).toBe(before.current_stock + 3);

    const purchases = await api.purchases.getAll();
    expect(purchases[0].total).toBe(0.3);
    expect(purchases[0].items_count).toBe(1);
  });

  it('debe descontar y devolver stock al mover una orden de taller a IN_PROGRESS/CANCELLED', async () => {
    const before = await api.products.getById(1);
    const order = await api.workOrders.create({
      customer_id: 1,
      bike_id: 1,
      diagnosis: 'Prueba web',
      labor_cost: 10,
      advance_payment: 0,
      status: 'IN_PROGRESS',
      items: [{ product_id: 1, quantity: 2, unit_price: 3.5, subtotal: 7 }]
    });

    expect(order.total_cost).toBe(17);
    const inProgress = await api.products.getById(1);
    expect(inProgress.current_stock).toBe(before.current_stock - 2);

    await api.workOrders.updateStatus(order.id, 'CANCELLED');
    const restored = await api.products.getById(1);
    expect(restored.current_stock).toBe(before.current_stock);
  });
});
