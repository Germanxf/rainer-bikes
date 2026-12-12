export const CANONICAL_CATEGORIES = [
  { id: 1, name: 'Repuestos y Accesorios', description: 'Llantas, aros, tubos, catalinas, pedales, ejes, montura, pilar y accesorios', color: '#06b6d4' },
  { id: 2, name: 'Servicios de Taller', description: 'Mantenimientos, ajustes de cambios y frenos, centrado de aros y mano de obra', color: '#f59e0b' },
  { id: 3, name: 'Herramientas e Insumos', description: 'Herramientas de banco, lubricantes, químicos, parches y consumibles de taller', color: '#10b981' },
  { id: 4, name: 'Bicicletas', description: 'Bicicletas LPV (Listas Para Venta), Bicicletas MP (Materia Prima / Taller) y proyectos', color: '#8b5cf6' },
];

export const SUBCATEGORIES_CONFIG: Record<string, string[]> = {
  'Repuestos y Accesorios': [
    'Llantas, aros y tubos',
    'Catalina, pedales y ejes',
    'Montura, pilar y timón',
    'Frenos, cables y cambios',
    'Cadenas y piñones',
    'Accesorios y complementos'
  ],
  'Servicios de Taller': [
    'Mantenimiento general / básico',
    'Calibración y regulación de cambios/frenos',
    'Centrado de aros y radiado',
    'Lavado y engrase de transmisión',
    'Parchada de llantas y cambio de tubos'
  ],
  'Herramientas e Insumos': [
    'Herramientas de taller',
    'Lubricantes, grasas y químicos',
    'Insumos, parches, pegamento y consumibles'
  ],
  'Bicicletas': [
    'Bicicletas LPV (Listas Para Venta)',
    'Bicicletas MP (Materia Prima / Taller)',
    'Cuadros y proyectos'
  ]
};

/**
 * Obtiene de forma tolerante a fallos la lista de apartados (subcategorías)
 * para cualquier nombre o ID de categoría.
 */
export function getSubcategoriesForCategory(catNameOrId?: string | number | null): string[] {
  if (!catNameOrId) return [];
  const query = catNameOrId.toString().toLowerCase().trim();

  // Búsqueda directa o por ID
  if (query === '1' || query.includes('repuesto') || query.includes('accesorio')) {
    return SUBCATEGORIES_CONFIG['Repuestos y Accesorios'];
  }
  if (query === '2' || query.includes('servicio') || query.includes('taller')) {
    return SUBCATEGORIES_CONFIG['Servicios de Taller'];
  }
  if (query === '3' || query.includes('herramienta') || query.includes('insumo') || query.includes('quimic') || query.includes('lubricant')) {
    return SUBCATEGORIES_CONFIG['Herramientas e Insumos'];
  }
  if (query === '4' || query.includes('bici')) {
    return SUBCATEGORIES_CONFIG['Bicicletas'];
  }

  // Fallback
  return SUBCATEGORIES_CONFIG['Repuestos y Accesorios'] || [];
}
