import { contextBridge, ipcRenderer } from 'electron';

const api = {
  // Bloqueo de Seguridad con PIN
  lock: {
    getStatus: () => ipcRenderer.invoke('lock:getStatus'),
    setupInitialPin: (pin: string) => ipcRenderer.invoke('lock:setupInitialPin', pin),
    verifyPin: (pin: string) => ipcRenderer.invoke('lock:verifyPin', pin),
    changePin: (currentPin: string, newPin: string) => ipcRenderer.invoke('lock:changePin', currentPin, newPin),
    recoverWithCode: (recoveryCode: string, newPin: string) => ipcRenderer.invoke('lock:recoverWithCode', recoveryCode, newPin),
    lockNow: () => ipcRenderer.invoke('lock:lockNow'),
  },
  // Productos & Inventario
  products: {
    getAll: (search?: string, catId?: number, onlyActive?: boolean, subcat?: string) => ipcRenderer.invoke('products:getAll', search, catId, onlyActive, subcat),
    getLowStock: () => ipcRenderer.invoke('products:getLowStock'),
    getById: (id: number) => ipcRenderer.invoke('products:getById', id),
    create: (data: any) => ipcRenderer.invoke('products:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('products:update', id, data),
    delete: (id: number) => ipcRenderer.invoke('products:delete', id),
    getPriceHistory: (id: number) => ipcRenderer.invoke('products:getPriceHistory', id),
    getKardex: (id: number) => ipcRenderer.invoke('products:getKardex', id),
    getCategories: () => ipcRenderer.invoke('products:getCategories'),
    createCategory: (name: string, desc?: string, color?: string) => ipcRenderer.invoke('products:createCategory', name, desc, color),
    importCatalog: (products: any[]) => ipcRenderer.invoke('products:importCatalog', products),
  },
  // POS & Ventas
  pos: {
    processSale: (payload: any) => ipcRenderer.invoke('pos:processSale', payload),
    getSales: (start?: string, end?: string, custId?: number, method?: string) => ipcRenderer.invoke('pos:getSales', start, end, custId, method),
    getSaleDetails: (id: number) => ipcRenderer.invoke('pos:getSaleDetails', id),
    cancelSale: (saleId: number, reason: string, userId?: number) => ipcRenderer.invoke('pos:cancelSale', saleId, reason, userId),
  },
  // Crédito y Cuentas por Cobrar (Fiado)
  debts: {
    getAll: (customerId?: number, status?: string) => ipcRenderer.invoke('debts:getAll', customerId, status),
    pay: (debtId: number, amount: number, paymentMethod?: string, referenceNumber?: string, userId?: number, notes?: string) =>
      ipcRenderer.invoke('debts:pay', debtId, amount, paymentMethod, referenceNumber, userId, notes),
  },
  // Órdenes de trabajo de Taller
  workOrders: {
    getAll: (status?: string, custId?: number) => ipcRenderer.invoke('workOrders:getAll', status, custId),
    getById: (id: number) => ipcRenderer.invoke('workOrders:getById', id),
    create: (data: any) => ipcRenderer.invoke('workOrders:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('workOrders:update', id, data),
    updateStatus: (id: number, status: string) => ipcRenderer.invoke('workOrders:updateStatus', id, status),
    getReminders: () => ipcRenderer.invoke('workOrders:getReminders'),
  },
  // Clientes y Bicicletas
  customers: {
    getAll: (search?: string) => ipcRenderer.invoke('customers:getAll', search),
    getById: (id: number) => ipcRenderer.invoke('customers:getById', id),
    create: (data: any) => ipcRenderer.invoke('customers:create', data),
    update: (id: number, data: any) => ipcRenderer.invoke('customers:update', id, data),
    addBike: (data: any) => ipcRenderer.invoke('customers:addBike', data),
    getBikes: (custId: number) => ipcRenderer.invoke('customers:getBikes', custId),
    adjustLoyaltyPoints: (custId: number, points: number, desc?: string) => ipcRenderer.invoke('customers:adjustLoyaltyPoints', custId, points, desc),
  },
  // Caja y turnos
  cashShift: {
    getCurrent: () => ipcRenderer.invoke('cashShift:getCurrent'),
    open: (initialCash: number, userId?: number, notes?: string) => ipcRenderer.invoke('cashShift:open', initialCash, userId, notes),
    close: (shiftId: number, actualCash: number, notes?: string) => ipcRenderer.invoke('cashShift:close', shiftId, actualCash, notes),
    getHistory: (limit?: number) => ipcRenderer.invoke('cashShift:getHistory', limit),
  },
  // Contabilidad y Gastos
  accounting: {
    getExpenses: (start?: string, end?: string, catId?: number) => ipcRenderer.invoke('accounting:getExpenses', start, end, catId),
    createExpense: (data: any) => ipcRenderer.invoke('accounting:createExpense', data),
    getExpenseCategories: () => ipcRenderer.invoke('accounting:getExpenseCategories'),
    createExpenseCategory: (name: string) => ipcRenderer.invoke('accounting:createExpenseCategory', name),
    getSummary: (start: string, end: string) => ipcRenderer.invoke('accounting:getSummary', start, end),
  },
  // Finanzas personales: datos separados de la contabilidad del taller
  personalFinance: {
    getOverview: (month: string) => ipcRenderer.invoke('personalFinance:getOverview', month),
    createEntry: (data: any) => ipcRenderer.invoke('personalFinance:createEntry', data),
    voidEntry: (entryId: number, reason: string) => ipcRenderer.invoke('personalFinance:voidEntry', entryId, reason),
    createCategory: (entryType: 'INCOME' | 'EXPENSE', name: string) => ipcRenderer.invoke('personalFinance:createCategory', entryType, name),
    saveBudget: (month: string, categoryId: number, amount: number) => ipcRenderer.invoke('personalFinance:saveBudget', month, categoryId, amount),
    removeBudget: (month: string, categoryId: number) => ipcRenderer.invoke('personalFinance:removeBudget', month, categoryId),
    createRecurringRule: (data: any) => ipcRenderer.invoke('personalFinance:createRecurringRule', data),
    confirmRecurringRule: (ruleId: number, entryDate?: string) => ipcRenderer.invoke('personalFinance:confirmRecurringRule', ruleId, entryDate),
    setRecurringRuleActive: (ruleId: number, active: boolean) => ipcRenderer.invoke('personalFinance:setRecurringRuleActive', ruleId, active),
  },
  // Compras y Proveedores
  purchases: {
    getSuppliers: () => ipcRenderer.invoke('purchases:getSuppliers'),
    createSupplier: (name: string, contact?: string, phone?: string, email?: string, ruc?: string) =>
      ipcRenderer.invoke('purchases:createSupplier', name, contact, phone, email, ruc),
    register: (data: any) => ipcRenderer.invoke('purchases:register', data),
    getAll: () => ipcRenderer.invoke('purchases:getAll'),
  },
  // Configuración y Respaldos
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    update: (data: any) => ipcRenderer.invoke('settings:update', data),
  },
  backups: {
    create: (type?: string) => ipcRenderer.invoke('backups:create', type),
    getList: () => ipcRenderer.invoke('backups:getList'),
    restore: (filePath: string) => ipcRenderer.invoke('backups:restore', filePath),
    checkHealth: () => ipcRenderer.invoke('backups:checkHealth'),
  },
  // Exportación Excel
  excel: {
    exportSales: (start: string, end: string) => ipcRenderer.invoke('excel:exportSales', start, end),
    exportInventory: () => ipcRenderer.invoke('excel:exportInventory'),
    exportBalance: (start: string, end: string) => ipcRenderer.invoke('excel:exportBalance', start, end),
  },
  // Utilidades del Sistema
  system: {
    openPath: (targetPath: string) => ipcRenderer.invoke('system:openPath', targetPath),
    showItemInFolder: (targetPath: string) => ipcRenderer.invoke('system:showItemInFolder', targetPath),
    selectFolder: () => ipcRenderer.invoke('system:selectFolder'),
    openExternal: (url: string) => ipcRenderer.invoke('system:openExternal', url),
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type ElectronAPI = typeof api;
