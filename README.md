# RainerBike's - Sistema de Gestión de Taller y Punto de Venta (POS)

Sistema de escritorio integral, moderno y **100% offline-first** desarrollado específicamente para la gestión de talleres de bicicletas y tiendas de repuestos/accesorios.

---

## 🛠️ Stack Tecnológico

- **Desktop Framework:** Electron + Vite (Arquitectura de alto rendimiento con hot reload en dev)
- **Frontend UI:** React 19 + TypeScript + Vanilla Modern Design System (Neon Slate & Cyan/Emerald)
- **Base de Datos Local:** SQLite vía `better-sqlite3` con modo WAL (Write-Ahead Logging) y transacciones ACID.
- **Reportes & Exportación:** `exceljs` (hojas de cálculo con fórmulas dinámicas, bordes y estilos de marca).
- **Gestión de Estado:** Zustand (carrito de caja reactivo, control de inventario y turnos de caja).

---

## 🚲 Módulos y Funcionalidades Incluidas

### 1. Punto de Venta (Caja Rápida - F1)
- Búsqueda instantánea de repuestos y servicios por nombre, marca o código de barras / SKU.
- Filtros rápidos por categorías configurables.
- Carrito de venta reactivo con validación estricta de stock disponible (evita stock negativo).
- Descuentos por producto o globales, e impuestos configurables.
- Métodos de pago múltiples y combinados: Efectivo con cálculo de vuelto, Tarjeta con N° de comprobante y Transferencia/Yape/Plin.
- Generación instantánea de ticket de venta e impresión directa (`F12`).

### 2. Inventario & Repuestos (F3)
- Gestión completa de repuestos, accesorios, lubricantes, herramientas y mano de obra.
- **Precios y costos 100% editables en cualquier momento**, con registro obligatorio de **Auditoría de Cambios de Precio** (historial de quién, cuándo, cuánto y motivo del cambio).
- **Kárdez Físico Integrado**: visualización de entradas, salidas, ventas y ajustes por cada producto.
- Alertas automáticas de **Stock Bajo / Quiebre de Stock**.

### 3. Taller & Órdenes de Servicio (F2)
- Flujo completo de estados: `Pendiente` ➔ `En Reparación` ➔ `Listo para Recojo` ➔ `Entregado`.
- Recepción de bicicletas asociadas a clientes, diagnóstico del problema, fecha prometida y fecha de **recordatorio de mantenimiento** (a 30/60/90 días).
- Consumo de repuestos e insumos directamente del inventario.
- **Botón "Facturar en Caja"**: transfiere automáticamente la orden al POS para cobro directo.

### 4. Clientes & Fidelización (F4)
- Ficha 360° del cliente con datos de contacto, bicicletas registradas (marca, modelo, aro, transmisión, N° de serie).
- Historial de compras y reparaciones pasadas.
- Sistema de **Puntos de Lealtad**: acumulación automática por cada venta y valor de redención configurable.
- Recordatorios visuales de mantenimientos preventivos.

### 5. Entrada de Mercadería / Compras a Proveedores
- Registro de facturas de proveedores con actualización automática de stock.
- **Cálculo de Costo Promedio Ponderado** para valoración exacta del inventario.
- Directorio de proveedores.

### 6. Control de Caja & Turnos
- Apertura de caja con fondo inicial para vueltos.
- Panel en tiempo real de ventas por método de pago y retiros de efectivo.
- Cierre de caja con **Arqueo Físico Ciego** y cálculo de faltantes / sobrantes.
- Historial de turnos de caja auditados.

### 7. Contabilidad Básica & Cuentas Claras
- Registro manual de egresos clasificados (alquiler, luz/agua/internet, sueldos, insumos de taller).
- Resumen financiero de período: Ingresos Brutos - Costo de Mercancía Vendida (COGS) - Gastos = **Utilidad Neta Real**.

### 8. Centro de Reportes Excel (`exceljs`)
- **Reporte Detallado de Ventas**: listado con totales mediante fórmulas SUM nativas.
- **Inventario Valorizado**: capital inmovilizado a costo y a precio de venta con alertas de stock mínimo.
- **Estado de Cuentas Claras (P&L)**: balance consolidado de ingresos vs gastos en múltiples pestañas.

### 9. Configuración & Copias de Seguridad SQLite
- Datos fiscales y comerciales (Nombre, RUC/NIT, eslogan, moneda, tasa de impuestos).
- **Copia de seguridad en caliente con 1 clic (`.db`)** usando `db.backup()`.
- Respaldo automático al cerrar la aplicación.
- Restauración de base de datos desde la interfaz.
- Gancho extensible `ICloudBackupHook` preparado para Google Drive / Dropbox.

---

## ⌨️ Atajos de Teclado Globales

- **`F1`**: Punto de Venta (POS)
- **`F2`**: Taller & Órdenes de Servicio
- **`F3`**: Inventario & Productos
- **`F4`**: Clientes & Bicicletas
- **`F5`**: Cuentas por Cobrar
- **`F6`**: Caja & Turnos
- **`F7`**: Panel General
- **`F8`**: Entrada de Mercadería
- **`F9`**: Gastos & Balance
- **`F10`**: Reportes Excel
- **`F11`**: Configuración
- **`F12`**: Cobro rápido en Caja
- **`Ctrl + L`**: Bloquear la pantalla

---

## 🚀 Cómo Ejecutar el Proyecto en Desarrollo

```bash
# Instalar dependencias si es necesario
npm install

# Iniciar servidor de desarrollo Electron + Vite
npm run dev
```

## 📦 Cómo Compilar el Instalador para Producción (.exe)

```bash
npm run dist
```

## 🌐 Acceso Web Móvil en la Red Local

La aplicación de escritorio instalada en el PC de la tienda funciona como anfitrión: conserva SQLite en ese equipo, sirve la interfaz web y procesa las operaciones mediante los mismos servicios del POS. Los teléfonos y tablets deben estar en la misma red local.

Antes de habilitar acceso desde otros dispositivos, configura un certificado TLS cuyo nombre/IP SAN corresponda al PC y cuya cadena sea confiable en los dispositivos que se conectarán. Define estas variables de entorno de Windows para el proceso que inicia la aplicación:

```powershell
$env:RAINER_WEB_PASSWORD = "REEMPLAZAR_POR_UNA_FRASE_SECRETA_DE_12_CARACTERES_O_MAS"
$env:RAINER_WEB_TLS_CERT_FILE = "C:\certificados\rainerbikes.crt"
$env:RAINER_WEB_TLS_KEY_FILE = "C:\certificados\rainerbikes.key"
$env:RAINER_WEB_PORT = "4173"
```

Luego inicia la aplicación de escritorio desde ese mismo proceso. Desde otro dispositivo abre `https://NOMBRE-O-IP-DEL-PC:4173`. La contraseña web se valida en el anfitrión con scrypt, no se persiste en SQLite y crea una cookie de sesión `HttpOnly`; usa una frase larga y exclusiva para Rainer Bikes.

Sin ambos archivos TLS, el servidor solo escucha en `127.0.0.1`; no queda expuesto a la red. No habilites HTTP sin cifrar para teléfonos. El puerto predeterminado es `4173`; `/api/health` informa si el listener está usando TLS.

`npm run build:web` genera los assets web; no es un servidor API por sí solo. El API y la base de datos se ejecutan dentro de la aplicación de escritorio anfitriona. `npm run dist` compila el escritorio y empaqueta los assets web en el instalador.

Las ventas, inventario, clientes, taller, caja, deudas, compras y contabilidad del navegador consultan el servidor anfitrión. Las exportaciones Excel y respaldos se descargan en el dispositivo cliente. Restaurar una base de datos, seleccionar carpetas locales y cambiar el PIN de bloqueo siguen siendo operaciones exclusivas del PC anfitrión.

### 📱 Instalar la interfaz como aplicación (PWA)

La versión web incluye `manifest.webmanifest`, iconos y un service worker que cachea **solo la interfaz estática**. Para instalarla en un teléfono o tablet:

1. Entra desde el dispositivo a `https://NOMBRE-O-IP-DEL-PC:4173` usando el certificado TLS configurado (o a `http://localhost:4173` en el mismo PC).
2. En el menú del navegador elige **Instalar aplicación** o **Agregar a pantalla de inicio**.
3. Se abrirá en modo `standalone`, con barra inferior de 5 módulos (`POS`, `Taller`, `Stock`, `Clientes`, `Más`) y menú compacto.

La PWA no guarda ventas ni stock en el teléfono: siempre consulta al PC anfitrión. Fuera de la red del taller no hay datos; para acceso remoto usa VPN/Tailscale. El service worker requiere HTTPS (o `localhost`); en HTTP plano el navegador no lo registra.

En desarrollo, el listener puede habilitarse con `RAINER_WEB_ENABLE=true`; sin TLS continúa limitado a localhost. No uses el modo web de preview de Vite para ventas: la preview estática no conecta con SQLite ni con los servicios de Electron.
