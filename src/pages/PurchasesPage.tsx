import React, { useState, useEffect } from 'react';
import { Truck, Plus, PackagePlus, X, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export const PurchasesPage: React.FC = () => {
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  // Modales
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);

  // Form Compra
  const [supplierId, setSupplierId] = useState<number | ''>('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{ product_id: number; name: string; quantity: string; unit_cost: string; subtotal: number; image_path?: string }>>([]);

  // Form Proveedor (RUC opcional)
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_name: '',
    phone: '',
    email: '',
    ruc_nit: '',
  });

  const { showToast } = useToastStore();

  const loadData = async () => {
    try {
      const purchList = await api.purchases.getAll();
      const suppList = await api.purchases.getSuppliers();
      const prods = await api.products.getAll();
      setPurchases(purchList || []);
      setSuppliers(suppList || []);
      setProducts(prods || []);
    } catch (err) {
      console.error('Error cargando compras:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddItem = (productId: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    setItems([
      ...items,
      {
        product_id: prod.id,
        name: prod.name,
        quantity: '1',
        unit_cost: prod.cost_price.toString(),
        subtotal: prod.cost_price,
        image_path: prod.image_path
      },
    ]);
  };

  const handleUpdateItem = (idx: number, qtyStr: string, costStr: string) => {
    const qty = parseFloat(qtyStr) || 0;
    const cost = parseFloat(costStr) || 0;
    const updated = [...items];
    updated[idx].quantity = qtyStr;
    updated[idx].unit_cost = costStr;
    updated[idx].subtotal = qty * cost;
    setItems(updated);
  };

  const handleRemoveItem = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('Items Requeridos', 'Debes agregar al menos un repuesto o producto', 'warning');
      return;
    }

    try {
      await api.purchases.register({
        supplier_id: supplierId ? Number(supplierId) : null,
        invoice_number: invoiceNumber,
        notes,
        items: items.map((it) => ({
          product_id: it.product_id,
          quantity: parseFloat(it.quantity) || 1,
          unit_cost: parseFloat(it.unit_cost) || 0,
          subtotal: it.subtotal,
        })),
      });

      showToast('Entrada de Mercadería Registrada', 'Stock incrementado y costo promedio ponderado actualizado', 'success');
      setIsPurchaseModalOpen(false);
      setItems([]);
      setInvoiceNumber('');
      setNotes('');
      loadData();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.purchases.createSupplier(
        supplierForm.name,
        supplierForm.contact_name,
        supplierForm.phone,
        supplierForm.email,
        supplierForm.ruc_nit
      );
      showToast('Proveedor Guardado', `"${supplierForm.name}" registrado correctamente`, 'success');
      setIsSupplierModalOpen(false);
      setSupplierForm({ name: '', contact_name: '', phone: '', email: '', ruc_nit: '' });
      loadData();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const totalPurchase = items.reduce((acc, it) => acc + it.subtotal, 0);

  return (
    <div className="page-stack">
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Entrada de mercadería &amp; proveedores</h1>
          <p className="page-subtitle">
            Compras, reposición de repuestos y costo promedio ponderado
          </p>
        </div>
        <div className="page-actions">
          <button onClick={() => setIsSupplierModalOpen(true)} className="btn btn-secondary">
            <Plus size={16} /> Nuevo proveedor
          </button>
          <button onClick={() => setIsPurchaseModalOpen(true)} className="btn btn-primary">
            <PackagePlus size={17} /> Registrar entrada
          </button>
        </div>
      </header>

      {/* Historial de Compras */}
      <div className="table-container panel purchases-table" style={{ padding: 0 }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>N° Factura / Guía / Nota</th>
              <th>Proveedor</th>
              <th>Items Ingresados</th>
              <th>Total Compra ($ USD)</th>
              <th>Notas</th>
            </tr>
          </thead>
          <tbody>
            {purchases.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No hay entradas de mercadería registradas.
                </td>
              </tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id}>
                  <td style={{ fontSize: '0.8rem' }}>{formatDateTime(p.created_at)}</td>
                  <td style={{ fontWeight: 800, color: 'var(--accent-primary)' }}>{p.invoice_number || `COMP-${p.id}`}</td>
                  <td style={{ color: 'var(--text-main)' }}>{p.supplier_name || 'Proveedor General'}</td>
                  <td>
                    <span className="badge badge-blue">{p.items_count || 1} productos</span>
                  </td>
                  <td style={{ fontWeight: 800, color: 'var(--accent-emerald)' }}>{formatCurrency(p.total)}</td>
                  <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.notes || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL REGISTRAR COMPRA */}
      {isPurchaseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '750px' }}>
            <div className="modal-header">
              <h3>Registrar Entrada de Mercadería</h3>
              <button onClick={() => setIsPurchaseModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="modal-body">
              <div className="form-grid form-grid-2">
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Proveedor (Opcional)</label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value ? parseInt(e.target.value) : '')}
                    className="input-field"
                  >
                    <option value="">-- Proveedor General / Directo --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>N° de Comprobante / Nota de Entrega (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. NOTA-001, Guía o dejar en blanco"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              {/* Selector de Producto para agregar a la factura */}
              <div style={{ backgroundColor: 'var(--bg-card)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.4rem', display: 'block' }}>
                  + Seleccionar Repuesto para Reponer Stock
                </label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAddItem(parseInt(e.target.value));
                      e.target.value = '';
                    }
                  }}
                  className="input-field"
                >
                  <option value="">-- Elige un repuesto del catálogo para sumar unidades --</option>
                  {products.filter((p) => !p.is_service).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (Stock en tienda: {p.current_stock}) - Costo: {formatCurrency(p.cost_price)}</option>
                  ))}
                </select>
              </div>

              {/* Tabla de Items Agregados */}
              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {items.length === 0 ? (
                  <p style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    Selecciona al menos un producto arriba para registrar la entrada.
                  </p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th style={{ width: '90px' }}>Cantidad</th>
                        <th style={{ width: '110px' }}>Costo Unit. ($)</th>
                        <th>Subtotal</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((it, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 700, color: 'var(--text-main)' }}>{it.name}</td>
                          <td>
                            <input
                              type="text"
                              value={it.quantity}
                              onChange={(e) => handleUpdateItem(idx, e.target.value.replace(/[^0-9.]/g, ''), it.unit_cost)}
                              className="input-field"
                              style={{ padding: '0.2rem 0.4rem', textAlign: 'center' }}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={it.unit_cost}
                              onChange={(e) => handleUpdateItem(idx, it.quantity, e.target.value.replace(/[^0-9.]/g, ''))}
                              className="input-field"
                              style={{ padding: '0.2rem 0.4rem', textAlign: 'right' }}
                            />
                          </td>
                          <td style={{ fontWeight: 800, color: 'var(--tone-green)' }}>{formatCurrency(it.subtotal)}</td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              style={{ background: 'none', border: 'none', color: 'var(--tone-red)', cursor: 'pointer' }}
                            >
                              &times;
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>Total Entrada / Compra:</span>
                <span style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--tone-green)' }}>{formatCurrency(totalPurchase)}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" onClick={() => setIsPurchaseModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  <CheckCircle2 size={16} /> Guardar e Incrementar Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NUEVO PROVEEDOR (RUC OPCIONAL) */}
      {isSupplierModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h3>Nuevo Proveedor</h3>
              <button onClick={() => setIsSupplierModalOpen(false)} className="modal-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="modal-body">
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Razón Social / Nombre Comercial *</label>
                <input
                  type="text"
                  required
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  className="input-field"
                  placeholder="Ej. Distribuidora Ciclismo Ecuador"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Identificación / Cédula (Opcional)</label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={supplierForm.ruc_nit}
                  onChange={(e) => setSupplierForm({ ...supplierForm, ruc_nit: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Teléfono / Contacto</label>
                <input
                  type="text"
                  placeholder="099 123 4567"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Correo Electrónico</label>
                <input
                  type="email"
                  placeholder="ventas@proveedor.ec"
                  value={supplierForm.email}
                  onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                  className="input-field"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsSupplierModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  Guardar Proveedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
