/**
 * Helper unificado de redondeo seguro de dinero a 2 decimales
 * Evita errores de punto flotante en cálculos de ventas, compras, costos e impuestos.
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
 * Obtiene la clave de fecha en hora local (YYYYMMDD o YYYY-MM-DD)
 * Evita desfasajes de zona horaria causados por toISOString() en UTC (Ecuador UTC-5).
 */
export function getLocalDateString(d = new Date(), separator = '-'): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${separator}${month}${separator}${day}`;
}

export function getLocalTimestampString(d = new Date()): string {
  const dateStr = getLocalDateString(d, '-');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${dateStr} ${hours}:${minutes}:${seconds}`;
}
