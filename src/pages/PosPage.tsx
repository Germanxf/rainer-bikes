import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  CreditCard, 
  Banknote, 
  ArrowRightLeft, 
  UserPlus, 
  UserCheck, 
  Printer, 
  CheckCircle2, 
  Tag, 
  X,
  Sparkles,
  ShoppingBag,
  Image as ImageIcon,
  FileText,
  Percent,
  MessageCircle,
  History,
  AlertTriangle,
  RotateCcw,
  BookOpen
} from 'lucide-react';
import { useCartStore } from '../stores/useCartStore';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';
import { roundMoney } from '../utils/money';
import { getSubcategoriesForCategory } from '../utils/categories';
import { getProductImage } from '../utils/productImages';

const ProductThumbnail: React.FC<{ src: string | null; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <ImageIcon size={30} color="var(--text-muted)" style={{ opacity: 0.35 }} aria-hidden="true" />;
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
};

export const PosPage: React.FC = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [customers, setCustomers] = useState<any[]>([]);
  const [businessInfo, setBusinessInfo] = useState<any>({
    business_name: "Rainer Bike's",
    business_slogan: 'Repuestos y Mantenimiento',
    phone: '099 123 4567',
    address: 'Ecuador',
    document_id: ''
  });

  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [lastSaleReceipt, setLastSaleReceipt] = useState<any | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Modal de Historial y Anulaciones
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [recentSales, setRecentSales] = useState<any[]>([]);
  const [cancelModalSale, setCancelModalSale] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Formulario de cobro
  const [cashAmount, setCashAmount] = useState<string>('');
  const [cardAmount, setCardAmount] = useState<string>('0');
  const [transferAmount, setTransferAmount] = useState<string>('0');
  const [creditAmount, setCreditAmount] = useState<string>('');
  const [cardRef, setCardRef] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [cashTendered, setCashTendered] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToastStore();

  const {
    items,
    customerId,
    customerName,
    workOrderId,
    discountAmount,
    taxRate,
    notes,
    addItem,
    updateQuantity,
    removeItem,
    setCustomer,
    setDiscountAmount,
    clearCart,
    getSubtotal,
    getTotalDiscount,
    getTaxAmount,
    getTotal,
  } = useCartStore();

  const loadData = async () => {
    try {
      const prods = await api.products.getAll(
        searchQuery,
        selectedCategory || undefined,
        true,
        selectedSubcategory || undefined
      );
      const cats = await api.products.getCategories();
      const custs = await api.customers.getAll();
      const sett = await api.settings.getAll();
      setProducts(prods || []);
      setCategories(cats || []);
      setCustomers(custs || []);
      if (sett) setBusinessInfo(sett);
    } catch (err) {
      console.error('Error cargando catálogo POS:', err);
    }
  };

  const loadRecentSales = async () => {
    try {
      const sales = await api.pos.getSales();
      setRecentSales(sales || []);
    } catch (err) {
      console.error('Error cargando ventas recientes:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [searchQuery, selectedCategory, selectedSubcategory]);

  const total = getTotal();
  const subtotal = getSubtotal();
  const totalDiscount = getTotalDiscount();
  const taxAmount = getTaxAmount();
  const nonCreditPaid = roundMoney((parseFloat(cashAmount) || 0) + (parseFloat(cardAmount) || 0) + (parseFloat(transferAmount) || 0));
  const creditLimit = roundMoney(Math.max(0, total - nonCreditPaid));
  const creditEntered = roundMoney(parseFloat(creditAmount) || 0);
  const creditExcess = roundMoney(Math.max(0, creditEntered - creditLimit));

  const handleOpenCheckout = () => {
    if (items.length === 0) {
      showToast('Carrito Vacío', 'Agrega productos o servicios antes de cobrar', 'warning');
      return;
    }
    const totStr = total.toFixed(2);
    setCashAmount(totStr);
    setCardAmount('0');
    setTransferAmount('0');
    setCreditAmount('');
    setCashTendered(totStr);
    setIsCheckoutModalOpen(true);
  };

  /**
   * Al escribir el monto fiado el efectivo se reajusta al saldo restante,
   * de modo que el reparto siempre sume el total sin exigir cálculos manuales.
   */
  const applyCreditSplit = (rawCredit: string) => {
    const cleaned = rawCredit.replace(/[^0-9.]/g, '');
    setCreditAmount(cleaned);

    const credit = roundMoney(parseFloat(cleaned) || 0);
    const others = roundMoney((parseFloat(cardAmount) || 0) + (parseFloat(transferAmount) || 0));
    const cashForSale = roundMoney(Math.max(0, total - others - credit));
    setCashAmount(cashForSale > 0 ? cashForSale.toFixed(2) : '');
    setCashTendered(cashForSale > 0 ? cashForSale.toFixed(2) : '');
  };

  const calculateChange = () => {
    const cash = parseFloat(cashAmount) || 0;
    const tendered = parseFloat(cashTendered) || 0;
    return Math.max(0, tendered - cash);
  };

  const handleProcessSale = async () => {
    try {
      const cAmount = parseFloat(cashAmount) || 0;
      const cdAmount = parseFloat(cardAmount) || 0;
      const tAmount = parseFloat(transferAmount) || 0;
      const crAmount = parseFloat(creditAmount) || 0;

      if (crAmount > 0 && !customerId) {
        showToast('Cliente Obligatorio', 'Para ventas a Crédito (Fiado) debes seleccionar un cliente registrado.', 'warning');
        return;
      }

      const availableCredit = roundMoney(Math.max(0, total - (cAmount + cdAmount + tAmount)));
      if (crAmount > availableCredit + 0.009) {
        showToast(
          'Crédito Excedido',
          `El monto a crédito (${formatCurrency(crAmount)}) supera el saldo a financiar (${formatCurrency(availableCredit)}). Ajusta efectivo, tarjeta o transferencia.`,
          'error'
        );
        return;
      }

      const payments: any[] = [];
      if (cAmount > 0) payments.push({ payment_method: 'CASH', amount: cAmount });
      if (cdAmount > 0) payments.push({ payment_method: 'CARD', amount: cdAmount, reference_number: cardRef });
      if (tAmount > 0) payments.push({ payment_method: 'TRANSFER', amount: tAmount, reference_number: transferRef });
      if (crAmount > 0) payments.push({ payment_method: 'CREDIT', amount: crAmount, reference_number: 'FIADO' });

      const sumPayments = cAmount + cdAmount + tAmount + crAmount;
      if (sumPayments < total - 0.005) {
        showToast('Pago Incompleto', `Faltan ${formatCurrency(total - sumPayments)} por cubrir`, 'error');
        return;
      }

      const activeCustName = customerName || (customerId ? customers.find(c => c.id === customerId)?.full_name : null) || 'Consumidor Final';

      const payload = {
        customer_id: customerId || null,
        customer_name: activeCustName,
        work_order_id: workOrderId || null,
        tipo_documento: 'NOTA_VENTA',
        items: items.map((it) => ({
          product_id: it.product_id,
          description: it.name,
          quantity: it.quantity,
          unit_cost: it.unit_cost,
          unit_price: it.unit_price,
          discount: it.discount,
          subtotal: it.subtotal,
          is_service: it.is_service,
        })),
        payments,
        discount_amount: discountAmount,
        tax_rate: taxRate,
        notes,
      };

      const result = await api.pos.processSale(payload);
      setIsCheckoutModalOpen(false);

      showToast('¡Nota de Venta Emitida!', `Comprobante ${result.receiptNumber} por ${formatCurrency(result.total)}`, 'success');

      // Cargar detalles para mostrar comprobante
      const fullSale = await api.pos.getSaleDetails(result.saleId);
      setLastSaleReceipt(fullSale || {
        receipt_number: result.receiptNumber,
        tipo_documento: 'NOTA_VENTA',
        customer_id: customerId || null,
        customer_name: activeCustName,
        created_at: new Date().toISOString(),
        items,
        subtotal,
        discount_amount: discountAmount,
        tax_amount: taxAmount,
        tax_rate: taxRate,
        total
      });
      setIsReceiptModalOpen(true);

      // Limpiar carrito y recargar catálogo
      clearCart();
      loadData();
    } catch (err: any) {
      showToast('Error en la Venta', err.message, 'error');
    }
  };

  const handleOpenHistory = async () => {
    await loadRecentSales();
    setIsHistoryModalOpen(true);
  };

  const handleCancelSale = async () => {
    if (!cancelModalSale) return;
    if (!cancelReason.trim()) {
      showToast('Motivo Requerido', 'Por favor ingresa el motivo de la anulación', 'warning');
      return;
    }

    try {
      const res = await api.pos.cancelSale(cancelModalSale.id, cancelReason);
      if (res.warning) {
        showToast('Atención', res.warning, 'warning');
      } else {
        showToast('Nota Anulada', 'La nota de venta fue anulada y el stock devuelto al inventario', 'success');
      }
      setCancelModalSale(null);
      setCancelReason('');
      loadRecentSales();
      loadData();
    } catch (err: any) {
      showToast('Error al Anular', err.message, 'error');
    }
  };

  const handleQuickAddItem = (prod: any) => {
    addItem(prod);
    showToast(`+1 ${prod.name}`, `${formatCurrency(prod.sale_price)} agregado a la nota`, 'info');
  };

  const handleSendReceiptWhatsApp = async (receipt: any) => {
    if (!receipt) return;
    const cust = customers.find((c) => c.id === receipt.customer_id) || customers.find((c) => c.full_name === receipt.customer_name);
    const rawPhone = cust?.phone || '';
    const cleanPhone = rawPhone.replace(/\D/g, '');
    const finalPhone = cleanPhone.startsWith('593')
      ? cleanPhone
      : cleanPhone.startsWith('0')
      ? '593' + cleanPhone.substring(1)
      : cleanPhone
      ? '593' + cleanPhone
      : '';

    const itemsList = (receipt.items || [])
      .map((it: any) => `• ${it.quantity}x ${it.name || it.description} - ${formatCurrency(it.subtotal)}`)
      .join('\n');

    const message = `🚴 *RAINERBIKE'S - NOTA DE VENTA #${receipt.receipt_number || '001'}*\n\n` +
      `👤 *Cliente:* ${receipt.customer_name || 'Consumidor Final'}\n` +
      `📅 *Fecha:* ${formatDateTime(receipt.created_at || new Date().toISOString())}\n\n` +
      `📦 *Detalle de Compra / Servicios:*\n${itemsList}\n\n` +
      `💰 *TOTAL PAGADO: ${formatCurrency(receipt.total)}*\n\n` +
      `🔧 *Garantía:* 30 días en ajustes y repuestos.\n` +
      `¡Gracias por confiar en RainerBike's!`;

    try {
      await navigator.clipboard.writeText(message);
      showToast('¡Texto Copiado!', 'Detalle de la nota copiado al portapapeles', 'info');
    } catch (e) {
      console.error('Error clipboard', e);
    }

    const encodedMsg = encodeURIComponent(message);
    const waUrl = finalPhone
      ? `https://web.whatsapp.com/send?phone=${finalPhone}&text=${encodedMsg}`
      : `https://web.whatsapp.com/send?text=${encodedMsg}`;

    await api.system.openExternal(waUrl);
  };

  // Atajo F12 para cobrar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F12') {
        e.preventDefault();
        if (!isCheckoutModalOpen && items.length > 0) {
          handleOpenCheckout();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items, total, isCheckoutModalOpen]);

  return (
    <div className="pos-layout">
      {/* SECCIÓN IZQUIERDA: Catálogo de Productos y Filtros */}
      <div className="pos-catalog">
        {/* Barra de Búsqueda y Categorías */}
        <div className="panel pos-toolbar">
          <div className="pos-search-row">
            <div className="pos-search-wrap">
              <Search size={18} className="pos-search-icon" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Buscar repuesto, accesorio, servicio o SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-field pos-search-input"
                autoFocus
              />
            </div>
            <button
              onClick={handleOpenHistory}
              className="btn btn-secondary"
              title="Ver notas emitidas y anular ventas"
            >
              <History size={16} /> Ventas / Anular
            </button>
          </div>

          {/* Categorías Principales */}
          <div className="pos-chips" role="group" aria-label="Categorías de productos">
            <button
              onClick={() => {
                setSelectedCategory(null);
                setSelectedSubcategory(null);
              }}
              className={`pos-chip${selectedCategory === null ? ' is-active' : ''}`}
            >
              Todos ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  if (selectedCategory === cat.id) {
                    setSelectedCategory(null);
                    setSelectedSubcategory(null);
                  } else {
                    setSelectedCategory(cat.id);
                    setSelectedSubcategory(null);
                  }
                }}
                className={`pos-chip${selectedCategory === cat.id ? ' is-active' : ''}`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Subcategorías / Apartados Secundarios */}
          {selectedCategory && (
            <div className="pos-subchips">
              <span className="pos-subchips-label">Apartados:</span>
              <button
                onClick={() => setSelectedSubcategory(null)}
                className={`pos-subchip${selectedSubcategory === null ? ' is-active' : ''}`}
              >
                Todos
              </button>
              {(() => {
                const currentCatName = categories.find((c) => c.id === selectedCategory)?.name || '';
                const list = getSubcategoriesForCategory(currentCatName || selectedCategory);
                return list.map((sc) => (
                  <button
                    key={sc}
                    onClick={() => setSelectedSubcategory(selectedSubcategory === sc ? null : sc)}
                    className={`pos-subchip${selectedSubcategory === sc ? ' is-active' : ''}`}
                  >
                    {sc}
                  </button>
                ));
              })()}
            </div>
          )}
        </div>

        {/* Grid de Productos con Thumbnails */}
        <div className="pos-product-grid">
          {products.map((prod) => {
            const isOutOfStock = !prod.is_service && prod.current_stock <= 0;
            const itemImage = getProductImage(prod);

            return (
              <div
                key={prod.id}
                role="button"
                tabIndex={isOutOfStock ? -1 : 0}
                aria-disabled={isOutOfStock || undefined}
                onClick={() => !isOutOfStock && handleQuickAddItem(prod)}
                onKeyDown={(e) => {
                  if (!isOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleQuickAddItem(prod);
                  }
                }}
                className={`pos-product-card${isOutOfStock ? ' is-disabled' : ''}`}
              >
                <div>
                  {/* Thumbnail de Producto */}
                  <div className="pos-product-thumb">
                    <ProductThumbnail src={itemImage} alt={prod.name} />
                    {prod.is_service ? (
                      <span className="badge badge-purple pos-badge-service">Servicio</span>
                    ) : (
                      <span className={`badge pos-badge-stock ${prod.current_stock > 3 ? 'badge-green' : 'badge-yellow'}`}>
                        Stock: {prod.current_stock}
                      </span>
                    )}
                  </div>

                  <div className="pos-product-name">{prod.name}</div>
                  <div className="pos-product-meta">
                    SKU: {prod.sku || 'N/A'} {prod.brand ? `• ${prod.brand}` : ''}
                  </div>
                </div>

                <div className="pos-product-foot">
                  <span className="pos-price">{formatCurrency(prod.sale_price)}</span>
                  <button
                    disabled={isOutOfStock}
                    className="btn btn-primary pos-add-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isOutOfStock) handleQuickAddItem(prod);
                    }}
                  >
                    + Agregar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECCIÓN DERECHA: Carrito de Compras / Facturación */}
      <div className="panel pos-cart" ref={cartRef}>
        {/* Encabezado del Carrito */}
        <div className="pos-cart-head">
          <div>
            <h3 className="pos-cart-title">
              <ShoppingBag size={18} color="var(--accent-primary)" /> Nota de venta
            </h3>
            <div className="pos-cart-count">
              {items.length} {items.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'}
            </div>
          </div>
          <button
            onClick={() => setIsCustomerModalOpen(true)}
            className="btn btn-secondary btn-sm"
          >
            {customerId ? (
              <span className="pos-customer-name">
                <UserCheck size={14} /> {customerName}
              </span>
            ) : (
              <span className="pos-customer-default">
                <UserPlus size={14} /> Consumidor final
              </span>
            )}
          </button>
        </div>

        {/* Lista de Ítems en Carrito */}
        <div className="pos-cart-list">
          {items.length === 0 ? (
            <div className="pos-cart-empty">
              <ShoppingBag size={34} style={{ opacity: 0.3 }} />
              <p>El carrito está vacío. Agrega productos del catálogo.</p>
            </div>
          ) : (
            items.map((it) => (
              <div key={it.product_id} className="pos-cart-item">
                <div className="pos-cart-main">
                  <div className="pos-cart-name">{it.name}</div>
                  <div className="pos-cart-item-price">{formatCurrency(it.unit_price)} c/u</div>
                </div>

                <div className="pos-qty">
                  <button
                    onClick={() => updateQuantity(it.product_id, it.quantity - 1)}
                    className="pos-qty-btn"
                    aria-label={`Quitar una unidad de ${it.name}`}
                  >
                    <Minus size={12} />
                  </button>
                  <span className="pos-qty-value">{it.quantity}</span>
                  <button
                    onClick={() => updateQuantity(it.product_id, it.quantity + 1)}
                    className="pos-qty-btn"
                    aria-label={`Agregar una unidad de ${it.name}`}
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="pos-line">
                  <div className="pos-line-total">{formatCurrency(it.subtotal)}</div>
                  <button onClick={() => removeItem(it.product_id)} className="pos-remove">
                    Eliminar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Resumen de Totales y Botón Cobrar */}
        <div className="pos-totals">
          <div className="pos-total-row">
            <span>Subtotal</span>
            <span className="num">{formatCurrency(subtotal)}</span>
          </div>

          <div className="pos-grand-total">
            <span>Total a cobrar</span>
            <span className="pos-grand-total-value">{formatCurrency(total)}</span>
          </div>

          <div className="pos-cart-actions">
            <button onClick={clearCart} className="btn btn-secondary">
              Limpiar
            </button>
            <button
              onClick={handleOpenCheckout}
              disabled={items.length === 0}
              className="btn btn-primary"
            >
              Cobrar
              <kbd>F12</kbd>
            </button>
          </div>
        </div>
      </div>

      {/* Barra inferior móvil: estado del carrito */}
      {items.length > 0 && (
        <div className="pos-cartbar" role="region" aria-label="Resumen del carrito">
          <div className="pos-cartbar-info">
            <span className="pos-cartbar-count">
              {items.length} {items.length === 1 ? 'ítem' : 'ítems'}
            </span>
            <span className="pos-cartbar-total">{formatCurrency(total)}</span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            Ver carrito <ShoppingBag size={15} />
          </button>
        </div>
      )}

      {/* MODAL COBRO / CHECKOUT MULTIPAGO */}
      {isCheckoutModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3>Registro de pago</h3>
              <button
                onClick={() => setIsCheckoutModalOpen(false)}
                className="modal-close"
                aria-label="Cerrar registro de pago"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="checkout-total">
                <span className="checkout-total-label">Monto total a cancelar</span>
                <div className="checkout-total-value">{formatCurrency(total)}</div>
                {customerId && (
                  <div className="checkout-total-customer">
                    Cliente: <strong>{customerName}</strong>
                  </div>
                )}
              </div>

              {/* Métodos de Pago */}
              <div className="pay-grid">
                <div className="pay-field">
                  <label className="pay-label is-cash">
                    <Banknote size={14} /> Efectivo
                  </label>
                  <input
                    type="text"
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="input-field"
                    placeholder="0.00"
                  />
                </div>

                <div className="pay-field">
                  <label className="pay-label is-card">
                    <CreditCard size={14} /> Tarjeta débito/crédito
                  </label>
                  <input
                    type="text"
                    value={cardAmount}
                    onChange={(e) => setCardAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="input-field"
                    placeholder="0.00"
                  />
                </div>

                <div className="pay-field">
                  <label className="pay-label is-transfer">
                    <ArrowRightLeft size={14} /> Transferencia / DeUna
                  </label>
                  <input
                    type="text"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="input-field"
                    placeholder="0.00"
                  />
                </div>

                <div className={`pay-field${creditExcess > 0 ? ' is-invalid' : ''}`}>
                  <label className="pay-label is-credit">
                    <BookOpen size={14} /> Crédito (fiado)
                  </label>
                  <input
                    type="text"
                    value={creditAmount}
                    onChange={(e) => applyCreditSplit(e.target.value)}
                    className="input-field"
                    placeholder="0.00"
                    inputMode="decimal"
                    aria-invalid={creditExcess > 0 || undefined}
                    aria-describedby={creditExcess > 0 ? 'credit-limit-error' : undefined}
                  />
                  {creditExcess > 0 ? (
                    <span id="credit-limit-error" className="pay-error" role="alert">
                      Máximo a financiar: {formatCurrency(creditLimit)}. Excede {formatCurrency(creditExcess)}.
                    </span>
                  ) : creditEntered > 0 && !customerId ? (
                    <span className="pay-error" role="alert">
                      Selecciona un cliente registrado para dejar saldo fiado.
                    </span>
                  ) : (
                    <span className="pay-hint">
                      {creditEntered > 0
                        ? `Saldo a financiar disponible: ${formatCurrency(creditLimit)}`
                        : 'El efectivo se ajusta solo al monto fiado.'}
                    </span>
                  )}
                </div>
              </div>

              {/* Vuelto en Efectivo */}
              {parseFloat(cashAmount) > 0 && (
                <div className="checkout-change">
                  <div>
                    <label className="checkout-change-label">Efectivo entregado por el cliente</label>
                    <input
                      type="text"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value.replace(/[^0-9.]/g, ''))}
                      className="input-field checkout-change-input"
                    />
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="checkout-change-label">Vuelto a entregar</span>
                    <div className="checkout-change-value">{formatCurrency(calculateChange())}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button onClick={() => setIsCheckoutModalOpen(false)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={handleProcessSale} className="btn btn-emerald">
                <CheckCircle2 size={18} /> Confirmar y emitir nota
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE VENTAS Y ANULACIÓN */}
      {isHistoryModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '750px', maxHeight: '85vh' }}>
            <div className="modal-header">
              <h3>
                <History size={19} color="var(--accent-primary)" /> Notas de venta emitidas
              </h3>
              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="modal-close"
                aria-label="Cerrar historial de ventas"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {recentSales.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No hay ventas registradas.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {recentSales.map((sale) => (
                    <div
                      key={sale.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: 'var(--bg-surface)',
                        padding: '0.75rem 1rem',
                        borderRadius: '0.5rem',
                        border: '1px solid var(--border-subtle)',
                        opacity: sale.status === 'CANCELLED' ? 0.5 : 1
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 800, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                            {sale.receipt_number}
                          </span>
                          {sale.status === 'CANCELLED' ? (
                            <span className="badge badge-red">ANULADA</span>
                          ) : (
                            <span className="badge badge-green">COMPLETADA</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-main)', marginTop: '2px' }}>
                          Cliente: <strong>{sale.customer_name || 'Consumidor Final'}</strong> • {formatDateTime(sale.created_at)}
                        </div>
                        {sale.cancellation_reason && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--tone-red)', fontStyle: 'italic', marginTop: '2px' }}>
                            Motivo anulación: {sale.cancellation_reason}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 900, color: 'var(--accent-emerald)', fontSize: '1.1rem' }}>
                            {formatCurrency(sale.total)}
                          </div>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{sale.tipo_documento || 'NOTA_VENTA'}</span>
                        </div>

                        {sale.status !== 'CANCELLED' && (
                          <button
                            onClick={() => {
                              setCancelModalSale(sale);
                              setCancelReason('');
                            }}
                            className="btn btn-secondary"
                            style={{ color: 'var(--tone-red)', borderColor: 'rgba(239, 68, 68, 0.3)', padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                            title="Anular venta y revertir stock"
                          >
                            <RotateCcw size={13} /> Anular
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMACIÓN DE ANULACIÓN */}
      {cancelModalSale && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'var(--tone-red)' }}>
                <AlertTriangle size={20} /> Anular nota #{cancelModalSale.receipt_number}
              </h3>
              <button
                onClick={() => setCancelModalSale(null)}
                className="modal-close"
                aria-label="Cerrar confirmación de anulación"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.4 }}>
                Al anular esta venta, los productos se devolverán automáticamente al inventario (Kárdex), los puntos/deudas se revertirán y el monto quedará excluido del cierre de caja.
              </p>

              <div>
                <label className="field-label">Motivo de la Anulación *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Ej. Error en cobro de repuesto, cliente cambió de opinión..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="input-field"
                  autoFocus
                />
              </div>
            </div>

            <div className="modal-footer">
              <button onClick={() => setCancelModalSale(null)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={handleCancelSale} className="btn btn-danger">
                Confirmar anulación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SELECCIÓN CLIENTE */}
      {isCustomerModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>Asignar Cliente a la Nota</h3>
              <button onClick={() => setIsCustomerModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '350px', overflowY: 'auto' }}>
              <button
                onClick={() => {
                  setCustomer(null, null);
                  setIsCustomerModalOpen(false);
                }}
                className="btn btn-secondary"
                style={{ justifyContent: 'flex-start', padding: '0.75rem' }}
              >
                Consumidor Final (Cliente Ocasional)
              </button>
              {customers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setCustomer(c.id, c.full_name);
                    setIsCustomerModalOpen(false);
                  }}
                  className="btn btn-secondary"
                  style={{ justifyContent: 'space-between', textAlign: 'left', padding: '0.75rem' }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{c.full_name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tel: {c.phone || 'S/N'} {c.document_id ? `| Cédula: ${c.document_id}` : ''}</div>
                  </div>
                  <span className="badge badge-blue">Puntos: {c.loyalty_points || 0}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL COMPROBANTE TÉRMICO (58mm / 80mm) - SIN RUC */}
      {isReceiptModalOpen && lastSaleReceipt && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '420px', backgroundColor: '#ffffff', color: '#0f172a' }}>
            <div className="printable-receipt" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', fontFamily: 'monospace' }}>
              <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: '0.5rem' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', margin: 0 }}>{businessInfo.business_name || "RAINERBIKE'S"}</h3>
                <p style={{ fontSize: '0.8rem', margin: '2px 0' }}>{businessInfo.business_slogan || "Taller de Bicicletas y Repuestos"}</p>
                {businessInfo.phone && <p style={{ fontSize: '0.75rem', margin: '2px 0' }}>Telf: {businessInfo.phone}</p>}
                {businessInfo.address && <p style={{ fontSize: '0.75rem', margin: '2px 0' }}>{businessInfo.address}</p>}
                
                <div style={{ marginTop: '0.4rem', padding: '0.2rem 0', borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
                  <span style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>NOTA DE VENTA: {lastSaleReceipt.receipt_number}</span>
                </div>
                <p style={{ fontSize: '0.7rem', marginTop: '0.3rem' }}>Fecha: {formatDateTime(lastSaleReceipt.created_at)}</p>
              </div>

              <div style={{ fontSize: '0.8rem', borderBottom: '1px dashed #000', paddingBottom: '0.4rem' }}>
                <p>Cliente: {lastSaleReceipt.customer_name || 'Consumidor Final'}</p>
                <p>Atendido por: Rainer (Taller)</p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', borderBottom: '1px dashed #000', paddingBottom: '0.5rem', fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderBottom: '1px solid #ccc', paddingBottom: '2px' }}>
                  <span>CANT. DESCRIPCIÓN</span>
                  <span>TOTAL</span>
                </div>
                {lastSaleReceipt.items?.map((it: any, idx: number) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ maxWidth: '70%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.quantity}x {it.name || it.description}
                    </span>
                    <span>{formatCurrency(it.subtotal)}</span>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.85rem', textAlign: 'right' }}>
                <p>Subtotal: {formatCurrency(lastSaleReceipt.subtotal)}</p>
                {Number(lastSaleReceipt.discount_amount) > 0 && <p>Descuento: -{formatCurrency(lastSaleReceipt.discount_amount)}</p>}
                {Number(lastSaleReceipt.tax_amount) > 0 && <p>IVA: {formatCurrency(lastSaleReceipt.tax_amount)}</p>}
                <h4 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginTop: '0.2rem' }}>TOTAL: {formatCurrency(lastSaleReceipt.total)}</h4>
              </div>

              <div style={{ textAlign: 'center', marginTop: '0.5rem', fontSize: '0.75rem', borderTop: '1px dashed #000', paddingTop: '0.4rem' }}>
                <p>¡Gracias por confiar tu bicicleta a RainerBike's!</p>
                <p>Garantía de servicio y ajuste: 30 días</p>
                <p style={{ fontSize: '0.65rem', marginTop: '4px' }}>Documento interno sin fines tributarios</p>
              </div>
            </div>

            <div className="no-print" style={{ padding: '0.75rem 1.25rem', backgroundColor: '#f1f5f9', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button onClick={() => setIsReceiptModalOpen(false)} className="btn btn-secondary">
                Cerrar
              </button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleSendReceiptWhatsApp(lastSaleReceipt)}
                  className="btn"
                  style={{ backgroundColor: '#25D366', color: '#ffffff', border: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}
                >
                  <MessageCircle size={16} /> Enviar por WhatsApp
                </button>
                <button
                  onClick={() => {
                    window.print();
                    setIsReceiptModalOpen(false);
                  }}
                  className="btn btn-primary"
                >
                  <Printer size={16} /> Imprimir (58/80mm)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
