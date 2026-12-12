import ExcelJS from 'exceljs';
import { getDb } from '../db/connection';
import { AccountingService } from './AccountingService';

export class ExcelExportService {
  /**
   * Aplica estilo estándar de encabezado RainerBike's a una hoja de Excel
   */
  private static applyHeaderStyle(row: ExcelJS.Row, bgArgb = 'FF1E293B') {
    row.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: bgArgb },
      };
      cell.font = {
        name: 'Segoe UI',
        size: 11,
        bold: true,
        color: { argb: 'FFFFFFFF' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF334155' } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
        right: { style: 'thin', color: { argb: 'FF334155' } },
      };
    });
    row.height = 28;
  }

  /**
   * Auto-ajusta el ancho de las columnas
   */
  private static autoFitColumns(worksheet: ExcelJS.Worksheet) {
    worksheet.columns.forEach((column) => {
      let maxLen = 12;
      column.eachCell?.({ includeEmpty: true }, (cell) => {
        const valStr = cell.value ? cell.value.toString() : '';
        if (valStr.length > maxLen) {
          maxLen = Math.min(valStr.length + 4, 45);
        }
      });
      column.width = maxLen;
    });
  }

  /**
   * 1. REPORTE DE VENTAS DETALLADAS POR PERÍODO
   */
  static async generateSalesReport(startDate: string, endDate: string): Promise<Buffer> {
    const db = getDb();
    const sales: any[] = db.prepare(`
      SELECT s.receipt_number, s.created_at, 
             COALESCE(c.full_name, 'Cliente Ocasional') as customer_name,
             c.document_id as customer_doc,
             u.full_name as cashier_name,
             s.subtotal, s.discount_amount, s.tax_amount, s.total,
             (SELECT GROUP_CONCAT(payment_method || ': ' || printf('%.2f', amount), ', ') FROM sale_payments WHERE sale_id = s.id) as payment_details
      FROM sales s
      LEFT JOIN customers c ON s.customer_id = c.id
      LEFT JOIN users u ON s.user_id = u.id
      WHERE s.status = 'COMPLETED'
        AND date(s.created_at) >= date(?)
        AND date(s.created_at) <= date(?)
      ORDER BY s.created_at DESC
    `).all(startDate, endDate);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RainerBike's POS";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Reporte de Ventas');

    // Título Principal
    sheet.mergeCells('A1:I1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = "RAINERBIKE'S - REPORTE DETALLADO DE VENTAS";
    titleCell.font = { name: 'Segoe UI', size: 16, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 35;

    // Subtítulo Período
    sheet.mergeCells('A2:I2');
    const subtitleCell = sheet.getCell('A2');
    subtitleCell.value = `Período: ${startDate} al ${endDate} | Generado el: ${new Date().toLocaleString()}`;
    subtitleCell.font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: 'FF64748B' } };
    subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };

    sheet.addRow([]); // Fila vacía

    // Encabezados
    const headerRow = sheet.addRow([
      'Comprobante',
      'Fecha y Hora',
      'Cliente',
      'Doc. Identidad',
      'Cajero',
      'Subtotal',
      'Descuento',
      'Impuestos',
      'Total',
      'Métodos de Pago'
    ]);
    this.applyHeaderStyle(headerRow);

    // Filas de datos
    let startRowIndex = 5;
    sales.forEach((s) => {
      const row = sheet.addRow([
        s.receipt_number,
        s.created_at,
        s.customer_name,
        s.customer_doc || '-',
        s.cashier_name,
        s.subtotal,
        s.discount_amount,
        s.tax_amount,
        s.total,
        s.payment_details || '-'
      ]);

      // Formato de moneda
      row.getCell(6).numFmt = '$ #,##0.00';
      row.getCell(7).numFmt = '$ #,##0.00';
      row.getCell(8).numFmt = '$ #,##0.00';
      row.getCell(9).numFmt = '$ #,##0.00';
      row.getCell(9).font = { bold: true };
    });

    const endRowIndex = startRowIndex + sales.length - 1;

    // Fila de Totales con fórmulas
    if (sales.length > 0) {
      const totalRow = sheet.addRow([
        'TOTALES',
        '',
        '',
        '',
        '',
        { formula: `SUM(F${startRowIndex}:F${endRowIndex})` },
        { formula: `SUM(G${startRowIndex}:G${endRowIndex})` },
        { formula: `SUM(H${startRowIndex}:H${endRowIndex})` },
        { formula: `SUM(I${startRowIndex}:I${endRowIndex})` },
        ''
      ]);
      totalRow.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      totalRow.getCell(6).numFmt = '$ #,##0.00';
      totalRow.getCell(7).numFmt = '$ #,##0.00';
      totalRow.getCell(8).numFmt = '$ #,##0.00';
      totalRow.getCell(9).numFmt = '$ #,##0.00';

      totalRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
      });
    }

    this.autoFitColumns(sheet);
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /**
   * 2. REPORTE DE INVENTARIO VALORIZADO
   */
  static async generateInventoryValuationReport(): Promise<Buffer> {
    const db = getDb();
    const products: any[] = db.prepare(`
      SELECT p.sku, p.name, p.brand, p.model,
             c.name as category_name,
             p.cost_price, p.sale_price, p.current_stock, p.min_stock,
             (p.cost_price * p.current_stock) as total_cost_value,
             (p.sale_price * p.current_stock) as total_sale_value,
             CASE WHEN p.cost_price > 0 THEN ((p.sale_price - p.cost_price) / p.cost_price) * 100 ELSE 0 END as margin_pct
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.is_active = 1 AND p.is_service = 0
      ORDER BY c.name ASC, p.name ASC
    `).all();

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RainerBike's POS";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Inventario Valorizado');

    // Título
    sheet.mergeCells('A1:K1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = "RAINERBIKE'S - INVENTARIO FÍSICO Y VALORIZACIÓN DE STOCK";
    titleCell.font = { name: 'Segoe UI', size: 16, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 35;

    sheet.addRow([]);

    // Encabezados
    const headerRow = sheet.addRow([
      'Código/SKU',
      'Categoría',
      'Producto / Descripción',
      'Marca / Modelo',
      'Stock Actual',
      'Stock Mínimo',
      'Costo Unit.',
      'Precio Venta Unit.',
      'Valor Total Costo',
      'Valor Total Venta',
      'Margen Est. %'
    ]);
    this.applyHeaderStyle(headerRow, 'FF047857'); // Fondo Verde Esmeralda

    let startRowIndex = 4;
    products.forEach((p) => {
      const row = sheet.addRow([
        p.sku,
        p.category_name || 'Sin categoría',
        p.name,
        `${p.brand || ''} ${p.model || ''}`.trim() || '-',
        p.current_stock,
        p.min_stock,
        p.cost_price,
        p.sale_price,
        p.total_cost_value,
        p.total_sale_value,
        `${Number(p.margin_pct).toFixed(1)}%`
      ]);

      row.getCell(7).numFmt = '$ #,##0.00';
      row.getCell(8).numFmt = '$ #,##0.00';
      row.getCell(9).numFmt = '$ #,##0.00';
      row.getCell(10).numFmt = '$ #,##0.00';

      // Alerta visual si stock <= min_stock
      if (p.current_stock <= p.min_stock) {
        row.getCell(5).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEE2E2' } // Rojo suave
        };
        row.getCell(5).font = { color: { argb: 'FFDC2626' }, bold: true };
      }
    });

    const endRowIndex = startRowIndex + products.length - 1;

    if (products.length > 0) {
      const totalRow = sheet.addRow([
        'TOTALES',
        '',
        '',
        '',
        { formula: `SUM(E${startRowIndex}:E${endRowIndex})` },
        '',
        '',
        '',
        { formula: `SUM(I${startRowIndex}:I${endRowIndex})` },
        { formula: `SUM(J${startRowIndex}:J${endRowIndex})` },
        ''
      ]);
      totalRow.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      totalRow.getCell(9).numFmt = '$ #,##0.00';
      totalRow.getCell(10).numFmt = '$ #,##0.00';

      totalRow.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
      });
    }

    this.autoFitColumns(sheet);
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  /**
   * 3. REPORTE DE CUENTAS CLARAS (BALANCE INGRESOS VS EGRESOS Y UTILIDAD)
   */
  static async generateBalanceReport(startDate: string, endDate: string): Promise<Buffer> {
    const summary = AccountingService.getFinancialSummary(startDate, endDate);
    const expenses = AccountingService.getExpenses(startDate, endDate);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RainerBike's POS";
    workbook.created = new Date();

    // Pestaña 1: Resumen Ejecutivo
    const summarySheet = workbook.addWorksheet('Resumen de Ganancias');
    summarySheet.mergeCells('A1:D1');
    const title = summarySheet.getCell('A1');
    title.value = "RAINERBIKE'S - ESTADO DE CUENTAS CLARAS (INGRESOS VS EGRESOS)";
    title.font = { name: 'Segoe UI', size: 15, bold: true };
    title.alignment = { horizontal: 'center' };
    summarySheet.getRow(1).height = 30;

    summarySheet.addRow([]);
    const rowHeader = summarySheet.addRow(['Concepto Contable', 'Monto Calculado', 'Detalles']);
    this.applyHeaderStyle(rowHeader, 'FF1E3A8A');

    summarySheet.addRow(['(+) Ingresos Brutos por Ventas', summary.sales.gross_income, `${summary.sales.count} comprobantes emitidos`]);
    summarySheet.addRow(['(-) Costo de Mercadería Vendida (COGS)', summary.cogs, 'Costo de reposición de repuestos e insumos']);
    const rBruta = summarySheet.addRow(['(=) UTILIDAD BRUTA', summary.gross_profit, 'Margen antes de gastos fijos']);
    rBruta.font = { bold: true };
    
    summarySheet.addRow(['(-) Total Gastos Operativos y Egresos', summary.expenses.total, `${summary.expenses.count} salidas de caja registradas`]);
    const rNeta = summarySheet.addRow(['(=) UTILIDAD NETA (GANANCIA REAL)', summary.net_profit, `Margen Neto: ${summary.margin_percentage}%`]);
    rNeta.font = { bold: true, size: 12, color: { argb: summary.net_profit >= 0 ? 'FF047857' : 'FFDC2626' } };

    summarySheet.getColumn(2).numFmt = '$ #,##0.00';
    this.autoFitColumns(summarySheet);

    // Pestaña 2: Desglose de Gastos
    const expSheet = workbook.addWorksheet('Detalle de Gastos');
    const expHeader = expSheet.addRow(['Fecha', 'Categoría', 'Descripción', 'Método Pago', 'Monto']);
    this.applyHeaderStyle(expHeader, 'FFB91C1C');

    expenses.forEach((e: any) => {
      const r = expSheet.addRow([
        e.created_at,
        e.category_name || 'General',
        e.description,
        e.payment_method,
        e.amount
      ]);
      r.getCell(5).numFmt = '$ #,##0.00';
    });
    this.autoFitColumns(expSheet);

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
