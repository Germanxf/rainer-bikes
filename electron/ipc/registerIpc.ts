import { ipcMain, dialog, BrowserWindow, shell, app } from 'electron';
import fs from 'fs';
import path from 'path';
import { ProductService } from '../services/ProductService';
import { PosService } from '../services/PosService';
import { WorkOrderService } from '../services/WorkOrderService';
import { CustomerService } from '../services/CustomerService';
import { CashShiftService } from '../services/CashShiftService';
import { AccountingService } from '../services/AccountingService';
import { PersonalFinanceService } from '../services/PersonalFinanceService';
import { PurchasesService } from '../services/PurchasesService';
import { ExcelExportService } from '../services/ExcelExportService';
import { BackupService } from '../services/BackupService';
import { SettingsService } from '../services/SettingsService';
import { LockService } from '../services/LockService';
import { DebtService } from '../services/DebtService';
import { getDb } from '../db/connection';
import { roundMoney } from '../utils/money';

type IpcHandler = (event: any, ...args: any[]) => any;
const apiHandlers = new Map<string, { ipc: IpcHandler; web: IpcHandler }>();

function registerHandler(channel: string, handler: IpcHandler, webHandler = handler) {
  apiHandlers.set(channel, { ipc: handler, web: webHandler });
  ipcMain.handle(channel, handler);
}

export function invokeApiHandler(channel: string, args: any[] = [], transport: 'ipc' | 'web' = 'ipc') {
  const handlers = apiHandlers.get(channel);
  if (!handlers) {
    throw new Error(`Operación no disponible: ${channel}`);
  }
  return handlers[transport](undefined, ...args);
}

function getExportDirectory(subfolder: string): string {
  try {
    const settings = SettingsService.getAllSettings();
    let baseDir = settings?.backup_folder_path;
    if (!baseDir || !fs.existsSync(baseDir)) {
      baseDir = path.join(app.getPath('desktop'), 'RainerBikes_Descargas');
    }
    const targetDir = path.join(baseDir, subfolder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    return targetDir;
  } catch {
    const fallback = path.join(process.cwd(), 'RainerBikes_Descargas', subfolder);
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

/**
 * Envoltorio de seguridad IPC:
 * Si la aplicación está bloqueada por PIN, se rechaza cualquier operación de datos.
 */
function secureHandle(channel: string, handler: (...args: any[]) => any) {
  const ipcHandler = async (event: any, ...args: any[]) => {
    // Los canales de autenticación/PIN siempre están permitidos
    if (!channel.startsWith('lock:')) {
      if (LockService.isCurrentlyLocked()) {
        throw new Error('ACCESO DENEGADO: El sistema se encuentra bloqueado por PIN de seguridad.');
      }
    }
    return handler(event, ...args);
  };
  registerHandler(channel, ipcHandler, handler);
}

export function registerIpcHandlers() {
  // 0. BLOQUEO DE PANTALLA Y SEGURIDAD CON PIN (FASE 6)
  registerHandler('lock:getStatus', () => LockService.getStatus());
  registerHandler('lock:setupInitialPin', (_, pin: string) => LockService.setupInitialPin(pin));
  registerHandler('lock:verifyPin', (_, pin: string) => LockService.verifyPin(pin));
  registerHandler('lock:changePin', (_, curPin: string, newPin: string) => LockService.changePin(curPin, newPin));
  registerHandler('lock:recoverWithCode', (_, code: string, newPin: string) => LockService.recoverWithCode(code, newPin));
  registerHandler('lock:lockNow', () => LockService.lock());

  // 1. PRODUCTOS & INVENTARIO
  secureHandle('products:getAll', (_, search, catId, onlyActive, subcat) => ProductService.getAllProducts(search, catId, onlyActive ?? true, subcat));
  secureHandle('products:getLowStock', () => ProductService.getLowStockProducts());
  secureHandle('products:getById', (_, id) => ProductService.getProductById(id));
  secureHandle('products:create', (_, data) => ProductService.createProduct(data));
  secureHandle('products:update', (_, id, data) => ProductService.updateProduct(id, data));
  secureHandle('products:delete', (_, id) => ProductService.deleteProduct(id));
  secureHandle('products:getPriceHistory', (_, id) => ProductService.getPriceHistory(id));
  secureHandle('products:getKardex', (_, id) => ProductService.getKardex(id));
  secureHandle('products:getCategories', () => ProductService.getCategories());
  secureHandle('products:createCategory', (_, name, desc, color) => ProductService.createCategory(name, desc, color));
  
  // Importador de catálogo CSV/Excel
  secureHandle('products:importCatalog', (_, productsList: any[]) => {
    const db = getDb();
    const importTx = db.transaction(() => {
      let imported = 0;
      const insertStmt = db.prepare(`
        INSERT INTO products (
          category_id, sku, name, brand, model, cost_price, sale_price,
          current_stock, min_stock, unit_type, subcategory, is_service, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);

      for (const p of productsList) {
        if (!p.name) continue;
        const catId = p.category_id || 1;
        const sku = p.sku || `IMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const costPrice = roundMoney(p.cost_price || 0);
        const salePrice = roundMoney(p.sale_price || 0);
        const stock = Math.max(0, Number(p.current_stock) || 0);
        const minStock = Math.max(0, Number(p.min_stock) || 2);
        const isService = p.is_service ? 1 : 0;

        insertStmt.run(
          catId,
          sku,
          p.name,
          p.brand || '',
          p.model || '',
          costPrice,
          salePrice,
          stock,
          minStock,
          p.unit_type || 'unit',
          p.subcategory || '',
          isService
        );
        imported++;
      }
      return { imported };
    });
    return importTx();
  });

  // 2. POS & VENTAS
  secureHandle('pos:processSale', (_, payload) => PosService.processSale(payload));
  secureHandle('pos:getSales', (_, start, end, custId, method) => PosService.getSales(start, end, custId, method));
  secureHandle('pos:getSaleDetails', (_, id) => PosService.getSaleDetails(id));
  secureHandle('pos:cancelSale', (_, saleId, reason, userId) => PosService.cancelSale(saleId, reason, userId));

  // 3. CRÉDITO Y CUENTAS POR COBRAR (FIADO - FASE 4)
  secureHandle('debts:getAll', (_, custId, status) => DebtService.getDebts(custId, status));
  secureHandle('debts:pay', (_, debtId, amount, method, ref, userId, notes) => DebtService.payDebt(debtId, amount, method, ref, userId, notes));

  // 4. TALLER / ÓRDENES DE TRABAJO
  secureHandle('workOrders:getAll', (_, status, custId) => WorkOrderService.getAllOrders(status, custId));
  secureHandle('workOrders:getById', (_, id) => WorkOrderService.getOrderById(id));
  secureHandle('workOrders:create', (_, data) => WorkOrderService.createOrder(data));
  secureHandle('workOrders:update', (_, id, data) => WorkOrderService.updateOrder(id, data));
  secureHandle('workOrders:updateStatus', (_, id, status) => WorkOrderService.updateOrderStatus(id, status));
  secureHandle('workOrders:getReminders', () => WorkOrderService.getMaintenanceReminders());

  // 5. CLIENTES & BICICLETAS
  secureHandle('customers:getAll', (_, search) => CustomerService.getAllCustomers(search));
  secureHandle('customers:getById', (_, id) => CustomerService.getCustomerById(id));
  secureHandle('customers:create', (_, data) => CustomerService.createCustomer(data));
  secureHandle('customers:update', (_, id, data) => CustomerService.updateCustomer(id, data));
  secureHandle('customers:addBike', (_, data) => CustomerService.addCustomerBike(data));
  secureHandle('customers:getBikes', (_, custId) => CustomerService.getCustomerBikes(custId));
  secureHandle('customers:adjustLoyaltyPoints', (_, custId, points, desc) => CustomerService.adjustLoyaltyPoints(custId, points, desc));

  // 6. CAJA & TURNOS
  secureHandle('cashShift:getCurrent', () => CashShiftService.getCurrentShift());
  secureHandle('cashShift:open', (_, initialCash, userId, notes) => CashShiftService.openShift(initialCash, userId, notes));
  secureHandle('cashShift:close', (_, shiftId, actualCash, notes) => CashShiftService.closeShift(shiftId, actualCash, notes));
  secureHandle('cashShift:getHistory', (_, limit) => CashShiftService.getShiftHistory(limit));

  // 7. CONTABILIDAD & GASTOS
  secureHandle('accounting:getExpenses', (_, start, end, catId) => AccountingService.getExpenses(start, end, catId));
  secureHandle('accounting:createExpense', (_, data) => AccountingService.createExpense(data));
  secureHandle('accounting:getExpenseCategories', () => AccountingService.getExpenseCategories());
  secureHandle('accounting:createExpenseCategory', (_, name) => AccountingService.createExpenseCategory(name));
  secureHandle('accounting:getSummary', (_, start, end) => AccountingService.getFinancialSummary(start, end));

  // 8. FINANZAS PERSONALES (ledger aislado; los retiros del taller son registros separados)
  secureHandle('personalFinance:getOverview', (_, month) => PersonalFinanceService.getOverview(month));
  secureHandle('personalFinance:createEntry', (_, data) => PersonalFinanceService.createEntry(data));
  secureHandle('personalFinance:voidEntry', (_, entryId, reason) => PersonalFinanceService.voidEntry(entryId, reason));
  secureHandle('personalFinance:createCategory', (_, entryType, name) => PersonalFinanceService.createCategory(entryType, name));
  secureHandle('personalFinance:saveBudget', (_, month, categoryId, amount) => PersonalFinanceService.saveBudget(month, categoryId, amount));
  secureHandle('personalFinance:removeBudget', (_, month, categoryId) => PersonalFinanceService.removeBudget(month, categoryId));
  secureHandle('personalFinance:createRecurringRule', (_, data) => PersonalFinanceService.createRecurringRule(data));
  secureHandle('personalFinance:confirmRecurringRule', (_, ruleId, entryDate) => PersonalFinanceService.confirmRecurringRule(ruleId, entryDate));
  secureHandle('personalFinance:setRecurringRuleActive', (_, ruleId, active) => PersonalFinanceService.setRecurringRuleActive(ruleId, active));

  // 9. COMPRAS & PROVEEDORES
  secureHandle('purchases:getSuppliers', () => PurchasesService.getSuppliers());
  secureHandle('purchases:createSupplier', (_, name, contact, phone, email, ruc) => PurchasesService.createSupplier(name, contact, phone, email, ruc));
  secureHandle('purchases:register', (_, data) => PurchasesService.registerPurchase(data));
  secureHandle('purchases:getAll', () => PurchasesService.getPurchases());

  // 10. CONFIGURACIÓN & BACKUPS
  secureHandle('settings:getAll', () => SettingsService.getAllSettings());
  secureHandle('settings:update', (_, data) => SettingsService.updateSettings(data));
  secureHandle('backups:create', (_, type) => BackupService.createBackup(type));
  secureHandle('backups:getList', () => BackupService.getBackupList());
  secureHandle('backups:restore', (_, filePath) => BackupService.restoreBackup(filePath));
  secureHandle('backups:checkHealth', () => BackupService.checkBackupHealth());

  // 11. EXPORTACIÓN EXCEL
  secureHandle('excel:exportSales', async (_, startDate, endDate) => {
    const buffer = await ExcelExportService.generateSalesReport(startDate, endDate);
    const subfolderDir = getExportDirectory('Ventas_Notas');
    const defaultFileName = `Reporte_Ventas_${startDate}_${endDate}.xlsx`;
    const defaultFilePath = path.join(subfolderDir, defaultFileName);

    if (!fs.existsSync(subfolderDir)) {
      fs.mkdirSync(subfolderDir, { recursive: true });
    }
    fs.writeFileSync(defaultFilePath, buffer);
    return { success: true, filePath: defaultFilePath };
  });

  secureHandle('excel:exportInventory', async () => {
    const buffer = await ExcelExportService.generateInventoryValuationReport();
    const subfolderDir = getExportDirectory('Inventario_Kardex');
    const defaultFileName = `Inventario_Valorizado_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const defaultFilePath = path.join(subfolderDir, defaultFileName);

    if (!fs.existsSync(subfolderDir)) {
      fs.mkdirSync(subfolderDir, { recursive: true });
    }
    fs.writeFileSync(defaultFilePath, buffer);
    return { success: true, filePath: defaultFilePath };
  });

  secureHandle('excel:exportBalance', async (_, startDate, endDate) => {
    const buffer = await ExcelExportService.generateBalanceReport(startDate, endDate);
    const subfolderDir = getExportDirectory('Cuentas_Claras');
    const defaultFileName = `Balance_Cuentas_Claras_${startDate}_${endDate}.xlsx`;
    const defaultFilePath = path.join(subfolderDir, defaultFileName);

    if (!fs.existsSync(subfolderDir)) {
      fs.mkdirSync(subfolderDir, { recursive: true });
    }
    fs.writeFileSync(defaultFilePath, buffer);
    return { success: true, filePath: defaultFilePath };
  });

  // 11. UTILIDADES DEL SISTEMA
  secureHandle('system:openPath', async (_, targetPath) => {
    if (!targetPath) return false;
    try {
      let resolved = targetPath;
      if (!path.isAbsolute(resolved)) {
        resolved = path.join(app.getPath('desktop'), resolved);
      }
      const normalized = path.normalize(resolved);
      if (fs.existsSync(normalized)) {
        await shell.openPath(normalized);
        return true;
      }
    } catch (e) {
      console.error('[System] Error abriendo archivo:', e);
    }
    return false;
  });

  secureHandle('system:showItemInFolder', async (_, targetPath) => {
    if (!targetPath) return false;
    try {
      let resolved = targetPath;
      if (!path.isAbsolute(resolved)) {
        resolved = path.join(app.getPath('desktop'), resolved);
      }
      const normalized = path.normalize(resolved);
      if (fs.existsSync(normalized)) {
        shell.showItemInFolder(normalized);
        return true;
      }
    } catch (e) {
      console.error('[System] Error mostrando carpeta:', e);
    }
    return false;
  });

  secureHandle('system:selectFolder', async () => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) return null;
    const res = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory']
    });
    if (!res.canceled && res.filePaths.length > 0) {
      return res.filePaths[0];
    }
    return null;
  });

  secureHandle('system:openExternal', async (_, url) => {
    if (!url) return false;
    await shell.openExternal(url);
    return true;
  });
}
