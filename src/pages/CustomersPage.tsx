import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  Search, 
  Bike, 
  Award, 
  Phone, 
  Mail, 
  Wrench, 
  ShoppingBag, 
  Calendar, 
  X,
  PlusCircle,
  Gift,
  ExternalLink,
  MessageCircle,
  Star,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  ShieldCheck,
  Upload
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

export const CustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'VIP' | 'REMINDERS' | 'BIKES'>('ALL');
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [isAddBikeModalOpen, setIsAddBikeModalOpen] = useState(false);
  const [isPointsModalOpen, setIsPointsModalOpen] = useState(false);
  const [reminders, setReminders] = useState<any[]>([]);

  // Form Cliente
  const [customerForm, setCustomerForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    document_id: '',
    address: '',
    notes: '',
  });

  // Form Bicicleta (con Foto)
  const [bikeForm, setBikeForm] = useState({
    brand: '',
    model: '',
    color: '',
    serial_number: '',
    wheel_size: '29"',
    transmission: '',
    image_path: '',
    notes: '',
  });

  // Form Puntos
  const [pointsAction, setPointsAction] = useState<'REDEEM' | 'BONUS'>('BONUS');
  const [pointsAmount, setPointsAmount] = useState<string>('10');
  const [pointsReason, setPointsReason] = useState<string>('Bonificación por recomendación de cliente');

  const { showToast } = useToastStore();

  const loadCustomers = async () => {
    try {
      const data = await api.customers.getAll(searchQuery);
      const rems = await api.workOrders.getReminders();
      setCustomers(data || []);
      setReminders(rems || []);
      if (data && data.length > 0 && !selectedCustomer) {
        const first = await api.customers.getById(data[0].id);
        setSelectedCustomer(first);
      }
    } catch (err) {
      console.error('Error cargando clientes:', err);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [searchQuery]);

  const handleSelectCustomer = async (cust: any) => {
    const fullProfile = await api.customers.getById(cust.id);
    setSelectedCustomer(fullProfile);
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.customers.create(customerForm);
      showToast('Cliente Registrado', `${created.full_name} añadido exitosamente`, 'success');
      setIsNewCustomerModalOpen(false);
      setCustomerForm({ full_name: '', phone: '', email: '', document_id: '', address: '', notes: '' });
      loadCustomers();
      setSelectedCustomer(created);
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleBikePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setBikeForm((prev) => ({ ...prev, image_path: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddBike = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    try {
      await api.customers.addBike({
        ...bikeForm,
        customer_id: selectedCustomer.id,
      });
      showToast('Bicicleta Añadida', `${bikeForm.brand} ${bikeForm.model || ''} registrada en taller`, 'success');
      setIsAddBikeModalOpen(false);
      setBikeForm({ brand: '', model: '', color: '', serial_number: '', wheel_size: '29"', transmission: '', image_path: '', notes: '' });
      const updated = await api.customers.getById(selectedCustomer.id);
      setSelectedCustomer(updated);
      loadCustomers();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const pts = parseInt(pointsAmount, 10);
    if (isNaN(pts) || pts <= 0) {
      showToast('Puntos Inválidos', 'Ingresa una cantidad mayor a 0', 'warning');
      return;
    }

    const finalPointsChange = pointsAction === 'REDEEM' ? -pts : pts;
    if (pointsAction === 'REDEEM' && (selectedCustomer.loyalty_points || 0) < pts) {
      showToast('Puntos Insuficientes', `El cliente solo tiene ${selectedCustomer.loyalty_points || 0} puntos disponibles`, 'warning');
      return;
    }

    try {
      const updated = await api.customers.adjustLoyaltyPoints(
        selectedCustomer.id,
        finalPointsChange,
        pointsReason || (pointsAction === 'REDEEM' ? 'Canje por descuento en taller' : 'Bonificación de cortesía')
      );
      showToast(
        pointsAction === 'REDEEM' ? 'Puntos Canjeados' : 'Puntos Acreditados',
        `${pts} puntos ${pointsAction === 'REDEEM' ? 'canjeados por descuento' : 'sumados a la cuenta'}`,
        'success'
      );
      setIsPointsModalOpen(false);
      setSelectedCustomer(updated);
      loadCustomers();
    } catch (err: any) {
      showToast('Error', err.message, 'error');
    }
  };

  const openWhatsApp = async (phoneStr: string, customerName: string, points: number) => {
    if (!phoneStr) {
      showToast('Sin Teléfono', 'Este cliente no tiene número de teléfono registrado', 'warning');
      return;
    }
    const cleanPhone = phoneStr.replace(/[^0-9]/g, '');
    let formattedPhone = cleanPhone;
    if (cleanPhone.startsWith('09') && cleanPhone.length === 10) {
      formattedPhone = '593' + cleanPhone.slice(1);
    } else if (!cleanPhone.startsWith('593') && cleanPhone.length === 9) {
      formattedPhone = '593' + cleanPhone;
    }

    const messageText = 
      `¡Hola ${customerName}! Te saludamos de RainerBike's Taller de Bicicletas 🚲. ` +
      `Queremos recordarte que tienes ${points} puntos acumulados ($${(points * 0.10).toFixed(2)} USD de descuento) ` +
      `listos para tu próximo mantenimiento o repuesto. ¡Te esperamos!`;

    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(messageText);
      }
    } catch {}

    const encodedMsg = encodeURIComponent(messageText);
    const whatsappWebUrl = `https://web.whatsapp.com/send?phone=${formattedPhone}&text=${encodedMsg}`;
    
    await api.system.openExternal(whatsappWebUrl);
    showToast('WhatsApp Web', 'Abriendo en tu navegador y mensaje copiado al portapapeles', 'info');
  };

  // Calcular Nivel y Beneficios de Fidelización
  const getLoyaltyTier = (points: number) => {
    if (points >= 200) {
      return {
        name: 'Ciclista VIP Élite',
        badgeColor: 'var(--accent-purple)',
        icon: '💎',
        discountPerk: '15% Descuento en mano de obra + Lavado Express Gratis',
        progress: 100,
        nextTier: 'Nivel Máximo Alcanzado',
        ptsNeeded: 0
      };
    }
    if (points >= 100) {
      return {
        name: 'Ciclista Oro',
        badgeColor: '#eab308',
        icon: '🥇',
        discountPerk: '10% Descuento en mano de obra + Prioridad en Taller',
        progress: Math.min(100, Math.round(((points - 100) / 100) * 100)),
        nextTier: 'VIP Élite (a los 200 pts)',
        ptsNeeded: 200 - points
      };
    }
    if (points >= 50) {
      return {
        name: 'Ciclista Plata',
        badgeColor: 'var(--accent-sky)',
        icon: '🥈',
        discountPerk: '5% Descuento en mano de obra de taller',
        progress: Math.min(100, Math.round(((points - 50) / 50) * 100)),
        nextTier: 'Ciclista Oro (a los 100 pts)',
        ptsNeeded: 100 - points
      };
    }
    return {
      name: 'Ciclista Bronce',
      badgeColor: '#f97316',
      icon: '🥉',
      discountPerk: 'Acumula 1 punto por cada $10 de compra o taller',
      progress: Math.min(100, Math.round((points / 50) * 100)),
      nextTier: 'Ciclista Plata (a los 50 pts)',
      ptsNeeded: 50 - points
    };
  };

  // Filtrado de Clientes
  const filteredCustomers = customers.filter((c) => {
    if (filterTab === 'VIP') return (c.loyalty_points || 0) >= 100;
    if (filterTab === 'BIKES') return (c.bikes_count || 0) > 0;
    if (filterTab === 'REMINDERS') {
      return reminders.some((r) => r.customer_id === c.id || r.customer_name === c.full_name);
    }
    return true;
  });

  const activeTier = selectedCustomer ? getLoyaltyTier(selectedCustomer.loyalty_points || 0) : null;
  const dollarDiscountValue = selectedCustomer ? ((selectedCustomer.loyalty_points || 0) * 0.10).toFixed(2) : '0.00';

  return (
    <div className="customers-layout">
      {/* Columna Izquierda: Directorio de Clientes */}
      <div className="customers-list">
        <header className="page-header">
          <div className="page-heading">
            <h1 className="page-title">Clientes &amp; bicicletas</h1>
            <p className="page-subtitle">
              Puntos acumulables, beneficios y catálogo de bicicletas
            </p>
          </div>
          <button
            onClick={() => {
              setCustomerForm({ full_name: '', phone: '', email: '', document_id: '', address: '', notes: '' });
              setIsNewCustomerModalOpen(true);
            }}
            className="btn btn-primary btn-sm"
          >
            <Plus size={15} /> Nuevo cliente
          </button>
        </header>

        {/* Recordatorios de Mantenimiento Próximos */}
        {reminders.length > 0 && (
          <div className="panel reminder-panel">
            <div className="reminder-panel-title">
              <Calendar size={14} />
              Mantenimientos recomendados ({reminders.length})
            </div>
            <div className="reminder-list">
              {reminders.map((r) => (
                <div
                  key={r.id}
                  className="reminder-chip"
                  onClick={() => {
                    const matched = customers.find((c) => c.full_name === r.customer_name);
                    if (matched) handleSelectCustomer(matched);
                  }}
                >
                  <div className="reminder-chip-name">{r.customer_name}</div>
                  <div className="reminder-chip-meta">
                    {r.bike_brand} · {r.recommended_maintenance_date}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Buscador */}
        <div className="pos-search-wrap">
          <Search size={16} className="pos-search-icon" />
          <input
            type="text"
            placeholder="Buscar por nombre o teléfono..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pos-search-input"
          />
        </div>

        {/* Filtros rápidos / Tabs */}
        <div className="pos-chips" role="group" aria-label="Filtrar clientes">
          {[
            { id: 'ALL', label: `Todos (${customers.length})` },
            { id: 'VIP', label: 'Top puntos' },
            { id: 'REMINDERS', label: `Mantenimientos (${reminders.length})` },
            { id: 'BIKES', label: 'Con bicis' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterTab(tab.id as any)}
              className={`pos-chip${filterTab === tab.id ? ' is-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lista de Clientes */}
        <div className="customer-list">
          {filteredCustomers.length === 0 ? (
            <div className="customer-list-empty">No se encontraron clientes para este filtro.</div>
          ) : (
            filteredCustomers.map((c) => {
              const isSelected = selectedCustomer?.id === c.id;
              const tier = getLoyaltyTier(c.loyalty_points || 0);
              return (
                <div
                  key={c.id}
                  onClick={() => handleSelectCustomer(c)}
                  className={`customer-row${isSelected ? ' is-selected' : ''}`}
                >
                  <div className="customer-main">
                    <div className="customer-name">
                      <span className="customer-tier-dot" style={{ backgroundColor: tier.badgeColor }} />
                      {c.full_name}
                    </div>
                    <div className="customer-meta">
                      <span>{c.phone || 'Sin teléfono'}</span>
                      {c.bikes_count > 0 && (
                        <span className="is-bikes">
                          <Bike size={11} /> {c.bikes_count} bici{c.bikes_count === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="customer-metrics">
                    <div className="customer-points">
                      {c.loyalty_points || 0} <small>pts</small>
                    </div>
                    <div className="customer-balance">{formatCurrency(c.total_spent || 0)}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Columna Derecha: Tarjeta de Fidelización, Bicis y Acciones */}
      <div className="customers-detail">
        {selectedCustomer ? (
          <>
            {/* Panel Principal de Fidelización */}
            <div className="panel customer-profile">
              <div className="customer-profile-head">
                <div className="customer-identity-block">
                  <div className="customer-identity">
                    <span className="customer-tier-icon">{activeTier?.icon}</span>
                    <div>
                      <h3 className="customer-detail-name">{selectedCustomer.full_name}</h3>
                      <div className="customer-detail-badges">
                        <span
                          className="customer-tier-pill"
                          style={{
                            backgroundColor: `${activeTier?.badgeColor}22`,
                            color: activeTier?.badgeColor,
                            border: `1px solid ${activeTier?.badgeColor}55`,
                          }}
                        >
                          {activeTier?.name}
                        </span>
                        <span className="customer-invested">
                          Total invertido: <b>{formatCurrency(selectedCustomer.total_spent || 0)}</b>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="customer-contact">
                    <span>{selectedCustomer.phone || 'Sin teléfono'}</span>
                    <span>{selectedCustomer.email || 'Sin correo'}</span>
                    {selectedCustomer.address && <span>{selectedCustomer.address}</span>}
                  </div>
                </div>

                {/* Caja de Puntos y Saldo a Favor */}
                <div className="customer-points-box">
                  <div className="customer-points-label">Saldo de fidelización</div>
                  <div className="customer-points-value">
                    <Award size={18} /> {selectedCustomer.loyalty_points || 0} <small>pts</small>
                  </div>
                  <div className="customer-points-worth">
                    ${dollarDiscountValue} USD en descuentos
                  </div>
                </div>
              </div>

              {/* Barra de Progreso hacia el siguiente nivel */}
              <div className="customer-perk-block">
                <div className="customer-perk-row">
                  <span className="customer-perk">
                    Beneficio actual: <span>{activeTier?.discountPerk}</span>
                  </span>
                  <span className="customer-perk-next">
                    {activeTier?.ptsNeeded
                      ? `Faltan ${activeTier.ptsNeeded} pts para ${activeTier.nextTier}`
                      : 'Nivel máximo alcanzado'}
                  </span>
                </div>
                <div className="customer-progress">
                  <div
                    style={{
                      width: `${activeTier?.progress || 0}%`,
                      backgroundColor: activeTier?.badgeColor || 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>

              {/* Botones de Acción Rápida */}
              <div className="customer-actions">
                <button
                  onClick={() => openWhatsApp(selectedCustomer.phone, selectedCustomer.full_name, selectedCustomer.loyalty_points || 0)}
                  className="btn btn-secondary btn-sm"
                >
                  <MessageCircle size={15} color="var(--tone-green)" /> Notificar puntos
                </button>

                <button
                  onClick={() => {
                    setPointsAction('BONUS');
                    setPointsAmount('10');
                    setPointsReason('Bonificación de fidelización / recomendación');
                    setIsPointsModalOpen(true);
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  <Gift size={15} color="var(--tone-yellow)" /> Canjear / premiar
                </button>

                <button
                  onClick={() => setIsAddBikeModalOpen(true)}
                  className="btn btn-primary btn-sm"
                >
                  <PlusCircle size={15} /> Registrar bici
                </button>
              </div>
            </div>

            {/* Bicicletas del Cliente con Foto */}
            <div className="panel">
              <div className="customer-panel-head">
                <h4 className="customer-panel-title">
                  <Bike size={17} color="var(--accent-primary)" /> Bicicletas ({selectedCustomer.bikes?.length || 0})
                </h4>
                <button
                  onClick={() => setIsAddBikeModalOpen(true)}
                  className="btn btn-secondary btn-sm"
                >
                  <PlusCircle size={14} /> Nueva
                </button>
              </div>

              {(!selectedCustomer.bikes || selectedCustomer.bikes.length === 0) ? (
                <div className="customer-empty-note">
                  Sin bicicletas registradas. Usa «Registrar bici» para añadir foto y datos de taller.
                </div>
              ) : (
                <div className="customer-bikes-grid">
                  {selectedCustomer.bikes.map((b: any) => (
                    <div key={b.id} className="customer-bike-card">
                      <div className="customer-bike-thumb">
                        {b.image_path ? (
                          <img src={b.image_path} alt={b.brand} />
                        ) : (
                          <Bike size={22} color="var(--text-muted)" />
                        )}
                      </div>

                      <div className="customer-bike-body">
                        <div className="customer-bike-name">
                          {b.brand} {b.model || ''}
                        </div>
                        <div className="customer-bike-color">{b.color || 'Color no especificado'}</div>
                        <div className="customer-bike-meta">
                          Aro {b.wheel_size || '29"'} {b.transmission ? `· ${b.transmission}` : ''}
                        </div>
                        {b.serial_number && (
                          <div className="customer-bike-serial">Serie {b.serial_number}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Historial de Puntos y Movimientos de Fidelización */}
            {selectedCustomer.loyaltyHistory && selectedCustomer.loyaltyHistory.length > 0 && (
              <div className="panel">
                <h4 className="customer-panel-title" style={{ marginBottom: '0.6rem' }}>
                  <Award size={16} color="var(--tone-yellow)" /> Movimientos de puntos
                </h4>
                <div className="customer-history-list">
                  {selectedCustomer.loyaltyHistory.map((lh: any) => {
                    const isPositive = (lh.points_change || 0) > 0;
                    return (
                      <div key={lh.id} className="customer-history-row">
                        <div className="customer-history-main">
                          <div className="customer-history-title">
                            {lh.description || 'Movimiento de fidelización'}
                          </div>
                          <div className="customer-history-date">{formatDateTime(lh.created_at)}</div>
                        </div>
                        <span className={`customer-points-delta ${isPositive ? 'is-positive' : 'is-negative'}`}>
                          {isPositive ? `+${lh.points_change}` : lh.points_change} pts
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Historial de Órdenes y Compras */}
            <div className="customer-two-col">
              <div className="panel">
                <h4 className="customer-panel-title" style={{ marginBottom: '0.6rem' }}>
                  <Wrench size={15} color="var(--tone-yellow)" /> Servicios de taller
                </h4>
                <div className="customer-history-list">
                  {!selectedCustomer.recentOrders || selectedCustomer.recentOrders.length === 0 ? (
                    <p className="customer-history-date">Sin órdenes previas.</p>
                  ) : (
                    selectedCustomer.recentOrders.map((o: any) => (
                      <div key={o.id} className="customer-history-row">
                        <div className="customer-history-main">
                          <div className="customer-history-title">{o.code}</div>
                          <div className="customer-history-date">{o.diagnosis || o.bike_brand}</div>
                        </div>
                        <span className="customer-history-amount">{formatCurrency(o.total_cost)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="panel">
                <h4 className="customer-panel-title" style={{ marginBottom: '0.6rem' }}>
                  <ShoppingBag size={15} color="var(--tone-green)" /> Notas de venta
                </h4>
                <div className="customer-history-list">
                  {!selectedCustomer.recentSales || selectedCustomer.recentSales.length === 0 ? (
                    <p className="customer-history-date">Sin compras registradas.</p>
                  ) : (
                    selectedCustomer.recentSales.map((s: any) => (
                      <div key={s.id} className="customer-history-row">
                        <div className="customer-history-main">
                          <div className="customer-history-title">{s.receipt_number}</div>
                          <div className="customer-history-date">{formatDate(s.created_at)}</div>
                        </div>
                        <span className="customer-history-amount">{formatCurrency(s.total)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="panel customer-detail-empty">
            Selecciona un cliente del directorio para ver su ficha de fidelización.
          </div>
        )}
      </div>

      {/* MODAL CANJEAR O BONIFICAR PUNTOS */}
      {isPointsModalOpen && selectedCustomer && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h3>
                <Award size={20} color="var(--tone-yellow)" /> Gestión de Puntos Fidelización
              </h3>
              <button onClick={() => setIsPointsModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustPoints} className="modal-body">
              <div style={{ backgroundColor: 'var(--bg-main)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Cliente:</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>{selectedCustomer.full_name}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--tone-yellow)', fontWeight: 800, marginTop: '0.2rem' }}>
                  Puntos actuales: {selectedCustomer.loyalty_points || 0} pts (${((selectedCustomer.loyalty_points || 0) * 0.10).toFixed(2)} USD)
                </div>
              </div>

              {/* Selector de Acción */}
              <div className="form-grid form-grid-2">
                <button
                  type="button"
                  onClick={() => setPointsAction('BONUS')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    backgroundColor: pointsAction === 'BONUS' ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-card)',
                    color: pointsAction === 'BONUS' ? 'var(--tone-green)' : 'var(--text-muted)'
                  }}
                >
                  🟢 + Sumar Puntos
                </button>
                <button
                  type="button"
                  onClick={() => setPointsAction('REDEEM')}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '0.5rem',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    backgroundColor: pointsAction === 'REDEEM' ? 'rgba(239, 68, 68, 0.2)' : 'var(--bg-card)',
                    color: pointsAction === 'REDEEM' ? 'var(--tone-red)' : 'var(--text-muted)'
                  }}
                >
                  🔴 - Canjear Puntos
                </button>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>
                  Cantidad de Puntos
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={pointsAmount}
                  onChange={(e) => setPointsAmount(e.target.value)}
                  className="input-field"
                  placeholder="Ej. 10"
                />
                <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: '0.2rem', display: 'block' }}>
                  Equivalente en dinero: <b>${((parseInt(pointsAmount, 10) || 0) * 0.10).toFixed(2)} USD</b>
                </span>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>
                  Motivo / Concepto
                </label>
                <input
                  type="text"
                  required
                  value={pointsReason}
                  onChange={(e) => setPointsReason(e.target.value)}
                  className="input-field"
                  placeholder="Ej. Bonificación de cortesía / Descuento en taller"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsPointsModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  {pointsAction === 'BONUS' ? 'Acreditar Puntos' : 'Aplicar Canje'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NUEVO CLIENTE */}
      {isNewCustomerModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>Nuevo Cliente</h3>
              <button onClick={() => setIsNewCustomerModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="modal-body">
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Nombre Completo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Carlos Mendoza Rivera"
                  value={customerForm.full_name}
                  onChange={(e) => setCustomerForm({ ...customerForm, full_name: e.target.value })}
                  className="input-field"
                />
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Teléfono / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="099 123 4567"
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Cédula / Identificación (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Opcional"
                    value={customerForm.document_id}
                    onChange={(e) => setCustomerForm({ ...customerForm, document_id: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Correo Electrónico</label>
                <input
                  type="email"
                  placeholder="cliente@email.com"
                  value={customerForm.email}
                  onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Dirección</label>
                <input
                  type="text"
                  placeholder="Urb. Los Ceibos Mz 4..."
                  value={customerForm.address}
                  onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                  className="input-field"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsNewCustomerModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL REGISTRAR BICICLETA (CON FOTO) */}
      {isAddBikeModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3>Registrar Bicicleta de Cliente</h3>
              <button onClick={() => setIsAddBikeModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddBike} className="modal-body">
              {/* Carga de Foto de la Bici */}
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', backgroundColor: 'var(--bg-main)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-card)',
                  border: '1px dashed var(--border-medium)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden'
                }}>
                  {bikeForm.image_path ? (
                    <img src={bikeForm.image_path} alt="Preview Bici" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <Bike size={24} color="var(--text-muted)" />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>Foto de la Bicicleta (Opcional)</label>
                  <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>Útil para identificarla en taller</p>
                  <label className="btn btn-secondary" style={{ padding: '0.25rem 0.65rem', fontSize: '0.75rem', cursor: 'pointer', display: 'inline-flex' }}>
                    <Upload size={13} /> Subir Foto
                    <input type="file" accept="image/*" onChange={handleBikePhotoUpload} style={{ display: 'none' }} />
                  </label>
                  {bikeForm.image_path && (
                    <button
                      type="button"
                      onClick={() => setBikeForm({ ...bikeForm, image_path: '' })}
                      style={{ marginLeft: '0.5rem', background: 'none', border: 'none', color: 'var(--tone-red)', fontSize: '0.75rem', cursor: 'pointer' }}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Marca *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Trek, Giant, Specialized..."
                    value={bikeForm.brand}
                    onChange={(e) => setBikeForm({ ...bikeForm, brand: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Modelo</label>
                  <input
                    type="text"
                    placeholder="Ej. Marlin 7, Escape 3..."
                    value={bikeForm.model}
                    onChange={(e) => setBikeForm({ ...bikeForm, model: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Color Principal</label>
                  <input
                    type="text"
                    placeholder="Ej. Azul / Negro mate"
                    value={bikeForm.color}
                    onChange={(e) => setBikeForm({ ...bikeForm, color: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Tamaño de Rin / Aro</label>
                  <select
                    value={bikeForm.wheel_size}
                    onChange={(e) => setBikeForm({ ...bikeForm, wheel_size: e.target.value })}
                    className="input-field"
                  >
                    <option value="29&quot;">Rin 29"</option>
                    <option value="27.5&quot;">Rin 27.5"</option>
                    <option value="26&quot;">Rin 26"</option>
                    <option value="700c">Ruta 700c</option>
                    <option value="24&quot;">Rin 24"</option>
                    <option value="20&quot;">Rin 20" (BMX/Niños)</option>
                    <option value="16&quot;">Rin 16"</option>
                    <option value="12&quot;">Rin 12"</option>
                  </select>
                </div>
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>Transmisión / Cambios</label>
                  <input
                    type="text"
                    placeholder="Ej. Shimano Tourney 3x7, Deore 1x10..."
                    value={bikeForm.transmission}
                    onChange={(e) => setBikeForm({ ...bikeForm, transmission: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: 700 }}>N° de Serie / Cuadro</label>
                  <input
                    type="text"
                    placeholder="Ej. WTU2918401"
                    value={bikeForm.serial_number}
                    onChange={(e) => setBikeForm({ ...bikeForm, serial_number: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsAddBikeModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  Guardar Bicicleta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
