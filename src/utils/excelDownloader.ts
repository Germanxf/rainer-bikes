import ExcelJS from 'exceljs';
import { formatCurrency, formatDateTime } from './formatters';

/**
 * Aplica estilo estándar de encabezado profesional
 */
function applyHeaderStyle(row: ExcelJS.Row, bgArgb = 'FF1E293B') {
  row.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: bgArgb },
    };
    cell.font = {
      name: 'Calibri',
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
function autoFitColumns(worksheet: ExcelJS.Worksheet) {
  worksheet.columns.forEach((column) => {
    let maxLen = 14;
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
 * Descarga el buffer de Excel (.xlsx) en el navegador del usuario
 */
export async function downloadExcelWorkbook(workbook: ExcelJS.Workbook, filename: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 1. Genera Reporte de Ventas en formato nativo Excel (.xlsx)
 */
export async function exportSalesExcel(sales: any[], startDate: string, endDate: string, filename?: string) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RainerBike's Taller";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Reporte de Ventas');

  // Título
  sheet.mergeCells('A1:G1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = "RAINERBIKE'S - REPORTE DETALLADO DE VENTAS";
  titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 32;

  // Subtítulo
  sheet.mergeCells('A2:G2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Período: ${startDate} al ${endDate} | Generado el: ${new Date().toLocaleString()}`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.addRow([]); // Fila vacía

  // Encabezados
  const headerRow = sheet.addRow([
    'N° Comprobante',
    'Fecha y Hora',
    'Cliente',
    'Subtotal ($)',
    'Descuento ($)',
    'Total ($)',
    'Método de Pago'
  ]);
  applyHeaderStyle(headerRow, 'FF0F766E'); // Emerald / Teal oscuro profesional

  // Filas de datos
  const startRow = 5;
  sales.forEach((s) => {
    const total = Number(s.total) || 0;
    const discount = Number(s.discount_amount) || 0;
    const subtotal = Number(s.subtotal) || total;
    const formattedDate = s.created_at ? formatDateTime(s.created_at) : '';

    const row = sheet.addRow([
      s.receipt_number || 'NV-0001',
      formattedDate,
      s.customer_name || 'Consumidor Final',
      subtotal,
      discount,
      total,
      s.payment_method || 'EFECTIVO'
    ]);

    row.getCell(4).numFmt = '$ #,##0.00';
    row.getCell(5).numFmt = '$ #,##0.00';
    row.getCell(6).numFmt = '$ #,##0.00';
    row.getCell(6).font = { bold: true, color: { argb: 'FF047857' } };
  });

  const endRow = startRow + sales.length - 1;

  // Fila de Totales
  if (sales.length > 0) {
    const totalRow = sheet.addRow([
      'TOTALES GENERALES',
      '',
      '',
      { formula: `SUM(D${startRow}:D${endRow})` },
      { formula: `SUM(E${startRow}:E${endRow})` },
      { formula: `SUM(F${startRow}:F${endRow})` },
      ''
    ]);
    totalRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    totalRow.getCell(4).numFmt = '$ #,##0.00';
    totalRow.getCell(5).numFmt = '$ #,##0.00';
    totalRow.getCell(6).numFmt = '$ #,##0.00';

    totalRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
    });
  }

  autoFitColumns(sheet);
  await downloadExcelWorkbook(workbook, filename || `Reporte_Ventas_${startDate}_${endDate}.xlsx`);
}

/**
 * 2. Genera Inventario Físico & Valorizado en formato nativo Excel (.xlsx)
 */
export async function exportInventoryExcel(products: any[], filename?: string) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RainerBike's Taller";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Inventario Valorizado');

  // Título
  sheet.mergeCells('A1:H1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = "RAINERBIKE'S - INVENTARIO FÍSICO Y VALORIZADO DE REPUESTOS";
  titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 32;

  // Subtítulo
  sheet.mergeCells('A2:H2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Fecha de Corte: ${new Date().toLocaleDateString()} | Generado el: ${new Date().toLocaleString()}`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.addRow([]);

  // Encabezados
  const headerRow = sheet.addRow([
    'Código SKU',
    'Nombre del Repuesto / Accesorio',
    'Categoría',
    'Marca / Modelo',
    'Stock Actual',
    'Costo Unit. ($)',
    'Precio Venta ($)',
    'Total Valor Costo ($)',
    'Total Valor Venta ($)'
  ]);
  applyHeaderStyle(headerRow, 'FF1E293B');

  const startRow = 5;
  const items = products.filter((p) => !p.is_service);

  items.forEach((p, idx) => {
    const curRow = startRow + idx;
    const stock = Number(p.current_stock) || 0;
    const cost = Number(p.cost_price) || 0;
    const price = Number(p.sale_price) || 0;

    const row = sheet.addRow([
      p.sku || 'S/N',
      p.name,
      p.category_name || 'Repuestos',
      `${p.brand || ''} ${p.model || ''}`.trim() || 'Genérico',
      stock,
      cost,
      price,
      { formula: `E${curRow}*F${curRow}` },
      { formula: `E${curRow}*G${curRow}` }
    ]);

    row.getCell(5).alignment = { horizontal: 'center' };
    row.getCell(6).numFmt = '$ #,##0.00';
    row.getCell(7).numFmt = '$ #,##0.00';
    row.getCell(8).numFmt = '$ #,##0.00';
    row.getCell(9).numFmt = '$ #,##0.00';
    row.getCell(9).font = { bold: true, color: { argb: 'FF0284C7' } };
  });

  const endRow = startRow + items.length - 1;

  if (items.length > 0) {
    const totalRow = sheet.addRow([
      'VALORIZACIÓN TOTAL DEL TALLER',
      '',
      '',
      '',
      { formula: `SUM(E${startRow}:E${endRow})` },
      '',
      '',
      { formula: `SUM(H${startRow}:H${endRow})` },
      { formula: `SUM(I${startRow}:I${endRow})` }
    ]);
    totalRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    totalRow.getCell(5).alignment = { horizontal: 'center' };
    totalRow.getCell(8).numFmt = '$ #,##0.00';
    totalRow.getCell(9).numFmt = '$ #,##0.00';

    totalRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'double' } };
    });
  }

  autoFitColumns(sheet);
  await downloadExcelWorkbook(workbook, filename || `Inventario_Valorizado_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * 3. Genera Balance de Cuentas Claras en formato nativo Excel (.xlsx)
 */
export async function exportBalanceExcel(summary: any, startDate: string, endDate: string, filename?: string) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RainerBike's Taller";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Cuentas Claras');

  // Título
  sheet.mergeCells('A1:C1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = "RAINERBIKE'S - BALANCE DE RESULTADOS Y CUENTAS CLARAS";
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 32;

  // Subtítulo
  sheet.mergeCells('A2:C2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Período: ${startDate} al ${endDate} | Generado el: ${new Date().toLocaleString()}`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.addRow([]);

  // Encabezados
  const headerRow = sheet.addRow([
    'Concepto Financiero',
    'Monto en USD ($)',
    'Detalle / Observación'
  ]);
  applyHeaderStyle(headerRow, 'FF581C87'); // Púrpura oscuro contable

  const gross = Number(summary?.sales?.gross_income || 0);
  const cogs = Number(summary?.cogs || 0);
  const grossProfit = Number(summary?.gross_profit || gross - cogs);
  const expenses = Number(summary?.expenses?.total || 0);
  const netProfit = Number(summary?.net_profit || grossProfit - expenses);
  const margin = gross > 0 ? ((netProfit / gross) * 100).toFixed(2) : '0.00';

  const rows = [
    { concept: '(+) Ingresos Totales por Ventas & Taller', amount: gross, note: 'Facturado en notas de venta de mostrador y mano de obra' },
    { concept: '(-) Costo de Repuestos Vendidos (COGS)', amount: cogs, note: 'Costo de reposición estimado de repuestos utilizados' },
    { concept: '(=) Ganancia Bruta Comercial', amount: grossProfit, note: 'Margen bruto antes de gastos de operación' },
    { concept: '(-) Gastos Operativos del Local', amount: expenses, note: 'Alquiler, servicios básicos, herramientas e insumos' },
    { concept: '(=) GANANCIA NETA REAL (EN BOLSILLO)', amount: netProfit, note: 'Dinero libre y ganancia líquida del taller' },
    { concept: 'Margen de Utilidad Neta', amount: `${margin}%`, note: 'Porcentaje de rendimiento sobre ventas' },
  ];

  rows.forEach((r, idx) => {
    const isMainResult = idx === 4;
    const row = sheet.addRow([r.concept, r.amount, r.note]);

    if (typeof r.amount === 'number') {
      row.getCell(2).numFmt = '$ #,##0.00';
    }

    if (isMainResult) {
      row.eachCell((cell) => {
        cell.font = { bold: true, size: 12, color: { argb: 'FF047857' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      });
    }
  });

  autoFitColumns(sheet);
  await downloadExcelWorkbook(workbook, filename || `Balance_Cuentas_Claras_${startDate}_${endDate}.xlsx`);
}
