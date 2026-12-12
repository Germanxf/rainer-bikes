# AGENTS.md — Rainer Bikes (`RainerBikes_Actualizado`)

## 1. Visión y Contexto del Sistema
**Rainer Bikes** es un sistema profesional de Punto de Venta (POS), gestión de taller de bicicletas, inventario, cuentas por cobrar y contabilidad.
- **Estado actual:** Aplicación de escritorio Windows (React + TypeScript + Vite + Electron + SQLite).
- **Hoja de ruta arquitectónica:** Evolución hacia plataforma **híbrida / multiplataforma (Desktop + Web + Tablet + Móvil)** compartiendo el mismo núcleo de UI y reglas de negocio sin duplicar lógica.

---

## 2. Arquitectura y Mapa del Repositorio

### `electron/` — Núcleo de Negocio y Persistencia (Proceso Principal)
- `electron/main.ts` y `electron/preload.ts`: Ciclo de vida de la app, aislamiento de contexto (`contextIsolation: true`) y puente seguro `contextBridge`.
- `electron/ipc/registerIpc.ts`: Controladores IPC. **Regla:** deben ser delgados (validar entrada -> invocar servicio -> devolver respuesta tipada). Prohibido meter lógica de negocio o SQL dentro de `registerIpc.ts`.
- `electron/db/connection.ts` y `electron/db/migrations/`: Conexión SQLite y migraciones secuenciales inmutables.
- `electron/utils/money.ts`: Fuente única de verdad para cálculos monetarios, impuestos, descuentos y redondeos.
- `electron/services/`: Capa de servicios de dominio (Única fuente de verdad de reglas de negocio):
  - `PosService.ts` (ventas y facturación POS)
  - `CashShiftService.ts` (apertura, arqueo y cierre de caja)
  - `AccountingService.ts` (movimientos y balances contables)
  - `DebtService.ts` (créditos y abonos de clientes)
  - `WorkOrderService.ts` (órdenes de servicio y taller)
  - `PurchasesService.ts` y `ProductService.ts` (compras, stock y catálogo)
  - `CustomerService.ts` (clientes)
  - `BackupService.ts` y `LockService.ts` (respaldos `.db` y bloqueos de concurrencia)
  - `ExcelExportService.ts` y `SettingsService.ts` (reportes y configuración)

### `src/` — Interfaz de Usuario Multiplataforma (React + TypeScript)
- `src/components/`: Sistema de diseño y componentes UI atómicos/reutilizables.
- `src/pages/`: Vistas de módulos (deben enfocarse en presentación e interacción, delegando lógica a stores/servicios).
- `src/services/`: **Capa de abstracción de transporte.** Expone contratos limpios para acceder a datos (desacoplando UI de Electron IPC para facilitar futura salida Web/REST).
- `src/stores/`: Estado global reactivo de la aplicación.
- `src/types/`: Contratos e interfaces TypeScript compartidas entre frontend y backend.
- `src/utils/`: Funciones puras de formateo, validación y presentación.

### Rutas Protegidas y Auxiliares
- `backups/`: Respaldos históricos (`pre_migration_backup_*.db`, `rainerbikes_backup_*.db`). **INTOCABLE.**
- `dist-release/`: Compilados de distribución. **INTOCABLE.**
- `scripts/`: Automatización de empaquetado (`create_zip.js`, `pack-zip.ps1`, `setup-windows-app.ps1`) y manual (`generate-pdf-manual.js`).
- `tests/`: Pruebas de integración (`integration.test.ts`).

---

## 3. Leyes de Ingeniería de Software (Cumplimiento Obligatorio)

### A. Arquitectura, DRY y SOLID
1. **DRY (Don't Repeat Yourself):** Antes de crear un componente, hook, validador o consulta, revisar si ya existe en `src/components/`, `src/utils/` o `electron/services/`. Prohibido duplicar lógica entre módulos.
2. **SRP (Single Responsibility Principle):**
   - Los componentes React (`src/pages/`, `src/components/`) **no** contienen lógica contable, cálculos complejos de stock ni acceso directo a `window.electron`.
   - Cada servicio en `electron/services/` responde únicamente por su dominio.
3. **Desacoplamiento Desktop / Web (Preparación Multiplataforma):**
   - Prohibido invocar APIs exclusivas de Electron (`ipcRenderer`, `window.api`, `fs`, `path`) directamente dentro de `src/pages/` o `src/components/`. Toda comunicación externa debe pasar por `src/services/` usando interfaces definidas en `src/types/`.
   - No acoplar reglas de negocio a APIs del navegador o del SO que impidan portar los servicios a un servidor Node/Web en el futuro.
4. **Cero código muerto:** No dejar funciones comentadas, imports sin usar, variables huérfanas ni archivos temporales tras editar.

### B. Integridad Financiera, Datos y Concurrencia (ACID)
1. **Atomicidad transaccional:** Toda operación que afecte múltiples tablas o estados críticos (ej. registrar venta -> descontar stock -> registrar ingreso en caja -> actualizar deuda) **debe ejecutarse dentro de una transacción de base de datos** (`BEGIN` / `COMMIT` / `ROLLBACK`). Si falla un paso, se revierte todo.
2. **Precisión monetaria:** Prohibido hacer aritmética de dinero con flotantes crudos de JS (`0.1 + 0.2`) fuera de `electron/utils/money.ts`. Usar siempre sus helpers.
3. **Inmutabilidad de migraciones:** Nunca editar un archivo existente en `electron/db/migrations/`. Todo cambio estructural requiere una nueva migración numerada y verificación de respaldo previo.
4. **Auditoría y borrado seguro:** En registros financieros, ventas, movimientos de caja y órdenes cerradas, preferir anulación/estado (`cancelled`, `voided`) con trazabilidad en lugar de `DELETE` físico destructivo.

### C. Seguridad
1. **Frontend no confiable:** Validar tipos, rangos numéricos (cantidades > 0, precios >= 0) y permisos en el backend (`electron/services/`), no solo en formularios React.
2. **SQL seguro:** Usar exclusivamente consultas parametrizadas (`?` o parámetros nombrados). Prohibido concatenar strings en consultas SQL.
3. **Electron Hardening:** Mantener `nodeIntegration: false`, `contextIsolation: true` y exponer únicamente los métodos mínimos necesarios en `electron/preload.ts`.

### D. Estándares UI / UX (Diseño Profesional y Responsivo)
1. **Mobile-First & Multi-dispositivo:** Toda vista nueva o rediseñada debe funcionar sin scroll horizontal ni cortes en:
   - Móvil (`360px` – `480px`)
   - Tablet (`768px` – `1024px`)
   - Laptop / Desktop (`1280px+`)
2. **Ergonomía táctil y operativa:** Controles interactivos con área táctil mínima de `44x44px`, estados claros (`loading`, `empty`, `error`, `success`) y feedback inmediato en acciones de caja/POS.
3. **Consistencia visual:** Usar tokens/variables de color y espaciado globales (`src/index.css` / sistema de diseño), evitando estilos inline arbitrarios o diseños genéricos sin jerarquía visual.

---

## 4. Protocolo de Ejecución del Agente

1. **Antes de tocar archivos críticos** (`electron/services/`, `electron/db/`, `electron/ipc/`):
   - Analizar dependencias afectadas.
   - Presentar un plan breve (archivos a modificar, impacto y riesgos) y esperar confirmación si se altera lógica financiera, de caja o de esquema de BD.
2. **Protección absoluta:**
   - Jamás borrar, mover ni modificar archivos en `backups/` o `dist-release/`.
   - Jamás ejecutar comandos destructivos de Git (`reset --hard`, `clean -fd`, `checkout -- .`).
3. **Verificación obligatoria tras cada cambio:**
   - Comprobar compilación estricta de TypeScript (`tsc --noEmit`).
   - Ejecutar `tests/integration.test.ts` (y añadir casos de prueba si se creó o modificó lógica de negocio).
   - Verificar que no queden duplicados, warnings de tipos ni regresiones en el build.