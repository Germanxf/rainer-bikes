import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Wrench,
  AlertTriangle,
  Calculator,
  ShoppingBag,
  Boxes,
  ChevronRight,
  Eye,
  X,
  BarChart3
} from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';

interface DashboardProps {
  onNavigate: (pageId: any) => void;
}

interface InspectorTab {
  id: 'sales' | 'orders' | 'cash' | 'inventory';
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}

const INSPECTOR_TABS: InspectorTab[] = [
  { id: 'sales', label: 'Ventas', icon: DollarSign },
  { id: 'orders', label: 'Taller', icon: Wrench },
  { id: 'cash', label: 'Caja', icon: Calculator },
  { id: 'inventory', label: 'Stock', icon: Boxes }
];

export const DashboardPage: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<'7days' | '14days'>('7days');

  // KPI states
  const [todaySales, setTodaySales] = useState(0);
  const [todayTransactions, setTodayTransactions] = useState(0);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [inProgressOrdersCount, setInProgressOrdersCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [outOfStockCount, setOutOfStockCount] = useState(0);
  const [currentShift, setCurrentShift] = useState<any | null>(null);

  // Real Data Lists
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [allSales, setAllSales] = useState<any[]>([]);
  const [allExpenses, setAllExpenses] = useState<any[]>([]);

  // Chart Data States
  const [categorySales, setCategorySales] = useState<Array<{ name: string; amount: number; percentage: number; color: string }>>([]);
  const [topProducts, setTopProducts] = useState<Array<{ name: string; quantity: number; total: number; category: string }>>([]);
  const [revenueHistory, setRevenueHistory] = useState<Array<{ date: string; label: string; amount: number }>>([]);
  const [inventoryHealth, setInventoryHealth] = useState({
    totalProducts: 0,
    normalStock: 0,
    lowStock: 0,
    outOfStock: 0,
    totalValuationCost: 0,
    totalValuationSale: 0
  });

  // Modal de Inspección Transparente de Dinero
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'sales' | 'orders' | 'inventory' | 'cash'>('sales');

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [prods, cats, shift, orders, sales, expenses] = await Promise.all([
        api.products.getAll(),
        api.products.getCategories(),
        api.cashShift.getCurrent(),
        api.workOrders.getAll('ALL'),
        api.pos.getSales(),
        api.accounting.getExpenses()
      ]);

      setAllProducts(prods || []);
      setAllOrders(orders || []);
      setAllSales(sales || []);
      setAllExpenses(expenses || []);
      setCurrentShift(shift);

      // 1. Calcular KPIs de Hoy
      const todayIso = new Date().toISOString().slice(0, 10);
      let sumToday = 0;
      let countToday = 0;

      if (sales && sales.length > 0) {
        sales.forEach((s: any) => {
          if (s.created_at && s.created_at.slice(0, 10) === todayIso) {
            sumToday += Number(s.total || 0);
            countToday += 1;
          }
        });
      } else if (shift && shift.summary) {
        sumToday = Number(shift.summary.total_sales || 0);
        countToday = Number(shift.summary.transactions_count || 0);
      }
      setTodaySales(sumToday);
      setTodayTransactions(countToday);

      // 2. Órdenes de Taller
      const pending = orders?.filter((o: any) => o.status === 'PENDING') || [];
      const inProg = orders?.filter((o: any) => o.status === 'IN_PROGRESS') || [];
      setPendingOrdersCount(pending.length);
      setInProgressOrdersCount(inProg.length);

      // 3. Inventario y Valorización Real
      const activeProds = prods || [];
      const physicalProds = activeProds.filter((p: any) => !p.is_service);
      const low = physicalProds.filter((p: any) => p.current_stock > 0 && p.current_stock <= p.min_stock);
      const out = physicalProds.filter((p: any) => p.current_stock <= 0);
      const normal = physicalProds.filter((p: any) => p.current_stock > p.min_stock);

      const valCost = physicalProds.reduce((acc: number, p: any) => acc + ((Number(p.cost_price) || 0) * (Number(p.current_stock) || 0)), 0);
      const valSale = physicalProds.reduce((acc: number, p: any) => acc + ((Number(p.sale_price) || 0) * (Number(p.current_stock) || 0)), 0);

      setLowStockCount(low.length);
      setOutOfStockCount(out.length);
      setInventoryHealth({
        totalProducts: physicalProds.length,
        normalStock: normal.length,
        lowStock: low.length,
        outOfStock: out.length,
        totalValuationCost: valCost,
        totalValuationSale: valSale
      });

      // 4. Ventas por Categoría (Cálculo Real o Categorías de Taller)
      const catCountMap: Record<string, number> = {
        'Servicios y Taller': 0,
        'Repuestos': 0,
        'Accesorios': 0,
        'Lubricantes y Químicos': 0
      };

      if (sales && sales.length > 0) {
        sales.forEach((s: any) => {
          if (s.items && Array.isArray(s.items)) {
            s.items.forEach((it: any) => {
              const catName = it.category_name || (it.is_service ? 'Servicios y Taller' : 'Repuestos');
              catCountMap[catName] = (catCountMap[catName] || 0) + Number(it.subtotal || (it.unit_price * it.quantity));
            });
          }
        });
      }

      const totalCatSales = Object.values(catCountMap).reduce((acc, v) => acc + v, 0);
      const colors = ['var(--accent-primary)', 'var(--tone-green)', 'var(--tone-yellow)', 'var(--accent-purple)', 'var(--accent-sky)'];

      const catList = Object.entries(catCountMap).map(([name, amount], i) => ({
        name,
        amount,
        percentage: totalCatSales > 0 ? Math.round((amount / totalCatSales) * 100) : 0,
        color: colors[i % colors.length]
      }));
      setCategorySales(catList);

      // 5. Top Productos / Servicios
      const prodMap: Record<string, { name: string; quantity: number; total: number; category: string }> = {};
      if (sales && sales.length > 0) {
        sales.forEach((s: any) => {
          if (s.items && Array.isArray(s.items)) {
            s.items.forEach((it: any) => {
              const key = it.name || it.description || 'Item';
              if (!prodMap[key]) {
                prodMap[key] = {
                  name: key,
                  quantity: 0,
                  total: 0,
                  category: it.is_service ? 'Servicio' : 'Repuesto'
                };
              }
              prodMap[key].quantity += Number(it.quantity || 1);
              prodMap[key].total += Number(it.subtotal || (it.unit_price * it.quantity));
            });
          }
        });
      }

      const topList = Object.values(prodMap).sort((a, b) => b.total - a.total).slice(0, 5);
      setTopProducts(topList);

      // 6. Historial de Ingresos Real por Día
      const daysCount = period === '7days' ? 7 : 14;
      const historyList = [];
      const now = new Date();
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const isoDay = d.toISOString().slice(0, 10);
        const dayName = d.toLocaleDateString('es-EC', { weekday: 'short', day: '2-digit' });

        let dayTotal = 0;
        if (sales && sales.length > 0) {
          sales.forEach((s: any) => {
            if (s.created_at && s.created_at.slice(0, 10) === isoDay) {
              dayTotal += Number(s.total || 0);
            }
          });
        }

        historyList.push({
          date: isoDay,
          label: dayName.toUpperCase(),
          amount: Math.round(dayTotal)
        });
      }
      setRevenueHistory(historyList);

    } catch (err) {
      console.error('Error cargando métricas de dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [period]);

  const maxRevenue = Math.max(...revenueHistory.map((r) => r.amount), 50);
  const totalRevenue = revenueHistory.reduce((acc, r) => acc + r.amount, 0);
  const totalCategorySales = categorySales.reduce((acc, cat) => acc + cat.amount, 0);
  const workshopBikes = pendingOrdersCount + inProgressOrdersCount;
  const stockAlerts = lowStockCount + outOfStockCount;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todaySalesList = allSales.filter((s) => s.created_at?.slice(0, 10) === todayIso);
  const criticalStock = allProducts.filter((p: any) => !p.is_service && p.current_stock <= p.min_stock);

  const calculatePieSlices = (data: Array<{ percentage: number; color: string }>) => {
    let cumulativeAngle = 0;
    return data.map((item) => {
      const angle = (item.percentage / 100) * 360;
      const startAngle = cumulativeAngle;
      const endAngle = cumulativeAngle + angle;
      cumulativeAngle = endAngle;

      const startRad = (startAngle - 90) * (Math.PI / 180);
      const endRad = (endAngle - 90) * (Math.PI / 180);
      const r = 70;
      const cx = 90;
      const cy = 90;

      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);

      const largeArc = angle > 180 ? 1 : 0;
      const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

      return { pathData, color: item.color };
    });
  };

  const openInspector = (tab: 'sales' | 'orders' | 'inventory' | 'cash') => {
    setInspectorTab(tab);
    setIsInspectorOpen(true);
  };

  return (
    <div className="page-stack dashboard-page" aria-busy={loading}>
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Panel general</h1>
          <p className="page-subtitle">
            {formatDate(new Date())} · Resumen de tienda y taller
          </p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('pos')}>
            <ShoppingBag size={17} />
            Nueva venta
            <kbd>F1</kbd>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => onNavigate('work-orders')}>
            <Wrench size={17} />
            Recibir bicicleta
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => openInspector('sales')}
            title="Ver el detalle de los movimientos del día"
          >
            <Eye size={17} />
            Detalle
          </button>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Indicadores del día">
        <button type="button" className="panel kpi-card" onClick={() => openInspector('sales')}>
          <span className="kpi-head">
            <span className="kpi-label">Ventas de hoy</span>
            <span className="kpi-icon kpi-icon--success"><DollarSign size={16} /></span>
          </span>
          <span className="kpi-value">{formatCurrency(todaySales)}</span>
          <span className="kpi-foot">
            <span>{todayTransactions} notas emitidas</span>
            <span className="kpi-link">Ver ventas <ChevronRight size={13} /></span>
          </span>
        </button>

        <button type="button" className="panel kpi-card" onClick={() => openInspector('orders')}>
          <span className="kpi-head">
            <span className="kpi-label">Bicicletas en taller</span>
            <span className="kpi-icon kpi-icon--warn"><Wrench size={16} /></span>
          </span>
          <span className="kpi-value">{workshopBikes}</span>
          <span className="kpi-foot">
            <span>{pendingOrdersCount} pendientes · {inProgressOrdersCount} en trabajo</span>
            <span className="kpi-link">Ver taller <ChevronRight size={13} /></span>
          </span>
        </button>

        <button type="button" className="panel kpi-card" onClick={() => openInspector('inventory')}>
          <span className="kpi-head">
            <span className="kpi-label">Stock crítico</span>
            <span className="kpi-icon kpi-icon--danger"><AlertTriangle size={16} /></span>
          </span>
          <span className={`kpi-value${stockAlerts > 0 ? ' kpi-value--danger' : ''}`}>{stockAlerts}</span>
          <span className="kpi-foot">
            <span>{lowStockCount} bajos · {outOfStockCount} agotados</span>
            <span className="kpi-link">Revisar stock <ChevronRight size={13} /></span>
          </span>
        </button>

        <button type="button" className="panel kpi-card" onClick={() => openInspector('cash')}>
          <span className="kpi-head">
            <span className="kpi-label">Caja del día</span>
            <span className="kpi-icon kpi-icon--accent"><Calculator size={16} /></span>
          </span>
          {currentShift ? (
            <span className="kpi-value">{formatCurrency(currentShift.summary?.expected_cash || 0)}</span>
          ) : (
            <span className="kpi-value kpi-value--text">Cerrada</span>
          )}
          <span className="kpi-foot">
            <span>{currentShift ? `Turno #${currentShift.id} activo` : 'Sin turno abierto'}</span>
            <span className="kpi-link">{currentShift ? 'Ver arqueo' : 'Abrir caja'} <ChevronRight size={13} /></span>
          </span>
        </button>
      </section>

      <div className="dashboard-main-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="section-title">Facturación por día</h2>
              <p className="section-subtitle">Ingresos de los últimos {period === '7days' ? 7 : 14} días</p>
            </div>
            <div className="segmented" role="group" aria-label="Rango de días">
              <button
                type="button"
                className={period === '7days' ? 'is-active' : undefined}
                aria-pressed={period === '7days'}
                onClick={() => setPeriod('7days')}
              >
                7 días
              </button>
              <button
                type="button"
                className={period === '14days' ? 'is-active' : undefined}
                aria-pressed={period === '14days'}
                onClick={() => setPeriod('14days')}
              >
                14 días
              </button>
            </div>
          </div>

          {totalRevenue > 0 ? (
            <div className="revenue-chart" role="img" aria-label="Facturación diaria del período seleccionado">
              {revenueHistory.map((item, idx) => {
                const heightPercent = item.amount > 0 ? Math.max(16, Math.round((item.amount / maxRevenue) * 100)) : 8;
                return (
                  <div key={idx} className="revenue-bar-col">
                    <span className="revenue-bar-value">{item.amount > 0 ? `$${item.amount}` : ''}</span>
                    <div
                      className={`revenue-bar${item.amount > 0 ? '' : ' is-empty'}`}
                      style={{ height: `${heightPercent}%` }}
                      title={`${item.label}: ${formatCurrency(item.amount)}`}
                    />
                    <span className="revenue-bar-label">{item.label}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="chart-empty">
              <BarChart3 size={22} />
              <span>Sin ventas registradas en los últimos {period === '7days' ? 7 : 14} días.</span>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="section-title">Ventas por categoría</h2>
              <p className="section-subtitle">Servicios y repuestos</p>
            </div>
          </div>

          {totalCategorySales > 0 ? (
            <div className="donut-wrap">
              <div className="donut">
                <svg viewBox="0 0 180 180" width="100%" height="100%" aria-hidden="true">
                  {calculatePieSlices(categorySales).map((slice, i) => (
                    <path key={i} d={slice.pathData} fill={slice.color} stroke="var(--bg-card)" strokeWidth="3" />
                  ))}
                  <circle cx="90" cy="90" r="44" fill="var(--bg-card)" />
                </svg>
                <div className="donut-center">
                  <span className="text-muted" style={{ fontSize: '0.625rem', fontWeight: 600 }}>TOTAL</span>
                  <span className="num" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                    {formatCurrency(totalCategorySales)}
                  </span>
                </div>
              </div>

              <div className="legend">
                {categorySales.map((cat, idx) => (
                  <div key={idx} className="legend-row">
                    <span className="legend-name">
                      <span className="legend-dot" style={{ backgroundColor: cat.color }} />
                      <span>{cat.name}</span>
                    </span>
                    <span className="legend-value">{cat.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="empty-note">Aún no hay ventas registradas para desglosar por categoría.</p>
          )}
        </section>
      </div>

      <div className="dashboard-secondary-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="section-title">Más vendidos</h2>
              <p className="section-subtitle">Servicios y repuestos del período</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('reports')}>
              Reportes <ChevronRight size={14} />
            </button>
          </div>

          {topProducts.length > 0 ? (
            <div className="data-list">
              {topProducts.map((p, idx) => (
                <div key={idx} className="data-list-row">
                  <span className="data-list-rank">{idx + 1}</span>
                  <div className="data-list-main">
                    <div className="data-list-title">{p.name}</div>
                    <div className="data-list-meta">{p.category} · {p.quantity} unidades</div>
                  </div>
                  <span className="data-list-amount">{formatCurrency(p.total)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-note">Aún no hay ventas para calcular los más vendidos.</p>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="section-title">Inventario</h2>
              <p className="section-subtitle">Estado del stock físico</p>
            </div>
          </div>

          <div className="metric-grid">
            <div className="metric-tile">
              <div className="metric-tile-label">Disponible</div>
              <div className="metric-tile-value">{inventoryHealth.normalStock}</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Stock bajo</div>
              <div className="metric-tile-value">{inventoryHealth.lowStock}</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Agotado</div>
              <div className="metric-tile-value">{inventoryHealth.outOfStock}</div>
            </div>
          </div>

          <div className="valuation-box">
            <div>
              <div className="valuation-label">Valor de venta en mostrador</div>
              <div className="valuation-value">{formatCurrency(inventoryHealth.totalValuationSale)}</div>
              <div className="valuation-meta">Costo: {formatCurrency(inventoryHealth.totalValuationCost)}</div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('inventory')}>
              Ver inventario
            </button>
          </div>
        </section>
      </div>

      {/* MODAL DE INSPECCIÓN TRANSPARENTE DE DINERO & MOVIMIENTOS */}
      {isInspectorOpen && (
        <div className="modal-overlay" style={{ zIndex: 100 }}>
          <div className="modal-box inspector-box">
            <div className="inspector-head">
              <div className="inspector-head-main">
                <span className="inspector-head-icon"><Eye size={18} /></span>
                <div>
                  <h3 className="inspector-title">Detalle del día</h3>
                  <p className="inspector-subtitle">Ventas, taller, caja y stock en un solo lugar</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsInspectorOpen(false)}
                className="header-icon-btn"
                aria-label="Cerrar detalle"
              >
                <X size={18} />
              </button>
            </div>

            <div className="inspector-tabs" role="tablist" aria-label="Secciones del detalle">
              {INSPECTOR_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = inspectorTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setInspectorTab(tab.id)}
                    className={`inspector-tab${isActive ? ' is-active' : ''}`}
                  >
                    <Icon size={15} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="inspector-body">
              {inspectorTab === 'sales' && (
                <div>
                  <div className="inspector-toolbar">
                    <span className="inspector-toolbar-label">Notas de venta de hoy</span>
                    <span className="inspector-toolbar-value">{formatCurrency(todaySales)}</span>
                  </div>

                  {todaySalesList.length === 0 ? (
                    <div className="inspector-empty">
                      <p>Aún no hay ventas registradas el día de hoy.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsInspectorOpen(false);
                          onNavigate('pos');
                        }}
                        className="btn btn-primary btn-sm"
                      >
                        Ir al punto de venta
                      </button>
                    </div>
                  ) : (
                    <div className="table-container">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Nota</th>
                            <th>Hora</th>
                            <th>Cliente</th>
                            <th>Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {todaySalesList.map((s, idx) => (
                            <tr key={idx}>
                              <td><strong>{s.receipt_number}</strong></td>
                              <td>{s.created_at?.slice(11, 16) || '-'}</td>
                              <td>{s.customer_name || 'Cliente ocasional'}</td>
                              <td className="num"><strong>{formatCurrency(s.total)}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'orders' && (
                <div>
                  <div className="inspector-toolbar">
                    <span className="inspector-toolbar-label">Bicicletas en taller</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsInspectorOpen(false);
                        onNavigate('work-orders');
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Ver órdenes
                    </button>
                  </div>

                  {allOrders.length === 0 ? (
                    <div className="inspector-empty">
                      No hay órdenes de servicio activas en el taller.
                    </div>
                  ) : (
                    <div className="data-list">
                      {allOrders.map((o, idx) => (
                        <div key={idx} className="data-list-row">
                          <div className="data-list-main">
                            <div className="data-list-title">{o.code} · {o.bike_brand} {o.bike_model}</div>
                            <div className="data-list-meta">{o.customer_name} · {o.diagnosis}</div>
                          </div>
                          <div className="inspector-status">
                            <span className={`badge ${o.status === 'READY' ? 'badge-green' : (o.status === 'IN_PROGRESS' ? 'badge-yellow' : 'badge-lime')}`}>
                              {o.status === 'READY' ? 'LISTA' : (o.status === 'IN_PROGRESS' ? 'EN TRABAJO' : 'PENDIENTE')}
                            </span>
                            <span className="inspector-status-amount">
                              {formatCurrency(o.total_cost || 0)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'cash' && (
                <div className="inspector-cash-box">
                  <div className="inspector-cash-label">Efectivo esperado en caja</div>
                  <div className="inspector-cash-value">
                    {currentShift ? formatCurrency(currentShift.summary?.expected_cash || 0) : 'Caja cerrada'}
                  </div>
                  <p className="inspector-cash-meta">
                    {currentShift
                      ? `Turno #${currentShift.id} abierto con ${formatCurrency(currentShift.initial_cash || 0)}`
                      : 'No hay turno abierto actualmente.'}
                  </p>
                </div>
              )}

              {inspectorTab === 'inventory' && (
                <div>
                  <div className="inspector-toolbar">
                    <span className="inspector-toolbar-label">Repuestos con stock crítico</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsInspectorOpen(false);
                        onNavigate('inventory');
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Ver inventario
                    </button>
                  </div>

                  {criticalStock.length === 0 ? (
                    <div className="inspector-empty">
                      Todos los repuestos tienen stock suficiente.
                    </div>
                  ) : (
                    <div className="table-container">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Repuesto</th>
                            <th>Stock</th>
                            <th>Mínimo</th>
                            <th>PVP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {criticalStock.map((p, idx) => (
                            <tr key={idx}>
                              <td><strong>{p.name}</strong></td>
                              <td className={`num ${p.current_stock <= 0 ? 'inspector-stock-out' : 'inspector-stock-low'}`}>
                                <strong>{p.current_stock}</strong>
                              </td>
                              <td>{p.min_stock}</td>
                              <td className="num"><strong>{formatCurrency(p.sale_price)}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="inspector-foot">
              <button type="button" onClick={() => setIsInspectorOpen(false)} className="btn btn-secondary">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
