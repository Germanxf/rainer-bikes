import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import os from 'os';

const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Manual de Usuario - RainerBike's</title>
  <style>
    @page {
      size: A4;
      margin: 18mm 15mm 20mm 15mm;
      @bottom-right {
        content: counter(page);
      }
    }
    
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      background-color: #ffffff;
      line-height: 1.5;
      font-size: 13px;
      margin: 0;
      padding: 0;
    }
    
    /* PORTADA / CABECERA */
    .header-banner {
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0369a1 100%);
      color: #ffffff;
      padding: 26px 30px;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    
    .header-titles h1 {
      margin: 0 0 6px 0;
      font-size: 26px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: #ffffff;
    }
    
    .header-titles p {
      margin: 0;
      font-size: 13px;
      color: #94a3b8;
      font-weight: 500;
    }
    
    .author-badge {
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.25);
      padding: 12px 18px;
      border-radius: 8px;
      text-align: right;
    }
    
    .author-badge .role {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #38bdf8;
      font-weight: 700;
    }
    
    .author-badge .name {
      font-size: 16px;
      font-weight: 800;
      color: #ffffff;
      margin-top: 2px;
    }

    /* ATAJOS TECLADO GRID */
    .shortcuts-container {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 22px;
    }
    
    .shortcuts-title {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    
    .shortcuts-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    
    .shortcut-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 8px 10px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .key-badge {
      background: #0f172a;
      color: #38bdf8;
      font-weight: 800;
      font-family: monospace;
      font-size: 12px;
      padding: 4px 8px;
      border-radius: 4px;
      min-width: 32px;
      text-align: center;
    }
    
    .key-desc {
      font-size: 11.5px;
      font-weight: 600;
      color: #334155;
      line-height: 1.2;
    }

    /* SECCIONES Y MODULOS */
    .section-module {
      margin-bottom: 20px;
      page-break-inside: avoid;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      overflow: hidden;
    }
    
    .module-header {
      background: #f1f5f9;
      padding: 10px 16px;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    
    .module-title {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    
    .module-badge {
      font-size: 11px;
      font-weight: 700;
      background: #0284c7;
      color: #ffffff;
      padding: 3px 8px;
      border-radius: 12px;
    }
    
    .module-body {
      padding: 14px 16px;
      background: #ffffff;
    }
    
    .step-list {
      margin: 0;
      padding-left: 18px;
    }
    
    .step-list li {
      margin-bottom: 6px;
      color: #334155;
      font-size: 12.5px;
    }
    
    .step-list li strong {
      color: #0f172a;
    }
    
    /* CAJAS DESTACADAS */
    .highlight-box {
      background: #eff6ff;
      border-left: 4px solid #0284c7;
      padding: 10px 14px;
      border-radius: 0 6px 6px 0;
      margin-top: 10px;
      font-size: 12px;
      color: #1e40af;
    }

    .whatsapp-box {
      background: #f0fdf4;
      border-left: 4px solid #22c55e;
      padding: 10px 14px;
      border-radius: 0 6px 6px 0;
      margin-top: 10px;
      font-size: 12px;
      color: #166534;
    }
    
    /* PIE DE PAGINA */
    .footer {
      margin-top: 25px;
      padding-top: 14px;
      border-top: 2px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      color: #64748b;
    }
    
    .footer strong {
      color: #0f172a;
    }

    .page-break {
      page-break-after: always;
    }
  </style>
</head>
<body>

  <!-- CABECERA PRINCIPAL -->
  <div class="header-banner">
    <div class="header-titles">
      <h1>MANUAL DE USUARIO — RAINERBIKE'S</h1>
      <p>Sistema Integral de Gestión de Taller, Punto de Venta e Inventario</p>
      <p style="margin-top: 4px; font-size: 11.5px; color: #bae6fd;">Moneda Oficial: Dólares ($ USD) — Ecuador</p>
    </div>
    <div class="author-badge">
      <div class="role">Creador & Desarrollador</div>
      <div class="name">Germán Frías</div>
    </div>
  </div>

  <!-- ATAJOS DE TECLADO -->
  <div class="shortcuts-container">
    <div class="shortcuts-title">⚡ Navegación Rápida por Teclado</div>
    <div class="shortcuts-grid">
      <div class="shortcut-card">
        <span class="key-badge">F1</span>
        <span class="key-desc">Dashboard & Métricas</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F2</span>
        <span class="key-desc">Punto de Venta (POS)</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F3</span>
        <span class="key-desc">Taller y Bicicletas</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F4</span>
        <span class="key-desc">Inventario Repuestos</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F5</span>
        <span class="key-desc">Clientes y Fidelidad</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F6</span>
        <span class="key-desc">Caja y Turnos Diarios</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F7</span>
        <span class="key-desc">Contabilidad & Gastos</span>
      </div>
      <div class="shortcut-card">
        <span class="key-badge">F8</span>
        <span class="key-desc">Reportes en Excel</span>
      </div>
    </div>
  </div>

  <!-- MODULO 1: DASHBOARD -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">📊 1. Panel de Control y Resumen Financiero</div>
      <span class="module-badge">Atajo F1</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Ventas del Día:</strong> Muestra en tiempo real los ingresos cobrados hoy y la cantidad de transacciones.</li>
        <li><strong>Bicicletas en Servicio:</strong> Contador de bicicletas que se encuentran en el taller (En Proceso vs. Listas para Entrega).</li>
        <li><strong>Alertas de Stock Bajo:</strong> Repuestos con stock crítico para no quedarse sin repuestos en reparaciones clave.</li>
        <li><strong>Inspección Transparente:</strong> Botón para examinar con total claridad y detalle cada dólar ingresado y egresado.</li>
      </ul>
    </div>
  </div>

  <!-- MODULO 2: POS -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">🛒 2. Punto de Venta (POS) y Notas de Venta</div>
      <span class="module-badge">Atajo F2 / F12 Cobro</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Selección Rápida:</strong> Busca por texto, código de barra o tocando los botones con imagen de repuestos.</li>
        <li><strong>Cliente Opcional:</strong> Asigna un cliente para sumar puntos de fidelidad o déjalo como <em>Consumidor Final</em>.</li>
        <li><strong>Cobro Inmediato (F12):</strong> Acepta Efectivo (con cálculo de vuelto), DeUna / Pichincha, Transferencia y Tarjeta.</li>
        <li><strong>Impresión Térmica:</strong> Emite comprobante limpio tipo Nota de Venta para impresoras térmicas de 58mm o 80mm.</li>
      </ul>
      <div class="whatsapp-box">
        <strong>📲 Envío Digital por WhatsApp:</strong> Tras cobrar, haz clic en <em>"Enviar por WhatsApp"</em> para enviar automáticamente al cliente su comprobante digital detallado con garantía de 30 días.
      </div>
    </div>
  </div>

  <!-- MODULO 3: TALLER -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">🚲 3. Taller Mecánico y Órdenes de Trabajo</div>
      <span class="module-badge">Atajo F3</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Ingreso de Bicicleta:</strong> Registra cliente, marca, modelo, diagnóstico del problema y foto de la bici.</li>
        <li><strong>Flujo de Estados:</strong> Cambia de <em>Pendiente</em> ➔ <em>En Proceso</em> ➔ <em>Lista para Recojo</em> con un solo clic.</li>
        <li><strong>Aviso Automático de Retiro:</strong> Botón verde de WhatsApp para avisar al cliente cuando su bici está terminada.</li>
        <li><strong>Pase a Caja:</strong> Botón <em>"Cobrar en POS"</em> para liquidar la mano de obra y repuestos en la caja sin volver a digitar nada.</li>
      </ul>
    </div>
  </div>

  <!-- SALTO DE PAGINA -->
  <div class="page-break"></div>

  <!-- MODULO 4: INVENTARIO -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">📦 4. Inventario y Entrada de Mercadería</div>
      <span class="module-badge">Atajo F4</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Catálogo Completo:</strong> Controla costos, precios de venta, stock actual y categorías de repuestos.</li>
        <li><strong>Entrada de Mercadería:</strong> Registra las compras a distribuidores. El inventario se actualiza automáticamente.</li>
        <li><strong>Precios Realistas:</strong> Adaptados al mercado de taller de bicicletas en Ecuador.</li>
      </ul>
    </div>
  </div>

  <!-- MODULO 5: CLIENTES -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">👥 5. Clientes y Programa de Fidelización</div>
      <span class="module-badge">Atajo F5</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Base de Datos:</strong> Nombres, WhatsApp y cédula de tus clientes frecuentes.</li>
        <li><strong>Escala de Fidelidad:</strong> 4 categorías automáticas (<em>Bronce, Plata, Oro y VIP Élite</em>).</li>
        <li><strong>Puntos Canjeables:</strong> Cada dólar de compra genera puntos convertibles en descuentos directos.</li>
        <li><strong>Notificaciones:</strong> Saludos personalizados y recordatorios de saldo de puntos por WhatsApp.</li>
      </ul>
    </div>
  </div>

  <!-- MODULO 6: CAJA -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">💵 6. Control de Caja y Turnos Diarios</div>
      <span class="module-badge">Atajo F6</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Apertura de Turno:</strong> Inicia el día con el fondo base de efectivo para dar cambio (ej. $10 o $20).</li>
        <li><strong>Arqueo y Cierre:</strong> Al final del día, compara el efectivo físico contra el calculado por el sistema para garantizar cuadre perfecto.</li>
      </ul>
    </div>
  </div>

  <!-- MODULO 7: CONTABILIDAD -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">📑 7. Contabilidad y Gastos Operativos</div>
      <span class="module-badge">Atajo F7</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Registro de Egresos:</strong> Anota gastos de arriendo, servicios, herramientas y suministros.</li>
        <li><strong>Ganancia Neta Real:</strong> Visualiza la utilidad real del taller (Ventas Totales menos Gastos Operativos).</li>
      </ul>
    </div>
  </div>

  <!-- MODULO 8: REPORTES EXCEL -->
  <div class="section-module">
    <div class="module-header">
      <div class="module-title">📈 8. Reportes en Excel Nativo (.xlsx)</div>
      <span class="module-badge">Atajo F8</span>
    </div>
    <div class="module-body">
      <ul class="step-list">
        <li><strong>Formato Profesional:</strong> Archivos <em>.xlsx</em> reales con cabeceras estilizadas en azul marino, columnas ajustadas y fórmulas contables.</li>
        <li><strong>Carpeta Personalizable:</strong> Puedes elegir la carpeta exacta donde deseas guardar tus archivos descargados.</li>
      </ul>
      <div class="highlight-box">
        <strong>🔒 Seguridad y Bloqueo:</strong> El código PIN de desbloqueo rápido del sistema es <strong>1606</strong>.
      </div>
    </div>
  </div>

  <!-- PIE DE PAGINA FINAL -->
  <div class="footer">
    <div><strong>RainerBike's v1.0</strong> — Software de Gestión de Taller y Tienda</div>
    <div>Diseñado y Desarrollado por: <strong>Germán Frías</strong></div>
  </div>

</body>
</html>`;

const tempHtmlPath = path.join(os.tmpdir(), 'manual_rainerbikes.html');
fs.writeFileSync(tempHtmlPath, htmlContent, 'utf-8');

const outputDir = path.resolve('.');
const projectPdfPath = path.join(outputDir, 'MANUAL_DE_USUARIO_RAINERBIKES.pdf');
const userHome = os.homedir();
const desktopPdfPath = path.join(userHome, 'Desktop', 'MANUAL_DE_USUARIO_RAINERBIKES.pdf');

const edgeExe = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

console.log('Generando documento PDF desde:', tempHtmlPath);

try {
  // Generar PDF con Microsoft Edge Headless
  const cmd = `"${edgeExe}" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="${projectPdfPath}" "file://${tempHtmlPath.replace(/\\\\/g, '/')}"`;
  execSync(cmd, { stdio: 'inherit' });
  console.log('PDF generado con éxito en el proyecto:', projectPdfPath);
  
  // Copiar también al Escritorio para acceso inmediato del usuario
  fs.copyFileSync(projectPdfPath, desktopPdfPath);
  console.log('PDF copiado al Escritorio:', desktopPdfPath);
} catch (err) {
  console.error('Error generando PDF:', err);
  process.exit(1);
}
