import { describe, it, expect } from 'vitest';
import { getProductImage } from '../src/utils/productImages';
import { DEMO_PRODUCTS } from '../src/services/demoData';

describe('getProductImage', () => {
  it('prioriza image_path cuando existe', () => {
    expect(getProductImage({ image_path: '/custom.png', name: 'Tubo Rin 26' } as any)).toBe('/custom.png');
  });

  it('asigna imagen por tipo de producto', () => {
    expect(getProductImage({ name: 'Tubo / Cámara Rin 26 x 1.95 Válvula Americana' } as any)).toBe('./assets/products/prod_tubo.jpg');
    expect(getProductImage({ name: 'Pastillas de Freno Resina B05S-RX (Par)' } as any)).toBe('./assets/products/prod_pastillas.jpg');
    expect(getProductImage({ name: 'Aceite Lubricante para Cadena Cerámico Squirt 120ml' } as any)).toBe('./assets/products/prod_lubricante.jpg');
    expect(getProductImage({ name: 'Cadena Shimano Deore 12v M6100' } as any)).toBe('./assets/products/prod_cadena.jpg');
    expect(getProductImage({ name: 'Caja de Parches Red Sun (48 Und + Pegamento)' } as any)).toBe('./assets/products/prod_parches.jpg');
    expect(getProductImage({ is_service: 1, name: 'Mantenimiento General Completo' } as any)).toBe('./assets/products/prod_mecanica.jpg');
  });

  it('devuelve null cuando el producto no coincide con ningún tipo', () => {
    expect(getProductImage({ name: 'Llanta Maxxis Ardent Race 29x2.20 EXO TR' } as any)).toBeNull();
    expect(getProductImage({ name: 'Catalina Monoplato MTB 34T con Bielas' } as any)).toBeNull();
  });
});

describe('DEMO_PRODUCTS - asignación de image_path', () => {
  it('asigna la imagen correspondiente a cada producto cuyo tipo coincide con los assets', () => {
    const bySku = new Map(DEMO_PRODUCTS.map((p) => [p.sku, p]));
    expect(bySku.get('REP-TUB-001')?.image_path).toBe('./assets/products/prod_tubo.jpg');
    expect(bySku.get('REP-PAS-022')?.image_path).toBe('./assets/products/prod_pastillas.jpg');
    expect(bySku.get('LUB-ACE-050')?.image_path).toBe('./assets/products/prod_lubricante.jpg');
    expect(bySku.get('REP-CAD-007')?.image_path).toBe('./assets/products/prod_cadena.jpg');
    expect(bySku.get('INS-PAR-053')?.image_path).toBe('./assets/products/prod_parches.jpg');
    expect(bySku.get('SRV-MAN-036')?.image_path).toBe('./assets/products/prod_mecanica.jpg');
  });

  it('deja image_path vacío en los productos sin tipo mapeado', () => {
    const bySku = new Map(DEMO_PRODUCTS.map((p) => [p.sku, p]));
    expect(bySku.get('REP-LLA-003')?.image_path).toBe('');
    expect(bySku.get('ACC-MON-015')?.image_path).toBe('');
  });
});
