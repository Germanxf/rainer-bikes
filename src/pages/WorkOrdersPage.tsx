import React, { useState, useEffect, useRef } from 'react';
import { 
  Wrench, 
  Plus, 
  Bike, 
  ShoppingCart, 
  X,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Image as ImageIcon,
  Layers,
  ArrowRight,
  MessageCircle,
  Edit3,
  Printer,
  Upload,
  Trash2,
  DollarSign,
  AlertCircle
} from 'lucide-react';
import { useCartStore } from '../stores/useCartStore';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

export const WorkOrdersPage: React.FC<{ onNavigateToPos?: () => void }> = ({ onNavigateToPos }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [customers, setCustomers] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerBikes, setCustomerBikes] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});

  // Modales
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [ticketOrder, setTicketOrder] = useState<any | null>(null);

  // Form State
  const [orderForm, setOrderForm] = useState({
    customer_id: 0,
    bike_id: 0,
    diagnosis: '',
    work_performed: '',
    reception_condition: '',
    labor_cost: '25.00',
    advance_payment: '0.00',
    promised_at: '',
    recommended_maintenance_date: '',
    photos: [] as string[],
    items: [] as Array<{ product_id: number; quantity: number; unit_price: number; subtotal: number; name?: string }>,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { addItem, setCustomer, setWorkOrder } = useCartStore();
  const { showToast } = useToastStore();

  const loadOrders = async () => {
    try {
      const data = await api.workOrders.getAll(statusFilter);
      const custs = await api.customers.getAll();
      const prods = await api.products.getAll('', undefined);
      const sett = await api.settings.getAll();
      setOrders(data || []);
      setCustomers(custs || []);
      setProducts(prods || []);
      if (sett) setSettings(sett);
    } catch (err) {
      console.error('Error cargando órdenes:', err);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter]);

  const handleCustomerChange = async (custId: number) => {
    setSelectedCustomerId(custId);
    setOrderForm((prev) => ({ ...prev, customer_id: custId, bike_id: 0 }));
    if (custId > 0) {
      const bikes = await api.customers.getBikes(custId);
      setCustomerBikes(bikes || []);
    } else {
      setCustomerBikes([]);
    }
  };

  const handleAddPartToOrder = (productId: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;

    const existingIdx = orderForm.items.findIndex((i) => i.product_id === productId);
    if (existingIdx > -1) {
      const updated = [...orderForm.items];
      updated[existingIdx].quantity += 1;
      updated[existingIdx].subtotal = updated[existingIdx].quantity * updated[existingIdx].unit_price;
      setOrderForm((prev) => ({ ...prev, items: updated }));
    } else {
      setOrderForm((prev) => ({
        ...prev,
        items: [
          ...prev.items,
          {
            product_id: prod.id,
            quantity: 1,
            unit_price: prod.sale_price,
            subtotal: prod.sale_price,
            name: prod.name,
          },
        ],
      }));
    }
  };

  const handleRemovePart = (productId: number) => {
    setOrderForm((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.product_id !== productId),
    }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (orderForm.photos.length + files.length > 4) {
      showToast('Límite de fotos', 'Solo se permite un máximo de 4 fotografías por orden', 'warning');
      return;
    }

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) {
          setOrderForm((prev) => ({
            ...prev,
            photos: [...prev.photos, reader.result as string].slice(0, 4)
          }));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemovePhoto = (index: number) => {
    setOrderForm((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index)
    }));
  };

  const handleOpenCreate = () => {
    setOrderForm({
      customer_id: 0,
      bike_id: 0,
      diagnosis: '',
      work_performed: '',
      reception_condition: '',
      labor_cost: '25.00',
      advance_payment: '0.00',
      promised_at: '',
      recommended_maintenance_date: '',
      photos: [],
      items: [],
    });
    setCustomerBikes([]);
    setSelectedCustomerId(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEdit = async (order: any) => {
    if (order.status === 'DELIVERED') {
      showToast('Orden Entregada', 'No se puede editar una orden que ya fue entregada', 'warning');
      return;
    }

    const details = await api.workOrders.getById(order.id) || order;
    if (details.customer_id) {
      const bikes = await api.customers.getBikes(details.customer_id);
      setCustomerBikes(bikes || []);
      setSelectedCustomerId(details.customer_id);
    }

    let parsedPhotos: string[] = [];
    try {
      if (details.photos_json) {
        parsedPhotos = typeof details.photos_json === 'string' ? JSON.parse(details.photos_json) : details.photos_json;
      }
    } catch (e) {
      parsedPhotos = [];
    }

    setEditingOrderId(order.id);
    setOrderForm({
      customer_id: details.customer_id || 0,
      bike_id: details.bike_id || 0,
      diagnosis: details.diagnosis || '',
      work_performed: details.work_performed || '',
      reception_condition: details.reception_condition || '',
      labor_cost: String(details.labor_cost ?? '25.00'),
      advance_payment: String(details.advance_payment ?? '0.00'),
      promised_at: details.promised_at ? details.promised_at.slice(0, 10) : '',
      recommended_maintenance_date: details.recommended_maintenance_date ? details.recommended_maintenance_date.slice(0, 10) : '',
      photos: parsedPhotos,
      items: (details.items || []).map((it: any) => ({
        product_id: it.product_id,
        quantity: it.quantity || 1,
        unit_price: it.unit_price || 0,
        subtotal: it.subtotal || (it.quantity * it.unit_price) || 0,
        name: it.product_name || it.name || 'Repuesto',
      })),
    });

    setIsEditModalOpen(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderForm.customer_id || !orderForm.bike_id) {
      showToast('Selección Requerida', 'Por favor selecciona un cliente y una bicicleta', 'warning');
      return;
    }

    try {
      const partsCost = orderForm.items.reduce((acc, it) => acc + it.subtotal, 0);
      const laborCost = parseFloat(orderForm.labor_cost) || 0;
      const advancePayment = parseFloat(orderForm.advance_payment) || 0;
      const totalCost = laborCost + partsCost;

      const created = await api.workOrders.create({
        ...orderForm,
        labor_cost: laborCost,
        advance_payment: advancePayment,
        parts_cost: partsCost,
        total_cost: totalCost,
      });

      showToast('Orden Registrada', `Orden ${created.code} ingresada al taller`, 'success');
      setIsCreateModalOpen(false);
      loadOrders();

      // Abrir ticket de recepción para imprimir de inmediato
      const fullCreated = await api.workOrders.getById(created.id);
      if (fullCreated) {
        setTicketOrder(fullCreated);
        setIsTicketModalOpen(true);
      }
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrderId) return;

    try {
      const partsCost = orderForm.items.reduce((acc, it) => acc + it.subtotal, 0);
      const laborCost = parseFloat(orderForm.labor_cost) || 0;
      const advancePayment = parseFloat(orderForm.advance_payment) || 0;
      const totalCost = laborCost + partsCost;

      await api.workOrders.update(editingOrderId, {
        ...orderForm,
        labor_cost: laborCost,
        advance_payment: advancePayment,
        parts_cost: partsCost,
        total_cost: totalCost,
      });

      showToast('Orden Actualizada', `Cambios guardados exitosamente`, 'success');
      setIsEditModalOpen(false);
      setEditingOrderId(null);
      loadOrders();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleUpdateStatus = async (orderId: number, nextStatus: string) => {
    try {
      await api.workOrders.updateStatus(orderId, nextStatus);
      showToast('Estado Actualizado', `Orden cambiada a ${nextStatus}`, 'info');
      loadOrders();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleOpenTicket = async (order: any) => {
    const details = await api.workOrders.getById(order.id) || order;
    setTicketOrder(details);
    setIsTicketModalOpen(true);
  };

  const handlePrintTicket = () => {
    window.print();
  };

  const handleSendToPos = async (order: any) => {
    const details = await api.workOrders.getById(order.id) || order;
    if (!details) return;

    const custId = details.customer_id || order.customer_id;
    let custName = details.customer_name || order.customer_name;
    if (!custName || custName === 'Consumidor Final' || custName === 'Cliente' || custName === 'Cliente de Taller') {
      const found = customers.find((c) => c.id === custId);
      if (found) custName = found.full_name;
    }

    setCustomer(custId || null, custName || 'Cliente de Taller');
    setWorkOrder(details.id || order.id);

    // Agregar mano de obra
    addItem({
      id: 999900 + (details.id || order.id),
      name: `Servicio Taller: ${details.diagnosis || order.diagnosis || 'Mantenimiento General'}`,
      sku: details.code || order.code || 'OT-SRV',
      sale_price: Number(details.labor_cost ?? order.labor_cost ?? 0),
      current_stock: 999,
      is_service: 1,
    });

    // Si la orden contiene repuestos asociados, añadirlos también
    if (details.items && Array.isArray(details.items)) {
      details.items.forEach((item: any) => {
        addItem({
          id: item.product_id,
          name: item.product_name || item.name || 'Repuesto Taller',
          sku: item.sku || 'REP',
          sale_price: Number(item.unit_price || 0),
          current_stock: 999,
          is_service: 0,
        }, item.quantity || 1);
      });
    }

    if (onNavigateToPos) onNavigateToPos();
  };

  const handleNotifyWhatsApp = async (ord: any) => {
    const cust = customers.find((c) => c.id === ord.customer_id);
    const phoneStr = cust?.phone || ord.customer_phone || '';
    if (!phoneStr) {
      showToast('Sin Teléfono', 'Este cliente no tiene teléfono registrado para WhatsApp', 'warning');
      return;
    }
    const cleanPhone = phoneStr.replace(/[^0-9]/g, '');
    let formattedPhone = cleanPhone;
    if (cleanPhone.startsWith('09') && cleanPhone.length === 10) {
      formattedPhone = '593' + cleanPhone.slice(1);
    } else if (!cleanPhone.startsWith('593') && cleanPhone.length === 9) {
      formattedPhone = '593' + cleanPhone;
    }

    const custName = cust?.full_name || ord.customer_name || 'Estimado cliente';
    const bikeDesc = ord.bike_brand ? `${ord.bike_brand} ${ord.bike_model || ''}`.trim() : 'tu bicicleta';
    
    let template = ord.status === 'READY' 
      ? (settings.whatsapp_template_ready || "¡Hola {cliente}! Te saludamos de Rainer Bike's 🚲. Tu bicicleta ({bicicleta}) ya está LISTA para entrega. Total: {total}. ¡Te esperamos!")
      : (settings.whatsapp_template_reminder || "¡Hola {cliente}! Te saludamos de Rainer Bike's 🚲. Tu bicicleta ({bicicleta}) está en proceso bajo la Orden {codigo}. Total estimado: {total}.");

    const messageText = template
      .replace(/{cliente}/g, custName)
      .replace(/{bicicleta}/g, bikeDesc)
      .replace(/{total}/g, formatCurrency(ord.total_cost || 0))
      .replace(/{codigo}/g, ord.code || '');

    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(messageText);
    } catch {}

    const whatsappWebUrl = `https://web.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(messageText)}`;
    await api.system.openExternal(whatsappWebUrl);
    showToast('WhatsApp Notificación', 'Abriendo WhatsApp Web con mensaje listo', 'info');
  };

  return (
    <div className="page-stack">
      {/* Header */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Taller &amp; órdenes de servicio</h1>
          <p className="page-subtitle">
            Reparaciones, fotos de recepción, repuestos y facturación en caja
          </p>
        </div>
        <div className="page-actions">
          <button onClick={handleOpenCreate} className="btn btn-primary">
            <Plus size={17} /> Nueva orden de trabajo
          </button>
        </div>
      </header>

      {/* Filtros de Estado */}
      <div className="work-orders-filters pos-chips" role="group" aria-label="Filtrar órdenes por estado">
        {[
          { id: 'ALL', label: 'Todas las órdenes' },
          { id: 'PENDING', label: 'Pendientes' },
          { id: 'IN_PROGRESS', label: 'En proceso' },
          { id: 'READY', label: 'Listas para retiro' },
          { id: 'DELIVERED', label: 'Entregadas' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`pos-chip${statusFilter === tab.id ? ' is-active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Grid de Órdenes */}
      <div className="work-orders-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1rem' }}>
        {orders.length === 0 ? (
          <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
            No hay órdenes de trabajo en esta vista.
          </div>
        ) : (
          orders.map((ord) => {
            const statusBadge = 
              ord.status === 'READY' ? 'badge-green' : 
              ord.status === 'IN_PROGRESS' ? 'badge-blue' : 
              ord.status === 'DELIVERED' ? 'badge-purple' : 'badge-yellow';

            const statusText = 
              ord.status === 'READY' ? 'Lista para Retiro' : 
              ord.status === 'IN_PROGRESS' ? 'En Proceso' : 
              ord.status === 'DELIVERED' ? 'Entregada' : 'Pendiente';

            const displayName = ord.customer_name && ord.customer_name !== 'Cliente' 
              ? ord.customer_name 
              : (customers.find((c) => c.id === ord.customer_id)?.full_name || 'Cliente de Taller');

            const bikeText = ord.bike_brand 
              ? `${ord.bike_brand} ${ord.bike_model || ''}`.trim() 
              : 'Bicicleta Registrada';

            let orderPhotos: string[] = [];
            try {
              if (ord.photos_json) {
                orderPhotos = typeof ord.photos_json === 'string' ? JSON.parse(ord.photos_json) : ord.photos_json;
              }
            } catch (e) {
              orderPhotos = [];
            }

            return (
              <div key={ord.id} className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.85rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span style={{ fontWeight: 800, color: 'var(--accent-primary)', fontSize: '0.95rem', fontFamily: 'monospace' }}>
                      {ord.code}
                    </span>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                      <span className={`badge ${statusBadge}`}>{statusText}</span>
                      {ord.status !== 'DELIVERED' && (
                        <button
                          onClick={() => handleOpenEdit(ord)}
                          className="btn-icon"
                          title="Editar Orden"
                          style={{ padding: '0.2rem', color: 'var(--text-muted)' }}
                        >
                          <Edit3 size={15} />
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenTicket(ord)}
                        className="btn-icon"
                        title="Imprimir Ticket de Recepción"
                        style={{ padding: '0.2rem', color: 'var(--text-muted)' }}
                      >
                        <Printer size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Metadatos de Fecha */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.65rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Calendar size={13} color="var(--accent-primary)" />
                      <span>Ingreso: {ord.created_at ? formatDate(ord.created_at) : 'Hoy'}</span>
                    </div>
                    {ord.promised_at && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-cyan)' }}>
                        <Clock size={12} />
                        <span>Promesa: {formatDate(ord.promised_at)}</span>
                      </div>
                    )}
                  </div>

                  {/* Cliente y Bici */}
                  <div style={{ display: 'flex', gap: '0.75rem', backgroundColor: 'var(--bg-surface)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', marginBottom: '0.65rem' }}>
                    <div style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-card)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0
                    }}>
                      {orderPhotos.length > 0 ? (
                        <img src={orderPhotos[0]} alt="Bici" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : ord.bike_image ? (
                        <img src={ord.bike_image} alt="Bici" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <Bike size={20} color="var(--text-muted)" />
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.9rem' }}>{displayName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--accent-sky)', fontWeight: 600 }}>{bikeText}</div>
                    </div>
                  </div>

                  {/* Diagnóstico */}
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.4, marginBottom: '0.5rem' }}>
                    <strong>Falla/Diagnóstico:</strong> {ord.diagnosis}
                  </div>

                  {/* Estado de Recepción */}
                  {ord.reception_condition && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', backgroundColor: 'var(--bg-input)', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px dashed var(--border-subtle)', marginBottom: '0.5rem' }}>
                      <strong>Recepción:</strong> {ord.reception_condition}
                    </div>
                  )}

                  {/* Fotos Miniatura */}
                  {orderPhotos.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.5rem' }}>
                      {orderPhotos.map((img, idx) => (
                        <img 
                          key={idx} 
                          src={img} 
                          alt="Foto" 
                          style={{ width: '38px', height: '38px', objectFit: 'cover', borderRadius: '4px', border: '1px solid var(--border-subtle)' }} 
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Pie de Tarjeta con Costos y Acciones */}
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {ord.advance_payment > 0 ? `Anticipo: ${formatCurrency(ord.advance_payment)} | ` : ''}Total
                    </span>
                    <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--accent-emerald)' }}>
                      {formatCurrency(ord.total_cost)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleNotifyWhatsApp(ord)}
                      title="Notificar al cliente por WhatsApp"
                      className="btn btn-secondary btn-sm"
                      aria-label="Notificar al cliente por WhatsApp"
                    >
                      <MessageCircle size={14} color="var(--accent-emerald)" />
                    </button>

                    {ord.status === 'PENDING' && (
                      <button
                        onClick={() => handleUpdateStatus(ord.id, 'IN_PROGRESS')}
                        className="btn btn-primary btn-sm"
                        title="Iniciar trabajo y descontar repuestos en inventario"
                      >
                        Iniciar trabajo
                      </button>
                    )}
                    {ord.status === 'IN_PROGRESS' && (
                      <button
                        onClick={() => handleUpdateStatus(ord.id, 'READY')}
                        className="btn btn-emerald btn-sm"
                        title="Marcar bicicleta como lista para retiro"
                      >
                        Lista para retiro
                      </button>
                    )}
                    {ord.status === 'READY' && (
                      <button
                        onClick={() => handleSendToPos(ord)}
                        className="btn btn-primary btn-sm"
                      >
                        <ShoppingCart size={13} /> Cobrar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* MODAL NUEVA ORDEN / EDITAR ORDEN */}
      {(isCreateModalOpen || isEditModalOpen) && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '700px', maxHeight: '90vh' }}>
            <div className="modal-header">
              <h3>
                {isEditModalOpen ? `Editar Orden de Trabajo #${editingOrderId}` : 'Ingreso de Bicicleta a Taller'}
              </h3>
              <button 
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }} 
                className="modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={isEditModalOpen ? handleUpdateOrder : handleSaveOrder} className="modal-body">
              <div className="form-grid form-grid-2">
                <div>
                  <label className="field-label">Cliente *</label>
                  <select
                    required
                    value={orderForm.customer_id}
                    onChange={(e) => handleCustomerChange(parseInt(e.target.value))}
                    className="input-field"
                  >
                    <option value="0">-- Seleccionar Cliente --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.full_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Bicicleta *</label>
                  <select
                    required
                    disabled={customerBikes.length === 0}
                    value={orderForm.bike_id}
                    onChange={(e) => setOrderForm({ ...orderForm, bike_id: parseInt(e.target.value) })}
                    className="input-field"
                  >
                    <option value="0">-- {customerBikes.length === 0 ? 'Sin bicis registradas' : 'Seleccionar Bicicleta'} --</option>
                    {customerBikes.map((b) => (
                      <option key={b.id} value={b.id}>{b.brand} {b.model || ''} ({b.color || 'Color'})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="field-label">Diagnóstico / Falla Reportada *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Ej. Centrado de aro posterior, cambio de pastillas y purga de frenos"
                  value={orderForm.diagnosis}
                  onChange={(e) => setOrderForm({ ...orderForm, diagnosis: e.target.value })}
                  className="input-field"
                />
              </div>

              {isEditModalOpen && (
                <div>
                  <label className="field-label">Trabajo Realizado / Notas de Mecánica</label>
                  <textarea
                    rows={2}
                    placeholder="Ej. Se cambiaron rayos flojos, se lubricó masa y se calibraron cambios Shimano."
                    value={orderForm.work_performed}
                    onChange={(e) => setOrderForm({ ...orderForm, work_performed: e.target.value })}
                    className="input-field"
                  />
                </div>
              )}

              <div>
                <label className="field-label">Estado de Recepción (Rayones, accesorios, etc.)</label>
                <input
                  type="text"
                  placeholder="Ej. Rayón en tubo superior, viene con velocímetro y candado sin llave"
                  value={orderForm.reception_condition}
                  onChange={(e) => setOrderForm({ ...orderForm, reception_condition: e.target.value })}
                  className="input-field"
                />
              </div>

              {/* Fotos de Recepción (1 a 4) */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label className="field-label">Fotos de la Bicicleta (1 a 4 fotos)</label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={orderForm.photos.length >= 4}
                    className="btn btn-secondary"
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                  >
                    <Upload size={13} /> Subir Foto ({orderForm.photos.length}/4)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handlePhotoUpload}
                  />
                </div>
                {orderForm.photos.length > 0 && (
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {orderForm.photos.map((photo, idx) => (
                      <div key={idx} style={{ position: 'relative', width: '80px', height: '80px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                        <img src={photo} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          style={{
                            position: 'absolute',
                            top: '2px',
                            right: '2px',
                            backgroundColor: 'rgba(239, 68, 68, 0.85)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '50%',
                            width: '18px',
                            height: '18px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Repuestos / Insumos Requeridos */}
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.5rem', padding: '0.75rem', backgroundColor: 'var(--bg-surface)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label className="field-label">Repuestos / Insumos Requeridos</label>
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        handleAddPartToOrder(parseInt(e.target.value));
                        e.target.value = '';
                      }
                    }}
                    className="input-field"
                    style={{ width: '220px', padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
                  >
                    <option value="">+ Agregar Repuesto...</option>
                    {products.filter((p) => !p.is_service).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.sale_price)})</option>
                    ))}
                  </select>
                </div>

                {orderForm.items.length === 0 ? (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sin repuestos seleccionados (solo mano de obra).</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {orderForm.items.map((it) => (
                      <div key={it.product_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', backgroundColor: 'var(--bg-card)', padding: '0.35rem 0.5rem', borderRadius: '4px' }}>
                        <span>{it.name || `Repuesto #${it.product_id}`} (x{it.quantity})</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent-emerald)' }}>{formatCurrency(it.subtotal)}</span>
                          <button type="button" onClick={() => handleRemovePart(it.product_id)} style={{ background: 'none', border: 'none', color: 'var(--tone-red)', cursor: 'pointer' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Costos, Anticipos y Fechas */}
              <div className="form-grid form-grid-2">
                <div>
                  <label className="field-label">Mano de Obra ($ USD) *</label>
                  <input
                    type="text"
                    required
                    placeholder="25.00"
                    value={orderForm.labor_cost}
                    onChange={(e) => setOrderForm({ ...orderForm, labor_cost: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="input-field"
                    style={{ fontWeight: 800, color: 'var(--tone-green)' }}
                  />
                </div>

                <div>
                  <label className="field-label">Anticipo / Abono Inicial ($ USD)</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={orderForm.advance_payment}
                    onChange={(e) => setOrderForm({ ...orderForm, advance_payment: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="input-field"
                    style={{ fontWeight: 800, color: 'var(--accent-sky)' }}
                  />
                </div>
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label className="field-label">Fecha Prometida de Entrega</label>
                  <input
                    type="date"
                    value={orderForm.promised_at}
                    onChange={(e) => setOrderForm({ ...orderForm, promised_at: e.target.value })}
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="field-label">Próximo Mantenimiento</label>
                  <input
                    type="date"
                    value={orderForm.recommended_maintenance_date}
                    onChange={(e) => setOrderForm({ ...orderForm, recommended_maintenance_date: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button 
                  type="button" 
                  onClick={() => {
                    setIsCreateModalOpen(false);
                    setIsEditModalOpen(false);
                  }} 
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  <CheckCircle2 size={16} /> {isEditModalOpen ? 'Guardar Cambios' : 'Crear Orden de Servicio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TICKET DE RECEPCIÓN (IMPRIMIBLE) */}
      {isTicketModalOpen && ticketOrder && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '420px', backgroundColor: '#ffffff', color: '#000000', padding: '1.5rem' }}>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #e5e7eb', paddingBottom: '0.5rem' }}>
              <span style={{ fontWeight: 800, color: '#111827' }}>Ticket de Recepción</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={handlePrintTicket} className="btn btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}>
                  <Printer size={14} /> Imprimir
                </button>
                <button onClick={() => setIsTicketModalOpen(false)} style={{ background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer' }}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Contenido del Ticket */}
            <div id="reception-ticket" style={{ fontFamily: 'monospace', fontSize: '12px', lineHeight: 1.4 }}>
              <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900 }}>RAINER BIKE'S</h3>
                <p style={{ margin: 0, fontSize: '11px' }}>Repuestos y Mantenimiento de Bicicletas</p>
                <p style={{ margin: '2px 0', fontSize: '10px' }}>{settings.phone || '099 123 4567'} | {settings.address || 'Ecuador'}</p>
                <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
                <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 900 }}>TICKET DE RECEPCIÓN</h4>
                <div style={{ fontSize: '14px', fontWeight: 900, marginTop: '2px' }}>{ticketOrder.code}</div>
              </div>

              <div style={{ marginBottom: '8px' }}>
                <div><strong>Fecha Ingreso:</strong> {formatDateTime(ticketOrder.created_at || new Date().toISOString())}</div>
                <div><strong>Fecha Promesa:</strong> {ticketOrder.promised_at ? formatDate(ticketOrder.promised_at) : 'Por coordinar'}</div>
                <div><strong>Cliente:</strong> {ticketOrder.customer_name || 'Cliente'}</div>
                <div><strong>Teléfono:</strong> {ticketOrder.customer_phone || 'S/N'}</div>
                <div><strong>Bicicleta:</strong> {ticketOrder.bike_brand} {ticketOrder.bike_model || ''} ({ticketOrder.bike_color || 'Color'})</div>
              </div>

              <div style={{ borderBottom: '1px dashed #000', margin: '6px 0' }} />

              <div style={{ marginBottom: '8px' }}>
                <div><strong>Falla / Diagnóstico:</strong></div>
                <div style={{ paddingLeft: '6px' }}>{ticketOrder.diagnosis}</div>
              </div>

              {ticketOrder.reception_condition && (
                <div style={{ marginBottom: '8px' }}>
                  <div><strong>Estado de Recepción:</strong></div>
                  <div style={{ paddingLeft: '6px' }}>{ticketOrder.reception_condition}</div>
                </div>
              )}

              <div style={{ borderBottom: '1px dashed #000', margin: '6px 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span>Mano de Obra:</span>
                <span>{formatCurrency(ticketOrder.labor_cost || 0)}</span>
              </div>
              {ticketOrder.parts_cost > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                  <span>Repuestos / Insumos:</span>
                  <span>{formatCurrency(ticketOrder.parts_cost)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: '13px', marginTop: '4px', borderTop: '1px solid #000', paddingTop: '4px' }}>
                <span>TOTAL ESTIMADO:</span>
                <span>{formatCurrency(ticketOrder.total_cost || 0)}</span>
              </div>
              {ticketOrder.advance_payment > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a', fontWeight: 700, marginTop: '2px' }}>
                  <span>ANTICIPO ABONADO:</span>
                  <span>-{formatCurrency(ticketOrder.advance_payment)}</span>
                </div>
              )}
              {ticketOrder.advance_payment > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, marginTop: '2px' }}>
                  <span>SALDO PENDIENTE:</span>
                  <span>{formatCurrency((ticketOrder.total_cost || 0) - ticketOrder.advance_payment)}</span>
                </div>
              )}

              <div style={{ borderBottom: '1px dashed #000', margin: '12px 0 8px 0' }} />

              <div style={{ fontSize: '9px', textAlign: 'center', lineHeight: 1.3 }}>
                * Presentar este ticket para retirar su bicicleta.<br />
                * Pasados 30 días no nos responsabilizamos por bicicletas no retiradas.<br />
                ¡Gracias por su preferencia!
              </div>

              <div style={{ marginTop: '25px', display: 'flex', justifyContent: 'space-between', textAlign: 'center', fontSize: '9px' }}>
                <div style={{ borderTop: '1px solid #000', width: '45%', paddingTop: '3px' }}>Firma Taller</div>
                <div style={{ borderTop: '1px solid #000', width: '45%', paddingTop: '3px' }}>Firma Cliente</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
