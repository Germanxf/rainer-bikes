import { create } from 'zustand';

export interface CartItem {
  product_id: number;
  name: string;
  sku: string;
  quantity: number;
  unit_cost: number;
  unit_price: number;
  discount: number;
  subtotal: number;
  current_stock: number;
  is_service: number;
}

export interface PaymentItem {
  payment_method: 'CASH' | 'CARD' | 'TRANSFER' | 'OTHER';
  amount: number;
  reference_number?: string;
}

interface CartState {
  items: CartItem[];
  customerId: number | null;
  customerName: string | null;
  workOrderId: number | null;
  discountAmount: number;
  taxRate: number; // Ej: 0.18 o 0.0
  notes: string;

  // Actions
  addItem: (product: any, qty?: number) => void;
  updateQuantity: (productId: number, qty: number) => void;
  updateItemDiscount: (productId: number, discount: number) => void;
  removeItem: (productId: number) => void;
  setCustomer: (id: number | null, name: string | null) => void;
  setWorkOrder: (id: number | null) => void;
  setDiscountAmount: (amount: number) => void;
  setTaxRate: (rate: number) => void;
  setNotes: (notes: string) => void;
  clearCart: () => void;

  // Computed totals
  getSubtotal: () => number;
  getTotalDiscount: () => number;
  getTaxAmount: () => number;
  getTotal: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  customerId: null,
  customerName: null,
  workOrderId: null,
  discountAmount: 0,
  taxRate: 0.0, // IVA 0% por defecto mientras no se formalice RUC ante SRI
  notes: '',

  addItem: (product, qty = 1) => {
    const items = get().items;
    const existingIndex = items.findIndex((i) => i.product_id === product.id);

    if (existingIndex > -1) {
      const existing = items[existingIndex];
      const newQty = existing.quantity + qty;

      if (!product.is_service && newQty > product.current_stock) {
        alert(`Stock insuficiente. Stock actual disponible: ${product.current_stock}`);
        return;
      }

      const updated = [...items];
      updated[existingIndex] = {
        ...existing,
        quantity: newQty,
        subtotal: (newQty * existing.unit_price) - existing.discount
      };
      set({ items: updated });
    } else {
      if (!product.is_service && qty > product.current_stock) {
        alert(`Stock insuficiente. Stock actual disponible: ${product.current_stock}`);
        return;
      }

      set({
        items: [
          ...items,
          {
            product_id: product.id,
            name: product.name,
            sku: product.sku,
            quantity: qty,
            unit_cost: product.cost_price || 0,
            unit_price: product.sale_price || 0,
            discount: 0,
            subtotal: qty * product.sale_price,
            current_stock: product.current_stock,
            is_service: product.is_service ? 1 : 0
          }
        ]
      });
    }
  },

  updateQuantity: (productId, qty) => {
    if (qty <= 0) {
      get().removeItem(productId);
      return;
    }
    const items = get().items.map((it) => {
      if (it.product_id === productId) {
        if (!it.is_service && qty > it.current_stock) {
          alert(`Stock insuficiente. Stock disponible: ${it.current_stock}`);
          return it;
        }
        return {
          ...it,
          quantity: qty,
          subtotal: (qty * it.unit_price) - it.discount
        };
      }
      return it;
    });
    set({ items });
  },

  updateItemDiscount: (productId, discount) => {
    const items = get().items.map((it) => {
      if (it.product_id === productId) {
        const d = Math.max(0, Number(discount) || 0);
        return {
          ...it,
          discount: d,
          subtotal: (it.quantity * it.unit_price) - d
        };
      }
      return it;
    });
    set({ items });
  },

  removeItem: (productId) => {
    set({ items: get().items.filter((i) => i.product_id !== productId) });
  },

  setCustomer: (id, name) => set({ customerId: id, customerName: name }),
  setWorkOrder: (id) => set({ workOrderId: id }),
  setDiscountAmount: (amount) => set({ discountAmount: Math.max(0, Number(amount) || 0) }),
  setTaxRate: (rate) => set({ taxRate: Number(rate) || 0 }),
  setNotes: (notes) => set({ notes }),
  clearCart: () => set({ items: [], customerId: null, customerName: null, workOrderId: null, discountAmount: 0, notes: '' }),

  getSubtotal: () => {
    return get().items.reduce((acc, it) => acc + (it.unit_price * it.quantity), 0);
  },

  getTotalDiscount: () => {
    const itemsDiscount = get().items.reduce((acc, it) => acc + it.discount, 0);
    return itemsDiscount + get().discountAmount;
  },

  getTaxAmount: () => {
    const subtotal = get().getSubtotal();
    const discount = get().getTotalDiscount();
    const net = Math.max(0, subtotal - discount);
    return net * get().taxRate;
  },

  getTotal: () => {
    const subtotal = get().getSubtotal();
    const discount = get().getTotalDiscount();
    const net = Math.max(0, subtotal - discount);
    const tax = net * get().taxRate;
    return net + tax;
  }
}));
