import React, { useState, useEffect, useRef } from 'react';
import { 
  Package, 
  Plus, 
  Search, 
  AlertTriangle, 
  History, 
  Edit3, 
  Trash2, 
  X,
  Boxes,
  ArrowUpRight,
  ArrowDownRight,
  ArrowDownCircle,
  ArrowUpCircle,
  Image as ImageIcon,
  Upload,
  User,
  Filter,
  Layers,
  Wrench,
  Sparkles,
  FileSpreadsheet,
  Download,
  CheckCircle2
} from 'lucide-react';
import { api } from '../services/api';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../utils/formatters';
import { getSubcategoriesForCategory, SUBCATEGORIES_CONFIG } from '../utils/categories';

export const InventoryPage: React.FC = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLowStock, setFilterLowStock] = useState(false);

  // Modales
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [priceHistory, setPriceHistory] = useState<any[]>([]);
  const [isKardexModalOpen, setIsKardexModalOpen] = useState(false);
  const [kardexList, setKardexList] = useState<any[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
  const [kardexFilter, setKardexFilter] = useState<'ALL' | 'IN' | 'OUT' | 'ADJUST'>('ALL');

  // Modal de Importación CSV / Excel
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importedRows, setImportedRows] = useState<any[]>([]);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    category_id: '',
    subcategory: '',
    brand: '',
    model: '',
    cost_price: '0.00',
    sale_price: '0.00',
    current_stock: '0',
    min_stock: '2',
    unit_type: 'unit',
    image_path: '',
    is_service: 0,
    reason: '',
  });

  const { showToast } = useToastStore();

  const loadProducts = async () => {
    try {
      let prods = [];
      if (filterLowStock) {
        prods = await api.products.getLowStock();
      } else {
        prods = await api.products.getAll(
          searchQuery,
          selectedCategory || undefined,
          true,
          selectedSubcategory || undefined
        );
      }
      const cats = await api.products.getCategories();
      setProducts(prods || []);
      setCategories(cats || []);
    } catch (err) {
      console.error('Error cargando inventario:', err);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [searchQuery, selectedCategory, selectedSubcategory, filterLowStock]);

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      sku: `REP-${Date.now().toString().slice(-5)}`,
      category_id: categories[0]?.id?.toString() || '1',
      subcategory: '',
      brand: '',
      model: '',
      cost_price: '',
      sale_price: '',
      current_stock: '1',
      min_stock: '2',
      unit_type: 'unit',
      image_path: '',
      is_service: 0,
      reason: '',
    });
    setIsProductModalOpen(true);
  };

  const handleOpenEdit = (prod: any) => {
    setEditingProduct(prod);
    setFormData({
      name: prod.name,
      sku: prod.sku || '',
      category_id: prod.category_id ? prod.category_id.toString() : '1',
      subcategory: prod.subcategory || '',
      brand: prod.brand || '',
      model: prod.model || '',
      cost_price: prod.cost_price.toString(),
      sale_price: prod.sale_price.toString(),
      current_stock: prod.current_stock.toString(),
      min_stock: prod.min_stock.toString(),
      unit_type: prod.unit_type || 'unit',
      image_path: prod.image_path || '',
      is_service: prod.is_service ? 1 : 0,
      reason: '',
    });
    setIsProductModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData((prev) => ({ ...prev, image_path: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formData.name,
        sku: formData.sku,
        category_id: formData.category_id ? parseInt(formData.category_id) : null,
        subcategory: formData.subcategory || '',
        brand: formData.brand,
        model: formData.model,
        cost_price: parseFloat(formData.cost_price) || 0,
        sale_price: parseFloat(formData.sale_price) || 0,
        current_stock: parseFloat(formData.current_stock) || 0,
        min_stock: parseFloat(formData.min_stock) || 2,
        unit_type: formData.unit_type,
        image_path: formData.image_path || null,
        is_service: formData.is_service,
        reason: formData.reason,
      };

      if (editingProduct) {
        await api.products.update(editingProduct.id, payload);
        showToast('Producto Actualizado', `"${formData.name}" modificado correctamente`, 'success');
      } else {
        await api.products.create(payload);
        showToast('Producto Registrado', `"${formData.name}" añadido al catálogo`, 'success');
      }

      setIsProductModalOpen(false);
      loadProducts();
    } catch (err: any) {
      showToast('Error al guardar', err.message, 'error');
    }
  };

  const handleDeleteProduct = async (id: number, name: string) => {
    if (confirm(`¿Dar de baja el producto "${name}"?`)) {
      await api.products.delete(id);
      showToast('Producto Desactivado', `"${name}" dado de baja`, 'info');
      loadProducts();
    }
  };

  const handleViewPriceHistory = async (prod: any) => {
    setSelectedProduct(prod);
    const history = await api.products.getPriceHistory(prod.id);
    setPriceHistory(history || []);
    setIsHistoryModalOpen(true);
  };

  const handleViewKardex = async (prod: any) => {
    setSelectedProduct(prod);
    const kardex = await api.products.getKardex(prod.id);
    setKardexList(kardex || []);
    setKardexFilter('ALL');
    setIsKardexModalOpen(true);
  };

  // Descargar Plantilla CSV
  const handleDownloadTemplate = () => {
    const csvContent = "sku,name,category,subcategory,brand,model,cost_price,sale_price,current_stock,min_stock,is_service\n" +
      "REP-001,Tubo Kenda 29x2.10 V/A,Repuestos y Accesorios,1.1 Llantas, aros y tubos.,Kenda,29x2.10,2.50,5.00,10,2,0\n" +
      "REP-002,Pedales de Aluminio Plataforma,Repuestos y Accesorios,1.2 Catalina, pedales y ejes.,Shimano,Flat-AL,8.00,16.00,6,2,0\n" +
      "SRV-001,Mantenimiento General Completo,Servicios de Taller,,Rainer,,0.00,25.00,999,0,1\n" +
      "BIC-001,Bicicleta Montañera Rin 29 24V,Bicicletas,,Venzo,Skyline 29,180.00,280.00,2,1,0\n";
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'Plantilla_Inventario_RainerBikes.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Procesar archivo CSV
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length <= 1) {
        showToast('Archivo Vacío', 'El archivo no contiene filas de datos', 'warning');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const rows: any[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map(c => c.trim());
        if (cols.length < 2) continue;

        const row: any = {};
        headers.forEach((h, idx) => {
          row[h] = cols[idx] || '';
        });

        // Mapear campos requeridos
        const name = row.name || cols[1] || 'Sin Nombre';
        const sku = row.sku || cols[0] || `REP-${Date.now()}-${i}`;
        const cost_price = parseFloat(row.cost_price || cols[6] || '0') || 0;
        const sale_price = parseFloat(row.sale_price || cols[7] || '0') || 0;
        const current_stock = parseFloat(row.current_stock || cols[8] || '0') || 0;
        const min_stock = parseFloat(row.min_stock || cols[9] || '2') || 2;
        const is_service = (row.is_service === '1' || row.is_service === 'true' || cols[10] === '1') ? 1 : 0;
        const category_name = row.category || cols[2] || 'Repuestos y Accesorios';
        const subcategory = row.subcategory || cols[3] || '';
        const brand = row.brand || cols[4] || '';
        const model = row.model || cols[5] || '';

        rows.push({
          name,
          sku,
          category_name,
          subcategory,
          brand,
          model,
          cost_price,
          sale_price,
          current_stock,
          min_stock,
          is_service
        });
      }

      setImportedRows(rows);
      showToast('Archivo Leído', `${rows.length} productos detectados para importar`, 'info');
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    if (importedRows.length === 0) return;

    try {
      const res = await api.products.importCatalog(importedRows);
      showToast('Importación Exitosa', `Se importaron ${res.imported} productos al catálogo`, 'success');
      setIsImportModalOpen(false);
      setImportedRows([]);
      loadProducts();
    } catch (err: any) {
      showToast('Error al Importar', err.message, 'error');
    }
  };

  // Filtrado de Kárdex
  const filteredKardex = kardexList.filter((item) => {
    if (kardexFilter === 'ALL') return true;
    if (kardexFilter === 'IN') return ['PURCHASE', 'INITIAL', 'ADJUSTMENT_IN'].includes(item.movement_type);
    if (kardexFilter === 'OUT') return ['SALE', 'WORK_ORDER', 'ADJUSTMENT_OUT'].includes(item.movement_type);
    if (kardexFilter === 'ADJUST') return ['ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'INITIAL'].includes(item.movement_type);
    return true;
  });

  return (
    <div className="page-stack">
      {/* Header & Acciones */}
      <header className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Inventario &amp; catálogo</h1>
          <p className="page-subtitle">
            Repuestos, servicios, bicicletas, importación masiva y kárdex
          </p>
        </div>
        <div className="page-actions">
          <button
            onClick={() => {
              setImportedRows([]);
              setIsImportModalOpen(true);
            }}
            className="btn btn-secondary"
          >
            <FileSpreadsheet size={16} /> Importar CSV/Excel
          </button>
          <button onClick={handleOpenCreate} className="btn btn-primary">
            <Plus size={17} /> Nuevo producto
          </button>
        </div>
      </header>

      {/* Barra de Búsqueda y Filtros */}
      <div className="panel pos-toolbar">
        <div className="inventory-filter-row" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
            <input
              type="text"
              placeholder="Buscar por nombre, SKU, marca, modelo o apartado..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field"
              style={{ paddingLeft: '2.5rem' }}
            />
          </div>

          <button
            onClick={() => setFilterLowStock(!filterLowStock)}
            className={`btn ${filterLowStock ? 'btn-danger' : 'btn-secondary'}`}
            style={{ whiteSpace: 'nowrap' }}
          >
            <AlertTriangle size={15} /> Stock bajo
          </button>
        </div>

        {/* Categorías Principales */}
        <div className="pos-chips" role="group" aria-label="Categorías">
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
      </div>

      {/* Tabla de Productos */}
      <div className="panel" style={{ padding: '0', overflow: 'hidden' }}>
        <div className="inventory-table-scroll inventory-list-scroll" style={{ maxHeight: '600px', overflowY: 'auto' }}>
          <table className="data-table inventory-list-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Producto / Detalle</th>
                <th>Categoría</th>
                <th>Costo Ponderado</th>
                <th>Precio Venta</th>
                <th style={{ textAlign: 'center' }}>Stock</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr className="inventory-empty-row">
                  <td colSpan={6} className="table-empty">
                    No se encontraron productos.
                  </td>
                </tr>
              ) : (
                products.map((prod) => {
                  const isLow = !prod.is_service && prod.current_stock <= prod.min_stock;
                  return (
                    <tr key={prod.id} className="inventory-product-row">
                      <td className="inventory-product-main">
                        <div className="inventory-product-name">{prod.name}</div>
                        <div className="inventory-product-meta">
                          SKU: {prod.sku || 'S/N'} {prod.brand ? `• ${prod.brand}` : ''} {prod.model ? `(${prod.model})` : ''}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-blue">{prod.category_name || 'General'}</span>
                        {prod.subcategory && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {prod.subcategory}
                          </div>
                        )}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                        {formatCurrency(prod.cost_price)}
                      </td>
                      <td className="inventory-sale-price">
                        <span className="inventory-mobile-label">Precio de venta</span>
                        <strong>{formatCurrency(prod.sale_price)}</strong>
                      </td>
                      <td className="inventory-stock-cell">
                        <span className="inventory-mobile-label">Existencias</span>
                        {prod.is_service ? (
                          <span className="badge badge-purple">Servicio</span>
                        ) : (
                          <span className={`badge ${isLow ? 'badge-red' : 'badge-green'}`}>
                            {prod.current_stock} {prod.unit_type || 'unid'}
                          </span>
                        )}
                      </td>
                      <td className="inventory-actions-cell">
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => handleViewKardex(prod)}
                            className="btn-icon"
                            title="Ver Kárdex / Movimientos"
                            aria-label={`Ver movimientos de ${prod.name}`}
                          >
                            <History size={15} />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(prod)}
                            className="btn-icon"
                            title="Editar Producto"
                            aria-label={`Editar ${prod.name}`}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(prod.id, prod.name)}
                            className="btn-icon"
                            title="Dar de baja"
                            aria-label={`Dar de baja ${prod.name}`}
                            style={{ color: 'var(--tone-red)' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL CREAR / EDITAR PRODUCTO */}
      {isProductModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <h3>
                {editingProduct ? 'Editar Producto / Repuesto' : 'Nuevo Producto / Repuesto'}
              </h3>
              <button onClick={() => setIsProductModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="field-label">Nombre del Producto *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Tubo Kenda 29x2.10 Válvula Auto"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input-field"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="field-label">Código SKU</label>
                  <input
                    type="text"
                    placeholder="REP-001"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="form-grid form-grid-2">
                <div>
                  <label className="field-label">Categoría *</label>
                  <select
                    value={formData.category_id}
                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value, subcategory: '' })}
                    className="input-field"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Marca</label>
                  <input
                    type="text"
                    placeholder="Shimano, Kenda, etc."
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    className="input-field"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="field-label">Costo ($ USD)</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={formData.cost_price}
                    onChange={(e) => setFormData({ ...formData, cost_price: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="field-label">Precio Venta ($ USD) *</label>
                  <input
                    type="text"
                    required
                    placeholder="0.00"
                    value={formData.sale_price}
                    onChange={(e) => setFormData({ ...formData, sale_price: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="input-field"
                    style={{ fontWeight: 800, color: 'var(--tone-green)' }}
                  />
                </div>
                <div>
                  <label className="field-label">Stock Actual</label>
                  <input
                    type="text"
                    placeholder="1"
                    value={formData.current_stock}
                    onChange={(e) => setFormData({ ...formData, current_stock: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="input-field"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsProductModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}>
                  <CheckCircle2 size={16} /> {editingProduct ? 'Guardar Cambios' : 'Registrar Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPORTAR CATÁLOGO CSV / EXCEL */}
      {isImportModalOpen && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '720px', maxHeight: '85vh' }}>
            <div className="modal-header">
              <h3>
                <FileSpreadsheet size={20} color="var(--accent-emerald)" /> Importar Inventario desde CSV / Excel
              </h3>
              <button onClick={() => setIsImportModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div style={{ backgroundColor: 'var(--bg-surface)', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.9rem' }}>1. Descarga la plantilla oficial</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Completa tus productos, repuestos y precios en Excel o un editor de texto.</div>
                </div>
                <button onClick={handleDownloadTemplate} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
                  <Download size={14} /> Descargar Plantilla .CSV
                </button>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 700, display: 'block', marginBottom: '0.4rem' }}>
                  2. Carga tu archivo CSV completado
                </label>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="input-field"
                />
              </div>

              {importedRows.length > 0 && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--accent-emerald)' }}>
                      Vista previa ({importedRows.length} productos listos para insertar):
                    </span>
                  </div>
                  <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '0.5rem' }}>
                    <table className="data-table" style={{ width: '100%', fontSize: '0.75rem' }}>
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Nombre</th>
                          <th>Categoría</th>
                          <th>Costo</th>
                          <th>Precio</th>
                          <th>Stock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importedRows.slice(0, 50).map((r, idx) => (
                          <tr key={idx}>
                            <td>{r.sku}</td>
                            <td>{r.name}</td>
                            <td>{r.category_name}</td>
                            <td>{formatCurrency(r.cost_price)}</td>
                            <td>{formatCurrency(r.sale_price)}</td>
                            <td>{r.current_stock}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button onClick={() => setIsImportModalOpen(false)} className="btn btn-secondary">
                Cancelar
              </button>
              <button 
                onClick={handleExecuteImport} 
                disabled={importedRows.length === 0}
                className="btn btn-emerald" 
                style={{ padding: '0.75rem 1.5rem', fontWeight: 800 }}
              >
                <CheckCircle2 size={16} /> Importar {importedRows.length} Productos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KÁRDEX AUDITORÍA */}
      {isKardexModalOpen && selectedProduct && (
        <div className="modal-overlay">
          <div className="modal-box" style={{ maxWidth: '850px' }}>
            <div className="modal-header">
              <div>
                <h3>Kárdex / Movimientos de Inventario</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--accent-primary)', fontWeight: 700 }}>{selectedProduct.name} (SKU: {selectedProduct.sku})</p>
              </div>
              <button onClick={() => setIsKardexModalOpen(false)} className="modal-close">
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '0.5rem 1.25rem', maxHeight: '460px', overflowY: 'auto' }}>
              <table className="data-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Fecha & Hora</th>
                    <th>Tipo</th>
                    <th style={{ textAlign: 'center' }}>Cantidad</th>
                    <th>Stock Anterior</th>
                    <th>Saldo</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKardex.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        No hay movimientos registrados.
                      </td>
                    </tr>
                  ) : (
                    filteredKardex.map((k) => {
                      const isEntry = ['PURCHASE', 'INITIAL', 'ADJUSTMENT_IN'].includes(k.movement_type);
                      return (
                        <tr key={k.id}>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatDateTime(k.created_at)}</td>
                          <td>
                            {isEntry ? (
                              <span className="badge badge-green">{k.movement_type}</span>
                            ) : (
                              <span className="badge badge-red">{k.movement_type}</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 800, color: isEntry ? 'var(--tone-green)' : 'var(--tone-red)' }}>
                            {isEntry ? `+${k.quantity}` : `-${k.quantity}`}
                          </td>
                          <td style={{ color: 'var(--text-muted)' }}>{k.previous_stock}</td>
                          <td style={{ fontWeight: 900, color: 'var(--accent-emerald)' }}>{k.resulting_stock}</td>
                          <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{k.notes || '-'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="modal-footer">
              <button onClick={() => setIsKardexModalOpen(false)} className="btn btn-secondary">
                Cerrar Kárdex
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
