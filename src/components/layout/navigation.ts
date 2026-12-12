import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Wrench,
  Users,
  Truck,
  Wallet,
  HandCoins,
  Calculator,
  FileSpreadsheet,
  Settings,
  PiggyBank,
  type LucideIcon
} from 'lucide-react';

export type PageId =
  | 'pos'
  | 'work-orders'
  | 'inventory'
  | 'customers'
  | 'debts'
  | 'cash-shift'
  | 'dashboard'
  | 'purchases'
  | 'accounting'
  | 'reports'
  | 'settings'
  | 'personal-finance';

export type NavGroup = 'operacion' | 'gestion' | 'sistema';

export interface NavItem {
  id: PageId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  hotkey?: string;
  group: NavGroup;
  primary?: boolean;
}

export interface NavGroupInfo {
  id: NavGroup;
  label: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'pos', label: 'Punto de Venta', shortLabel: 'POS', icon: ShoppingCart, hotkey: 'F1', group: 'operacion', primary: true },
  { id: 'work-orders', label: 'Taller & Órdenes', shortLabel: 'Taller', icon: Wrench, hotkey: 'F2', group: 'operacion', primary: true },
  { id: 'inventory', label: 'Inventario', shortLabel: 'Stock', icon: Package, hotkey: 'F3', group: 'operacion', primary: true },
  { id: 'customers', label: 'Clientes & Bicis', shortLabel: 'Clientes', icon: Users, hotkey: 'F4', group: 'operacion', primary: true },
  { id: 'cash-shift', label: 'Caja & Turnos', shortLabel: 'Caja', icon: Wallet, hotkey: 'F6', group: 'operacion' },
  { id: 'debts', label: 'Cuentas por Cobrar', shortLabel: 'Deudas', icon: HandCoins, hotkey: 'F5', group: 'operacion' },
  { id: 'dashboard', label: 'Panel General', shortLabel: 'Panel', icon: LayoutDashboard, hotkey: 'F7', group: 'gestion' },
  { id: 'purchases', label: 'Entrada Mercadería', shortLabel: 'Compras', icon: Truck, hotkey: 'F8', group: 'gestion' },
  { id: 'accounting', label: 'Gastos & Balance', shortLabel: 'Balance', icon: Calculator, hotkey: 'F9', group: 'gestion' },
  { id: 'reports', label: 'Reportes Excel', shortLabel: 'Reportes', icon: FileSpreadsheet, hotkey: 'F10', group: 'gestion' },
  { id: 'personal-finance', label: 'Finanzas Personales', shortLabel: 'Personal', icon: PiggyBank, group: 'gestion' },
  { id: 'settings', label: 'Configuración', shortLabel: 'Ajustes', icon: Settings, hotkey: 'F11', group: 'sistema' }
];

export const NAV_GROUPS: NavGroupInfo[] = [
  { id: 'operacion', label: 'Operación diaria' },
  { id: 'gestion', label: 'Gestión' },
  { id: 'sistema', label: 'Sistema' }
];
