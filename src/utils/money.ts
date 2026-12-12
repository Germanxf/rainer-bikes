/**
 * Helper unificado de redondeo seguro de dinero a 2 decimales para el Frontend
 */
export function roundMoney(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined) return 0;
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number | string | null | undefined): string {
  return roundMoney(amount).toFixed(2);
}

/**
 * Obtiene la fecha local en formato YYYY-MM-DD sin desfasajes de UTC.
 */
export function getLocalDateString(d = new Date(), separator = '-'): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${separator}${month}${separator}${day}`;
}
