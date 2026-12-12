import { CANONICAL_CATEGORIES } from '../utils/categories';
import { roundMoney, getLocalDateString } from '../utils/money';
import { DEMO_PRODUCTS, DEMO_CUSTOMERS, DEMO_BIKES } from './demoData';

declare const __RAINER_WEB_MODE__: boolean;
const useRemoteWebApi = typeof window !== 'undefined' && __RAINER_WEB_MODE__ && !window.electronAPI;
export const isRemoteWebMode = useRemoteWebApi;

async function remoteRequest(url: string, payload?: unknown) {
  const response = await fetch(url, {
    method: payload === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  let result: any = {};
  try {
    result = await response.json();
  } catch {
    result = {};
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 423) {
      window.dispatchEvent(new Event('rainer:auth-expired'));
    }
    throw new Error(result.message || `Error de conexión (${response.status}).`);
  }
  return result;
}

async function downloadRemoteFile(url: string) {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    let result: any = {};
    try { result = await response.json(); } catch {}
    throw new Error(result.message || `Error al descargar (${response.status}).`);
  }
  const fileName = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'respaldo.db';
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function createRemoteApi(): any {
  return new Proxy({}, {
    get: (_target, service: string) => {
      if (service === 'then') return undefined;
      return new Proxy({}, {
        get: (_service, method: string) => {
          if (method === 'then') return undefined;
          return (...args: any[]) => {
            if (service === 'lock' && method === 'getStatus') {
              return remoteRequest('/api/auth/status');
            }
            if (service === 'lock' && method === 'verifyPin') {
              return remoteRequest('/api/auth/login', { password: args[0] });
            }
            if (service === 'lock' && method === 'lockNow') {
              return remoteRequest('/api/auth/logout', {});
            }
            if (service === 'lock' && ['setupInitialPin', 'changePin', 'recoverWithCode'].includes(method)) {
              throw new Error('La contraseña web se configura en el PC anfitrión; esta acción no cambia el PIN local.');
            }
            if (service === 'backups' && method === 'create') {
              return remoteRequest('/api/rpc', { channel: `${service}:${method}`, args })
                .then(async (result) => {
                  if (result.downloadUrl) await downloadRemoteFile(result.downloadUrl);
                  return result;
                });
            }
            if (service === 'system' && method === 'openExternal') {
              const target = new URL(String(args[0]), window.location.href);
              if (!['https:', 'mailto:', 'tel:'].includes(target.protocol)) {
                throw new Error('Solo se permiten enlaces HTTPS, correo y teléfono.');
              }
              return Boolean(window.open(target.href, '_blank', 'noopener,noreferrer'));
            }
            if (service === 'system' || service === 'excel'
              || (service === 'backups' && method === 'restore')) {
              throw new Error('Esta operación requiere la aplicación del PC anfitrión.');
            }
            return remoteRequest('/api/rpc', { channel: `${service}:${method}`, args });
          };
        }
      });
    }
  });
}

if (useRemoteWebApi) {
  (window as any).electronAPI = createRemoteApi();
}

const isElectron = typeof window !== 'undefined' && Boolean((window as any).electronAPI);

function getStored(key: string, fallback: any) {
  if (typeof window === 'undefined') return fallback;
  
  if (key === 'categories') {
    const raw = localStorage.getItem(`rainerbikes_categories`);
    if (!raw) {
      localStorage.setItem(`rainerbikes_categories`, JSON.stringify(CANONICAL_CATEGORIES));
      return CANONICAL_CATEGORIES;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length !== 4) {
        localStorage.setItem(`rainerbikes_categories`, JSON.stringify(CANONICAL_CATEGORIES));
        return CANONICAL_CATEGORIES;
      }
      return parsed;
    } catch {
      localStorage.setItem(`rainerbikes_categories`, JSON.stringify(CANONICAL_CATEGORIES));
      return CANONICAL_CATEGORIES;
    }
  }

  const raw = localStorage.getItem(`rainerbikes_${key}`);
  if (!raw) {
    localStorage.setItem(`rainerbikes_${key}`, JSON.stringify(fallback));
    return fallback;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function setStored(key: string, val: any) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(`rainerbikes_${key}`, JSON.stringify(val));
  }
}

export const api = {
  // Bloqueo de Seguridad con PIN (FASE 6)
  lock: {
    getStatus: async () => {
      if (isElectron) return window.electronAPI.lock.getStatus();
      return { isLocked: false, isSetup: true, isTemporarilyBlocked: false, remainingCooldownSecs: 0, failedAttempts: 0, timeoutMinutes: 10 };
    },
    setupInitialPin: async (pin: string) => {
      if (isElectron) return window.electronAPI.lock.setupInitialPin(pin);
      return { success: true, recoveryCode: 'RBK-DEMO-2026' };
    },
    verifyPin: async (pin: string) => {
      if (isElectron) return window.electronAPI.lock.verifyPin(pin);
      return { success: true, isLocked: false };
    },
    changePin: async (cur: string, newPin: string) => {
      if (isElectron) return window.electronAPI.lock.changePin(cur, newPin);
      return { success: true };
    },
    recoverWithCode: async (code: string, newPin: string) => {
      if (isElectron) return window.electronAPI.lock.recoverWithCode(code, newPin);
      return { success: true };
    },
    lockNow: async () => {
      if (isElectron) return window.electronAPI.lock.lockNow();
      return { isLocked: true };
    }
  },

  // Productos & Inventario
  products: {
    getAll: async (search = '', categoryId?: number, onlyActive = true, subcategory?: string) => {
      if (isElectron) return window.electronAPI.products.getAll(search, categoryId, onlyActive, subcategory);
      let list = getStored('products', DEMO_PRODUCTS);
      if (categoryId) list = list.filter((p: any) => p.category_id === categoryId);
      if (subcategory && subcategory !== 'ALL') list = list.filter((p: any) => p.subcategory === subcategory);
      if (search.trim()) {
        const s = search.toLowerCase();
        list = list.filter((p: any) => p.name.toLowerCase().includes(s) || (p.sku && p.sku.toLowerCase().includes(s)) || (p.brand && p.brand.toLowerCase().includes(s)));
      }
      return list;
    },
    getLowStock: async () => {
      if (isElectron) return window.electronAPI.products.getLowStock();
      const list = getStored('products', DEMO_PRODUCTS);
      return list.filter((p: any) => !p.is_service && p.current_stock <= p.min_stock);
    },
    getById: async (id: number) => {
      if (isElectron) return window.electronAPI.products.getById(id);
      const list = getStored('products', DEMO_PRODUCTS);
      return list.find((p: any) => p.id === id) || null;
    },
    create: async (data: any) => {
      if (isElectron) return window.electronAPI.products.create(data);
      const list = getStored('products', DEMO_PRODUCTS);
      const newProd = {
        ...data,
        id: Date.now(),
        sku: data.sku || `SKU-${Date.now().toString().slice(-4)}`,
        current_stock: data.is_service ? 999 : Number(data.current_stock || 0),
        min_stock: Number(data.min_stock || 2),
        cost_price: Number(data.cost_price || 0),
        sale_price: Number(data.sale_price || 0),
        is_active: 1
      };
      list.unshift(newProd);
      setStored('products', list);
      return newProd;
    },
    update: async (id: number, data: any) => {
      if (isElectron) return window.electronAPI.products.update(id, data);
      const list = getStored('products', DEMO_PRODUCTS);
      const idx = list.findIndex((p: any) => p.id === id);
      if (idx > -1) {
        list[idx] = { ...list[idx], ...data };
        setStored('products', list);
        return list[idx];
      }
      return null;
    },
    delete: async (id: number) => {
      if (isElectron) return window.electronAPI.products.delete(id);
      const list = getStored('products', DEMO_PRODUCTS);
      const filtered = list.filter((p: any) => p.id !== id);
      setStored('products', filtered);
      return true;
    },
    getPriceHistory: async (id: number) => {
      if (isElectron) return window.electronAPI.products.getPriceHistory(id);
      return getStored(`price_hist_${id}`, [
        { id: 1, product_id: id, old_cost: 20.00, new_cost: 22.00, old_price: 35.00, new_price: 38.00, reason: 'Ajuste inicial', created_at: new Date().toISOString() }
      ]);
    },
    getKardex: async (id: number) => {
      if (isElectron) return window.electronAPI.products.getKardex(id);
      return getStored(`kardex_${id}`, [
        { id: 1, product_id: id, movement_type: 'INITIAL', quantity: 15, previous_stock: 0, resulting_stock: 15, notes: 'Inventario inicial', created_at: new Date().toISOString() }
      ]);
    },
    getCategories: async () => {
      if (isElectron) return window.electronAPI.products.getCategories();
      return getStored('categories', CANONICAL_CATEGORIES);
    },
    createCategory: async (name: string, desc = '', color = '#06b6d4') => {
      if (isElectron) return window.electronAPI.products.createCategory(name, desc, color);
      const cats = getStored('categories', CANONICAL_CATEGORIES);
      cats.push({ id: Date.now(), name, description: desc, color });
      setStored('categories', cats);
      return true;
    },
    importCatalog: async (products: any[]) => {
      if (isElectron) return window.electronAPI.products.importCatalog(products);
      const existing = getStored('products', DEMO_PRODUCTS);
      const importedList = products.map((p, i) => ({
        ...p,
        id: Date.now() + i,
        sku: p.sku || `IMP-${Date.now()}-${i}`,
        current_stock: Number(p.current_stock || 0),
        sale_price: Number(p.sale_price || 0),
        cost_price: Number(p.cost_price || 0),
        is_active: 1
      }));
      setStored('products', [...importedList, ...existing]);
      return { imported: products.length };
    }
  },

  // POS & Ventas
  pos: {
    processSale: async (payload: any) => {
      if (isElectron) return window.electronAPI.pos.processSale(payload);
      const sales = getStored('sales', []);
      const saleId = Date.now();
      const localDateKey = getLocalDateString(new Date(), '');
      const receiptNumber = `NV-${localDateKey}-${(sales.length + 1).toString().padStart(4, '0')}`;
      
      const subtotalRaw = roundMoney(payload.items.reduce((acc: number, it: any) => acc + (it.unit_price * it.quantity - (it.discount || 0)), 0));
      const discountAmount = roundMoney(Number(payload.discount_amount || 0));
      const subtotal = roundMoney(Math.max(0, subtotalRaw - discountAmount));
      const taxRate = roundMoney(Number(payload.tax_rate || 0));
      const taxAmount = taxRate > 0 ? roundMoney(subtotal * taxRate) : 0.0;
      const total = roundMoney(subtotal + taxAmount);

      const totalPaid = roundMoney(payload.payments.reduce((acc: number, p: any) => acc + roundMoney(Number(p.amount) || 0), 0));
      const changeAmount = roundMoney(Math.max(0, totalPaid - total));

      const customers = getStored('customers', DEMO_CUSTOMERS);
      const custObj = payload.customer_id ? customers.find((c: any) => c.id === payload.customer_id) : null;
      const custName = payload.customer_name || (custObj ? custObj.full_name : 'Consumidor Final');

      const newSale = {
        id: saleId,
        receipt_number: receiptNumber,
        tipo_documento: 'NOTA_VENTA',
        created_at: new Date().toISOString(),
        total,
        subtotal,
        discount_amount: discountAmount,
        tax_rate: taxRate,
        tax_amount: taxAmount,
        change_amount: changeAmount,
        customer_id: payload.customer_id || null,
        customer_name: custName,
        items: payload.items,
        payments: payload.payments,
        status: 'COMPLETED'
      };

      sales.unshift(newSale);
      setStored('sales', sales);

      // Si fue a crédito
      if (payload.payments.some((p: any) => p.payment_method === 'CREDIT') && payload.customer_id) {
        const debts = getStored('debts', []);
        const creditPay = payload.payments.find((p: any) => p.payment_method === 'CREDIT');
        debts.unshift({
          id: Date.now(),
          sale_id: saleId,
          sale_receipt_number: receiptNumber,
          customer_id: payload.customer_id,
          customer_name: custName,
          initial_amount: creditPay.amount,
          remaining_balance: creditPay.amount,
          status: 'PENDING',
          notes: `Crédito por Nota de Venta ${receiptNumber}`,
          created_at: new Date().toISOString(),
          payments: []
        });
        setStored('debts', debts);
      }

      return { saleId, receiptNumber, total, changeAmount, created_at: newSale.created_at };
    },
    getSales: async (start?: string, end?: string, custId?: number, method?: string) => {
      if (isElectron) return window.electronAPI.pos.getSales(start, end, custId, method);
      return getStored('sales', []);
    },
    getSaleDetails: async (id: number) => {
      if (isElectron) return window.electronAPI.pos.getSaleDetails(id);
      const sales = getStored('sales', []);
      return sales.find((x: any) => x.id === id) || null;
    },
    cancelSale: async (saleId: number, reason: string, userId = 1) => {
      if (isElectron) return window.electronAPI.pos.cancelSale(saleId, reason, userId);
      const sales = getStored('sales', []);
      const sale = sales.find((s: any) => s.id === saleId);
      if (sale) {
        sale.status = 'CANCELLED';
        sale.cancelled_reason = reason;
        sale.cancelled_at = new Date().toISOString();
        setStored('sales', sales);
      }
      return { success: true, saleId, shiftWasClosed: false };
    }
  },

  // Deudas y Créditos (FASE 4)
  debts: {
    getAll: async (customerId?: number, status?: string) => {
      if (isElectron) return window.electronAPI.debts.getAll(customerId, status);
      let list = getStored('debts', []);
      if (customerId) list = list.filter((d: any) => d.customer_id === customerId);
      if (status && status !== 'ALL') list = list.filter((d: any) => d.status === status);
      return list;
    },
    pay: async (debtId: number, amount: number, paymentMethod = 'CASH', referenceNumber = '', userId = 1, notes = '') => {
      if (isElectron) return window.electronAPI.debts.pay(debtId, amount, paymentMethod, referenceNumber, userId, notes);
      const debts = getStored('debts', []);
      const d = debts.find((x: any) => x.id === debtId);
      if (d) {
        const payAmt = roundMoney(amount);
        d.remaining_balance = roundMoney(Math.max(0, d.remaining_balance - payAmt));
        d.status = d.remaining_balance === 0 ? 'PAID' : 'PARTIALLY_PAID';
        d.payments = d.payments || [];
        d.payments.unshift({
          id: Date.now(),
          amount: payAmt,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          notes,
          created_at: new Date().toISOString()
        });
        setStored('debts', debts);
      }
      return { debtId, paidAmount: amount };
    }
  },

  // Taller y Órdenes de Trabajo
  workOrders: {
    getAll: async (status?: string, custId?: number) => {
      if (isElectron) return window.electronAPI.workOrders.getAll(status, custId);
      let orders = getStored('work_orders', [
        { id: 1, code: 'OT-2026-0001', customer_id: 1, customer_name: 'Carlos Mendoza Rivera', customer_phone: '0998112233', bike_brand: 'Trek', bike_model: 'Marlin 7', bike_color: 'Azul', diagnosis: 'Centrado de aro y cambio de pastillas', labor_cost: 20.00, parts_cost: 14.00, total_cost: 34.00, advance_payment: 0, status: 'READY', started_at: '2026-09-27T10:15:00', created_at: '2026-09-27T09:30:00', photos: [], recommended_maintenance_date: '2026-10-15' },
        { id: 2, code: 'OT-2026-0002', customer_id: 2, customer_name: 'Ana Lucía Morales', customer_phone: '0981445566', bike_brand: 'Giant', bike_model: 'Escape 3', bike_color: 'Negro', diagnosis: 'Mantenimiento preventivo general y engrase de maza', labor_cost: 45.00, parts_cost: 0.00, total_cost: 45.00, advance_payment: 10.00, status: 'IN_PROGRESS', started_at: '2026-09-27T11:20:00', created_at: '2026-09-27T10:45:00', photos: [], recommended_maintenance_date: '2026-11-20' },
      ]);
      if (status && status !== 'ALL') orders = orders.filter((o: any) => o.status === status);
      if (custId) orders = orders.filter((o: any) => o.customer_id === custId);
      return orders;
    },
    getById: async (id: number) => {
      if (isElectron) return window.electronAPI.workOrders.getById(id);
      const orders = getStored('work_orders', []);
      return orders.find((o: any) => o.id === id) || null;
    },
    create: async (data: any) => {
      if (isElectron) return window.electronAPI.workOrders.create(data);
      const orders = getStored('work_orders', []);
      const newOrd = {
        ...data,
        id: Date.now(),
        code: `OT-${new Date().getFullYear()}-${(orders.length + 1).toString().padStart(4, '0')}`,
        status: data.status || 'PENDING',
        photos: data.photos || [],
        created_at: new Date().toISOString()
      };
      orders.unshift(newOrd);
      setStored('work_orders', orders);
      return newOrd;
    },
    update: async (id: number, data: any) => {
      if (isElectron) return window.electronAPI.workOrders.update(id, data);
      const orders = getStored('work_orders', []);
      const idx = orders.findIndex((o: any) => o.id === id);
      if (idx > -1) {
        orders[idx] = { ...orders[idx], ...data };
        setStored('work_orders', orders);
        return orders[idx];
      }
      return null;
    },
    updateStatus: async (id: number, status: string) => {
      if (isElectron) return window.electronAPI.workOrders.updateStatus(id, status);
      const orders = getStored('work_orders', []);
      const o = orders.find((x: any) => x.id === id);
      if (o) {
        o.status = status;
        if (status === 'IN_PROGRESS' && !o.started_at) o.started_at = new Date().toISOString();
        if (status === 'DELIVERED' && !o.delivered_at) o.delivered_at = new Date().toISOString();
        setStored('work_orders', orders);
      }
      return o;
    },
    getReminders: async () => {
      if (isElectron) return window.electronAPI.workOrders.getReminders();
      return [{ id: 1, customer_name: 'Carlos Mendoza Rivera', bike_brand: 'Trek Marlin 7', recommended_maintenance_date: '15/10/2026' }];
    }
  },

  // Clientes y Bicicletas
  customers: {
    getAll: async (search = '') => {
      if (isElectron) return window.electronAPI.customers.getAll(search);
      let list = getStored('customers', DEMO_CUSTOMERS);
      if (search.trim()) {
        const s = search.toLowerCase();
        list = list.filter((c: any) => c.full_name.toLowerCase().includes(s) || (c.phone && c.phone.includes(s)));
      }
      return list;
    },
    getById: async (id: number) => {
      if (isElectron) return window.electronAPI.customers.getById(id);
      const custs = getStored('customers', DEMO_CUSTOMERS);
      const bikes = getStored('bikes', DEMO_BIKES).filter((b: any) => b.customer_id === id);
      const c = custs.find((x: any) => x.id === id);
      return c ? { ...c, bikes } : null;
    },
    create: async (data: any) => {
      if (isElectron) return window.electronAPI.customers.create(data);
      const custs = getStored('customers', DEMO_CUSTOMERS);
      const newC = { ...data, id: Date.now(), loyalty_points: 0 };
      custs.unshift(newC);
      setStored('customers', custs);
      return newC;
    },
    update: async (id: number, data: any) => {
      if (isElectron) return window.electronAPI.customers.update(id, data);
      const custs = getStored('customers', DEMO_CUSTOMERS);
      const idx = custs.findIndex((c: any) => c.id === id);
      if (idx > -1) {
        custs[idx] = { ...custs[idx], ...data };
        setStored('customers', custs);
        return custs[idx];
      }
      return null;
    },
    addBike: async (data: any) => {
      if (isElectron) return window.electronAPI.customers.addBike(data);
      const bikes = getStored('bikes', DEMO_BIKES);
      const newB = { ...data, id: Date.now() };
      bikes.unshift(newB);
      setStored('bikes', bikes);
      return newB;
    },
    getBikes: async (custId: number) => {
      if (isElectron) return window.electronAPI.customers.getBikes(custId);
      const bikes = getStored('bikes', DEMO_BIKES);
      return bikes.filter((b: any) => b.customer_id === custId);
    },
    adjustLoyaltyPoints: async (custId: number, points: number, desc = '') => {
      if (isElectron) return window.electronAPI.customers.adjustLoyaltyPoints(custId, points, desc);
      return null;
    }
  },

  // Caja y Turnos
  cashShift: {
    getCurrent: async () => {
      if (isElectron) return window.electronAPI.cashShift.getCurrent();
      return getStored('current_shift', { id: 1, status: 'OPEN', initial_cash: 100.0, opened_at: new Date().toISOString() });
    },
    open: async (initialCash: number, userId = 1, notes = '') => {
      if (isElectron) return window.electronAPI.cashShift.open(initialCash, userId, notes);
      const s = { id: Date.now(), status: 'OPEN', initial_cash: initialCash, notes, opened_at: new Date().toISOString() };
      setStored('current_shift', s);
      return s;
    },
    close: async (shiftId: number, actualCash: number, notes = '') => {
      if (isElectron) return window.electronAPI.cashShift.close(shiftId, actualCash, notes);
      setStored('current_shift', null);
      return { success: true };
    },
    getHistory: async (limit = 20) => {
      if (isElectron) return window.electronAPI.cashShift.getHistory(limit);
      return [];
    }
  },

  // Contabilidad y Gastos
  accounting: {
    getExpenses: async (start?: string, end?: string, catId?: number) => {
      if (isElectron) return window.electronAPI.accounting.getExpenses(start, end, catId);
      return getStored('expenses', []);
    },
    createExpense: async (data: any) => {
      if (isElectron) return window.electronAPI.accounting.createExpense(data);
      const exp = getStored('expenses', []);
      const newExp = { ...data, id: Date.now(), created_at: new Date().toISOString() };
      exp.unshift(newExp);
      setStored('expenses', exp);
      return newExp;
    },
    getExpenseCategories: async () => {
      if (isElectron) return window.electronAPI.accounting.getExpenseCategories();
      return [
        { id: 1, name: 'Alquiler del Local' },
        { id: 2, name: 'Servicios Básicos' },
        { id: 3, name: 'Herramientas e Insumos' },
        { id: 4, name: 'Otros Gastos' },
      ];
    },
    createExpenseCategory: async (name: string) => {
      if (isElectron) return window.electronAPI.accounting.createExpenseCategory(name);
      return true;
    },
    getSummary: async (start?: string, end?: string) => {
      if (isElectron) return window.electronAPI.accounting.getSummary(start || '', end || '');
      return { totalRevenue: 1250.00, totalCost: 620.00, totalExpenses: 150.00, netProfit: 480.00 };
    }
  },

  // Finanzas personales: ledger aislado de los ingresos y gastos del taller
  personalFinance: {
    getOverview: async (month: string) => {
      if (isElectron) return window.electronAPI.personalFinance.getOverview(month);
      const categories = getStored('personal_finance_categories', [
        { id: 1, entry_type: 'INCOME', name: 'Sueldo', is_system: 1 },
        { id: 2, entry_type: 'INCOME', name: 'Bonos y comisiones', is_system: 1 },
        { id: 3, entry_type: 'INCOME', name: 'Otros ingresos', is_system: 1 },
        { id: 4, entry_type: 'EXPENSE', name: 'Vivienda', is_system: 1 },
        { id: 5, entry_type: 'EXPENSE', name: 'Alimentación', is_system: 1 },
        { id: 6, entry_type: 'EXPENSE', name: 'Transporte', is_system: 1 },
        { id: 7, entry_type: 'EXPENSE', name: 'Servicios básicos', is_system: 1 },
        { id: 8, entry_type: 'EXPENSE', name: 'Salud', is_system: 1 },
        { id: 9, entry_type: 'EXPENSE', name: 'Educación', is_system: 1 },
        { id: 10, entry_type: 'EXPENSE', name: 'Deudas', is_system: 1 },
        { id: 11, entry_type: 'EXPENSE', name: 'Ocio', is_system: 1 },
        { id: 12, entry_type: 'EXPENSE', name: 'Otros gastos', is_system: 1 },
      ]);
      const allEntries = getStored('personal_finance_entries', []);
      const entries = allEntries.filter((entry: any) => entry.status === 'ACTIVE' && String(entry.entry_date).startsWith(month));
      const income = roundMoney(entries.filter((entry: any) => entry.entry_type === 'INCOME').reduce((total: number, entry: any) => total + roundMoney(entry.amount), 0));
      const expenses = roundMoney(entries.filter((entry: any) => entry.entry_type === 'EXPENSE').reduce((total: number, entry: any) => total + roundMoney(entry.amount), 0));
      const budgets = getStored('personal_monthly_budgets', []).filter((budget: any) => budget.month_key === month).map((budget: any) => ({
        ...budget,
        category_name: categories.find((category: any) => category.id === budget.category_id)?.name || 'Categoría',
        spent: roundMoney(entries.filter((entry: any) => entry.entry_type === 'EXPENSE' && entry.category_id === budget.category_id).reduce((total: number, entry: any) => total + roundMoney(entry.amount), 0)),
      }));
      return {
        month,
        summary: { income, expenses, available: roundMoney(income - expenses), movement_count: entries.length },
        entries: entries.map((entry: any) => ({
          ...entry,
          category_name: categories.find((category: any) => category.id === entry.category_id)?.name || 'Categoría',
        })),
        categories,
        budgets,
        recurring_rules: getStored('personal_recurring_rules', []).filter((rule: any) => rule.is_active),
      };
    },
    createEntry: async (data: any) => {
      if (isElectron) return window.electronAPI.personalFinance.createEntry(data);
      const entries = getStored('personal_finance_entries', []);
      const category = getStored('personal_finance_categories', []).find((item: any) => item.id === Number(data.category_id));
      if (!category || category.entry_type !== data.entry_type || Number(data.amount) <= 0) throw new Error('Revisa el tipo, la categoría y el monto.');
      const entry = { ...data, id: Date.now(), amount: roundMoney(data.amount), source_type: data.source_type || 'PERSONAL', status: 'ACTIVE', owner_draw_id: data.source_type === 'BUSINESS_DRAW' ? Date.now() : null, created_at: new Date().toISOString() };
      entries.unshift(entry);
      setStored('personal_finance_entries', entries);
      return entry;
    },
    voidEntry: async (entryId: number, reason: string) => {
      if (isElectron) return window.electronAPI.personalFinance.voidEntry(entryId, reason);
      const entries = getStored('personal_finance_entries', []);
      const entry = entries.find((item: any) => item.id === entryId && item.status === 'ACTIVE');
      if (!entry || !reason.trim()) throw new Error('Selecciona el movimiento e indica el motivo de anulación.');
      entry.status = 'VOIDED';
      entry.void_reason = reason.trim();
      entry.voided_at = new Date().toISOString();
      setStored('personal_finance_entries', entries);
      return { success: true, id: entryId };
    },
    createCategory: async (entryType: 'INCOME' | 'EXPENSE', name: string) => {
      if (isElectron) return window.electronAPI.personalFinance.createCategory(entryType, name);
      const categories = getStored('personal_finance_categories', []);
      const cleanedName = name.trim();
      if (!cleanedName || categories.some((item: any) => item.entry_type === entryType && item.name.toLowerCase() === cleanedName.toLowerCase())) {
        throw new Error('Escribe un nombre nuevo para la categoría.');
      }
      const category = { id: Date.now(), entry_type: entryType, name: cleanedName, is_system: 0 };
      categories.push(category);
      setStored('personal_finance_categories', categories);
      return category;
    },
    saveBudget: async (month: string, categoryId: number, amount: number) => {
      if (isElectron) return window.electronAPI.personalFinance.saveBudget(month, categoryId, amount);
      const budgets = getStored('personal_monthly_budgets', []);
      const limit = roundMoney(amount);
      if (limit <= 0) throw new Error('El presupuesto debe ser mayor que cero.');
      const existing = budgets.find((item: any) => item.month_key === month && item.category_id === categoryId);
      if (existing) existing.limit_amount = limit;
      else budgets.push({ id: Date.now(), month_key: month, category_id: categoryId, limit_amount: limit });
      setStored('personal_monthly_budgets', budgets);
      return { success: true };
    },
    removeBudget: async (month: string, categoryId: number) => {
      if (isElectron) return window.electronAPI.personalFinance.removeBudget(month, categoryId);
      setStored('personal_monthly_budgets', getStored('personal_monthly_budgets', []).filter((item: any) => !(item.month_key === month && item.category_id === categoryId)));
      return true;
    },
    createRecurringRule: async (data: any) => {
      if (isElectron) return window.electronAPI.personalFinance.createRecurringRule(data);
      const rules = getStored('personal_recurring_rules', []);
      const category = getStored('personal_finance_categories', []).find((item: any) => item.id === Number(data.category_id));
      if (!category || category.entry_type !== data.entry_type || Number(data.amount) <= 0) throw new Error('Revisa la categoría y el monto recurrente.');
      const rule = { ...data, id: Date.now(), amount: roundMoney(data.amount), is_active: 1 };
      rules.unshift(rule);
      setStored('personal_recurring_rules', rules);
      return rule;
    },
    confirmRecurringRule: async (ruleId: number, entryDate?: string) => {
      if (isElectron) return window.electronAPI.personalFinance.confirmRecurringRule(ruleId, entryDate);
      const rules = getStored('personal_recurring_rules', []);
      const rule = rules.find((item: any) => item.id === ruleId && item.is_active);
      if (!rule) throw new Error('No se encontró el recordatorio recurrente.');
      const entry = await api.personalFinance.createEntry({ ...rule, entry_date: entryDate || rule.next_due_date, source_type: rule.source_type || 'PERSONAL' });
      const next = new Date(`${rule.next_due_date}T12:00:00`);
      if (rule.cadence === 'WEEKLY') next.setDate(next.getDate() + 7);
      else if (rule.cadence === 'BIWEEKLY') next.setDate(next.getDate() + 14);
      else if (rule.cadence === 'YEARLY') next.setFullYear(next.getFullYear() + 1);
      else next.setMonth(next.getMonth() + 1);
      rule.next_due_date = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
      setStored('personal_recurring_rules', rules);
      return entry;
    },
    setRecurringRuleActive: async (ruleId: number, active: boolean) => {
      if (isElectron) return window.electronAPI.personalFinance.setRecurringRuleActive(ruleId, active);
      const rules = getStored('personal_recurring_rules', []);
      const rule = rules.find((item: any) => item.id === ruleId);
      if (!rule) throw new Error('No se encontró el recordatorio recurrente.');
      rule.is_active = active ? 1 : 0;
      setStored('personal_recurring_rules', rules);
      return { success: true, is_active: Boolean(rule.is_active) };
    }
  },

  // Compras y Proveedores
  purchases: {
    getSuppliers: async () => {
      if (isElectron) return window.electronAPI.purchases.getSuppliers();
      return [
        { id: 1, name: 'Importadora CicloPartes del Ecuador', contact_name: 'Juan Pérez', phone: '099112233' },
        { id: 2, name: 'Distribuidora Shimano & Maxxis', contact_name: 'Marcos Ruiz', phone: '098445566' }
      ];
    },
    createSupplier: async (name: string, contact?: string, phone?: string, email?: string, ruc?: string) => {
      if (isElectron) return window.electronAPI.purchases.createSupplier(name, contact, phone, email, ruc);
      return true;
    },
    register: async (data: any) => {
      if (isElectron) return window.electronAPI.purchases.register(data);
      return true;
    },
    getAll: async () => {
      if (isElectron) return window.electronAPI.purchases.getAll();
      return getStored('purchases', []);
    }
  },

  // Configuración & Backups
  settings: {
    getAll: async () => {
      if (isElectron) return window.electronAPI.settings.getAll();
      return getStored('settings', {
        business_name: "Rainer Bike's",
        business_slogan: 'Repuestos y Mantenimiento',
        phone: '099 123 4567',
        address: 'Ecuador',
        tax_rate: '0.0',
        receipt_type: 'NOTA_VENTA',
        lock_timeout_minutes: '10',
        whatsapp_ready_template: "¡Hola {cliente}! Te saludamos de RainerBike's 🚲. Tu bicicleta ({bicicleta}) ya se encuentra LISTA para retiro. Total: {total}. ¡Te esperamos!",
        whatsapp_reminder_template: "¡Hola {cliente}! Te saludamos de RainerBike's 🚲. Tu bicicleta ({bicicleta}) ya cumplió su periodo para mantenimiento preventivo. ¡Visítanos para mantenerla al 100%!"
      });
    },
    update: async (data: any) => {
      if (isElectron) return window.electronAPI.settings.update(data);
      const current = getStored('settings', {});
      const merged = { ...current, ...data };
      setStored('settings', merged);
      return merged;
    }
  },

  backups: {
    create: async (type = 'MANUAL') => {
      if (isElectron) return window.electronAPI.backups.create(type);
      return { filePath: 'backup.db', sizeBytes: 52400, secondaryCopied: false };
    },
    getList: async () => {
      if (isElectron) return window.electronAPI.backups.getList();
      return getStored('backups', []);
    },
    restore: async (filePath: string) => {
      if (isElectron) return window.electronAPI.backups.restore(filePath);
      return { success: true };
    },
    checkHealth: async () => {
      if (isElectron) return window.electronAPI.backups.checkHealth();
      return { daysSinceLast: 0, isOutdated: false, hasSecondary: false };
    }
  },

  // Exportación Excel
  excel: {
    exportSales: async (start: string, end: string) => {
      if (isElectron) return window.electronAPI.excel.exportSales(start, end);
      return { success: true, filePath: `Ventas_${start}_${end}.xlsx` };
    },
    exportInventory: async () => {
      if (isElectron) return window.electronAPI.excel.exportInventory();
      return { success: true, filePath: 'Inventario.xlsx' };
    },
    exportBalance: async (start: string, end: string) => {
      if (isElectron) return window.electronAPI.excel.exportBalance(start, end);
      return { success: true, filePath: 'Balance.xlsx' };
    }
  },

  system: {
    openPath: async (targetPath: string) => {
      if (isElectron) return window.electronAPI.system.openPath(targetPath);
      return true;
    },
    showItemInFolder: async (targetPath: string) => {
      if (isElectron) return window.electronAPI.system.showItemInFolder(targetPath);
      return true;
    },
    selectFolder: async () => {
      if (isElectron) return window.electronAPI.system.selectFolder();
      return null;
    },
    openExternal: async (url: string) => {
      if (isElectron) return window.electronAPI.system.openExternal(url);
      window.open(url, 'rainerbikes_whatsapp');
      return true;
    }
  }
};
