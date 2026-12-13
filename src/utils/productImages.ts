// Utilidad compartida para resolver la imagen de un producto.
// Prioridad: image_path; si no, reglas por nombre/categoría sobre los assets de demo.

export interface ProductImageInput {
  image_path?: string | null;
  name?: string;
  category_name?: string;
  is_service?: number | boolean;
}

export function getProductImage(prod: ProductImageInput): string | null {
  if (prod.image_path) return prod.image_path;
  const name = (prod.name || '').toLowerCase();
  const cat = (prod.category_name || '').toLowerCase();
  if (prod.is_service || cat.includes('servicio') || cat.includes('taller') || name.includes('mantenimiento') || name.includes('centrado') || name.includes('purga')) return './assets/products/prod_mecanica.jpg';
  if (name.includes('tubo') || name.includes('cámara') || name.includes('camara') || name.includes('kenda')) return './assets/products/prod_tubo.jpg';
  if (name.includes('pastilla') || name.includes('freno') || name.includes('disco')) return './assets/products/prod_pastillas.jpg';
  if (name.includes('lubricante') || name.includes('aceite') || name.includes('lube') || cat.includes('quimico') || cat.includes('lubricante')) return './assets/products/prod_lubricante.jpg';
  if (name.includes('cadena') || name.includes('deore')) return './assets/products/prod_cadena.jpg';
  if (name.includes('parche') || name.includes('solucion') || name.includes('pega')) return './assets/products/prod_parches.jpg';
  return null;
}
